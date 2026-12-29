// The Antigravity CLI wrapper, run against the fake stream-json CLI
// (fixtures/fakeClaude.mjs) replaying agy's events. Guards the arguments it
// starts with, the turn format on stdin, which step updates reach the caller,
// error results, exit versus a requested stop, and where findAgy looks. The
// real `agy` is never run.
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    AgySession,
    type AgySessionHandlers,
    type AgySessionOptions,
    type AgyTurnEnd,
} from '../../../src/main/ai/agyCli'

const sandbox = vi.hoisted(() => ({ root: '', home: '', system: new Set<string>() }))

// findAgy also looks in system directories; those are faked, as in claudeCli.test.ts.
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
    | { exitLeaving: { out?: string; err?: string; exit: number; after?: number } }
type Scenario = { onStart?: Action[]; onMessage?: Action[][] }

type Event =
    | { kind: 'delta'; text: string }
    | { kind: 'assistant'; text: string }
    | { kind: 'turn'; end: AgyTurnEnd }
    | { kind: 'exit'; error: string | null }

const line = (event: unknown) => JSON.stringify(event) + '\n'
const step = (index: number, extra: Record<string, unknown> = {}) =>
    line({
        event: 'step_update',
        step_update: { step_index: index, state: 'ACTIVE', step_type: 'agent_response', ...extra },
    })
const delta = (text: string, index = 1) => step(index, { text_delta: text })
const done = (text: string, index = 1) => step(index, { text_delta: text, state: 'DONE' })
const result = (extra: Record<string, unknown> = {}) =>
    line({ event: 'result', result: { status: 'SUCCESS', response: 'done', ...extra } })

let tempRoot: string
let sessions: { session: AgySession; exited: Promise<unknown> }[] = []

beforeEach(async () => {
    tempRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'two-weeks-agy-')))
    sandbox.root = tempRoot
    sandbox.system.clear()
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
    overrides: Partial<AgySessionOptions> = {},
    extra: Partial<AgySessionHandlers> = {},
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

    const session = new AgySession(
        { command: process.execPath, prefixArgs: [FIXTURE] },
        { model: 'gemini-3.8-flash-low', agent: 'two-weeks', cwd: tempRoot, ...overrides },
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
                stdin: unknown[]
            },
    }
}

async function oneTurn(onMessage: Action[], text = 'hello') {
    const run = await launch({ onMessage: [onMessage] })
    run.session.send(text)
    await run.until('turn')
    return run
}

