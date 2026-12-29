// The Copilot CLI wrapper, run against the fake JSON-lines CLI (fixtures/fakeClaude.mjs)
// replaying `copilot --acp`'s side of the Agent Client Protocol. Guards the arguments and
// env it starts with, the handshake before the first turn, the turn requests on stdin,
// which updates reach the caller, how a turn ends, a refused session (signed out), the
// requests it answers, exit versus a requested stop, and where findCopilot looks. The
// real `copilot` is never run.
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    CopilotSession,
    type CopilotSessionHandlers,
    type CopilotSessionOptions,
    type CopilotTurnEnd,
} from '../../../src/main/ai/copilotCli'

const sandbox = vi.hoisted(() => ({
    root: '',
    home: '',
    shellPath: null as string | null,
    system: new Set<string>(),
}))

vi.mock('../../../src/main/ai/loginShell', () => ({
    loginShellPath: () => Promise.resolve(sandbox.shellPath),
}))

// findCopilot also looks in system directories; those are faked, as in claudeCli.test.ts.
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

vi.mock('node:os', async (importOriginal) => {
    const actual = await importOriginal<typeof import('node:os')>()
    const homedir = () => sandbox.home || actual.homedir()
    return { ...actual, homedir, default: { ...actual, homedir } }
})

const FIXTURE = fileURLToPath(new URL('./fixtures/fakeClaude.mjs', import.meta.url))

type Action =
    | { out: string }
    | { err: string }
    | { pause: number }
    | { exit: number }
    | { kill: NodeJS.Signals }
type Scenario = { onStart?: Action[]; onMessage?: Action[][] }

type Event =
    | { kind: 'delta'; text: string }
    | { kind: 'assistant'; text: string }
    | { kind: 'turn'; end: CopilotTurnEnd }
    | { kind: 'exit'; error: string | null }

type Rpc = { jsonrpc: string; id?: number; method?: string; params?: Record<string, unknown> }

const line = (message: unknown) => JSON.stringify({ jsonrpc: '2.0', ...(message as object) }) + '\n'
const reply = (id: number, result: Record<string, unknown>) => line({ id, result })
const failure = (id: number, message: string) => line({ id, error: { code: -32603, message } })
const update = (update: Record<string, unknown>) =>
    line({ method: 'session/update', params: { sessionId: 's1', update } })
/** A null id is how the CLI sends its own notices. */
const chunk = (text: string, messageId: string | null = 'm1') =>
    update({
        sessionUpdate: 'agent_message_chunk',
        content: { type: 'text', text },
        ...(messageId === null ? {} : { messageId }),
    })
const ended = (id: number, extra: Record<string, unknown> = {}) =>
    reply(id, { stopReason: 'end_turn', ...extra })

/** The handshake: initialize is request 1, session/new request 2, so turns are 3 on. */
const READY: Action[][] = [
    [{ out: reply(1, { protocolVersion: 1 }) }],
    [{ out: reply(2, { sessionId: 's1' }) }],
]

let tempRoot: string
let sessions: { session: CopilotSession; exited: Promise<unknown> }[] = []

beforeEach(async () => {
    tempRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'two-weeks-copilot-')))
    sandbox.root = tempRoot
    sandbox.system.clear()
    sandbox.shellPath = null
})

afterEach(async () => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    for (const { session, exited } of sessions) {
        session.stop()
        await exited
    }
    sessions = []
    await rm(tempRoot, { recursive: true, force: true })
    sandbox.root = ''
    sandbox.home = ''
})

