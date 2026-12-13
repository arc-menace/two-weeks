// The Codex CLI wrapper, run against a fake `codex app-server` (fixtures/fakeCodex.mjs).
// Guards the isolation flags it starts with, the handshake, which events reach the caller,
// per-turn token counts, error tagging, a stop, and a login that's missing. The real
// `codex` is never run.
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    CodexSession,
    NOT_SIGNED_IN,
    codexArgs,
    codexQuery,
    codexSignedIn,
    startCodexSignIn,
    type CodexCommand,
    type CodexTurnEnd,
    type CodexUsage,
} from '../../../src/main/ai/codexCli'

const FIXTURE = fileURLToPath(new URL('./fixtures/fakeCodex.mjs', import.meta.url))

type Action =
    | { notify: string; params?: unknown }
    | { raw: string }
    | { request: { id: number; method: string; params?: unknown } }
    | { pause: number }
    | { exit: number }
type Scenario = {
    results?: Record<string, unknown>
    errors?: Record<string, { code: number; message: string }>
    turns?: Action[][]
    after?: Record<string, Action[]>
}
type Seen = {
    argv: string[]
    cwd: string
    stdin: Record<string, unknown>[]
    turnStartsAfter: number[]
}

type Event =
    | { kind: 'delta'; text: string }
    | { kind: 'assistant'; text: string }
    | { kind: 'usage'; usage: CodexUsage }
    | { kind: 'turn'; end: CodexTurnEnd }
    | { kind: 'exit'; error: string | null }

const delta = (text: string): Action => ({
    notify: 'item/agentMessage/delta',
    params: { delta: text },
})
const message = (text: string): Action => ({
    notify: 'item/completed',
    params: { item: { type: 'agentMessage', id: 'msg', text } },
})
const usage = (inputTokens: number, outputTokens: number): Action => ({
    notify: 'thread/tokenUsage/updated',
    params: { tokenUsage: { total: { inputTokens, outputTokens, totalTokens: 0 } } },
})
const completed = (turn: Record<string, unknown> = { status: 'completed' }): Action => ({
    notify: 'turn/completed',
    params: { threadId: 'thr_1', turn },
})

let tempRoot: string
let command: CodexCommand
let sessions: { session: CodexSession; exited: Promise<unknown> }[] = []
let scenarios = 0

beforeEach(async () => {
    tempRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'two-weeks-codex-')))
    command = { command: process.execPath, prefixArgs: [FIXTURE], env: process.env }
})

afterEach(async () => {
    vi.unstubAllEnvs()
    for (const { session, exited } of sessions) {
        session.stop()
        await exited
    }
    sessions = []
    await rm(tempRoot, { recursive: true, force: true })
})

async function useScenario(scenario: Scenario) {
    const recordFile = path.join(tempRoot, `seen-${scenarios}.json`)
    const scenarioFile = path.join(tempRoot, `scenario-${scenarios++}.json`)
    await writeFile(scenarioFile, JSON.stringify({ ...scenario, record: recordFile }))
    // Read through the command's env, which is what the spawn uses.
    command = { ...command, env: { ...process.env, FAKE_CODEX_SCENARIO: scenarioFile } }
    return async () => JSON.parse(await readFile(recordFile, 'utf8')) as Seen
}

async function launch(scenario: Scenario, effort: string | null = 'low') {
    const seen = await useScenario(scenario)
    const events: Event[] = []
    const waiters: { kind: Event['kind']; count: number; resolve: () => void }[] = []
    const add = (event: Event) => {
        events.push(event)
        for (const w of waiters) {
            if (events.filter((e) => e.kind === w.kind).length >= w.count) w.resolve()
        }
    }
    let markExited!: () => void
    const exited = new Promise<void>((resolve) => (markExited = resolve))
    const session = new CodexSession(
        command,
        { model: 'gpt-test', effort, instructionsFile: path.join(tempRoot, 'p.md'), cwd: tempRoot },
        {
            onTextDelta: (text) => add({ kind: 'delta', text }),
            onAssistantText: (text) => add({ kind: 'assistant', text }),
            onTurnUsage: (u) => add({ kind: 'usage', usage: u }),
            onTurnEnd: (end) => add({ kind: 'turn', end }),
            onExit: (error) => {
                add({ kind: 'exit', error })
                markExited()
            },
        },
    )
    sessions.push({ session, exited })
    return {
        session,
        events,
        exited,
        seen,
        until: (kind: Event['kind'], count = 1) =>
            new Promise<void>((resolve) => {
                if (events.filter((e) => e.kind === kind).length >= count) return resolve()
                waiters.push({ kind, count, resolve })
            }),
    }
}

