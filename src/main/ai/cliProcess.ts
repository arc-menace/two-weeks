// The child process under a stream-json CLI session (claudeCli.ts, agyCli.ts): spawning it,
// stdout split into lines, the stderr kept for an error, and whether it is still running.
// The session only reads its own events.
import {
    spawn,
    type ChildProcess,
    type ChildProcessWithoutNullStreams,
    type SpawnOptionsWithoutStdio,
} from 'node:child_process'
import type { Message, MessageKey } from '../../i18n'
import type { AiSessionState } from './provider'

const STDERR_TAIL = 2000

export type CliProcessOptions = {
    command: string
    args: string[]
    spawn: Pick<SpawnOptionsWithoutStdio, 'cwd' | 'env'>
    /** The brand name in an exit error ("Claude"). */
    cli: string
    /** What a stray stdout line is logged under ("claude-cli"). */
    logPrefix: string
    /** The app's wording when the process can't start; `detail` is the reason. */
    cantStart: MessageKey
    /** Each stdout line that is a JSON object; any other line is logged. */
    onEvent: (event: Record<string, unknown>) => void
    /** Any stdout at all. */
    onActivity?: () => void
    /** Once: null when the exit was asked for; `worded` is the app's own wording of `error`. */
    onExit: (error: string | null, worded?: Message) => void
}

export class CliProcess {
    private child: ChildProcessWithoutNullStreams
    private stdoutBuffer = ''
    private stderrTail = ''
    private current: AiSessionState = 'running'

    constructor(private options: CliProcessOptions) {
        this.child = spawn(options.command, options.args, {
            ...options.spawn,
            stdio: ['pipe', 'pipe', 'pipe'],
            windowsHide: true,
        })
        this.child.stdout.setEncoding('utf8')
        this.child.stderr.setEncoding('utf8')
        this.child.stdout.on('data', (chunk: string) => this.readStdout(chunk))
        this.child.stderr.on('data', (chunk: string) => {
            this.stderrTail = (this.stderrTail + chunk).slice(-STDERR_TAIL)
        })
        // A write after the process died; the exit handler reports it.
        this.child.stdin.on('error', () => {})
        this.child.on('error', (err) => {
            console.error(`[${options.logPrefix}] process error:`, err)
            this.finish(`Could not start the ${options.cli} CLI: ${err.message}`, {
                key: options.cantStart,
                params: { detail: err.message },
            })
        })
        onCliEnd(this.child, (code, signal) => {
            if (this.current === 'stopping') return this.finish(null)
            this.readLastLine()
            console.error(`[${options.logPrefix}] exited unasked (${exitedHow(code, signal)})`)
            const { text, worded } = exitError(options.cli, code, signal, this.stderrTail)
            this.finish(text, worded)
        })
    }

    /** Throws once the process has exited. */
    writeLine(line: string) {
        if (this.current === 'exited') throw new Error('session has ended')
        this.child.stdin.write(line + '\n')
    }

    /** Safe to call twice; onExit follows with null. */
    stop() {
        if (this.current !== 'running') return
        this.current = 'stopping'
        this.child.stdin.end()
        this.child.kill()
    }

    private finish(error: string | null, worded?: Message) {
        if (this.current === 'exited') return
        this.current = 'exited'
        this.options.onExit(error, worded)
    }

    private readStdout(chunk: string) {
        this.options.onActivity?.()
        this.stdoutBuffer += chunk
        let newline: number
        while ((newline = this.stdoutBuffer.indexOf('\n')) !== -1) {
            const line = this.stdoutBuffer.slice(0, newline).trim()
            this.stdoutBuffer = this.stdoutBuffer.slice(newline + 1)
            if (line) this.readLine(line)
        }
    }

    /** Only at the end can a line with no newline be known to be whole. */
    private readLastLine() {
        const line = this.stdoutBuffer.trim()
        this.stdoutBuffer = ''
        if (line) this.readLine(line)
    }

    private readLine(line: string) {
        let event: unknown
        try {
            event = JSON.parse(line)
        } catch {
            logStrayLine(this.options.logPrefix, line)
            return
        }
        if (typeof event === 'object' && event !== null) {
            this.options.onEvent(event as Record<string, unknown>)
        }
    }
}

/** How long after the process exits its pipes may stay open before the end is reported anyway. */
export const CLOSE_GRACE_MS = 1000

/**
 * Calls `end` once, on `close`, since `exit` can come before the last of stdout and stderr is read.
 * Falls back to `exit` plus a grace period, so a child the CLI left holding its pipes can't keep the session open.
 */
function onCliEnd(
    child: ChildProcess,
    end: (code: number | null, signal: NodeJS.Signals | null) => void,
) {
    let ended = false
    let grace: NodeJS.Timeout | undefined
    const once = (code: number | null, signal: NodeJS.Signals | null) => {
        clearTimeout(grace)
        if (ended) return
        ended = true
        end(code, signal)
    }
    child.on('close', once)
    child.on('exit', (code, signal) => {
        grace = setTimeout(() => once(code, signal), CLOSE_GRACE_MS)
        // Not worth keeping the app alive for at quit.
        grace.unref()
    })
}

const exitedHow = (code: number | null, signal: NodeJS.Signals | null) =>
    signal ? `signal ${signal}` : `code ${code ?? 'unknown'}`

/**
 * What to say when a CLI process ended without being asked to: `text` for the provider's sign-in
 * check and the log, `worded` for the user. `cli` is the brand name ("Claude").
 */
function exitError(
    cli: string,
    code: number | null,
    signal: NodeJS.Signals | null,
    stderrTail: string,
): { text: string; worded: Message } {
    const how = exitedHow(code, signal)
    const detail = stderrTail.trim()
    const text = `The ${cli} CLI exited unexpectedly (${how})` + (detail ? `: ${detail}` : '.')
    const kind = signal ? 'signal' : code === null ? 'unknown' : 'code'
    const worded: Message = {
        key: `errors.ai.cliExit.${kind}${detail ? 'Detail' : ''}`,
        params: { cli, signal: signal ?? '', code: code ?? '', detail },
    }
    return { text, worded }
}

// A stray line could be huge (a dumped payload); the start is enough to say what it was.
const MAX_LOGGED_LINE = 500

/** Logs a stdout line that isn't JSON: the CLIs print some warnings as plain lines. Only a dev terminal shows its text. */
function logStrayLine(prefix: string, line: string) {
    console.warn(`[${prefix}] a line that isn't JSON:`, line.slice(0, MAX_LOGGED_LINE))
}
