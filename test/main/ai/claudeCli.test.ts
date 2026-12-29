// The Claude CLI wrapper, run against a fake CLI (fixtures/fakeClaude.mjs) that
// records what it was given and replays canned stream-json. Guards the parts a
// real CLI would hide: line framing across chunk boundaries, which events reach
// the caller, error exit versus a requested stop, the environment the CLI is
// started with, and where findClaude looks and the PATH it hands on. The real
// `claude` and the user's login shell are never run.
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import {
    ClaudeSession,
    type ClaudeCommand,
    type ClaudeSessionHandlers,
    type ClaudeSessionOptions,
    type ClaudeTurnEnd,
} from '../../../src/main/ai/claudeCli'
import { CLOSE_GRACE_MS } from '../../../src/main/ai/cliProcess'
import { pathKey } from '../../../src/main/ai/cliCommand'

const sandbox = vi.hoisted(() => ({
    root: '',
    home: '',
    system: new Set<string>(),
    shellPath: null as string | null,
}))

// The real one runs the user's login shell.
vi.mock('../../../src/main/ai/loginShell', () => ({
    loginShellPath: () => Promise.resolve(sandbox.shellPath),
}))

// findClaude also looks in system directories; those are faked, so the result
// does not depend on what is installed on the machine running the tests.
vi.mock('node:fs', async (importOriginal) => {
    const actual = await importOriginal<typeof import('node:fs')>()
    return {
        ...actual,
        existsSync: (p: string) =>
            sandbox.root && p.startsWith(sandbox.root)
                ? actual.existsSync(p)
                : sandbox.system.has(p),
    }
})

// Faked rather than stubbing HOME, which os.homedir() ignores on Windows.
vi.mock('node:os', async (importOriginal) => {
    const actual = await importOriginal<typeof import('node:os')>()
    const homedir = () => sandbox.home || actual.homedir()
    return { ...actual, homedir, default: { ...actual, homedir } }
})

const FIXTURE = fileURLToPath(new URL('./fixtures/fakeClaude.mjs', import.meta.url))

type Action =
    | { out: string }
    | { outBase64: string }
    | { err: string }
    | { pause: number }
    | { exit: number }
    | { kill: NodeJS.Signals }
    | { exitLeaving: { out?: string; err?: string; exit: number; after?: number } }
type Scenario = { onStart?: Action[]; onMessage?: Action[][] }

type Seen = {
    argv: string[]
    cwd: string
    env: Record<string, string | null>
    stdin: unknown[]
    stdinClosed?: boolean
}

const FAKE_COMMAND: ClaudeCommand = {
    command: process.execPath,
    prefixArgs: [FIXTURE],
    env: process.env,
}

const pathIn = (env: NodeJS.ProcessEnv | undefined) => env?.[pathKey(env)]

type Event =
    | { kind: 'delta'; text: string }
    | { kind: 'assistant'; text: string }
    | { kind: 'turn'; end: ClaudeTurnEnd }
    | { kind: 'exit'; error: string | null }

const line = (event: unknown) => JSON.stringify(event) + '\n'
const delta = (text: string) =>
    line({
        type: 'stream_event',
        event: { type: 'content_block_delta', delta: { type: 'text_delta', text } },
    })
const assistant = (content: unknown[], model = 'claude-sonnet-5-5') =>
    line({ type: 'assistant', message: { model, content } })
const result = (extra: Record<string, unknown> = {}) =>
    line({ type: 'result', subtype: 'success', is_error: false, result: 'done', ...extra })

let tempRoot: string
let sessions: { session: ClaudeSession; exited: Promise<unknown> }[] = []

beforeEach(async () => {
    tempRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'two-weeks-cli-')))
    sandbox.root = tempRoot
    sandbox.system.clear()
})

afterEach(async () => {
    vi.unstubAllEnvs()
    for (const { session, exited } of sessions) {
        session.stop()
        await exited
    }
    sessions = []
    await rm(tempRoot, { recursive: true, force: true })
    sandbox.root = ''
    sandbox.home = ''
    sandbox.shellPath = null
})

/** Starts a session on the fake CLI and collects what it reports, in order. */
async function launch(
    scenario: Scenario,
    overrides: Partial<ClaudeSessionOptions> = {},
    extra: Partial<ClaudeSessionHandlers> = {},
    /** Set on top of process.env as the command's own environment, once the scenario is stubbed. */
    commandEnv?: NodeJS.ProcessEnv,
) {
    const recordFile = path.join(tempRoot, `seen-${sessions.length}.json`)
    const scenarioFile = path.join(tempRoot, `scenario-${sessions.length}.json`)
    await writeFile(scenarioFile, JSON.stringify({ ...scenario, record: recordFile }))
    vi.stubEnv('FAKE_CLAUDE_SCENARIO', scenarioFile)

    const events: Event[] = []
    const waiters: { kind: Event['kind']; count: number; resolve: () => void }[] = []
    const record = (event: Event) => {
        events.push(event)
        for (const w of waiters) {
            if (events.filter((e) => e.kind === w.kind).length >= w.count) w.resolve()
        }
    }
    let markExited!: () => void
    const exited = new Promise<void>((resolve) => (markExited = resolve))

    const command: ClaudeCommand = commandEnv
        ? { ...FAKE_COMMAND, env: { ...process.env, ...commandEnv } }
        : FAKE_COMMAND
    const session = new ClaudeSession(
        command,
        {
            model: 'claude-sonnet-5-5',
            effort: 'low',
            systemPromptFile: path.join(tempRoot, 'system.md'),
            cwd: tempRoot,
            ...overrides,
        },
        {
            onTextDelta: (text) => record({ kind: 'delta', text }),
            onAssistantText: (text) => record({ kind: 'assistant', text }),
            onTurnEnd: (end) => record({ kind: 'turn', end }),
            onExit: (error) => {
                record({ kind: 'exit', error })
                markExited()
            },
            ...extra,
        },
    )
    sessions.push({ session, exited })

    return {
        session,
        events,
        exited,
        /** Resolves once at least `count` events of that kind have arrived. */
        until: (kind: Event['kind'], count = 1) =>
            new Promise<void>((resolve) => {
                if (events.filter((e) => e.kind === kind).length >= count) return resolve()
                waiters.push({ kind, count, resolve })
            }),
        seen: async () => JSON.parse(await readFile(recordFile, 'utf8')) as Seen,
    }
}