async function launch(
    scenario: Scenario,
    overrides: Partial<CopilotSessionOptions> = {},
    extra: Partial<CopilotSessionHandlers> = {},
    env: NodeJS.ProcessEnv = process.env,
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

    const session = new CopilotSession(
        {
            command: process.execPath,
            prefixArgs: [FIXTURE],
            env: { ...env, FAKE_CLAUDE_SCENARIO: scenarioFile },
        },
        {
            model: 'auto',
            agent: 'two-weeks',
            home: path.join(tempRoot, 'home'),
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
        until: (kind: Event['kind'], count = 1) =>
            new Promise<void>((resolve) => {
                if (events.filter((e) => e.kind === kind).length >= count) return resolve()
                waiters.push({ kind, count, resolve })
            }),
        seen: async () =>
            JSON.parse(await readFile(recordFile, 'utf8')) as {
                argv: string[]
                cwd: string
                env: Record<string, string | null>
                stdin: Rpc[]
            },
    }
}

/** A ready session and one turn (request 3) answered with `actions`. */
async function oneTurn(actions: Action[], text = 'hello') {
    const run = await launch({ onMessage: [...READY, actions] })
    run.session.send(text)
    await run.until('turn')
    return run
}

describe('CopilotSession process setup', () => {
    it('starts an ACP server on the model and agent, with no tools and none of the user’s extras', async () => {
        const run = await oneTurn([{ out: ended(3) }])
        expect((await run.seen()).argv).toEqual([
            '--acp',
            '--model',
            'auto',
            '--agent',
            'two-weeks',
            '--available-tools=',
            '--no-custom-instructions',
            '--disable-builtin-mcps',
            '--no-ask-user',
        ])
    })

    it('runs in its cwd with its own COPILOT_HOME, and drops COPILOT_ALLOW_ALL', async () => {
        const cwd = path.join(tempRoot, 'work')
        await mkdir(cwd)
        const home = path.join(tempRoot, 'own-home')
        const run = await launch(
            { onMessage: [...READY, [{ out: ended(3) }]] },
            { cwd, home },
            {},
            { ...process.env, COPILOT_ALLOW_ALL: 'true', COPILOT_HOME: '/users/own' },
        )
        run.session.send('hi')
        await run.until('turn')
        const seen = await run.seen()
        expect(seen.cwd).toBe(cwd)
        expect(seen.env.COPILOT_HOME).toBe(home)
        expect(seen.env.COPILOT_ALLOW_ALL).toBeNull()
    })

    it('says it is automation, then opens a session in its cwd with no MCP servers', async () => {
        const run = await oneTurn([{ out: ended(3) }])
        const [init, open] = (await run.seen()).stdin
        expect(init).toMatchObject({
            jsonrpc: '2.0',
            id: 1,
            method: 'initialize',
            params: {
                protocolVersion: 1,
                clientInfo: { name: 'two-weeks' },
                clientCapabilities: { _meta: { 'github.com/copilot': { interactive: false } } },
            },
        })
        expect(open).toEqual({
            jsonrpc: '2.0',
            id: 2,
            method: 'session/new',
            params: { cwd: tempRoot, mcpServers: [] },
        })
    })

    it('reports a command that cannot be started, once', async () => {
        const errors: (string | null)[] = []
        let finished!: () => void
        const exited = new Promise<void>((resolve) => (finished = resolve))
        const session = new CopilotSession(
            { command: path.join(tempRoot, 'no-such-copilot'), prefixArgs: [], env: process.env },
            { model: 'auto', agent: 'a', home: tempRoot, cwd: tempRoot },
            {
                onTextDelta: () => {},
                onAssistantText: () => {},
                onTurnEnd: () => {},
                onExit: (error) => {
                    errors.push(error)
                    finished()
                },
            },
        )
        await exited
        expect(errors).toHaveLength(1)
        expect(errors[0]).toMatch(/^Could not start the Copilot CLI: .*ENOENT/)
        expect(() => session.send('late')).toThrow('session has ended')
    })
})

describe('CopilotSession turns', () => {
    it('holds a turn sent early until the session is open', async () => {
        const run = await launch({ onMessage: [...READY, [{ out: ended(3) }]] })
        run.session.send('early')
        await run.until('turn')
        expect((await run.seen()).stdin.slice(2)).toEqual([
            {
                jsonrpc: '2.0',
                id: 3,
                method: 'session/prompt',
                params: { sessionId: 's1', prompt: [{ type: 'text', text: 'early' }] },
            },
        ])
    })

    it('sends one turn at a time, the next once the one before has ended', async () => {
        const run = await launch({
            onMessage: [...READY, [{ pause: 50 }, { out: ended(3) }], [{ out: ended(4) }]],
        })
        run.session.send('first')
        run.session.send('line one\nline two "quoted" é')
        await run.until('turn', 2)
        const prompts = (await run.seen()).stdin.slice(2)
        expect(prompts.map((p) => [p.id, p.params?.prompt])).toEqual([
            [3, [{ type: 'text', text: 'first' }]],
            [4, [{ type: 'text', text: 'line one\nline two "quoted" é' }]],
        ])
    })

    it('refuses to send once the session has ended', async () => {
        const run = await launch({ onStart: [{ exit: 0 }] })
        await run.exited
        expect(() => run.session.send('too late')).toThrow('session has ended')
    })
})

describe('CopilotSession output', () => {
    it('streams each chunk and gives each message whole when the turn ends', async () => {
        const run = await oneTurn([
            { out: chunk('Hel') + chunk('lo', 'm1') },
            { out: chunk('Second', 'm2') },
            {
                out: ended(3, {
                    usage: { inputTokens: 120, outputTokens: 30, cachedReadTokens: 9 },
                }),
            },
        ])
        expect(run.events).toEqual([
            { kind: 'delta', text: 'Hel' },
            { kind: 'delta', text: 'lo' },
            { kind: 'delta', text: 'Second' },
            { kind: 'assistant', text: 'Hello' },
            { kind: 'assistant', text: 'Second' },
            {
                kind: 'turn',
                end: {
                    isError: false,
                    message: 'HelloSecond',
                    usage: { inputTokens: 120, outputTokens: 30 },
                },
            },
        ])
    })

    it("drops the CLI's own notices, which come with no message id", async () => {
        const run = await oneTurn([
            { out: chunk('Info: Disabled tools: bash, view', null) },
            { out: chunk('Hi') },
            { out: ended(3) },
        ])
        expect(run.events.filter((e) => e.kind !== 'turn')).toEqual([
            { kind: 'delta', text: 'Hi' },
            { kind: 'assistant', text: 'Hi' },
        ])
    })

    it('ends a turn the model never answered as an error with the notice', async () => {
        const run = await oneTurn([
            { out: chunk('Monthly AI credits used up.', null) },
            { out: ended(3) },
        ])
        expect(run.events).toEqual([
            {
                kind: 'turn',
                end: { isError: true, message: 'Monthly AI credits used up.', usage: null },
            },
        ])
    })

    it('ignores other updates, non-text chunks and empty text', async () => {
        const run = await oneTurn([
            { out: update({ sessionUpdate: 'usage_update', used: 3370, size: 922000 }) },
            {
                out: update({
                    sessionUpdate: 'agent_thought_chunk',
                    content: { type: 'text', text: 'hmm' },
                }),
            },
            {
                out: update({
                    sessionUpdate: 'agent_message_chunk',
                    content: { type: 'image' },
                    messageId: 'm1',
                }),
            },
            { out: chunk('') },
            { out: line({ method: 'github.com/copilot/sessionEvent', params: {} }) },
            { out: ended(3) },
        ])
        expect(run.events).toEqual([
            { kind: 'turn', end: { isError: false, message: null, usage: null } },
        ])
    })

    it('reports activity for output it drops, so a long think is not taken for a stall', async () => {
        let active!: () => void
        const activity = new Promise<void>((resolve) => (active = resolve))
        const thought = update({
            sessionUpdate: 'agent_thought_chunk',
            content: { type: 'text', text: 'hm' },
        })
        const run = await launch(
            { onMessage: [...READY, [{ out: thought }]] },
            {},
            { onActivity: active },
        )
        run.session.send('hello')
        await activity
        expect(run.events).toEqual([])
    })

    it('keeps each turn’s messages apart', async () => {
        const run = await launch({
            onMessage: [
                ...READY,
                [{ out: chunk('a') + ended(3) }],
                [{ out: chunk('b') + ended(4) }],
            ],
        })
        run.session.send('1')
        await run.until('turn', 1)
        run.session.send('2')
        await run.until('turn', 2)
        expect(run.events.filter((e) => e.kind === 'assistant')).toEqual([
            { kind: 'assistant', text: 'a' },
            { kind: 'assistant', text: 'b' },
        ])
    })

    it('logs a line that is not JSON and carries on', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        const run = await oneTurn([{ out: 'plain warning\n' + chunk('ok') + ended(3) }])
        expect(warn).toHaveBeenCalledWith("[copilot-cli] a line that isn't JSON:", 'plain warning')
        expect(run.events.at(-1)).toMatchObject({ kind: 'turn', end: { isError: false } })
    })

    describe('turn end', () => {
        it('is an error with the message when the prompt request fails', async () => {
            const run = await oneTurn([{ out: chunk('par') + failure(3, 'Rate limit exceeded') }])
            expect(run.events.at(-1)).toEqual({
                kind: 'turn',
                end: { isError: true, message: 'Rate limit exceeded', usage: null },
            })
        })

        it.each(['refusal', 'max_tokens', 'cancelled'])(
            'is an error when it stops for %s',
            async (reason) => {
                const run = await oneTurn([{ out: reply(3, { stopReason: reason }) }])
                expect(run.events).toEqual([
                    {
                        kind: 'turn',
                        end: { isError: true, message: `Copilot stopped (${reason})`, usage: null },
                    },
                ])
            },
        )

        it.each([
            ['not an object', 'lots'],
            ['missing a count', { inputTokens: 5 }],
            ['a count that is not a number', { inputTokens: '5', outputTokens: 1 }],
        ])('has no usage when it is %s', async (_name, usage) => {
            const run = await oneTurn([{ out: ended(3, { usage }) }])
            expect(run.events).toMatchObject([{ kind: 'turn', end: { usage: null } }])
        })
    })
})

