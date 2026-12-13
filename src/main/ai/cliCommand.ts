// Finds a Node-installed CLI (`claude`, `codex`, `copilot`) the way the user's terminal would, and the env
// to spawn it with. Never through a shell: on Windows that would mean cmd.exe, which cannot pass
// an argument containing a newline or an empty one, so a `.cmd` shim is unwrapped to what it launches.
import { existsSync, readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { loginShellPath } from './loginShell'

export type CliCommand = {
    command: string
    prefixArgs: string[]
    /** Every spawn must use it: its PATH is the one that finds the node an npm install needs. */
    env: NodeJS.ProcessEnv
}

const IS_WINDOWS = process.platform === 'win32'

/** Where the CLI's own installer puts it, beyond the npm, pnpm and Homebrew folders every CLI gets. */
export type OwnDirs = { unix?: string[]; windows?: string[] }

/** Install locations a GUI-launched app may not have on its PATH; `own` are the CLI's own. */
function fallbackDirs(own: OwnDirs) {
    const home = os.homedir()
    const appData = process.env.APPDATA ?? path.join(home, 'AppData', 'Roaming')
    const localAppData = process.env.LOCALAPPDATA ?? path.join(home, 'AppData', 'Local')
    return IS_WINDOWS
        ? [
              path.join(home, '.local', 'bin'),
              path.join(appData, 'npm'),
              path.join(localAppData, 'pnpm'),
              ...(own.windows ?? []),
          ]
        : [
              path.join(home, '.local', 'bin'),
              ...(own.unix ?? []),
              '/usr/local/bin',
              '/opt/homebrew/bin',
          ]
}

/**
 * The CLI to spawn, or null if none is installed. The login shell's PATH first,
 * so it is the one the user's terminal runs, and with that PATH, its folder first.
 */
export async function findCli(name: string, own: OwnDirs = {}): Promise<CliCommand | null> {
    const searchPath = unique([
        ...splitPath(await loginShellPath()),
        ...splitPath(process.env[pathKey()]),
    ])
    for (const dir of [...searchPath, ...fallbackDirs(own)]) {
        const found = IS_WINDOWS ? findInWindowsDir(dir, name) : findInDir(dir, name)
        if (found) {
            const { nodePath = [], ...command } = found
            return { ...command, env: commandEnv(unique([dir, ...searchPath]), nodePath) }
        }
    }
    return null
}

/** nodePath: what a shim puts in front of NODE_PATH before it launches node. */
type Found = Omit<CliCommand, 'env'> & { nodePath?: string[] }

function findInDir(dir: string, name: string): Found | null {
    const bin = path.join(dir, name)
    return existsSync(bin) ? { command: bin, prefixArgs: [] } : null
}

function findInWindowsDir(dir: string, name: string): Found | null {
    const exe = path.join(dir, `${name}.exe`)
    if (existsSync(exe)) return { command: exe, prefixArgs: [] }
    const shim = path.join(dir, `${name}.cmd`)
    return existsSync(shim) ? unwrapCmdShim(shim) : null
}

/** How a shim names its own folder: npm's cmd-shim sets %dp0%, pnpm's uses %~dp0. */
const SHIM_DIR = String.raw`%(?:~dp0|dp0%)`

function fromShimDir(dir: string, rel: string) {
    return path.join(dir, ...rel.split('\\'))
}

/** Read from the shim, not assumed, since pnpm keeps the package outside the shim's folder. */
function unwrapCmdShim(shim: string): Found | null {
    let text: string
    try {
        text = readFileSync(shim, 'utf8')
    } catch {
        return null
    }
    const dir = path.dirname(shim)
    // The last shim-relative path that isn't node is what the shim runs.
    const targets = [...text.matchAll(new RegExp(`"${SHIM_DIR}\\\\?([^"%]+)"`, 'gi'))]
        .map((m) => m[1]!)
        .filter((rel) => !/(^|\\)node(\.exe)?$/i.test(rel))
    const rel = targets.at(-1)
    if (!rel) return null
    const target = fromShimDir(dir, rel)
    if (!existsSync(target)) return null
    const nodePath = shimNodePath(text, dir)
    if (/\.exe$/i.test(target)) return { command: target, prefixArgs: [], nodePath }
    const localNode = path.join(dir, 'node.exe')
    return {
        command: existsSync(localNode) ? localNode : 'node',
        prefixArgs: [target],
        nodePath,
    }
}

/** pnpm's shim sets NODE_PATH to its global store, which the CLI's package may resolve modules through. */
function shimNodePath(text: string, dir: string): string[] {
    // The first SET is the IF NOT DEFINED branch; the ELSE branch only appends %NODE_PATH%.
    const value = /SET "NODE_PATH=([^"]*)"/i.exec(text)?.[1] ?? ''
    return value
        .split(';')
        .filter((entry) => entry && !/%NODE_PATH%/i.test(entry))
        .map((entry) => {
            const rel = new RegExp(`^${SHIM_DIR}\\\\?(.*)$`, 'i').exec(entry)?.[1]
            return rel === undefined ? entry : fromShimDir(dir, rel)
        })
}

function splitPath(value: string | null | undefined) {
    return (value ?? '').split(path.delimiter).filter(Boolean)
}

function unique(dirs: string[]) {
    return [...new Set(dirs)]
}

/** Windows spells it Path; replacing the existing key avoids a second, ignored PATH. */
export function pathKey(env: NodeJS.ProcessEnv = process.env) {
    return envKey('PATH', env)
}

/** Windows env names are case-insensitive, but a copied env object's keys are not. */
function envKey(name: string, env: NodeJS.ProcessEnv = process.env) {
    return Object.keys(env).find((k) => k.toUpperCase() === name) ?? name
}

function commandEnv(dirs: string[], nodePath: string[]): NodeJS.ProcessEnv {
    const env = { ...process.env, [pathKey()]: dirs.join(path.delimiter) }
    if (nodePath.length === 0) return env
    const key = envKey('NODE_PATH')
    // In front of any NODE_PATH already set, as the shim's ELSE branch does.
    const merged = unique([...nodePath, ...splitPath(process.env[key])])
    return { ...env, [key]: merged.join(path.delimiter) }
}