const sent = (seen: Seen, method: string) => seen.stdin.filter((m) => m.method === method)
const turnEnds = (events: Event[]) => events.flatMap((e) => (e.kind === 'turn' ? [e.end] : []))

describe('starting app-server', () => {
    it('turns off every tool and the user setup, with the prompt as the instructions file', () => {
        const args = codexArgs({ instructionsFile: '/tmp/a b/p.md' })
        const config = args.flatMap((arg, i) => (args[i - 1] === '-c' ? [arg] : []))
        expect(config).toEqual(
            expect.arrayContaining([
                'model_instructions_file="/tmp/a b/p.md"',
                'features.shell_tool=false',
                'features.apps=false',
                'features.view_image=false',
                'features.goals=false',
                'web_search="disabled"',
                'skills.bundled.enabled=false',
                'history.persistence="none"',
                'mcp_servers={}',
            ]),
        )
        expect(args.filter((arg) => arg !== '-c' && !config.includes(arg))).toEqual([])
    })

    it('turns live web search on for a web session, and only that', () => {
        const args = codexArgs({ instructionsFile: '/p.md', webSearch: true })
        expect(args).toContain('web_search="live"')
        expect(args).not.toContain('web_search="disabled"')
        expect(args).toContain('features.shell_tool=false')
    })

    it('quotes a Windows path as a TOML string', () => {
        expect(codexArgs({ instructionsFile: 'C:\\Temp\\p.md' })).toContain(
            'model_instructions_file="C:\\\\Temp\\\\p.md"',
        )
    })

    it('names itself, checks the login, then starts a read-only thread with no approvals', async () => {
        const run = await launch({ turns: [[completed()]] })
        run.session.send('hi')
        await run.until('turn')
        const seen = await run.seen()
        expect(seen.argv.slice(0, 1)).toEqual(['app-server'])
        expect(seen.cwd).toBe(tempRoot)
        expect(seen.stdin.map((m) => m.method)).toEqual([
            'initialize',
            'initialized',
            'account/read',
            'thread/start',
            'turn/start',
        ])
        expect(sent(seen, 'initialize')[0]!.params).toMatchObject({
            clientInfo: { name: 'two_weeks' },
        })
        expect(sent(seen, 'thread/start')[0]!.params).toEqual({
            model: 'gpt-test',
            cwd: tempRoot,
            approvalPolicy: 'never',
            sandbox: 'read-only',
        })
    })
})

describe('a turn', () => {
    it('streams text, reports the whole message and ends with its tokens', async () => {
        const run = await launch({
            turns: [[delta('Hel'), delta('lo'), message('Hello'), usage(100, 20), completed()]],
        })
        run.session.send('hi')
        await run.until('turn')
        expect(run.events.filter((e) => e.kind !== 'usage')).toEqual([
            { kind: 'delta', text: 'Hel' },
            { kind: 'delta', text: 'lo' },
            { kind: 'assistant', text: 'Hello' },
            {
                kind: 'turn',
                end: {
                    isError: false,
                    message: null,
                    usage: { inputTokens: 100, outputTokens: 20 },
                },
            },
        ])
        expect(sent(await run.seen(), 'turn/start')[0]!.params).toEqual({
            threadId: 'thr_1',
            input: [{ type: 'text', text: 'hi' }],
            effort: 'low',
        })
    })

    it('leaves effort out for a model without levels', async () => {
        const run = await launch({ turns: [[completed()]] }, null)
        run.session.send('hi')
        await run.until('turn')
        expect(sent(await run.seen(), 'turn/start')[0]!.params).not.toHaveProperty('effort')
    })

    it("counts each turn's own tokens from the thread's running total", async () => {
        const run = await launch({
            turns: [
                [usage(100, 20), completed()],
                [usage(250, 30), usage(400, 50), completed()],
            ],
        })
        run.session.send('one')
        run.session.send('two')
        await run.until('turn', 2)
        expect(turnEnds(run.events).map((end) => end.usage)).toEqual([
            { inputTokens: 100, outputTokens: 20 },
            { inputTokens: 300, outputTokens: 30 },
        ])
        expect(run.events.filter((e) => e.kind === 'usage').at(-1)).toEqual({
            kind: 'usage',
            usage: { inputTokens: 300, outputTokens: 30 },
        })
    })

    it('holds a second message until the first turn has ended', async () => {
        const run = await launch({ turns: [[{ pause: 100 }, completed()], [completed()]] })
        run.session.send('one')
        run.session.send('two')
        await run.until('turn', 2)
        const seen = await run.seen()
        expect(seen.turnStartsAfter).toEqual([0, 1])
        expect(sent(seen, 'turn/start').map((m) => m.params)).toMatchObject([
            { input: [{ text: 'one' }] },
            { input: [{ text: 'two' }] },
        ])
    })

    it('refuses a request from the server, so nothing waits on an approval', async () => {
        const request = { id: 99, method: 'item/commandExecution/requestApproval', params: {} }
        const run = await launch({ turns: [[{ request }, { pause: 50 }, completed()]] })
        run.session.send('run ls')
        await run.until('turn')
        expect((await run.seen()).stdin).toContainEqual({
            id: 99,
            error: { code: -32601, message: 'Not supported' },
        })
    })
})