describe('CopilotSession requests from the CLI', () => {
    it('refuses a permission request, and answers anything else as unknown', async () => {
        const run = await launch({
            onMessage: [
                ...READY,
                [
                    {
                        out: line({
                            id: 7,
                            method: 'session/request_permission',
                            params: {
                                sessionId: 's1',
                                toolCall: { toolCallId: 't1' },
                                options: [],
                            },
                        }),
                    },
                ],
                [
                    {
                        out: line({
                            id: 8,
                            method: 'fs/read_text_file',
                            params: { path: '/etc/passwd' },
                        }),
                    },
                ],
                [{ out: ended(3) }],
            ],
        })
        run.session.send('go')
        await run.until('turn')
        // Offered no reject option, so cancelled is all that is left.
        expect((await run.seen()).stdin.slice(3)).toEqual([
            { jsonrpc: '2.0', id: 7, result: { outcome: { outcome: 'cancelled' } } },
            {
                jsonrpc: '2.0',
                id: 8,
                error: { code: -32601, message: 'Method not found: fs/read_text_file' },
            },
        ])
    })

    it('refuses a tool with its one-off reject option, so the turn goes on', async () => {
        const options = [
            { optionId: 'yes', name: 'Allow', kind: 'allow_once' },
            { optionId: 'never', name: 'Never', kind: 'reject_always' },
            { optionId: 'no', name: 'Deny', kind: 'reject_once' },
        ]
        const ask = line({ id: 7, method: 'session/request_permission', params: { options } })
        const run = await launch({
            onMessage: [...READY, [{ out: ask }], [{ out: chunk('ok') + ended(3) }]],
        })
        run.session.send('go')
        await run.until('turn')
        expect((await run.seen()).stdin[3]).toEqual({
            jsonrpc: '2.0',
            id: 7,
            result: { outcome: { outcome: 'selected', optionId: 'no' } },
        })
        expect(run.events.at(-1)).toMatchObject({ kind: 'turn', end: { isError: false } })
    })

    describe('a web session', () => {
        const options = [
            { optionId: 'yes', kind: 'allow_once' },
            { optionId: 'no', kind: 'reject_once' },
        ]
        async function answerTo(kind: string) {
            const params = { options, toolCall: { kind } }
            const ask = line({ id: 7, method: 'session/request_permission', params })
            const run = await launch(
                { onMessage: [...READY, [{ out: ask }], [{ out: ended(3) }]] },
                { webFetch: true },
            )
            run.session.send('go')
            await run.until('turn')
            return (await run.seen()).stdin[3]
        }

        it('allows a fetch once', async () => {
            expect(await answerTo('fetch')).toMatchObject({
                result: { outcome: { outcome: 'selected', optionId: 'yes' } },
            })
        })

        it('still refuses any other tool', async () => {
            expect(await answerTo('execute')).toMatchObject({
                result: { outcome: { outcome: 'selected', optionId: 'no' } },
            })
        })

        it('leaves web_fetch the only tool', async () => {
            const run = await launch(
                { onMessage: [...READY, [{ out: ended(3) }]] },
                { webFetch: true },
            )
            run.session.send('go')
            await run.until('turn')
            const { argv } = await run.seen()
            expect(argv).toContain('--available-tools=web_fetch')
            expect(argv).not.toContain('--available-tools=')
        })
    })

    it('refuses a fetch outside a web session', async () => {
        const params = {
            options: [
                { optionId: 'yes', kind: 'allow_once' },
                { optionId: 'no', kind: 'reject_once' },
            ],
            toolCall: { kind: 'fetch' },
        }
        const ask = line({ id: 7, method: 'session/request_permission', params })
        const run = await launch({ onMessage: [...READY, [{ out: ask }], [{ out: ended(3) }]] })
        run.session.send('go')
        await run.until('turn')
        expect((await run.seen()).stdin[3]).toMatchObject({
            result: { outcome: { outcome: 'selected', optionId: 'no' } },
        })
    })

    it('falls back to the always-reject option', async () => {
        const options = [
            { optionId: 'yes', kind: 'allow_once' },
            { optionId: 'never', kind: 'reject_always' },
        ]
        const ask = line({ id: 7, method: 'session/request_permission', params: { options } })
        const run = await launch({ onMessage: [...READY, [{ out: ask }], [{ out: ended(3) }]] })
        run.session.send('go')
        await run.until('turn')
        expect((await run.seen()).stdin[3]).toMatchObject({
            result: { outcome: { outcome: 'selected', optionId: 'never' } },
        })
    })
})