/** Runs one turn: sends a message, waits for the result event. */
async function oneTurn(onMessage: Action[], text = 'hello') {
    const run = await launch({ onMessage: [onMessage] })
    run.session.send(text)
    await run.until('turn')
    return run
}

describe('ClaudeSession process setup', () => {
    it('starts the CLI as a tool-less, settings-less stream-json conversation', async () => {
        const run = await oneTurn([{ out: result() }])
        const { argv } = await run.seen()
        expect(argv).toEqual([
            '-p',
            '--input-format',
            'stream-json',
            '--output-format',
            'stream-json',
            '--verbose',
            '--include-partial-messages',
            '--model',
            'claude-sonnet-5-5',
            '--system-prompt-file',
            path.join(tempRoot, 'system.md'),
            '--tools',
            '',
            '--setting-sources',
            '',
            '--strict-mcp-config',
            '--disable-slash-commands',
            '--no-session-persistence',
        ])
    })

    it('with web tools, allows WebSearch and WebFetch only and keeps the rest isolated', async () => {
        const run = await launch({ onMessage: [[{ out: result() }]] }, { webTools: true })
        run.session.send('hi')
        await run.until('turn')
        const { argv } = await run.seen()
        expect(argv[argv.indexOf('--tools') + 1]).toBe('WebSearch,WebFetch')
        expect(argv[argv.indexOf('--allowedTools') + 1]).toBe('WebSearch,WebFetch')
        expect(argv.filter((a) => a === '--tools' || a === '--allowedTools')).toHaveLength(2)
        expect(argv).toEqual(
            expect.arrayContaining([
                '--setting-sources',
                '--strict-mcp-config',
                '--disable-slash-commands',
                '--no-session-persistence',
            ]),
        )
        expect(argv[argv.indexOf('--setting-sources') + 1]).toBe('')
    })

    // Unlisted in --allowedTools on purpose: a bare Read rule would let it read outside the cwd (sc-290).
    it('with read tools, offers Read, Glob and Grep, allows none up front and never the web', async () => {
        const run = await launch({ onMessage: [[{ out: result() }]] }, { readTools: true })
        run.session.send('hi')
        await run.until('turn')
        const { argv } = await run.seen()
        expect(argv[argv.indexOf('--tools') + 1]).toBe('Read,Glob,Grep')
        expect(argv).not.toContain('--allowedTools')
        expect(argv.join(' ')).not.toMatch(/Web|Bash|Edit|Write/)
        expect(argv[argv.indexOf('--setting-sources') + 1]).toBe('')
    })

    it('passes the model and system prompt file it was given', async () => {
        const run = await launch(
            { onMessage: [[{ out: result() }]] },
            { model: 'claude-opus-5-5', systemPromptFile: '/tmp/prompt file.md' },
        )
        run.session.send('hi')
        await run.until('turn')
        const { argv } = await run.seen()
        expect(argv[argv.indexOf('--model') + 1]).toBe('claude-opus-5-5')
        expect(argv[argv.indexOf('--system-prompt-file') + 1]).toBe('/tmp/prompt file.md')
    })

    it('runs the CLI in the directory it was given', async () => {
        const cwd = path.join(tempRoot, 'work')
        await mkdir(cwd)
        const run = await launch({ onMessage: [[{ out: result() }]] }, { cwd })
        run.session.send('hi')
        await run.until('turn')
        expect((await run.seen()).cwd).toBe(cwd)
    })

    it('removes CLAUDECODE and sets the effort level and CLAUDE.md switch', async () => {
        vi.stubEnv('CLAUDECODE', '1')
        vi.stubEnv('CLAUDE_CODE_EFFORT_LEVEL', 'max')
        const run = await oneTurn([{ out: result() }])
        // oneTurn launched with effort 'low'; the ambient value must not win.
        const { env } = await run.seen()
        expect(env.CLAUDECODE).toBeNull()
        expect(env.CLAUDE_CODE_EFFORT_LEVEL).toBe('low')
        expect(env.CLAUDE_CODE_DISABLE_CLAUDE_MDS).toBe('1')
    })

    it("runs in the command's environment, with this session's settings on top", async () => {
        const run = await launch(
            { onMessage: [[{ out: result() }]] },
            {},
            {},
            {
                [pathKey()]: 'from-findClaude',
                CLAUDE_CODE_EFFORT_LEVEL: 'max',
            },
        )
        run.session.send('hi')
        await run.until('turn')
        const seen = (await run.seen()).env
        expect(seen.PATH).toBe('from-findClaude')
        expect(seen.CLAUDE_CODE_EFFORT_LEVEL).toBe('low')
    })

    it('passes the requested effort through', async () => {
        const run = await launch({ onMessage: [[{ out: result() }]] }, { effort: 'high' })
        run.session.send('hi')
        await run.until('turn')
        expect((await run.seen()).env.CLAUDE_CODE_EFFORT_LEVEL).toBe('high')
    })

    it('caps API retries at 2 unless the environment already says otherwise', async () => {
        vi.stubEnv('CLAUDE_CODE_MAX_RETRIES', undefined)
        const byDefault = await oneTurn([{ out: result() }])
        expect((await byDefault.seen()).env.CLAUDE_CODE_MAX_RETRIES).toBe('2')

        vi.stubEnv('CLAUDE_CODE_MAX_RETRIES', '7')
        const overridden = await oneTurn([{ out: result() }])
        expect((await overridden.seen()).env.CLAUDE_CODE_MAX_RETRIES).toBe('7')
    })

    it('reports a command that cannot be started, once', async () => {
        const events: (string | null)[] = []
        let done!: () => void
        const exited = new Promise<void>((resolve) => (done = resolve))
        const session = new ClaudeSession(
            { ...FAKE_COMMAND, command: path.join(tempRoot, 'no-such-claude'), prefixArgs: [] },
            { model: 'm', effort: 'low', systemPromptFile: 'p', cwd: tempRoot },
            {
                onTextDelta: () => {},
                onAssistantText: () => {},
                onTurnEnd: () => {},
                onExit: (error) => {
                    events.push(error)
                    done()
                },
            },
        )
        await exited
        expect(events).toHaveLength(1)
        expect(events[0]).toMatch(/^Could not start the Claude CLI: .*ENOENT/)
        expect(() => session.send('late')).toThrow('session has ended')
    })
})