describe('malformed output', () => {
    it('skips a line that is not JSON and a message that is not text', async () => {
        const run = await launch({
            turns: [
                [
                    { raw: 'not json {' },
                    {
                        notify: 'item/completed',
                        params: { item: { type: 'reasoning', text: 'x' } },
                    },
                    { notify: 'item/agentMessage/delta', params: { delta: 42 } },
                    message('ok'),
                    completed(),
                ],
            ],
        })
        run.session.send('hi')
        await run.until('turn')
        expect(run.events.filter((e) => e.kind === 'assistant' || e.kind === 'delta')).toEqual([
            { kind: 'assistant', text: 'ok' },
        ])
        expect(turnEnds(run.events)[0]!.isError).toBe(false)
    })

    it('ends a turn whose completion has no status as an error', async () => {
        const run = await launch({ turns: [[{ notify: 'turn/completed', params: {} }]] })
        run.session.send('hi')
        await run.until('turn')
        expect(turnEnds(run.events)).toEqual([{ isError: true, message: null, usage: null }])
    })
})

describe('errors', () => {
    it("puts a failed turn's kind in front of its text", async () => {
        const error = {
            message: "You've hit your usage limit.",
            codexErrorInfo: 'usageLimitExceeded',
        }
        const run = await launch({ turns: [[completed({ status: 'failed', error })]] })
        run.session.send('hi')
        await run.until('turn')
        expect(turnEnds(run.events)[0]).toMatchObject({
            isError: true,
            message: "[usageLimitExceeded] You've hit your usage limit.",
        })
    })

    it('reads a kind that carries data by its key', async () => {
        const error = { message: 'down', codexErrorInfo: { httpConnectionFailed: { status: 502 } } }
        const run = await launch({ turns: [[completed({ status: 'failed', error })]] })
        run.session.send('hi')
        await run.until('turn')
        expect(turnEnds(run.events)[0]!.message).toBe('[httpConnectionFailed] down')
    })

    it('ends the turn as overloaded when turn/start is refused with -32001', async () => {
        const run = await launch({
            errors: { 'turn/start': { code: -32001, message: 'Server overloaded' } },
        })
        run.session.send('hi')
        await run.until('turn')
        expect(turnEnds(run.events)).toEqual([
            { isError: true, message: '[serverOverloaded] Server overloaded', usage: null },
        ])
    })

    it('ends the session, starting no thread, when Codex is not signed in', async () => {
        const run = await launch({
            results: { 'account/read': { account: null, requiresOpenaiAuth: true } },
        })
        run.session.send('hi')
        await run.exited
        expect(run.events).toEqual([{ kind: 'exit', error: NOT_SIGNED_IN }])
        expect(sent(await run.seen(), 'thread/start')).toEqual([])
    })

    it('reports a CLI that quits mid-turn as an exit', async () => {
        const run = await launch({ turns: [[{ exit: 3 }]] })
        run.session.send('hi')
        await run.exited
        const last = run.events.at(-1)
        expect(last?.kind).toBe('exit')
        expect(last?.kind === 'exit' && last.error).toMatch(
            /Codex CLI exited unexpectedly \(code 3\)/,
        )
    })
})

describe('stopping', () => {
    it('reports a stop as no error and refuses later messages', async () => {
        const run = await launch({ turns: [[{ pause: 5000 }, completed()]] })
        run.session.send('hi')
        run.session.stop()
        await run.exited
        expect(run.events).toEqual([{ kind: 'exit', error: null }])
        expect(() => run.session.send('late')).toThrow('session has ended')
    })
})

