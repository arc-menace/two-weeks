// Argument parsing, help, usage errors and dispatch, against a fake
// connection: what an agent relies on is the exit code, which stream a line
// lands on, the --json envelope, and that bad usage never starts the app.
import { execFile } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { CliError, type AppStart, type Connection } from '../../../src/cli/connection'
import { DATA_COMMANDS, GLOBAL_OPTIONS, runCli, type CliDeps } from '../../../src/cli/run'
import type { Command } from '../../../src/cli/spec'
import type { AppStatus } from '../../../src/rpc/protocol'
import type { LastExit } from '../../../src/rpc/paths'

function fakeConnection(status?: Partial<AppStatus>) {
    return {
        call: vi.fn(),
        callUnchecked: vi.fn((): Promise<unknown> => Promise.resolve({ echoed: true })),
        status: vi.fn((): Promise<AppStatus> =>
            Promise.resolve({
                pid: 4242,
                packaged: false,
                headless: true,
                launchedByCli: true,
                startedAt: new Date(),
                idleMinutes: 15,
                dbFile: '/data/two-weeks.db',
                ...status,
            }),
        ),
        showWindow: vi.fn(() => Promise.resolve(null)),
        quit: vi.fn(() => Promise.resolve(null)),
        close: vi.fn(),
        easterEgg: vi.fn(() => Promise.resolve('/app/easter-egg.png')),
    }
}

type Fake = ReturnType<typeof fakeConnection>

type Setup = {
    commands?: Command[]
    /** null: nothing is running, so connect(…, false) resolves null. */
    connection?: Fake | null
    started?: AppStart | null
    lastExit?: LastExit | null
    flavor?: CliDeps['flavor']
}

/** Runs argv and keeps what each stream got. */
async function cli(argv: string[], setup: Setup = {}) {
    const connection = setup.connection === undefined ? fakeConnection() : setup.connection
    const out: string[] = []
    const err: string[] = []
    const connect = vi.fn((_flavor: string, start: boolean) => {
        if (!connection) {
            if (start)
                return Promise.reject(
                    new CliError('Nothing is serving the socket', 3, 'unreachable'),
                )
            return Promise.resolve(null)
        }
        const started = start ? (setup.started ?? null) : null
        return Promise.resolve({ connection: connection as unknown as Connection, started })
    })
    const deps: CliDeps = {
        flavor: setup.flavor ?? 'dev',
        version: '9.9.9',
        connect: connect as CliDeps['connect'],
        peekLastExit: vi.fn(() => setup.lastExit ?? null),
        out: (text) => out.push(text),
        err: (text) => err.push(text),
        commands: setup.commands,
    }
    const code = await runCli(argv, deps)
    return {
        code,
        stdout: out.join('\n'),
        stderr: err.join('\n'),
        connect,
        connection,
        json: () => JSON.parse(out.join('\n')) as Record<string, unknown>,
    }
}

const ok = (text: string, data: unknown = text) => Promise.resolve({ data, text })

/** A small table, so dispatch is checked without any real command's reads. */
function specs() {
    const runs = {
        list: vi.fn((_app: Connection, _args: string[], _values: unknown) => ok('listed')),
        show: vi.fn((_app: Connection, args: string[]) => ok(`shown ${args[0]}`, { id: args[0] })),
        tag: vi.fn((_app: Connection, args: string[]) => ok(`tagged ${args.join(',')}`)),
        prefix: vi.fn(() => ok('prefix')),
        nested: vi.fn((_app: Connection, args: string[]) => ok(`nested ${args.join(',')}`)),
    }
    const commands: Command[] = [
        {
            usage: 'things list',
            summary: 'Every thing',
            options: { tag: { type: 'string', multiple: true }, all: { type: 'boolean' } },
            help: '--tag <name> (repeatable)\n--all',
            run: runs.list,
        },
        { usage: 'things show <id> [section]', summary: 'One thing', run: runs.show },
        { usage: 'things tag <id...>', summary: 'Tag things', run: runs.tag },
        { usage: 'x', summary: 'Prefix', run: runs.prefix },
        { usage: 'x y <id>', summary: 'Longer prefix', run: runs.nested },
        {
            usage: 'others a-very-long-command-name <id>',
            summary: 'Wraps its summary',
            run: runs.prefix,
        },
    ]
    return { runs, commands }
}

