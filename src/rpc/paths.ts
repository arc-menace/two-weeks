// Where the app and the CLI meet. Both derive everything from userData; the
// CLI has no electron, so it works userData out the way Electron does and main
// warns at startup if the two disagree.
import { createHash } from 'node:crypto'
import os from 'node:os'
import path from 'node:path'

/** Electron names userData after package.json's productName. */
const APP_NAME = 'two-weeks'

export type AppFlavor = 'dev' | 'packaged'

function appDataDir(): string {
    if (process.platform === 'win32')
        return process.env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming')
    if (process.platform === 'darwin')
        return path.join(os.homedir(), 'Library', 'Application Support')
    return process.env.XDG_CONFIG_HOME ?? path.join(os.homedir(), '.config')
}

/** For tests: points the CLI at a server they started. The CLI never starts the app with it set. */
export const userDataOverride = () => process.env.TWOWEEKS_USER_DATA || null

/** The profile plain `npm start` runs, and the one a dev CLI reaches. */
export const DEMO_PROFILE = 'demo'

/** Dev runs keep all their data in the repo's gitignored profiles/<name>/, beside the code
 *  and apart from the installed app. `npm start <name>` picks one. */
export const devProfileDir = (repoRoot: string, name: string) =>
    path.join(repoRoot, 'profiles', name)

/** Dev builds are the demo profile (main.ts sets it). The repo root is only read for those. */
export function userDataDir(flavor: AppFlavor, repoRoot: string): string {
    const override = userDataOverride()
    if (override) return override
    return flavor === 'dev'
        ? devProfileDir(repoRoot, DEMO_PROFILE)
        : path.join(appDataDir(), APP_NAME)
}

/** Unix sockets cap their path near 104 bytes; past this one goes in tmpdir instead. */
const MAX_SOCKET_PATH_BYTES = 100

/** Named pipes share one machine-wide namespace, so the name carries the
 *  userData path (and with it the user and flavor). */
export function socketPath(userData: string): string {
    const key = createHash('sha256').update(userData.toLowerCase()).digest('hex').slice(0, 16)
    if (process.platform === 'win32') return `\\\\.\\pipe\\two-weeks-${key}`
    const preferred = path.join(userData, 'cli.sock')
    return Buffer.byteLength(preferred) <= MAX_SOCKET_PATH_BYTES
        ? preferred
        : path.join(os.tmpdir(), `two-weeks-${key}.sock`)
}

export const tokenFile = (userData: string) => path.join(userData, 'cli-token')

/** A CLI's start in progress, `{ pid, at }`, so a second CLI waits for it instead of starting another. */
export const startingFile = (userData: string) => path.join(userData, 'cli-starting.json')

/** Written on every quit and deleted at startup, so the CLI can say why the app had stopped. */
export const lastExitFile = (userData: string) => path.join(userData, 'last-exit.json')

/** main.log for an installed app, which the CLI names when a start fails. */
export const packagedLogFile = (userData: string) => path.join(userData, 'logs', 'main.log')

export type LastExit = {
    reason: 'idle' | 'quit'
    /** ISO. */
    at: string
    idleMinutes: number
}