describe('AgySession process setup', () => {
    it('starts agy as a stream-json conversation on the given model and agent', async () => {
        const run = await oneTurn([{ out: result() }])
        expect((await run.seen()).argv).toEqual([
            '--input-format',
            'stream-json',
            '--output-format',
            'stream-json',
            '--model',
            'gemini-3.8-flash-low',
            '--agent',
            'two-weeks',
            '--disable-slash-commands',
            '--print=',
        ])
    })

    it('runs in the directory it was given', async () => {
        const cwd = path.join(tempRoot, 'work')
        await mkdir(cwd)
        const run = await launch({ onMessage: [[{ out: result() }]] }, { cwd })
        run.session.send('hi')
        await run.until('turn')
        expect((await run.seen()).cwd).toBe(cwd)
    })

    it('reports a command that cannot be started, once', async () => {
        const errors: (string | null)[] = []
        let finished!: () => void
        const exited = new Promise<void>((resolve) => (finished = resolve))
        const session = new AgySession(
            { command: path.join(tempRoot, 'no-such-agy'), prefixArgs: [] },
            { model: 'm', agent: 'a', cwd: tempRoot },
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
        expect(errors[0]).toMatch(/^Could not start the Antigravity CLI: .*ENOENT/)
        expect(() => session.send('late')).toThrow('session has ended')
    })
})

describe('AgySession input', () => {
    it('writes each turn to stdin as one user event line', async () => {
        const run = await launch({ onMessage: [[{ out: result() }], [{ out: result() }]] })
        run.session.send('first')
        await run.until('turn', 1)
        run.session.send('line one\nline two "quoted" é')
        await run.until('turn', 2)
        expect((await run.seen()).stdin).toEqual([
            { event: 'user', message: { content: 'first' } },
            { event: 'user', message: { content: 'line one\nline two "quoted" é' } },
        ])
    })

    it('refuses to send once the session has ended', async () => {
        const run = await launch({ onStart: [{ exit: 0 }] })
        await run.exited
        expect(() => run.session.send('too late')).toThrow('session has ended')
    })
})

describe('AgySession output', () => {
    it('streams deltas and gives the whole message once its step is done', async () => {
        const run = await oneTurn([
            { out: delta('Hel') },
            { out: delta('') },
            { out: delta('lo') },
            { out: done('!\n') },
            { out: result() },
        ])
        expect(run.events).toEqual([
            { kind: 'delta', text: 'Hel' },
            { kind: 'delta', text: 'lo' },
            { kind: 'delta', text: '!\n' },
            { kind: 'assistant', text: 'Hello!\n' },
            { kind: 'turn', end: { isError: false, message: 'done', usage: null } },
        ])
    })

    it('keeps the text of interleaved steps apart', async () => {
        const run = await oneTurn([
            { out: delta('a', 1) + delta('x', 3) + done('b', 1) + done('y', 3) },
            { out: result() },
        ])
        expect(run.events.filter((e) => e.kind === 'assistant')).toEqual([
            { kind: 'assistant', text: 'ab' },
            { kind: 'assistant', text: 'xy' },
        ])
    })

    it('gives no message for a step that ends with no text', async () => {
        const run = await oneTurn([{ out: done('') }, { out: result() }])
        expect(run.events.map((e) => e.kind)).toEqual(['turn'])
    })

    it('ignores other step types, steps without an index, and other events', async () => {
        const run = await oneTurn([
            { out: line({ event: 'init', init: { model: 'm' } }) },
            { out: step(0, { step_type: 'user_input', state: 'DONE', text_delta: 'mine' }) },
            { out: step(2, { step_type: 'tool_call', text_delta: 'tool' }) },
            {
                out: line({
                    event: 'step_update',
                    step_update: { step_type: 'agent_response', text_delta: 'no index' },
                }),
            },
            { out: line({ event: 'step_update' }) },
            { out: result() },
        ])
        expect(run.events.map((e) => e.kind)).toEqual(['turn'])
    })

    it('reports activity for output it drops, so a long tool step is not taken for a stall', async () => {
        let active!: () => void
        const activity = new Promise<void>((resolve) => (active = resolve))
        const tool = step(2, { step_type: 'tool_call', text_delta: 'tool' })
        const run = await launch({ onMessage: [[{ out: tool }]] }, {}, { onActivity: active })
        run.session.send('hello')
        await activity
        expect(run.events).toEqual([])
    })

    it('drops a step left unfinished when the turn ends', async () => {
        const run = await launch({
            onMessage: [[{ out: delta('cut') + result() }], [{ out: done('new') + result() }]],
        })
        run.session.send('1')
        await run.until('turn', 1)
        run.session.send('2')
        await run.until('turn', 2)
        expect(run.events.filter((e) => e.kind === 'assistant')).toEqual([
            { kind: 'assistant', text: 'new' },
        ])
    })

    it('skips lines that are not JSON objects, and joins split lines', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {})
        const whole = delta('split me')
        const run = await oneTurn([
            { out: 'warning: plain text\n"a string"\nnull\n' },
            { out: whole.slice(0, 25) },
            { pause: 20 },
            { out: whole.slice(25) + result() },
        ])
        expect(run.events).toEqual([
            { kind: 'delta', text: 'split me' },
            { kind: 'turn', end: { isError: false, message: 'done', usage: null } },
        ])
    })

    it('logs the lines it cannot parse, and only those', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        await oneTurn([
            { out: 'warning: plain text\n{"event":"step_update",\n"a string"\nnull\n' },
            { out: result() },
        ])
        expect(warn.mock.calls).toEqual([
            ["[agy-cli] a line that isn't JSON:", 'warning: plain text'],
            ["[agy-cli] a line that isn't JSON:", '{"event":"step_update",'],
        ])
    })

    it('logs only the start of a long plain line', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        await oneTurn([{ out: `${'x'.repeat(600)}\n` }, { out: result() }])
        expect(warn).toHaveBeenCalledWith("[agy-cli] a line that isn't JSON:", 'x'.repeat(500))
    })

    describe('turn end', () => {
        it('reports a successful result with its response and usage', async () => {
            const run = await oneTurn([
                {
                    out: result({
                        response: 'All done',
                        usage: { input_tokens: 120, output_tokens: 30, thinking_tokens: 9 },
                    }),
                },
            ])
            expect(run.events).toEqual([
                {
                    kind: 'turn',
                    end: {
                        isError: false,
                        message: 'All done',
                        usage: { inputTokens: 120, outputTokens: 30 },
                    },
                },
            ])
        })

        it('reports an error result with its error text', async () => {
            const run = await oneTurn([
                { out: result({ status: 'ERROR', response: '', error: 'invalid model' }) },
            ])
            expect(run.events).toEqual([
                { kind: 'turn', end: { isError: true, message: 'invalid model', usage: null } },
            ])
        })

        it.each([
            ['missing', { status: undefined }],
            ['anything but SUCCESS', { status: 'CANCELLED' }],
        ])('is an error when the status is %s', async (_name, extra) => {
            const run = await oneTurn([{ out: result(extra) }])
            expect(run.events).toMatchObject([{ kind: 'turn', end: { isError: true } }])
        })

        it.each([
            ['empty', { response: '' }],
            ['not text', { response: 42 }],
            ['missing', { response: undefined }],
        ])('has no message when the text is %s', async (_name, extra) => {
            const run = await oneTurn([{ out: result(extra) }])
            expect(run.events).toMatchObject([{ kind: 'turn', end: { message: null } }])
        })

        it.each([
            ['not an object', 'lots'],
            ['missing a count', { input_tokens: 5 }],
            ['a count that is not a number', { input_tokens: '5', output_tokens: 1 }],
        ])('has no usage when it is %s', async (_name, usage) => {
            const run = await oneTurn([{ out: result({ usage }) }])
            expect(run.events).toMatchObject([{ kind: 'turn', end: { usage: null } }])
        })

        it('does not end the session; the next turn is reported separately', async () => {
            const run = await launch({
                onMessage: [[{ out: done('a') + result() }], [{ out: done('b') + result() }]],
            })
            run.session.send('1')
            await run.until('turn', 1)
            run.session.send('2')
            await run.until('turn', 2)
            expect(run.events.map((e) => e.kind)).toEqual([
                'delta',
                'assistant',
                'turn',
                'delta',
                'assistant',
                'turn',
            ])
        })
    })
})