describe('help', () => {
    it('prints every command when nothing is typed, without connecting', async () => {
        const r = await cli([])
        expect(r.code).toBe(0)
        expect(r.stdout).toMatch(/^Usage: two-weeks <command> \[--json\] \[--ui\]\n\n/)
        for (const usage of ['status', 'call <channel> [json]', 'apps list', 'searches add <name>'])
            expect(r.stdout).toContain(`  ${usage}`)
        expect(r.stdout).toMatch(/\n\nIds take any unique prefix of 4 or more characters\./)
        expect(r.connect).not.toHaveBeenCalled()
    })

    it('pads the summary into a column and indents help lines under it', async () => {
        const { commands } = specs()
        const r = await cli(['things', 'list', '--help'], { commands })
        expect(r.stdout).toContain(
            `  ${'things list'.padEnd(30)}Every thing\n      --tag <name> (repeatable)\n      --all`,
        )
    })

    it('puts the summary on its own line under a usage 30 characters or longer', async () => {
        const { commands } = specs()
        const r = await cli(['others', '--help'], { commands })
        expect(r.stdout).toContain(
            `  others a-very-long-command-name <id>\n  ${' '.repeat(30)}Wraps its summary`,
        )
    })

    it('lists only the group asked for', async () => {
        const r = await cli(['searches', '--help'])
        expect(r.code).toBe(0)
        expect(r.stdout).toContain('searches add <name>')
        expect(r.stdout).toContain('searches delete <name|id>')
        expect(r.stdout).not.toContain('apps list')
        expect(r.stdout).not.toContain('statuses list')
    })

    it('lists steps add with the other step commands, not apps step', async () => {
        const r = await cli(['steps', '--help'])
        expect(r.stdout).toContain('steps add <id> <status>')
        expect(r.stdout).not.toContain('apps step <id> <status>')
    })

    it('shows only the command when one is picked, -h too', async () => {
        const { commands } = specs()
        const r = await cli(['things', 'show', '-h'], { commands })
        expect(r.stdout).toContain('things show <id> [section]')
        expect(r.stdout).not.toContain('things list')
    })

    it('lists everything for --help on a group that does not exist', async () => {
        const { commands } = specs()
        const r = await cli(['nope', '--help'], { commands })
        expect(r.code).toBe(0)
        expect(r.stdout).toContain('things list')
        expect(r.stdout).toContain('status')
    })

    it('wraps help in the envelope with --json', async () => {
        const { commands } = specs()
        const r = await cli(['things', 'show', '--help', '--json'], { commands })
        const body = r.json()
        expect(body.ok).toBe(true)
        expect(body.data).toContain('things show <id> [section]')
        expect(body.appStarted).toBeNull()
    })
})

describe('--version', () => {
    it("prints the CLI's version without connecting, after a command too", async () => {
        for (const argv of [
            ['--version'],
            ['apps', 'list', '--version'],
            ['mcp', '--version'],
            ['native-host', '--version'],
        ]) {
            const r = await cli(argv)
            expect(r.code).toBe(0)
            expect(r.stdout).toBe('two-weeks 9.9.9')
            expect(r.connect).not.toHaveBeenCalled()
        }
        expect((await cli(['--version', '--json'])).json().data).toEqual({ version: '9.9.9' })
    })

    it('is in the full help only', async () => {
        const { commands } = specs()
        expect((await cli([], { commands })).stdout).toContain('two-weeks --version')
        expect((await cli(['x', '--help'], { commands })).stdout).not.toContain('--version')
    })
})

describe("the app's version in status", () => {
    it('has its own line, left out for an app too old to say', async () => {
        const known = await cli(['status'], { connection: fakeConnection({ version: '1.2.3' }) })
        expect(known.stdout).toMatch(/\.\nVersion: 1\.2\.3\nDatabase: /)
        expect((await cli(['status'])).stdout).toMatch(/\.\nDatabase: /)
    })
})

describe('flags every command takes', () => {
    it("aren't hidden by a command's own flag, so --json always answers as JSON (sc-803)", () => {
        const hiding = DATA_COMMANDS.filter((c) =>
            Object.keys(c.options ?? {}).some((name) => name in GLOBAL_OPTIONS),
        )
        expect(hiding.map((c) => c.usage)).toEqual([])
    })
})

