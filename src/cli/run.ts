// Dispatch only: commands are specs in commands/<group>.ts (or <group>/), so help and usage checks need no connection.
// Takes argv, the connection and the output streams as arguments so tests can drive it; index.ts wires them.
import { parseArgs } from 'node:util'
import type { AppFlavor, LastExit } from '../rpc/paths'
import { commands as apps } from './commands/apps'
import { commands as companies } from './commands/companies'
import { commands as contacts } from './commands/contacts'
import { commands as docs } from './commands/docs'
import { easterEgg } from './commands/easterEgg'
import { commands as journal } from './commands/journal'
import { commands as pay } from './commands/pay'
import { commands as prompts } from './commands/prompts'
import { commands as restore } from './commands/restore'
import { commands as searches } from './commands/searches'
import { commands as settings } from './commands/settings'
import { commands as steps } from './commands/steps'
import { commands as trash } from './commands/trash'
import {
    CliError,
    errorBody,
    failureOf,
    type AppStart,
    type Connected,
    type Connection,
} from './connection'
import { startedByBrowser } from './nativeHost'
import { sourceNotice } from './sourceNotice'
import { checkArity, pathOf, type Command, type Options, type Output, type Values } from './spec'

/** Fixed commands that don't go through a data connection the usual way. */
const BUILT_INS: Command[] = [
    { usage: 'status', summary: 'Whether two weeks is running, and how', run: notDispatched },
    { usage: 'open', summary: 'Open the window (starts the app if needed)', run: notDispatched },
    { usage: 'quit', summary: 'Quit the app', run: notDispatched },
    {
        usage: 'call <channel> [json]',
        summary: 'Any data channel, arguments as a JSON array',
        run: notDispatched,
    },
    {
        usage: 'mcp',
        summary: 'Serve the data commands as MCP tools over stdio, for an agent',
        run: notDispatched,
    },
    {
        usage: 'native-host',
        summary: 'Serve the browser extension, still in development; the browser runs this',
        run: notDispatched,
    },
]

function notDispatched(): never {
    throw new Error('built-in commands are run by run.ts')
}

/** Every command that reads or changes data; the MCP server offers one tool per entry. */
export const DATA_COMMANDS: Command[] = [
    ...apps,
    ...steps,
    ...pay,
    ...searches,
    ...companies,
    ...contacts,
    ...journal,
    ...docs,
    ...settings,
    ...prompts,
    ...restore,
    ...trash,
    ...easterEgg,
]

const COMMANDS: Command[] = [...BUILT_INS, ...DATA_COMMANDS]

/** Taken by every command, so a command's own flag of the same name would hide one. */
export const GLOBAL_OPTIONS = {
    json: { type: 'boolean' },
    ui: { type: 'boolean' },
    version: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
} as const

export type CliDeps = {
    flavor: AppFlavor
    /** The CLI's own version, for `--version`. */
    version: string
    connect: {
        (flavor: AppFlavor, start: true): Promise<Connected>
        (flavor: AppFlavor, start: false): Promise<Connected | null>
    }
    peekLastExit: (flavor: AppFlavor) => LastExit | null
    /** One call per printed block, stdout and stderr. */
    out: (text: string) => void
    err: (text: string) => void
    /** The data commands; the built-ins are always first. */
    commands?: Command[]
    /** Runs `two-weeks mcp` until its input ends. */
    serveMcp?: () => Promise<void>
    /** Runs `two-weeks native-host` until its input ends. */
    serveNativeHost?: () => Promise<void>
}

/** `--notes "- built"` as `--notes=- built`, since parseArgs takes a value starting with a dash for
 *  a flag. Only text with a space in it that isn't itself a flag (`--title=New title`), so a
 *  forgotten value is still caught. */
function joinDashedText(argv: string[], options: Options = {}): string[] {
    const args: string[] = []
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i]!
        if (arg === '--') return [...args, ...argv.slice(i)]
        const next = argv[i + 1]
        const takesText = arg.startsWith('--') && options[arg.slice(2)]?.type === 'string'
        if (takesText && next !== undefined && isDashedText(next)) {
            args.push(`${arg}=${next}`)
            i++
        } else args.push(arg)
    }
    return args
}