describe('AgySession exit', () => {
    it('reports an unexpected exit with the code and the stderr text', async () => {
        const run = await launch({ onStart: [{ err: 'not signed in\n' }, { exit: 3 }] })
        await run.exited
        expect(run.events).toEqual([
            {
                kind: 'exit',
                error: 'The Antigravity CLI exited unexpectedly (code 3): not signed in',
            },
        ])
    })

    it('reports an unexpected exit with no stderr as just the code', async () => {
        const run = await launch({ onStart: [{ exit: 0 }] })
        await run.exited
        expect(run.events).toEqual([
            { kind: 'exit', error: 'The Antigravity CLI exited unexpectedly (code 0).' },
        ])
    })

    it('delivers an error result before the exit that follows it', async () => {
        const run = await launch({
            onMessage: [
                [
                    { err: 'error: invalid model\n' },
                    { out: result({ status: 'ERROR', error: 'invalid model' }) },
                    { exit: 1 },
                ],
            ],
        })
        run.session.send('go')
        await run.exited
        expect(run.events).toEqual([
            { kind: 'turn', end: { isError: true, message: 'invalid model', usage: null } },
            {
                kind: 'exit',
                error: 'The Antigravity CLI exited unexpectedly (code 1): error: invalid model',
            },
        ])
    })

    it('reads output that arrives after the exit, before reporting the exit', async () => {
        const run = await launch({
            onStart: [{ exitLeaving: { out: done('hi') + result(), err: 'bye\n', exit: 0 } }],
        })
        await run.exited
        expect(run.events).toEqual([
            { kind: 'delta', text: 'hi' },
            { kind: 'assistant', text: 'hi' },
            { kind: 'turn', end: { isError: false, message: 'done', usage: null } },
            { kind: 'exit', error: 'The Antigravity CLI exited unexpectedly (code 0): bye' },
        ])
    })

    it('reads a last line with no trailing newline', async () => {
        const run = await launch({ onStart: [{ out: result().trimEnd() }, { exit: 0 }] })
        await run.exited
        expect(run.events.map((e) => e.kind)).toEqual(['turn', 'exit'])
    })

    // Windows has no signals: a process that kills itself just ends with code 1.
    it.skipIf(process.platform === 'win32')(
        'names the signal when the process was killed',
        async () => {
            const run = await launch({ onStart: [{ kill: 'SIGTERM' }] })
            await run.exited
            expect(run.events).toEqual([
                {
                    kind: 'exit',
                    error: 'The Antigravity CLI exited unexpectedly (signal SIGTERM).',
                },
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

    it('stop after the process already died changes nothing', async () => {
        const run = await launch({ onStart: [{ exit: 4 }] })
        await run.exited
        run.session.stop()
        expect(run.events).toEqual([
            { kind: 'exit', error: 'The Antigravity CLI exited unexpectedly (code 4).' },
        ])
    })
})

describe('findAgy', () => {
    const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform')!
    const home = () => path.join(tempRoot, 'home')

    async function findAgyOn(platform: NodeJS.Platform) {
        Object.defineProperty(process, 'platform', { value: platform })
        vi.resetModules()
        return (await import('../../../src/main/ai/agyCli')).findAgy
    }

    async function install(dir: string, name: string) {
        await mkdir(dir, { recursive: true })
        const bin = path.join(dir, name)
        await writeFile(bin, '')
        return bin
    }

    beforeEach(() => {
        sandbox.home = home()
        vi.stubEnv('PATH', '')
        vi.stubEnv('LOCALAPPDATA', path.join(tempRoot, 'appdata'))
    })

    afterEach(() => {
        Object.defineProperty(process, 'platform', realPlatform)
        vi.resetModules()
    })

    describe.each(['linux', 'darwin'] as const)('on %s', (platform) => {
        it('finds agy on PATH, ahead of the install directories', async () => {
            const onPath = await install(path.join(tempRoot, 'bin'), 'agy')
            await install(path.join(home(), '.local', 'bin'), 'agy')
            vi.stubEnv('PATH', path.join(tempRoot, 'bin'))
            expect((await findAgyOn(platform))()).toEqual({ command: onPath, prefixArgs: [] })
        })

        it('falls back to the install directories in order', async () => {
            const localBin = await install(path.join(home(), '.local', 'bin'), 'agy')
            const usrLocal = path.join('/usr/local/bin', 'agy')
            const homebrew = path.join('/opt/homebrew/bin', 'agy')
            sandbox.system.add(usrLocal)
            sandbox.system.add(homebrew)
            const findAgy = await findAgyOn(platform)

            expect(findAgy()?.command).toBe(localBin)
            await rm(localBin)
            expect(findAgy()?.command).toBe(usrLocal)
            sandbox.system.delete(usrLocal)
            expect(findAgy()?.command).toBe(homebrew)
            sandbox.system.delete(homebrew)
            expect(findAgy()).toBeNull()
        })
    })

    describe('on Windows', () => {
        it('looks for agy.exe, not a bare agy', async () => {
            const dir = path.join(tempRoot, 'bin')
            await install(dir, 'agy')
            vi.stubEnv('PATH', dir)
            expect((await findAgyOn('win32'))()).toBeNull()

            const exe = await install(dir, 'agy.exe')
            expect((await findAgyOn('win32'))()).toEqual({ command: exe, prefixArgs: [] })
        })

        it('falls back to the installer folder under LOCALAPPDATA', async () => {
            const exe = await install(path.join(tempRoot, 'appdata', 'agy', 'bin'), 'agy.exe')
            expect((await findAgyOn('win32'))()?.command).toBe(exe)
        })

        it('uses AppData/Local under home when LOCALAPPDATA is unset', async () => {
            vi.stubEnv('LOCALAPPDATA', undefined)
            const exe = await install(
                path.join(home(), 'AppData', 'Local', 'agy', 'bin'),
                'agy.exe',
            )
            expect((await findAgyOn('win32'))()?.command).toBe(exe)
        })
    })
})