describe('usage errors', () => {
    it("point to a group's help when only its first word is known", async () => {
        const { commands } = specs()
        const r = await cli(['things', 'bogus'], { commands })
        expect(r.code).toBe(2)
        expect(r.stderr).toBe(
            'Unknown command: things bogus\nRun `two-weeks things --help` for the things commands.',
        )
    })

    it('stay short for an unknown flag with no command', async () => {
        const r = await cli(['--bogus'])
        expect(r.code).toBe(2)
        expect(r.stderr).toMatch(/Run `two-weeks --help` for every command\.$/)
        expect(r.stderr).not.toContain('Usage:')
    })

    it('refuse an unknown command with exit 2 before connecting', async () => {
        const r = await cli(['bogus', 'thing'])
        expect(r.code).toBe(2)
        expect(r.stderr).toBe(
            'Unknown command: bogus thing\nRun `two-weeks --help` for every command.',
        )
        expect(r.stdout).toBe('')
        expect(r.connect).not.toHaveBeenCalled()
    })

    it("name the missing positional and show only that command's usage", async () => {
        const r = await cli(['searches', 'use'])
        expect(r.code).toBe(2)
        expect(r.stderr).toMatch(/^Missing name\|id\n\nUsage:/)
        expect(r.stderr).toContain('searches use <name|id>')
        expect(r.stderr).not.toContain('searches list')
        expect(r.connect).not.toHaveBeenCalled()
    })

    it('refuse an extra positional', async () => {
        const r = await cli(['searches', 'list', 'extra'])
        expect(r.code).toBe(2)
        expect(r.stderr).toMatch(/^Unexpected argument: extra/)
        expect(r.connect).not.toHaveBeenCalled()
    })

    it('refuse an extra positional on status, open and quit too (sc-803)', async () => {
        for (const name of ['status', 'open', 'quit']) {
            const r = await cli([name, 'extra'])
            expect(r.code).toBe(2)
            expect(r.stderr).toMatch(/^Unexpected argument: extra/)
            expect(r.connect).not.toHaveBeenCalled()
        }
    })

    it("take a flag's text that starts with a dash, but not another flag as its value (sc-803)", async () => {
        const { commands, runs } = specs()
        const r = await cli(['things', 'list', '--tag', '- built it', '--all'], { commands })
        expect(r.code).toBe(0)
        expect(runs.list.mock.calls[0]![2]).toMatchObject({ tag: ['- built it'], all: true })
        for (const flag of ['--all', '--tag=two words', '-t=two words'])
            expect((await cli(['things', 'list', '--tag', flag], { commands })).code).toBe(2)
    })

    it("refuse a flag the command doesn't take, with that command's usage", async () => {
        const { commands } = specs()
        const r = await cli(['things', 'show', 'abcd', '--bogus'], { commands })
        expect(r.code).toBe(2)
        expect(r.stderr).toContain("Unknown option '--bogus'")
        expect(r.stderr).toContain('things show <id> [section]')
        expect(r.stderr).not.toContain('things list')
        expect(r.connect).not.toHaveBeenCalled()
    })

    it('refuse a string flag given no value', async () => {
        const r = await cli(['searches', 'add', 'Spring', '--start'])
        expect(r.code).toBe(2)
        expect(r.stderr).toContain('--start')
    })

    it('come back as a usage envelope on stdout with --json', async () => {
        const bad = await cli(['searches', 'list', '--bogus', '--json'])
        expect(bad.code).toBe(2)
        expect(bad.stderr).toBe('')
        const badBody = bad.json() as { error: { message: string } }
        expect(Object.keys(badBody)).toEqual(['ok', 'error', 'appStarted'])
        expect(badBody).toMatchObject({ ok: false, error: { kind: 'usage' }, appStarted: null })
        expect(badBody.error.message).toContain('--bogus')

        const unknown = await cli(['bogus', '--json'])
        expect(unknown.code).toBe(2)
        const unknownBody = unknown.json() as { error: { message: string } }
        expect(unknownBody).toMatchObject({ ok: false, error: { kind: 'usage' }, appStarted: null })
        expect(unknownBody.error.message).toMatch(/^Unknown command: bogus/)
    })
})