describe('ClaudeSession input', () => {
    it('writes each message to stdin as one stream-json user line', async () => {
        const run = await launch({
            onMessage: [[{ out: result() }], [{ out: result() }]],
        })
        run.session.send('first')
        await run.until('turn', 1)
        run.session.send('line one\nline two "quoted" é')
        await run.until('turn', 2)

        const { stdin } = await run.seen()
        const userMessage = (text: string) => ({
            type: 'user',
            session_id: '',
            parent_tool_use_id: null,
            message: { role: 'user', content: [{ type: 'text', text }] },
        })
        expect(stdin).toEqual([userMessage('first'), userMessage('line one\nline two "quoted" é')])
    })

    it('refuses to send once the session has ended', async () => {
        const run = await launch({ onStart: [{ exit: 0 }] })
        await run.exited
        expect(() => run.session.send('too late')).toThrow('session has ended')
    })
})

describe('ClaudeSession output', () => {
    it('surfaces text deltas, in order, and nothing from other stream events', async () => {
        const noise = line({
            type: 'stream_event',
            event: { type: 'content_block_delta', delta: { type: 'input_json_delta', text: 'x' } },
        })
        const start = line({ type: 'stream_event', event: { type: 'message_start' } })
        const run = await oneTurn([
            { out: start },
            { out: delta('Hel') },
            { out: noise },
            { out: delta('lo') },
            { out: delta('') },
            { out: result() },
        ])
        expect(run.events).toEqual([
            { kind: 'delta', text: 'Hel' },
            { kind: 'delta', text: 'lo' },
            { kind: 'turn', end: { isError: false, message: 'done', usage: null } },
        ])
    })

    it('reports activity for output it drops, so a long think is not taken for a stall', async () => {
        let active!: () => void
        const activity = new Promise<void>((resolve) => (active = resolve))
        const thinking = line({
            type: 'stream_event',
            event: {
                type: 'content_block_delta',
                delta: { type: 'thinking_delta', thinking: 'Hmm' },
            },
        })
        const run = await launch({ onMessage: [[{ out: thinking }]] }, {}, { onActivity: active })
        run.session.send('hello')
        await activity
        expect(run.events).toEqual([])
    })

    it('joins the text blocks of a finished assistant message and skips other blocks', async () => {
        const run = await oneTurn([
            {
                out: assistant([
                    { type: 'thinking', thinking: 'hmm' },
                    { type: 'text', text: 'One ' },
                    { type: 'tool_use', name: 'x' },
                    { type: 'text', text: 'two' },
                ]),
            },
            { out: result() },
        ])
        expect(run.events[0]).toEqual({ kind: 'assistant', text: 'One two' })
    })

    it('drops assistant messages with no text and the CLI synthetic ones', async () => {
        const run = await oneTurn([
            { out: assistant([{ type: 'tool_use', name: 'x' }]) },
            { out: assistant([{ type: 'text', text: 'Invalid API key' }], '<synthetic>') },
            { out: line({ type: 'assistant', message: { model: 'm', content: 'plain string' } }) },
            { out: assistant([{ type: 'text', text: 'real' }]) },
            { out: result() },
        ])
        expect(run.events.filter((e) => e.kind === 'assistant')).toEqual([
            { kind: 'assistant', text: 'real' },
        ])
    })

    it('ignores event types it does not know', async () => {
        const run = await oneTurn([
            { out: line({ type: 'system', subtype: 'init' }) },
            { out: line({ type: 'rate_limit_event' }) },
            { out: line({ type: 'user', message: {} }) },
            { out: result() },
        ])
        expect(run.events.map((e) => e.kind)).toEqual(['turn'])
    })

    describe('turn end', () => {
        it('reports a successful result with its text', async () => {
            const run = await oneTurn([{ out: result({ result: 'All done' }) }])
            expect(run.events).toEqual([
                { kind: 'turn', end: { isError: false, message: 'All done', usage: null } },
            ])
        })

        it.each([
            ['is_error is set', { is_error: true }],
            ['the subtype is not success', { subtype: 'error_during_execution' }],
            ['the subtype is missing', { subtype: undefined }],
        ])('is an error when %s', async (_name, extra) => {
            const run = await oneTurn([{ out: result({ ...extra, result: 'API Error: 500' }) }])
            expect(run.events).toEqual([
                { kind: 'turn', end: { isError: true, message: 'API Error: 500', usage: null } },
            ])
        })

        it('reports the token usage when the result has it', async () => {
            const run = await oneTurn([
                { out: result({ usage: { input_tokens: 120, output_tokens: 30, other: 1 } }) },
            ])
            expect(run.events).toEqual([
                {
                    kind: 'turn',
                    end: {
                        isError: false,
                        message: 'done',
                        usage: { inputTokens: 120, outputTokens: 30 },
                    },
                },
            ])
        })

        it("reports the turn's tokens after each model call, once per message", async () => {
            const call = (id: string, input: number, output: number) =>
                line({
                    type: 'assistant',
                    message: {
                        id,
                        model: 'claude-sonnet-5-5',
                        content: [{ type: 'tool_use' }],
                        usage: { input_tokens: input, output_tokens: output },
                    },
                })
            const seen: unknown[] = []
            const run = await launch(
                {
                    onMessage: [
                        [
                            { out: call('m1', 100, 5) },
                            { out: call('m1', 100, 9) },
                            { out: call('m2', 300, 20) },
                            { out: result() },
                        ],
                    ],
                },
                {},
                { onTurnUsage: (usage) => seen.push(usage) },
            )
            run.session.send('hi')
            await run.until('turn')
            expect(seen).toEqual([
                { inputTokens: 100, outputTokens: 5 },
                { inputTokens: 100, outputTokens: 9 },
                { inputTokens: 400, outputTokens: 29 },
            ])
        })

        it('counts cache reads and writes as input', async () => {
            const run = await oneTurn([
                {
                    out: result({
                        usage: {
                            input_tokens: 12,
                            cache_creation_input_tokens: 300,
                            cache_read_input_tokens: 4000,
                            output_tokens: 30,
                        },
                    }),
                },
            ])
            expect(run.events).toMatchObject([
                { kind: 'turn', end: { usage: { inputTokens: 4312, outputTokens: 30 } } },
            ])
        })

        it.each([
            ['not an object', 'lots'],
            ['missing a count', { input_tokens: 5 }],
            ['a count that is not a number', { input_tokens: '5', output_tokens: 1 }],
        ])('has no usage when it is %s', async (_name, usage) => {
            const run = await oneTurn([{ out: result({ usage }) }])
            expect(run.events).toMatchObject([{ kind: 'turn', end: { usage: null } }])
        })

        it('has no message when the result is not text', async () => {
            const run = await oneTurn([{ out: result({ result: undefined }) }])
            expect(run.events).toEqual([
                { kind: 'turn', end: { isError: false, message: null, usage: null } },
            ])
        })

        it('does not end the session; the next turn is reported separately', async () => {
            const run = await launch({
                onMessage: [[{ out: delta('a') + result() }], [{ out: delta('b') + result() }]],
            })
            run.session.send('1')
            await run.until('turn', 1)
            run.session.send('2')
            await run.until('turn', 2)
            expect(run.events.map((e) => e.kind)).toEqual(['delta', 'turn', 'delta', 'turn'])
        })
    })

    describe('line framing', () => {
        it('handles several lines arriving in one write', async () => {
            const run = await oneTurn([{ out: delta('a') + delta('b') + delta('c') + result() }])
            expect(run.events.map((e) => (e.kind === 'delta' ? e.text : e.kind))).toEqual([
                'a',
                'b',
                'c',
                'turn',
            ])
        })

        it('joins a line that is split across writes', async () => {
            const whole = delta('split me')
            const run = await oneTurn([
                { out: whole.slice(0, 20) },
                { pause: 20 },
                { out: whole.slice(20, 60) },
                { pause: 20 },
                { out: whole.slice(60) + result() },
            ])
            expect(run.events).toEqual([
                { kind: 'delta', text: 'split me' },
                { kind: 'turn', end: { isError: false, message: 'done', usage: null } },
            ])
        })

        it('keeps multi-byte characters intact when a write ends inside one', async () => {
            const text = 'caf\u00e9 \u{1f600}'
            const bytes = Buffer.from(delta(text) + result())
            const cut = bytes.indexOf(0xc3) + 1
            const run = await oneTurn([
                { outBase64: bytes.subarray(0, cut).toString('base64') },
                { pause: 20 },
                { outBase64: bytes.subarray(cut).toString('base64') },
            ])
            expect(run.events[0]).toEqual({ kind: 'delta', text })
        })

        it('treats CRLF line endings and blank lines as line breaks', async () => {
            const run = await oneTurn([
                { out: delta('a').replace('\n', '\r\n') + '\n\n   \n' + delta('b') + result() },
            ])
            expect(run.events.map((e) => (e.kind === 'delta' ? e.text : e.kind))).toEqual([
                'a',
                'b',
                'turn',
            ])
        })

        it('skips lines that are not JSON objects, logging the unparseable ones, and carries on', async () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
            onTestFinished(() => warn.mockRestore())
            const run = await oneTurn([
                { out: 'warning: something plain\n' },
                { out: '{"type":"stream_event","event":\n' },
                { out: delta('still here') },
                { out: '"just a string"\n42\n[]\nnull\n' },
                { out: result() },
            ])
            expect(run.events).toEqual([
                { kind: 'delta', text: 'still here' },
                { kind: 'turn', end: { isError: false, message: 'done', usage: null } },
            ])
            expect(warn.mock.calls).toEqual([
                ["[claude-cli] a line that isn't JSON:", 'warning: something plain'],
                ["[claude-cli] a line that isn't JSON:", '{"type":"stream_event","event":'],
            ])
        })

        it('logs only the start of a long plain line', async () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
            onTestFinished(() => warn.mockRestore())
            await oneTurn([{ out: `${'x'.repeat(600)}\n` }, { out: result() }])
            expect(warn).toHaveBeenCalledWith(
                "[claude-cli] a line that isn't JSON:",
                'x'.repeat(500),
            )
        })

        it('waits for the newline before acting on a line', async () => {
            const run = await launch({
                onMessage: [[{ out: delta('late').trimEnd() }, { pause: 30 }, { out: '\n' }]],
            })
            run.session.send('go')
            await run.until('delta')
            expect(run.events).toEqual([{ kind: 'delta', text: 'late' }])
        })
    })
})

