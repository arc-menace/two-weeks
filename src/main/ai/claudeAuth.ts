// Claude Code's `auth status` and `auth login`, run without a terminal so the app can sign the user in (sc-391).
import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import type { ClaudeCommand } from './claudeCli'
import type { AiSignIn } from './provider'
import { AppError } from '../handlers/shared'

const STATUS_TIMEOUT_MS = 10_000
// The url is printed at once; past this the UI stops waiting for it and offers only the code box.
const URL_TIMEOUT_MS = 15_000
// Long enough to finish in the browser, short enough that a forgotten login doesn't linger.
const LOGIN_TIMEOUT_MS = 15 * 60_000

/** null when the CLI's answer can't be read, so the app doesn't claim either way. */
export async function claudeSignedIn(command: ClaudeCommand): Promise<boolean | null> {
    let stdout: string
    try {
        ;({ stdout } = await promisify(execFile)(
            command.command,
            [...command.prefixArgs, 'auth', 'status', '--json'],
            { timeout: STATUS_TIMEOUT_MS, windowsHide: true, env: command.env },
        ))
    } catch (err) {
        // Signed out exits 1 with the same JSON on stdout.
        stdout = (err as { stdout?: string }).stdout ?? ''
    }
    try {
        const status = JSON.parse(stdout) as { loggedIn?: unknown }
        return typeof status.loggedIn === 'boolean' ? status.loggedIn : null
    } catch {
        return null
    }
}

/** The last "Login failed: …" or other line the CLI printed, for the error. */
function failureReason(output: string): string | null {
    const lines = output
        .split(/\r?\n/)
        .map((l) => l.replace(/^.*Paste code here if prompted >\s*/, '').trim())
        .filter((l) => l && !/^Opening browser|^If the browser didn't open/.test(l))
    return lines.at(-1) ?? null
}

export function startClaudeSignIn(command: ClaudeCommand): AiSignIn {
    const child = spawn(command.command, [...command.prefixArgs, 'auth', 'login'], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        env: command.env,
    })
    let output = ''
    let cancelled = false
    let resolveUrl!: (url: string | null) => void
    const url = new Promise<string | null>((resolve) => (resolveUrl = resolve))
    const urlTimer = setTimeout(() => resolveUrl(null), URL_TIMEOUT_MS)
    const loginTimer = setTimeout(() => child.kill(), LOGIN_TIMEOUT_MS)

    const read = (chunk: Buffer) => {
        output += chunk.toString('utf8')
        // Only once whitespace follows, so a url split across chunks isn't kept cut off.
        const found = /https:\/\/\S+(?=\s)/.exec(output)
        if (found) resolveUrl(found[0])
    }
    child.stdout.on('data', read)
    child.stderr.on('data', read)
    // A write after exit would otherwise crash main with EPIPE.
    child.stdin.on('error', () => {})

    // The app's own reasons are AppErrors worded whole for FinishAiSignIn; the CLI's are plain Errors
    const done = new Promise<void>((resolve, reject) => {
        const finish = (error: Error | null) => {
            clearTimeout(urlTimer)
            clearTimeout(loginTimer)
            resolveUrl(null)
            if (error === null) resolve()
            else reject(error)
        }
        child.on('error', (err) =>
            finish(new AppError('errors.ai.claudeAuth.cantStart', { detail: err.message })),
        )
        child.on('close', (code) => {
            if (code === 0) finish(null)
            else if (cancelled) finish(new AppError('errors.ai.signIn.cancelled'))
            // A wrong or stale code is what a 400 means here; the raw text says nothing useful.
            else if (/status code 400/.test(output))
                finish(new AppError('errors.ai.claudeAuth.badCode'))
            else {
                const reason = failureReason(output)
                finish(
                    reason === null
                        ? new AppError('errors.ai.claudeAuth.exited', { code: String(code) })
                        : new Error(reason),
                )
            }
        })
    })
    // Callers that only cancel never await it.
    done.catch(() => {})

    return {
        url,
        done,
        takesCode: true,
        opensPage: true,
        sendCode(code) {
            if (!child.stdin.writable) return
            child.stdin.write(`${code.trim()}\n`)
        },
        cancel() {
            cancelled = true
            child.kill()
        },
    }
}