describe('dispatch', () => {
    it('runs the command whose words are the longest prefix typed', async () => {
        const { commands, runs } = specs()
        const r = await cli(['x', 'y', 'abcd'], { commands })
        expect(r.stdout).toBe('nested abcd')
        expect(runs.prefix).not.toHaveBeenCalled()
        expect((await cli(['x'], { commands })).stdout).toBe('prefix')
    })

    it('passes the positionals after the command words, flags anywhere', async () => {
        const { commands, runs } = specs()
        await cli(['things', '--json', 'show', 'abcd', 'notes'], { commands })
        expect(runs.show.mock.calls[0]![1]).toEqual(['abcd', 'notes'])

        const r = await cli(['things', 'tag', 'a1', 'b2', 'c3'], { commands })
        expect(r.stdout).toBe('tagged a1,b2,c3')
    })

    it("parses the picked command's own flags", async () => {
        const { commands, runs } = specs()
        await cli(['things', 'list', '--tag', 'a', '--tag', 'b', '--all'], { commands })
        expect(runs.list.mock.calls[0]![2]).toMatchObject({ tag: ['a', 'b'], all: true })
    })

    it('connects starting the app, then closes the connection', async () => {
        const { commands } = specs()
        const r = await cli(['things', 'list'], { commands })
        expect(r.code).toBe(0)
        expect(r.connect).toHaveBeenCalledWith('dev', true)
        expect(r.connection!.close).toHaveBeenCalledTimes(1)
        expect(r.connection!.showWindow).not.toHaveBeenCalled()
    })

    it('prints the text on stdout, or the data in an envelope with --json', async () => {
        const { commands } = specs()
        expect((await cli(['things', 'show', 'abcd'], { commands })).stdout).toBe('shown abcd')
        const r = await cli(['things', 'show', 'abcd', '--json'], { commands })
        expect(r.stdout).toBe(
            JSON.stringify({ ok: true, data: { id: 'abcd' }, appStarted: null }, null, 2),
        )
    })

    it('opens the window after the command with --ui', async () => {
        const { commands, runs } = specs()
        const r = await cli(['things', 'list', '--ui'], { commands })
        expect(r.connection!.showWindow).toHaveBeenCalledTimes(1)
        expect(runs.list.mock.invocationCallOrder[0]!).toBeLessThan(
            r.connection!.showWindow.mock.invocationCallOrder[0]!,
        )
    })

    it("exits with a failed command's code and message, closing the connection", async () => {
        const { commands, runs } = specs()
        runs.show.mockRejectedValueOnce(new CliError('No thing with id abcd'))
        const r = await cli(['things', 'show', 'abcd'], { commands })
        expect(r.code).toBe(1)
        expect(r.stderr).toBe('No thing with id abcd')
        expect(r.stdout).toBe('')
        expect(r.connection!.close).toHaveBeenCalledTimes(1)
    })

    it("keeps a CliError's exit code and kind in the --json envelope", async () => {
        const { commands, runs } = specs()
        runs.show.mockRejectedValueOnce(new CliError('Bad --when', 2, 'usage'))
        const r = await cli(['things', 'show', 'abcd', '--json'], { commands })
        expect(r.code).toBe(2)
        expect(r.json()).toEqual({
            ok: false,
            error: { kind: 'usage', message: 'Bad --when' },
            appStarted: null,
        })
    })

    it("puts a rate limit's host and wait in the --json envelope (sc-463)", async () => {
        const { commands, runs } = specs()
        const details = { host: 'linkedin.com', retryAfterMs: 20_000 }
        const message = 'linkedin.com is limiting requests. Try again in 20 seconds.'
        runs.show.mockRejectedValueOnce(new CliError(message, 1, 'rateLimited', details))
        const r = await cli(['things', 'show', 'abcd', '--json'], { commands })
        expect(r.code).toBe(1)
        expect(r.json().error).toEqual({ kind: 'rateLimited', message, ...details })

        runs.show.mockRejectedValueOnce(new CliError(message, 1, 'rateLimited', details))
        expect((await cli(['things', 'show', 'abcd'], { commands })).stderr).toBe(message)
    })

    it('reports anything else as an internal failure, exit 1', async () => {
        const { commands, runs } = specs()
        runs.show.mockRejectedValueOnce(new TypeError('boom'))
        const r = await cli(['things', 'show', 'abcd', '--json'], { commands })
        expect(r.code).toBe(1)
        expect(r.json().error).toEqual({ kind: 'internal', message: 'boom' })

        runs.show.mockRejectedValueOnce('a string')
        expect((await cli(['things', 'show', 'abcd'], { commands })).stderr).toBe('a string')
    })

    it('exits 3 when the app cannot be reached', async () => {
        const { commands, runs } = specs()
        const r = await cli(['things', 'list'], { commands, connection: null })
        expect(r.code).toBe(3)
        expect(r.stderr).toBe('Nothing is serving the socket')
        expect(runs.list).not.toHaveBeenCalled()
    })
})