describe('one-shot queries', () => {
    it('asks a fresh app-server and stops it', async () => {
        await useScenario({ results: { 'model/list': { data: [{ id: 'm1' }], nextCursor: null } } })
        const result = await codexQuery(command, (request) => request('model/list', {}))
        expect(result).toEqual({ data: [{ id: 'm1' }], nextCursor: null })
    })

    it('reads the login: none, an API key or ChatGPT', async () => {
        await useScenario({
            results: { 'account/read': { account: null, requiresOpenaiAuth: true } },
        })
        expect(await codexSignedIn(command)).toBe(false)
        await useScenario({ results: { 'account/read': { account: { type: 'apiKey' } } } })
        expect(await codexSignedIn(command)).toBe(true)
        await useScenario({})
        expect(await codexSignedIn(command)).toBe(true)
    })

    it('rejects when the CLI quits before answering', async () => {
        await useScenario({ errors: {} })
        const failing = { ...command, prefixArgs: ['-e', 'process.exit(2)'] }
        await expect(codexSignedIn(failing)).rejects.toThrow(/exited unexpectedly \(code 2\)/)
    })
})

describe('signing in (sc-741)', () => {
    const AUTH_URL = 'https://auth.openai.com/oauth/authorize?state=abc'
    const loginCompleted = (params: Record<string, unknown>): Action => ({
        notify: 'account/login/completed',
        params: { loginId: 'login_1', error: null, ...params },
    })

    it('asks for a ChatGPT login, hands on its page, and finishes when app-server says it did', async () => {
        const seen = await useScenario({
            after: { 'account/login/start': [{ pause: 50 }, loginCompleted({ success: true })] },
        })
        const signIn = startCodexSignIn(command)
        expect(signIn.takesCode).toBe(false)
        expect(signIn.opensPage).toBe(false)
        expect(await signIn.url).toBe(AUTH_URL)
        await expect(signIn.done).resolves.toBeUndefined()
        expect(sent(await seen(), 'account/login/start')[0]!.params).toEqual({ type: 'chatgpt' })
    })

    it("fails with app-server's reason", async () => {
        await useScenario({
            after: {
                'account/login/start': [loginCompleted({ success: false, error: 'Access denied' })],
            },
        })
        await expect(startCodexSignIn(command).done).rejects.toThrow('Access denied')
    })

    it('fails, not as cancelled, when app-server quits before the login ends', async () => {
        await useScenario({ after: { 'account/login/start': [{ exit: 0 }] } })
        await expect(startCodexSignIn(command).done).rejects.toThrow(
            "Couldn't sign in: The Codex CLI exited unexpectedly (code 0).",
        )
    })

    it('words an end with no reason itself', async () => {
        await useScenario({
            after: { 'account/login/start': [loginCompleted({ success: false })] },
        })
        await expect(startCodexSignIn(command).done).rejects.toThrow(
            "Couldn't sign in: Codex stopped before the sign-in finished.",
        )
    })

    it("ignores another login's end", async () => {
        await useScenario({
            after: {
                'account/login/start': [
                    loginCompleted({ loginId: 'other', success: false, error: 'superseded' }),
                    loginCompleted({ success: true }),
                ],
            },
        })
        await expect(startCodexSignIn(command).done).resolves.toBeUndefined()
    })

    it('cancel asks app-server to drop the login, then ends as cancelled', async () => {
        const seen = await useScenario({})
        const signIn = startCodexSignIn(command)
        expect(await signIn.url).toBe(AUTH_URL)
        signIn.cancel()
        await expect(signIn.done).rejects.toThrow('Sign-in cancelled.')
        expect(sent(await seen(), 'account/login/cancel')[0]!.params).toEqual({
            loginId: 'login_1',
        })
    })

    it('a cancel before the page is known ends it at once', async () => {
        await useScenario({})
        const signIn = startCodexSignIn(command)
        signIn.cancel()
        await expect(signIn.done).rejects.toThrow('Sign-in cancelled.')
        expect(await signIn.url).toBeNull()
    })

    it('fails when app-server refuses the login', async () => {
        await useScenario({ errors: { 'account/login/start': { code: -32600, message: 'nope' } } })
        const signIn = startCodexSignIn(command)
        await expect(signIn.done).rejects.toThrow('nope')
        expect(await signIn.url).toBeNull()
    })
})
