// The CLI socket's wire format: one JSON object per line, each way. Shared by
// the server in main and the CLI client.
import { StringDecoder } from 'node:string_decoder'

/** What the CLI starts the app with: no window until asked. Not `--headless`, which Chromium takes as its own:
 *  under it a window never appears, or is drawn at 1x, blurry on a dense display, once the switch is dropped. */
export const CLI_START_FLAG = '--started-by-cli'

/** What a beta 7 CLI passes. One that outlives an update (an MCP server left running, a browser's host on Windows)
 *  starts the new app with it, so it is still taken; it can go once no release that old is in use. */
export const OLD_CLI_START_FLAG = '--headless'

/** Whether these arguments are the CLI starting the app, not a person opening it. */
export function startedByCli(argv: string[]) {
    return argv.includes(CLI_START_FLAG) || argv.includes(OLD_CLI_START_FLAG)
}

/** A person's relaunch of a CLI-started app: the same arguments, without the CLI's mark. */
export const withoutCliStart = (argv: string[]) =>
    argv.filter((arg) => arg !== CLI_START_FLAG && arg !== OLD_CLI_START_FLAG)

/** Methods the app answers itself, beside the data channels. */
export const APP_METHODS = ['app:status', 'app:showWindow', 'app:quit', 'app:easterEgg'] as const
export type AppMethod = (typeof APP_METHODS)[number]

export type AppStatus = {
    pid: number
    /** Missing from an app older than the CLI asking. */
    version?: string
    packaged: boolean
    /** No window open. */
    headless: boolean
    /** Started with CLI_START_FLAG, so it idles out and closing the window keeps it running. */
    launchedByCli: boolean
    startedAt: Date
    idleMinutes: number
    dbFile: string
    /** Only for a CLI run from source against an install: what to use instead. */
    officialCli?: string
}

/** Which client sent it, for usage events; a request without one is the CLI's. */
export type RpcClient = 'cli' | 'mcp'

/** Which build sent it. A hint for messages only, since any client can send it; a request without one is from a
 *  checkout or an installed CLI (beta 6) older than this field, or a script. */
export type RpcBuild = 'shipped' | 'source'

export type RpcRequest = {
    id: number
    token: string
    method: string
    params: unknown[]
    client?: RpcClient
    build?: RpcBuild
}

/** `app` errors are the handlers' own messages (AppError), safe to show as-is. `rateLimited` is
 *  one too, from a site that answered 429, apart so a script can wait `retryAfterMs` and retry. */
export type RpcErrorKind =
    'app' | 'rateLimited' | 'internal' | 'auth' | 'unknownMethod' | 'badRequest'
/** With `rateLimited`: the site, and how long it asked us to wait. */
export type RateLimitDetails = { host?: string; retryAfterMs?: number }
export type RpcError = { kind: RpcErrorKind; message: string } & RateLimitDetails
export type RpcResponse = { id: number; result: unknown } | { id: number; error: RpcError }

/** A line over this is refused rather than buffered without end. */
export const MAX_LINE_BYTES = 32 * 1024 * 1024

// JSON would turn a Date into a bare string the other side can't tell from text.
const DATE_TAG = '$date'

export function encode(message: unknown): string {
    return (
        JSON.stringify(message, function (this: Record<string, unknown>, key, value: unknown) {
            const raw = this[key]
            return raw instanceof Date ? { [DATE_TAG]: raw.toISOString() } : value
        }) + '\n'
    )
}

export function decode(line: string): unknown {
    return JSON.parse(line, (_key, value: unknown) => {
        if (value && typeof value === 'object' && !Array.isArray(value)) {
            const keys = Object.keys(value)
            const tagged = (value as Record<string, unknown>)[DATE_TAG]
            if (keys.length === 1 && typeof tagged === 'string') {
                const date = new Date(tagged)
                if (!Number.isNaN(date.getTime())) return date
            }
        }
        return value
    })
}

/** Splits a stream into lines. Throws once a line passes MAX_LINE_BYTES. The
 *  decoder holds back a character split across chunks. */
export function lineSplitter(onLine: (line: string) => void) {
    const decoder = new StringDecoder('utf8')
    let buffered = ''
    let bufferedBytes = 0
    return (chunk: Buffer | string) => {
        const text = typeof chunk === 'string' ? chunk : decoder.write(chunk)
        buffered += text
        let newline = buffered.indexOf('\n')
        // Only the tail is measured again after a newline, so a long line costs one pass.
        if (newline === -1) bufferedBytes += Buffer.byteLength(text)
        while (newline !== -1) {
            const line = buffered.slice(0, newline)
            buffered = buffered.slice(newline + 1)
            if (line.trim()) onLine(line)
            newline = buffered.indexOf('\n')
            if (newline === -1) bufferedBytes = Buffer.byteLength(buffered)
        }
        if (bufferedBytes > MAX_LINE_BYTES) throw new Error('message too large')
    }
}