describe('CopilotSession refused session', () => {
    it('marks an auth-required refusal as a sign-in problem', async () => {
        const authRequired = line({ id: 2, error: { code: -32000, message: 'Session refused' } })
        const run = await launch({ onMessage: [READY[0]!, [{ out: authRequired }]] })
        await run.exited
        expect(run.events).toEqual([
            { kind: 'exit', error: 'Authentication required: Session refused' },
        ])
    })

    it('ends with the CLI’s reason when it will not open a session (signed out)', async () => {
        const run = await launch({
            onMessage: [READY[0]!, [{ out: failure(2, 'Not logged in. Run `copilot login`.') }]],
        })
        run.session.send('hello')
        await run.exited
        expect(run.events).toEqual([{ kind: 'exit', error: 'Not logged in. Run `copilot login`.' }])
        expect((await run.seen()).stdin.map((m) => m.method)).toEqual(['initialize', 'session/new'])
    })

    it('ends with the reason when initialize fails', async () => {
        const run = await launch({ onMessage: [[{ out: failure(1, 'Unsupported protocol') }]] })
        await run.exited
        expect(run.events).toEqual([{ kind: 'exit', error: 'Unsupported protocol' }])
    })

    it('ends with a fallback when the session comes back without an id', async () => {
        const run = await launch({ onMessage: [READY[0]!, [{ out: reply(2, {}) }]] })
        await run.exited
        expect(run.events).toEqual([
            { kind: 'exit', error: 'The Copilot CLI refused the request.' },
        ])
    })
})