const isDashedText = (arg: string) => /^-.*\s/s.test(arg) && !/^--?[\w-]+(=|$)/.test(arg)

/** Runs one CLI invocation and resolves its exit code. */
export async function runCli(given: string[], deps: CliDeps): Promise<number> {
    const argv = startedByBrowser(given) ? ['native-host'] : given
    const all = deps.commands ? [...BUILT_INS, ...deps.commands] : COMMANDS

    function usageText(only: Command[] = all): string {
        const lines = only.flatMap((c) => {
            const head = `  ${c.usage.padEnd(30)}${c.usage.length >= 30 ? `\n  ${' '.repeat(30)}` : ''}${c.summary}`
            const help = c.help?.split('\n').map((l) => `      ${l}`) ?? []
            return [head, ...help]
        })
        return [
            'Usage: two-weeks <command> [--json] [--ui]',
            '',
            ...lines,
            '',
            'Ids take any unique prefix of 4 or more characters. An empty value (--title "") clears a field.',
            ...(only === all ? ['`two-weeks --version` prints the version of this command.'] : []),
        ].join('\n')
    }

    // Every flag a command takes is named, so the words picking it are the leading non-flag tokens.
    const words = argv.filter((a) => !a.startsWith('-'))

    /** The command whose words are the longest prefix of what was typed. */
    const picked: Command | null =
        all
            .map((c) => ({ c, path: pathOf(c) }))
            .filter(({ path }) => path.every((w, i) => words[i] === w))
            .sort((a, b) => b.path.length - a.path.length)[0]?.c ?? null

    /** Where to look when no command matched, since the whole help would push the error off the screen. */
    const helpHint = () => {
        const group = all.some((c) => pathOf(c).length > 1 && pathOf(c)[0] === words[0])
        return group
            ? `Run \`two-weeks ${words[0]} --help\` for the ${words[0]} commands.`
            : 'Run `two-weeks --help` for every command.'
    }

    let positionals: string[]
    let values: Values
    try {
        const parsed = parseArgs({
            args: joinDashedText(argv, picked?.options),
            allowPositionals: true,
            options: { ...GLOBAL_OPTIONS, ...picked?.options },
        })
        positionals = parsed.positionals
        values = parsed.values
    } catch (err) {
        // A flag parse error comes before the usual reporting, which needs the parsed --json.
        const message = err instanceof Error ? err.message : String(err)
        if (argv.includes('--json')) {
            const error = { kind: 'usage', message }
            deps.out(JSON.stringify({ ok: false, error, appStarted: null }, null, 2))
        } else {
            deps.err(message)
            deps.err(picked ? usageText([picked]) : helpHint())
        }
        return 2
    }

    function usage(message: string, only: Command[]): never {
        throw new CliError(`${message}\n\n${usageText(only)}`, 2, 'usage')
    }

    // Set once a command had to start the app, so --json reports it even when the command then fails.
    let appStarted: AppStart | null = null
    // Beside the answer, never in it: a script reads stdout and `data`
    let notice: string | null = null
    const noticeField = () => (notice ? { notice } : {})

    async function runData(command: (app: Connection) => Promise<Output>) {
        const { connection, started } = await deps.connect(deps.flavor, true)
        appStarted = started
        // On stderr, so stdout stays the command's own.
        if (started && !values.json) deps.err(startedNotice(started))
        try {
            notice = await sourceNotice(connection, deps.flavor)
            const output = await command(connection)
            if (values.ui) await connection.showWindow()
            return output
        } finally {
            connection.close()
        }
    }

    /** Checked before connecting, so a typo doesn't start the app. */
    function callCommand(): (app: Connection) => Promise<Output> {
        const channel = positionals[1]
        if (!channel) usage('Missing channel', [picked!])
        let params: unknown = []
        if (positionals[2] !== undefined) {
            try {
                params = JSON.parse(positionals[2])
            } catch {
                usage('Arguments must be a JSON array', [picked!])
            }
        }
        if (!Array.isArray(params)) usage('Arguments must be a JSON array', [picked!])
        const args: unknown[] = params
        return async (app) => {
            const result = await app.callUnchecked(channel, args)
            return { data: result, text: JSON.stringify(result, null, 2) ?? 'null' }
        }
    }

    async function runBuiltIn(name: string): Promise<Output> {
        if (name === 'status') {
            const live = await deps.connect(deps.flavor, false)
            if (!live) {
                const lastExit = deps.peekLastExit(deps.flavor)
                const text = lastExit
                    ? `Not running. Last ${lastExit.reason === 'idle' ? 'quit idle' : 'closed'} at ${new Date(lastExit.at).toLocaleString()}.`
                    : 'Not running.'
                return { data: { running: false, lastExit }, text }
            }
            try {
                const status = await live.connection.status()
                notice = status.officialCli ?? null
                const mode = status.headless ? 'headless' : 'with a window'
                const how = status.launchedByCli
                    ? `started by the CLI, quits after ${status.idleMinutes} idle minutes without a window`
                    : 'started normally'
                const text = `Running ${mode} (pid ${status.pid}), ${how}.\n${status.version ? `Version: ${status.version}\n` : ''}Database: ${status.dbFile}`
                return { data: { running: true, ...status }, text }
            } finally {
                live.connection.close()
            }
        }
        if (name === 'quit') {
            const live = await deps.connect(deps.flavor, false)
            if (!live) return { data: { running: false }, text: 'Not running.' }
            await live.connection.quit()
            live.connection.close()
            return { data: { running: false }, text: 'Quit.' }
        }
        if (name === 'open') {
            values.ui = true
            return runData(() => Promise.resolve({ data: null, text: 'Opened.' }))
        }
        return runData(callCommand())
    }

    async function dispatch(): Promise<Output> {
        if (values.version)
            return { data: { version: deps.version }, text: `two-weeks ${deps.version}` }
        if (!positionals.length) {
            const text = usageText()
            return { data: text, text }
        }
        if (values.help) {
            // `apps --help` lists the apps commands.
            const group = all.filter((c) => pathOf(c)[0] === positionals[0])
            const text = usageText(picked ? [picked] : group.length ? group : all)
            return { data: text, text }
        }
        if (!picked)
            throw new CliError(
                `Unknown command: ${positionals.join(' ')}\n${helpHint()}`,
                2,
                'usage',
            )
        const path = pathOf(picked)
        if (picked.usage === 'mcp' || picked.usage === 'native-host')
            usage(`${picked.usage} takes no arguments`, [picked])
        const args = positionals.slice(path.length)
        try {
            checkArity(picked, args)
        } catch (err) {
            usage((err as Error).message, [picked])
        }
        if (BUILT_INS.includes(picked)) return runBuiltIn(path[0]!)
        const command = picked
        return runData((app) => command.run(app, args, values))
    }

    // Stdout is the MCP stream, so nothing else may print on it.
    if (picked?.usage === 'mcp' && positionals.length === 1 && !values.help && !values.version) {
        if (!deps.serveMcp) throw new Error('serveMcp is wired by index.ts')
        await deps.serveMcp()
        return 0
    }
    // Likewise the native messaging stream.
    if (
        picked?.usage === 'native-host' &&
        positionals.length === 1 &&
        !values.help &&
        !values.version
    ) {
        if (!deps.serveNativeHost) throw new Error('serveNativeHost is wired by index.ts')
        await deps.serveNativeHost()
        return 0
    }

    try {
        const output = await dispatch()
        if (values.json)
            deps.out(
                JSON.stringify(
                    { ok: true, data: output.data, appStarted, ...noticeField() },
                    null,
                    2,
                ),
            )
        else {
            deps.out(output.text)
            if (notice) deps.err(notice)
        }
        return 0
    } catch (err: unknown) {
        const failure = failureOf(err)
        if (values.json) {
            const error = errorBody(failure)
            deps.out(JSON.stringify({ ok: false, error, appStarted, ...noticeField() }, null, 2))
        } else {
            deps.err(failure.message)
            if (notice) deps.err(notice)
        }
        return failure.exitCode
    }
}

function startedNotice(started: AppStart): string {
    const at = started.stoppedAt ? new Date(started.stoppedAt).toLocaleString() : null
    if (started.reason === 'idle')
        return `two weeks had quit after ${started.idleMinutes} idle minutes (at ${at}); started it again headless.`
    if (started.reason === 'quit') return `two weeks was closed at ${at}; started it headless.`
    return 'two weeks was not running; started it headless.'
}