describe('ClaudeSession exit', () => {
    it('reports an unexpected exit with the code and the stderr text', async () => {
        const run = await launch({ onStart: [{ err: 'login expired\n' }, { exit: 3 }] })
        await run.exited
        expect(run.events).toEqual([
            {
                kind: 'exit',
                error: 'The Claude CLI exited unexpectedly (code 3): login expired',
            },
        ])
    })

    it('reports an unexpected exit with no stderr as just the code', async () => {
        const run = await launch({ onStart: [{ exit: 1 }] })
        await run.exited
        expect(run.events).toEqual([
            { kind: 'exit', error: 'The Claude CLI exited unexpectedly (code 1).' },
        ])
    })

    it('treats a clean exit nobody asked for as unexpected too', async () => {
        const run = await launch({ onStart: [{ exit: 0 }] })
        await run.exited
        expect(run.events).toEqual([
            { kind: 'exit', error: 'The Claude CLI exited unexpectedly (code 0).' },
        ])
    })

    it('keeps only the last 2000 characters of stderr', async () => {
        const noise = 'a'.repeat(3000)
        const run = await launch({ onStart: [{ err: noise + 'THE-END\n' }, { exit: 2 }] })
        await run.exited
        const event = run.events[0]
        if (event?.kind !== 'exit' || !event.error) throw new Error('expected an exit error')
        const detail = event.error.slice(event.error.indexOf(': ') + 2)
        expect(detail).toHaveLength(2000 - 1)
        expect(detail.endsWith('aaaTHE-END')).toBe(true)
    })

    it('still delivers a finished turn before an error exit, each handler once', async () => {
        const run = await launch({
            onMessage: [[{ out: delta('hi') + result() }, { err: 'boom\n' }, { exit: 9 }]],
        })
        run.session.send('go')
        await run.exited
        expect(run.events.map((e) => e.kind)).toEqual(['delta', 'turn', 'exit'])
        expect(run.events[2]).toEqual({
            kind: 'exit',
            error: 'The Claude CLI exited unexpectedly (code 9): boom',
        })
    })

    it('reads output that arrives after the exit, before reporting the exit', async () => {
        const run = await launch({
            onStart: [{ exitLeaving: { out: delta('hi') + result({ result: 'last' }), exit: 0 } }],
        })
        await run.exited
        expect(run.events).toEqual([
            { kind: 'delta', text: 'hi' },
            { kind: 'turn', end: { isError: false, message: 'last', usage: null } },
            { kind: 'exit', error: 'The Claude CLI exited unexpectedly (code 0).' },
        ])
    })

    it('still reports the exit when a child it left keeps the output open', async () => {
        const started = Date.now()
        const run = await launch({
            onStart: [{ exitLeaving: { out: result(), exit: 2, after: CLOSE_GRACE_MS * 3 } }],
        })
        await run.exited
        expect(Date.now() - started).toBeLessThan(CLOSE_GRACE_MS * 3)
        expect(run.events).toEqual([
            { kind: 'exit', error: 'The Claude CLI exited unexpectedly (code 2).' },
        ])
    })

    it('reads a last line with no trailing newline', async () => {
        const run = await launch({ onStart: [{ out: result().trimEnd() }, { exit: 0 }] })
        await run.exited
        expect(run.events).toEqual([
            { kind: 'turn', end: { isError: false, message: 'done', usage: null } },
            { kind: 'exit', error: 'The Claude CLI exited unexpectedly (code 0).' },
        ])
    })

    it('keeps stderr that arrives after the exit', async () => {
        const run = await launch({
            onStart: [{ exitLeaving: { err: 'Please run /login\n', exit: 1 } }],
        })
        await run.exited
        expect(run.events).toEqual([
            {
                kind: 'exit',
                error: 'The Claude CLI exited unexpectedly (code 1): Please run /login',
            },
        ])
    })

    // Windows has no signals: a process that kills itself just ends with code 1.
    it.skipIf(process.platform === 'win32')(
        'names the signal when the process was killed',
        async () => {
            const run = await launch({ onStart: [{ kill: 'SIGTERM' }] })
            await run.exited
            expect(run.events).toEqual([
                { kind: 'exit', error: 'The Claude CLI exited unexpectedly (signal SIGTERM).' },
            ])
        },
    )

    it('reports a requested stop as a null error, once', async () => {
        const run = await oneTurn([{ out: result() }])
        run.session.stop()
        run.session.stop()
        await run.exited
        expect(run.events.filter((e) => e.kind === 'exit')).toEqual([{ kind: 'exit', error: null }])
        expect(() => run.session.send('after stop')).toThrow('session has ended')
    })

    it('closes stdin when stopped, so a CLI waiting on it can finish', async () => {
        const run = await oneTurn([{ out: result() }])
        run.session.stop()
        await run.exited
        expect(run.events.at(-1)).toEqual({ kind: 'exit', error: null })
    })

    it('stop after the process already died changes nothing', async () => {
        const run = await launch({ onStart: [{ exit: 4 }] })
        await run.exited
        run.session.stop()
        expect(run.events).toEqual([
            { kind: 'exit', error: 'The Claude CLI exited unexpectedly (code 4).' },
        ])
    })

    it('stopping a session that has not produced anything yet still ends it cleanly', async () => {
        const run = await launch({})
        run.session.stop()
        await run.exited
        expect(run.events).toEqual([{ kind: 'exit', error: null }])
    })
})