describe('starting the app', () => {
    const at = '2026-10-22T14:02:00.000Z'
    const local = new Date(at).toLocaleString()

    it('says why on stderr, keeping stdout for the command', async () => {
        const { commands } = specs()
        const idle = await cli(['things', 'list'], {
            commands,
            started: { reason: 'idle', stoppedAt: at, idleMinutes: 15 },
        })
        expect(idle.stdout).toBe('listed')
        expect(idle.stderr).toBe(
            `two weeks had quit after 15 idle minutes (at ${local}); started it again headless.`,
        )

        const quit = await cli(['things', 'list'], {
            commands,
            started: { reason: 'quit', stoppedAt: at, idleMinutes: null },
        })
        expect(quit.stderr).toBe(`two weeks was closed at ${local}; started it headless.`)

        const never = await cli(['things', 'list'], {
            commands,
            started: { reason: 'notRunning', stoppedAt: null, idleMinutes: null },
        })
        expect(never.stderr).toBe('two weeks was not running; started it headless.')
    })

    it('carries it in the --json envelope instead, even when the command fails', async () => {
        const { commands, runs } = specs()
        const started: AppStart = { reason: 'idle', stoppedAt: at, idleMinutes: 15 }
        const r = await cli(['things', 'list', '--json'], { commands, started })
        expect(r.stderr).toBe('')
        expect(r.json().appStarted).toEqual(started)

        runs.list.mockRejectedValueOnce(new CliError('failed'))
        const failed = await cli(['things', 'list', '--json'], { commands, started })
        expect(failed.json()).toMatchObject({ ok: false, appStarted: started })
    })
})

describe('built-ins', () => {
    it('status says not running, without starting the app', async () => {
        const r = await cli(['status'], { connection: null })
        expect(r.code).toBe(0)
        expect(r.stdout).toBe('Not running.')
        expect(r.connect).toHaveBeenCalledWith('dev', false)
    })

    it('status says when and how the app last stopped', async () => {
        const at = '2026-10-22T14:02:00.000Z'
        const local = new Date(at).toLocaleString()
        const idle = await cli(['status'], {
            connection: null,
            lastExit: { reason: 'idle', at, idleMinutes: 15 },
        })
        expect(idle.stdout).toBe(`Not running. Last quit idle at ${local}.`)

        const lastExit: LastExit = { reason: 'quit', at, idleMinutes: 15 }
        const quit = await cli(['status', '--json'], { connection: null, lastExit })
        expect(quit.json().data).toEqual({ running: false, lastExit })
        expect((await cli(['status'], { connection: null, lastExit })).stdout).toBe(
            `Not running. Last closed at ${local}.`,
        )
    })

    it('status describes a running app and closes the connection', async () => {
        const headless = await cli(['status'])
        expect(headless.stdout).toBe(
            'Running headless (pid 4242), started by the CLI, quits after 15 idle minutes without a window.\nDatabase: /data/two-weeks.db',
        )
        expect(headless.connection!.close).toHaveBeenCalledTimes(1)

        const windowed = await cli(['status', '--json'], {
            connection: fakeConnection({ headless: false, launchedByCli: false, pid: 7 }),
        })
        expect(windowed.json().data).toMatchObject({ running: true, pid: 7, headless: false })
        const text = await cli(['status'], {
            connection: fakeConnection({ headless: false, launchedByCli: false, pid: 7 }),
        })
        expect(text.stdout).toBe(
            'Running with a window (pid 7), started normally.\nDatabase: /data/two-weeks.db',
        )
    })

    it('quit asks a running app to quit, and does nothing when none is', async () => {
        const running = await cli(['quit'])
        expect(running.stdout).toBe('Quit.')
        expect(running.connection!.quit).toHaveBeenCalledTimes(1)
        expect(running.connection!.close).toHaveBeenCalledTimes(1)
        expect(running.connect).toHaveBeenCalledWith('dev', false)

        const stopped = await cli(['quit', '--json'], { connection: null })
        expect(stopped.json()).toEqual({ ok: true, data: { running: false }, appStarted: null })
    })

    it('open starts the app if needed and shows the window', async () => {
        const r = await cli(['open'])
        expect(r.stdout).toBe('Opened.')
        expect(r.connect).toHaveBeenCalledWith('dev', true)
        expect(r.connection!.showWindow).toHaveBeenCalledTimes(1)
        expect(r.connection!.close).toHaveBeenCalledTimes(1)
    })

    it('call sends the channel and JSON arguments as typed and prints the result', async () => {
        const r = await cli(['call', 'company:get', '["abcd"]'])
        expect(r.connection!.callUnchecked).toHaveBeenCalledWith('company:get', ['abcd'])
        expect(r.stdout).toBe(JSON.stringify({ echoed: true }, null, 2))

        const none = await cli(['call', 'company:getAll'])
        expect(none.connection!.callUnchecked).toHaveBeenCalledWith('company:getAll', [])
    })

    it('call prints null for a channel that returns nothing', async () => {
        const connection = fakeConnection()
        connection.callUnchecked.mockResolvedValueOnce(undefined)
        expect((await cli(['call', 'user:get'], { connection })).stdout).toBe('null')
    })

    it('call refuses a missing channel or arguments that are not a JSON array, before connecting', async () => {
        const missing = await cli(['call'])
        expect(missing.code).toBe(2)
        expect(missing.stderr).toMatch(/^Missing channel\n\nUsage:/)

        for (const args of ['{broken', '{"a":1}']) {
            const r = await cli(['call', 'company:get', args])
            expect(r.code).toBe(2)
            expect(r.stderr).toMatch(/^Arguments must be a JSON array/)
            expect(r.connect).not.toHaveBeenCalled()
        }
    })
})

