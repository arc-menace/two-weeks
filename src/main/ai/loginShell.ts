// A GUI launch gets a bare system PATH, missing the Homebrew/nvm/fnm/Volta folders the terminal has (sc-228).
import { spawn, type ChildProcess } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'

const TIMEOUT_MS = 5000
// Long enough that a hanging shell costs the timeout rarely, short enough that one slow read at boot doesn't last the run (sc-458).
export const RETRY_AFTER_MS = 60_000
const MARKER = 'TWOWEEKS_PATH='

let cached: Promise<string | null> | null = null
let failedAt: number | null = null
let warned = false

/** The login shell's PATH, kept for the run once read; null on Windows or when the shell can't say. */
export function loginShellPath(): Promise<string | null> {
    if (process.platform === 'win32') return Promise.resolve(null)
    if (!cached || (failedAt !== null && Date.now() - failedAt >= RETRY_AFTER_MS)) {
        failedAt = null
        const shell = currentShell()
        cached = readLoginShellPath(shell).then((found) => {
            if (found === null) noteFailure(shell)
            return found
        })
    }
    return cached
}

function noteFailure(shell: string | null) {
    failedAt = Date.now()
    // Once, so a broken shell doesn't log on every retry.
    if (warned) return
    warned = true
    console.warn(`[login-shell] no PATH read from ${shell ?? 'an unknown shell'}`)
}

/** The flags that make `shell` read the user's startup files, then run `command`. */
export function shellArgs(shell: string, command: string): string[] {
    // csh and tcsh take -l only as the sole argument; an interactive one still reads .cshrc, where csh users set PATH.
    if (/^t?csh$/.test(path.basename(shell))) return ['-ic', command]
    // -il runs both .zshrc and .zprofile style files.
    return ['-ilc', command]
}

function currentShell(): string | null {
    return process.env.SHELL || userShellOrNull()
}

function readLoginShellPath(shell: string | null): Promise<string | null> {
    if (!shell) return Promise.resolve(null)
    return new Promise((resolve) => {
        let child: ChildProcess
        try {
            // Quoted, so fish joins PATH with ':'.
            child = spawn(shell, shellArgs(shell, `printf '%s\\n' "${MARKER}$PATH"`), {
                // So an interactive shell can't take over the terminal `npm start` runs in.
                detached: true,
                // No stdin, so a startup prompt reads EOF instead of waiting.
                stdio: ['ignore', 'pipe', 'ignore'],
                windowsHide: true,
            })
        } catch {
            resolve(null)
            return
        }
        let stdout = ''
        child.stdout?.setEncoding('utf8').on('data', (chunk: string) => (stdout += chunk))
        const finish = () => {
            clearTimeout(timer)
            resolve(parseShellPath(stdout))
        }
        // Resolves here too, since a process that left the group could hold stdout open forever.
        const timer = setTimeout(() => {
            killGroup(child)
            child.stdout?.destroy()
            finish()
        }, TIMEOUT_MS)
        child.on('error', finish)
        child.on('close', finish)
    })
}

/** The whole group, since a startup file may have started children that hold stdout open. */
function killGroup(child: ChildProcess) {
    try {
        if (child.pid) process.kill(-child.pid, 'SIGKILL')
    } catch {
        child.kill('SIGKILL')
    }
}

function userShellOrNull(): string | null {
    try {
        return os.userInfo().shell
    } catch {
        return null
    }
}

/** The PATH from the marked line, the last one if a startup file echoed the command. */
export function parseShellPath(stdout: string): string | null {
    const lines = stdout.split(/\r?\n/).filter((l) => l.startsWith(MARKER))
    const value = lines.at(-1)?.slice(MARKER.length).trim()
    return value ? value : null
}