// findClaude picks its branch from process.platform when the module loads, so
// every case fixes the platform and re-imports. Paths and the PATH delimiter
// come from the host's own `path`, which is what the module uses too.
describe('findClaude', () => {
    const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform')!
    const home = () => path.join(tempRoot, 'home')
    const pathOf = (...dirs: string[]) => dirs.join(path.delimiter)

    async function findClaudeOn(platform: NodeJS.Platform) {
        Object.defineProperty(process, 'platform', { value: platform })
        vi.resetModules()
        return (await import('../../../src/main/ai/claudeCli')).findClaude
    }

    /** Puts a file named `name` in `dir` (a path under the sandbox). */
    async function install(dir: string, name = 'claude', content = '') {
        await mkdir(dir, { recursive: true })
        const bin = path.join(dir, name)
        await writeFile(bin, content)
        return bin
    }

    beforeEach(() => {
        sandbox.home = home()
        vi.stubEnv(pathKey(), '')
    })

    afterEach(() => {
        Object.defineProperty(process, 'platform', realPlatform)
        vi.resetModules()
    })

    describe.each(['linux', 'darwin'] as const)('on %s', (platform) => {
        it('finds claude on PATH', async () => {
            const bin = await install(path.join(tempRoot, 'bin'))
            vi.stubEnv(pathKey(), path.join(tempRoot, 'bin'))
            expect(await (await findClaudeOn(platform))()).toMatchObject({
                command: bin,
                prefixArgs: [],
            })
        })

        it('prefers the earlier PATH entry', async () => {
            const first = await install(path.join(tempRoot, 'first'))
            await install(path.join(tempRoot, 'second'))
            vi.stubEnv(
                pathKey(),
                pathOf(path.join(tempRoot, 'first'), path.join(tempRoot, 'second')),
            )
            expect((await (await findClaudeOn(platform))())?.command).toBe(first)
        })

        it('skips PATH entries without claude and empty entries', async () => {
            await mkdir(path.join(tempRoot, 'empty'))
            const bin = await install(path.join(tempRoot, 'real'))
            vi.stubEnv(
                pathKey(),
                pathOf('', '', path.join(tempRoot, 'empty'), path.join(tempRoot, 'real')),
            )
            expect((await (await findClaudeOn(platform))())?.command).toBe(bin)
        })

        it('prefers PATH over the install directories', async () => {
            const onPath = await install(path.join(tempRoot, 'bin'))
            await install(path.join(home(), '.local', 'bin'))
            vi.stubEnv(pathKey(), path.join(tempRoot, 'bin'))
            expect((await (await findClaudeOn(platform))())?.command).toBe(onPath)
        })

        it('falls back to the install directories in order', async () => {
            const localBin = await install(path.join(home(), '.local', 'bin'))
            const claudeLocal = await install(path.join(home(), '.claude', 'local'))
            const usrLocal = path.join('/usr/local/bin', 'claude')
            const homebrew = path.join('/opt/homebrew/bin', 'claude')
            sandbox.system.add(usrLocal)
            sandbox.system.add(homebrew)
            const findClaude = await findClaudeOn(platform)

            expect((await findClaude())?.command).toBe(localBin)
            await rm(localBin)
            expect((await findClaude())?.command).toBe(claudeLocal)
            await rm(claudeLocal)
            expect((await findClaude())?.command).toBe(usrLocal)
            sandbox.system.delete(usrLocal)
            expect((await findClaude())?.command).toBe(homebrew)
        })

        it('returns null when claude is nowhere', async () => {
            await mkdir(path.join(tempRoot, 'bin'))
            vi.stubEnv(pathKey(), path.join(tempRoot, 'bin'))
            expect(await (await findClaudeOn(platform))()).toBeNull()
        })

        it('looks up PATH at call time', async () => {
            const bin = await install(path.join(tempRoot, 'later'))
            const findClaude = await findClaudeOn(platform)
            expect(await findClaude()).toBeNull()
            vi.stubEnv(pathKey(), path.join(tempRoot, 'later'))
            expect((await findClaude())?.command).toBe(bin)
        })

        it("finds claude on the login shell's PATH when the app's own lacks it", async () => {
            const nvm = path.join(home(), '.nvm', 'versions', 'node', 'v22.12.0', 'bin')
            const bin = await install(nvm)
            sandbox.shellPath = pathOf('/usr/bin', nvm)
            vi.stubEnv(pathKey(), '/usr/bin')
            expect((await (await findClaudeOn(platform))())?.command).toBe(bin)
        })

        it("searches the login shell's PATH before the app's own", async () => {
            const fromShell = await install(path.join(tempRoot, 'shell'))
            await install(path.join(tempRoot, 'app'))
            sandbox.shellPath = path.join(tempRoot, 'shell')
            vi.stubEnv(pathKey(), path.join(tempRoot, 'app'))
            expect((await (await findClaudeOn(platform))())?.command).toBe(fromShell)
        })

        it("runs with its own folder first, then the shell's PATH, then the app's, once each", async () => {
            const brew = path.join(tempRoot, 'brew')
            await install(brew)
            sandbox.shellPath = pathOf('/usr/bin', brew, '/bin')
            vi.stubEnv(pathKey(), pathOf('/usr/bin', '/sbin'))
            const found = await (await findClaudeOn(platform))()
            expect(pathIn(found?.env)).toBe(pathOf(brew, '/usr/bin', '/bin', '/sbin'))
        })

        it('puts an install directory found by fallback at the front of PATH', async () => {
            const localBin = path.join(home(), '.local', 'bin')
            await install(localBin)
            vi.stubEnv(pathKey(), pathOf('/usr/bin', '/bin'))
            const found = await (await findClaudeOn(platform))()
            expect(pathIn(found?.env)).toBe(pathOf(localBin, '/usr/bin', '/bin'))
        })

        it('keeps the rest of the environment', async () => {
            await install(path.join(tempRoot, 'bin'))
            vi.stubEnv(pathKey(), path.join(tempRoot, 'bin'))
            vi.stubEnv('TWOWEEKS_TEST_MARK', 'kept')
            const found = await (await findClaudeOn(platform))()
            expect(found?.env?.TWOWEEKS_TEST_MARK).toBe('kept')
        })
    })

    describe('on Windows', () => {
        // What npm's cmd-shim writes, trimmed to the lines the unwrap reads.
        const npmShim = (target: string) =>
            [
                '@ECHO off',
                'IF EXIST "%dp0%\\node.exe" (',
                '  SET "_prog=%dp0%\\node.exe"',
                ') ELSE (',
                '  SET "_prog=node"',
                ')',
                `endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\${target}" %*`,
            ].join('\r\n')
        // What pnpm's cmd-shim writes: its packages live in a global store beside the shim, not under it.
        const pnpmShim = (target: string, nodePath = '%~dp0\\global\\5\\node_modules') =>
            [
                '@SETLOCAL',
                '@IF NOT DEFINED NODE_PATH (',
                `  @SET "NODE_PATH=${nodePath}"`,
                ') ELSE (',
                `  @SET "NODE_PATH=${nodePath};%NODE_PATH%"`,
                ')',
                '@IF EXIST "%~dp0\\node.exe" (',
                `  "%~dp0\\node.exe"  "%~dp0\\${target}" %*`,
                ') ELSE (',
                '  @SET PATHEXT=%PATHEXT:;.JS;=;%',
                `  node  "%~dp0\\${target}" %*`,
                ')',
            ].join('\r\n')
        const NPM_CLI = 'node_modules\\@anthropic-ai\\claude-code\\cli.js'
        const PNPM_CLI = 'global\\5\\node_modules\\@anthropic-ai\\claude-code\\cli.js'

        it('prefers claude.exe and does not look for a bare claude', async () => {
            const dir = path.join(tempRoot, 'bin')
            await install(dir)
            vi.stubEnv(pathKey(), dir)
            expect(await (await findClaudeOn('win32'))()).toBeNull()

            const exe = await install(dir, 'claude.exe')
            expect(await (await findClaudeOn('win32'))()).toMatchObject({
                command: exe,
                prefixArgs: [],
            })
        })

        it('falls back to ~/.local/bin, then the npm and pnpm global folders, in order', async () => {
            const appData = path.join(home(), 'AppData', 'Roaming')
            const localAppData = path.join(home(), 'AppData', 'Local')
            vi.stubEnv('APPDATA', appData)
            vi.stubEnv('LOCALAPPDATA', localAppData)
            const localBin = await install(path.join(home(), '.local', 'bin'), 'claude.exe')
            const npm = await install(path.join(appData, 'npm'), 'claude.exe')
            const pnpmScript = await install(
                path.join(
                    localAppData,
                    'pnpm',
                    'global',
                    '5',
                    'node_modules',
                    '@anthropic-ai',
                    'claude-code',
                ),
                'cli.js',
            )
            await install(path.join(localAppData, 'pnpm'), 'claude.cmd', pnpmShim(PNPM_CLI))
            const findClaude = await findClaudeOn('win32')

            expect((await findClaude())?.command).toBe(localBin)
            await rm(localBin)
            expect((await findClaude())?.command).toBe(npm)
            await rm(npm)
            expect((await findClaude())?.prefixArgs).toEqual([pnpmScript])
        })

        it('does not look in the macOS and Linux install folders', async () => {
            await install(path.join(home(), '.claude', 'local'), 'claude.exe')
            expect(await (await findClaudeOn('win32'))()).toBeNull()
        })

        it('unwraps an npm claude.cmd shim to the node script it runs', async () => {
            const dir = path.join(tempRoot, 'npm')
            const script = await install(
                path.join(dir, 'node_modules', '@anthropic-ai', 'claude-code'),
                'cli.js',
            )
            await install(dir, 'claude.cmd', npmShim(NPM_CLI))
            vi.stubEnv(pathKey(), dir)

            expect(await (await findClaudeOn('win32'))()).toMatchObject({
                command: 'node',
                prefixArgs: [script],
            })

            const localNode = await install(dir, 'node.exe')
            expect(await (await findClaudeOn('win32'))()).toMatchObject({
                command: localNode,
                prefixArgs: [script],
            })
        })

        it('unwraps a pnpm shim whose package is kept outside its folder', async () => {
            const dir = path.join(tempRoot, 'pnpm')
            const script = await install(
                path.join(dir, 'global', '5', 'node_modules', '@anthropic-ai', 'claude-code'),
                'cli.js',
            )
            await install(dir, 'claude.cmd', pnpmShim(PNPM_CLI))
            vi.stubEnv(pathKey(), dir)
            expect(await (await findClaudeOn('win32'))()).toMatchObject({
                command: 'node',
                prefixArgs: [script],
            })
        })

        describe("the shim's NODE_PATH", () => {
            async function installPnpm(nodePath?: string) {
                const dir = path.join(tempRoot, 'pnpm')
                await install(
                    path.join(dir, 'global', '5', 'node_modules', '@anthropic-ai', 'claude-code'),
                    'cli.js',
                )
                await install(dir, 'claude.cmd', pnpmShim(PNPM_CLI, nodePath))
                vi.stubEnv(pathKey(), dir)
                return dir
            }

            it('is set, relative to the shim, when none is set already', async () => {
                const dir = await installPnpm()
                vi.stubEnv('NODE_PATH', undefined)
                const found = await (await findClaudeOn('win32'))()
                expect(found?.env.NODE_PATH).toBe(path.join(dir, 'global', '5', 'node_modules'))
            })

            it('goes in front of one already set', async () => {
                const dir = await installPnpm()
                vi.stubEnv('NODE_PATH', 'D-mine')
                const found = await (await findClaudeOn('win32'))()
                expect(found?.env.NODE_PATH).toBe(
                    pathOf(path.join(dir, 'global', '5', 'node_modules'), 'D-mine'),
                )
            })

            it('expands the %dp0% spelling of the shim folder too', async () => {
                const dir = await installPnpm('%dp0%\\store')
                vi.stubEnv('NODE_PATH', undefined)
                const found = await (await findClaudeOn('win32'))()
                expect(found?.env.NODE_PATH).toBe(path.join(dir, 'store'))
            })

            it('keeps absolute entries and every entry of a list, in order', async () => {
                await installPnpm('C:\\pnpm\\a\\node_modules;C:\\pnpm\\b\\node_modules')
                vi.stubEnv('NODE_PATH', undefined)
                const found = await (await findClaudeOn('win32'))()
                expect(found?.env.NODE_PATH).toBe(
                    pathOf('C:\\pnpm\\a\\node_modules', 'C:\\pnpm\\b\\node_modules'),
                )
            })

            it('is left alone by a shim that sets none', async () => {
                const dir = path.join(tempRoot, 'npm')
                await install(
                    path.join(dir, 'node_modules', '@anthropic-ai', 'claude-code'),
                    'cli.js',
                )
                await install(dir, 'claude.cmd', npmShim(NPM_CLI))
                vi.stubEnv(pathKey(), dir)
                vi.stubEnv('NODE_PATH', 'D-mine')
                const found = await (await findClaudeOn('win32'))()
                expect(found?.env.NODE_PATH).toBe('D-mine')
            })
        })

        it('runs a shim that launches an exe directly, without node', async () => {
            const dir = path.join(tempRoot, 'native')
            const rel = 'node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe'
            const exe = await install(
                path.join(dir, 'node_modules', '@anthropic-ai', 'claude-code', 'bin'),
                'claude.exe',
            )
            await install(dir, 'claude.cmd', npmShim(rel))
            vi.stubEnv(pathKey(), dir)
            expect(await (await findClaudeOn('win32'))()).toMatchObject({
                command: exe,
                prefixArgs: [],
            })
        })

        it('skips a claude.cmd whose target is missing or that names none', async () => {
            const broken = path.join(tempRoot, 'broken')
            await install(broken, 'claude.cmd', npmShim(NPM_CLI))
            const empty = path.join(tempRoot, 'empty')
            await install(empty, 'claude.cmd')
            vi.stubEnv(pathKey(), pathOf(broken, empty))
            expect(await (await findClaudeOn('win32'))()).toBeNull()
        })

        it("runs with the shim's folder at the front of PATH", async () => {
            const other = path.join(tempRoot, 'other')
            const dir = path.join(tempRoot, 'bin')
            await install(dir, 'claude.exe')
            vi.stubEnv(pathKey(), pathOf(other, dir))
            const found = await (await findClaudeOn('win32'))()
            expect(pathIn(found?.env)).toBe(pathOf(dir, other))
        })
    })
})