// The real entry in a child process, pointed at a userData nothing serves, so
// it can't start an app: checks index.ts hands runCli's code to the process.
describe('the entry point', () => {
    const root = fileURLToPath(new URL('../../../', import.meta.url))
    const tsx = createRequire(import.meta.url).resolve('tsx/cli')

    it('exits with the usage code and message', async () => {
        const empty = await mkdtemp(path.join(tmpdir(), 'two-weeks-cli-'))
        try {
            const out = await new Promise<{ code: number; stderr: string }>((resolve) => {
                execFile(
                    process.execPath,
                    [tsx, 'src/cli/index.ts', 'bogus'],
                    { cwd: root, env: { ...process.env, TWOWEEKS_USER_DATA: empty } },
                    (err, _stdout, stderr) =>
                        resolve({ code: err ? Number(err.code ?? 1) : 0, stderr }),
                )
            })
            expect(out.code).toBe(2)
            expect(out.stderr).toContain('Unknown command: bogus')
        } finally {
            await rm(empty, { recursive: true, force: true })
        }
    }, 30_000)
})

describe('what comes beside the answer', () => {
    const NOTE = 'Use the installed two-weeks.'
    const commands: Command[] = [
        { usage: 'list', summary: 'List', run: () => ok('listed', ['a']) },
        {
            usage: 'fail',
            summary: 'Fail',
            run: () => Promise.reject(new CliError('no such thing')),
        },
    ]

    it('names the shipped CLI on stderr or as notice, from source against an install', async () => {
        const connection = fakeConnection({ officialCli: NOTE })
        const setup = { commands, connection, flavor: 'packaged' } as const
        const plain = await cli(['list'], setup)
        expect([plain.stdout, plain.stderr]).toEqual(['listed', NOTE])
        const json = await cli(['list', '--json'], setup)
        expect(json.stderr).toBe('')
        expect(json.json()).toEqual({ ok: true, data: ['a'], appStarted: null, notice: NOTE })
        const failed = await cli(['fail'], setup)
        expect([failed.code, failed.stdout, failed.stderr]).toEqual([
            1,
            '',
            `no such thing\n${NOTE}`,
        ])
    })

    it('says nothing against the dev app, or an install too old to know', async () => {
        const dev = await cli(['list'], {
            commands,
            connection: fakeConnection({ officialCli: NOTE }),
        })
        expect(dev.stderr).toBe('')
        const old = await cli(['list'], { commands, flavor: 'packaged' })
        expect(old.stderr).toBe('')
        const unreadable = fakeConnection()
        unreadable.status.mockRejectedValue(new Error('gone'))
        const result = await cli(['list'], {
            commands,
            connection: unreadable,
            flavor: 'packaged',
        })
        expect([result.code, result.stdout, result.stderr]).toEqual([0, 'listed', ''])
    })
})

describe('easter-egg', () => {
    it('is listed in the help, and prints the dogs with the picture path', async () => {
        const help = await cli(['--help'])
        expect(help.stdout).toContain('easter-egg')
        const plain = await cli(['easter-egg'])
        expect(plain.stdout).toBe(
            'You found the two weeks dogs, Butters and Mollie.\n/app/easter-egg.png',
        )
        const { data } = (await cli(['easter-egg', '--json'])).json()
        expect(data).toEqual({
            note: 'You found the two weeks dogs, Butters and Mollie.',
            image: '/app/easter-egg.png',
        })
    })
})