describe('CopilotSession exit', () => {
    it('reports an unexpected exit with the code and the stderr text', async () => {
        const run = await launch({ onStart: [{ err: 'boom\n' }, { exit: 3 }] })
        await run.exited
        expect(run.events).toEqual([
            { kind: 'exit', error: 'The Copilot CLI exited unexpectedly (code 3): boom' },
        ])
    })

    it('reports a requested stop as a null error, once, mid-turn', async () => {
        const run = await launch({ onMessage: [...READY, [{ out: chunk('par') }]] })
        run.session.send('go')
        await run.until('delta')
        run.session.stop()
        run.session.stop()
        await run.exited
        expect(run.events.filter((e) => e.kind === 'exit')).toEqual([{ kind: 'exit', error: null }])
        expect(run.events.filter((e) => e.kind === 'turn')).toEqual([])
        expect(() => run.session.send('after stop')).toThrow('session has ended')
    })
})

// findCopilot picks its branch from process.platform when the module loads, so every
// case fixes the platform and re-imports. The search itself is findClaude's (claudeCli.test.ts).
describe('findCopilot', () => {
    const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform')!
    const home = () => path.join(tempRoot, 'home')

    async function findCopilotOn(platform: NodeJS.Platform) {
        Object.defineProperty(process, 'platform', { value: platform })
        vi.resetModules()
        return (await import('../../../src/main/ai/copilotCli')).findCopilot
    }

    async function install(dir: string, name: string, content = '') {
        await mkdir(dir, { recursive: true })
        const bin = path.join(dir, name)
        await writeFile(bin, content)
        return bin
    }

    beforeEach(() => {
        sandbox.home = home()
        vi.stubEnv('PATH', '')
        vi.stubEnv('APPDATA', path.join(tempRoot, 'roaming'))
        vi.stubEnv('LOCALAPPDATA', path.join(tempRoot, 'local'))
    })

    afterEach(() => {
        Object.defineProperty(process, 'platform', realPlatform)
        vi.resetModules()
    })

    describe.each(['linux', 'darwin'] as const)('on %s', (platform) => {
        it('finds copilot on the login shell’s PATH, ahead of the install directories', async () => {
            const onPath = await install(path.join(tempRoot, 'nvm'), 'copilot')
            await install(path.join(home(), '.local', 'bin'), 'copilot')
            sandbox.shellPath = path.join(tempRoot, 'nvm')
            expect(await (await findCopilotOn(platform))()).toMatchObject({
                command: onPath,
                prefixArgs: [],
            })
        })

        it('falls back to the install directories in order', async () => {
            const localBin = await install(path.join(home(), '.local', 'bin'), 'copilot')
            const usrLocal = path.join('/usr/local/bin', 'copilot')
            const homebrew = path.join('/opt/homebrew/bin', 'copilot')
            sandbox.system.add(usrLocal)
            sandbox.system.add(homebrew)
            const findCopilot = await findCopilotOn(platform)

            expect((await findCopilot())?.command).toBe(localBin)
            await rm(localBin)
            expect((await findCopilot())?.command).toBe(usrLocal)
            sandbox.system.delete(usrLocal)
            expect((await findCopilot())?.command).toBe(homebrew)
            sandbox.system.delete(homebrew)
            expect(await findCopilot()).toBeNull()
        })
    })

    describe('on Windows', () => {
        it('finds the WinGet link', async () => {
            const exe = await install(
                path.join(tempRoot, 'local', 'Microsoft', 'WinGet', 'Links'),
                'copilot.exe',
            )
            expect((await (await findCopilotOn('win32'))())?.command).toBe(exe)
        })

        it('unwraps the npm shim to node and its script', async () => {
            const npm = path.join(tempRoot, 'roaming', 'npm')
            const script = await install(
                path.join(npm, 'node_modules', '@github', 'copilot'),
                'npm-loader.js',
            )
            await install(
                npm,
                'copilot.cmd',
                '@ECHO off\r\n"%dp0%\\node_modules\\@github\\copilot\\npm-loader.js" %*\r\n',
            )
            expect(await (await findCopilotOn('win32'))()).toMatchObject({
                command: 'node',
                prefixArgs: [script],
            })
        })
    })
})