describe('reading the login shell PATH', () => {
    type LoginShell = typeof import('../../../src/main/ai/loginShell')
    const actual = () => vi.importActual<LoginShell>('../../../src/main/ai/loginShell')

    it('takes the marked line among whatever the startup files print', async () => {
        const { parseShellPath } = await actual()
        const stdout = [
            'Last login: Tue Nov 24 on ttys001',
            'zsh: no job control in this shell',
            'TWOWEEKS_PATH=/opt/homebrew/bin:/usr/bin:/bin',
            '',
        ].join('\n')
        expect(parseShellPath(stdout)).toBe('/opt/homebrew/bin:/usr/bin:/bin')
    })

    it('takes the last marked line and ignores CRLF', async () => {
        const { parseShellPath } = await actual()
        expect(parseShellPath('TWOWEEKS_PATH=/old\r\nTWOWEEKS_PATH=/new\r\n')).toBe('/new')
    })

    it('is null when no line is marked or the PATH is empty', async () => {
        const { parseShellPath } = await actual()
        expect(parseShellPath('')).toBeNull()
        expect(parseShellPath('command not found: printf\n')).toBeNull()
        expect(parseShellPath('TWOWEEKS_PATH=\n')).toBeNull()
    })

    it('drops -l for csh and tcsh, which take it only alone', async () => {
        const { shellArgs } = await actual()
        expect(shellArgs('/bin/tcsh', 'cmd')).toEqual(['-ic', 'cmd'])
        expect(shellArgs('/bin/csh', 'cmd')).toEqual(['-ic', 'cmd'])
        expect(shellArgs('/bin/zsh', 'cmd')).toEqual(['-ilc', 'cmd'])
        expect(shellArgs('/opt/homebrew/bin/fish', 'cmd')).toEqual(['-ilc', 'cmd'])
    })

    describe('caching the read', () => {
        const spawned = { count: 0, stdout: '' }
        const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform')!
        const realShell = process.env.SHELL

        // A fresh module each test, so its cache starts empty, over a spawn that prints spawned.stdout.
        async function fresh() {
            vi.resetModules()
            vi.doMock('node:child_process', async () => {
                const { EventEmitter } = await import('node:events')
                const { PassThrough } = await import('node:stream')
                return {
                    spawn: () => {
                        spawned.count++
                        const child = Object.assign(new EventEmitter(), {
                            stdout: new PassThrough(),
                            pid: undefined,
                            kill: () => true,
                        })
                        setImmediate(() => {
                            child.stdout.end(spawned.stdout)
                            child.emit('close', spawned.stdout ? 0 : 1)
                        })
                        return child
                    },
                }
            })
            return actual()
        }

        beforeEach(() => {
            spawned.count = 0
            Object.defineProperty(process, 'platform', { value: 'darwin' })
            process.env.SHELL = '/bin/zsh'
            vi.spyOn(console, 'warn').mockImplementation(() => {})
        })

        afterEach(() => {
            Object.defineProperty(process, 'platform', realPlatform)
            if (realShell === undefined) delete process.env.SHELL
            else process.env.SHELL = realShell
            vi.doUnmock('node:child_process')
            vi.useRealTimers()
            vi.restoreAllMocks()
        })

        it('keeps a found PATH for the run', async () => {
            spawned.stdout = 'TWOWEEKS_PATH=/opt/homebrew/bin:/usr/bin\n'
            const { loginShellPath, RETRY_AFTER_MS } = await fresh()
            vi.useFakeTimers({ toFake: ['Date'] })
            expect(await loginShellPath()).toBe('/opt/homebrew/bin:/usr/bin')
            vi.setSystemTime(Date.now() + RETRY_AFTER_MS * 10)
            expect(await loginShellPath()).toBe('/opt/homebrew/bin:/usr/bin')
            expect(spawned.count).toBe(1)
        })

        it('reuses a failed read for a while, then tries again', async () => {
            spawned.stdout = ''
            const { loginShellPath, RETRY_AFTER_MS } = await fresh()
            vi.useFakeTimers({ toFake: ['Date'] })
            expect(await loginShellPath()).toBeNull()
            expect(await loginShellPath()).toBeNull()
            expect(spawned.count).toBe(1)

            spawned.stdout = 'TWOWEEKS_PATH=/usr/local/bin\n'
            vi.setSystemTime(Date.now() + RETRY_AFTER_MS)
            expect(await loginShellPath()).toBe('/usr/local/bin')
            expect(spawned.count).toBe(2)
        })

        it('warns once however many reads fail', async () => {
            spawned.stdout = ''
            const { loginShellPath, RETRY_AFTER_MS } = await fresh()
            vi.useFakeTimers({ toFake: ['Date'] })
            await loginShellPath()
            vi.setSystemTime(Date.now() + RETRY_AFTER_MS)
            await loginShellPath()
            expect(spawned.count).toBe(2)
            expect(console.warn).toHaveBeenCalledTimes(1)
        })
    })

    it('is null on Windows without running a shell', async () => {
        const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform')!
        Object.defineProperty(process, 'platform', { value: 'win32' })
        try {
            const { loginShellPath } = await actual()
            expect(await loginShellPath()).toBeNull()
        } finally {
            Object.defineProperty(process, 'platform', realPlatform)
        }
    })
})
