// `two-weeks` on PATH on Windows: a `bin` folder beside Squirrel's `app-<version>` ones, holding hard links to
// the current version's CLI. Synchronous, since an installer hook must finish before Electron quits. See docs/cli.md.
import {
    copyFileSync,
    existsSync,
    linkSync,
    mkdirSync,
    readdirSync,
    renameSync,
    rmSync,
    statSync,
    utimesSync,
} from 'node:fs'
import path from 'node:path'
import { CLI_COMMAND } from '../../shared/commandLine'

const REPLACED = '.old'

/** Squirrel's folder, from the CLI in its `app-<version>\resources\cli`. */
export const squirrelRoot = (cliExe: string) => path.resolve(cliExe, '..', '..', '..', '..')
export const windowsBin = (cliExe: string) => path.join(squirrelRoot(cliExe), 'bin')
export const isSquirrelInstall = (cliExe: string) =>
    existsSync(path.join(squirrelRoot(cliExe), 'Update.exe'))

const exeIn = (bin: string, name: string) => path.join(bin, `${name}.exe`)
export const isOnWindows = (cliExe: string, name = CLI_COMMAND) =>
    existsSync(exeIn(windowsBin(cliExe), name))

/** Whether it is this version's, by size and date: a copy, on a disk without links, keeps both. */
export function isCurrentOnWindows(cliExe: string, name: string) {
    const placed = statSync(exeIn(windowsBin(cliExe), name), { throwIfNoEntry: false })
    const own = statSync(cliExe)
    return placed?.size === own.size && placed.mtimeMs === own.mtimeMs
}

/** Puts this version's CLI in `bin` under each name, and takes any other name out. */
export function placeWindowsCommands(cliExe: string, names: string[]) {
    const bin = windowsBin(cliExe)
    mkdirSync(bin, { recursive: true })
    for (const name of names) place(cliExe, exeIn(bin, name))
    const wanted = new Set(names.map((name) => `${name}.exe`))
    for (const file of readdirSync(bin)) if (!wanted.has(file)) discard(path.join(bin, file))
}

export function removeWindowsCommands(cliExe: string) {
    const bin = windowsBin(cliExe)
    if (!existsSync(bin)) return
    for (const file of readdirSync(bin)) discard(path.join(bin, file))
}

/** Windows lets a running exe be renamed but not overwritten, and `two-weeks mcp` runs as long as its agent. */
function place(cliExe: string, target: string) {
    const aside = `${target}.${Date.now()}${REPLACED}`
    const replacing = existsSync(target)
    if (replacing) renameSync(target, aside)
    try {
        linkOrCopy(cliExe, target)
    } catch (err) {
        if (replacing) renameSync(aside, target)
        throw err
    }
}

function linkOrCopy(from: string, to: string) {
    try {
        // A second name for the same 90 MB rather than a second copy
        linkSync(from, to)
    } catch {
        copyFileSync(from, to)
        const { atime, mtime } = statSync(from)
        utimesSync(to, atime, mtime)
    }
}

/** A running one only loses its name now; the next change or update removes the file. */
function discard(file: string) {
    try {
        rmSync(file, { force: true })
    } catch {
        if (!file.endsWith(REPLACED)) renameSync(file, `${file}.${Date.now()}${REPLACED}`)
    }
}

// The registry through .NET: `setx` cuts PATH at 1024 characters and expands the %VARIABLES% in it. The last
// line changes nothing itself; it tells running programs, so the next terminal opened has the new PATH.
const EDIT_USER_PATH = `
$ErrorActionPreference = 'Stop'
$dir = $env:TWOWEEKS_BIN
$key = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey($env:TWOWEEKS_ENV_KEY)
$old = [string]$key.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
$kind = 'ExpandString'
if ($key.GetValueNames() -contains 'Path') { $kind = $key.GetValueKind('Path') }
$parts = @($old -split ';' | Where-Object { $_ -ne '' })
$others = @($parts | Where-Object { [Environment]::ExpandEnvironmentVariables($_).TrimEnd('\\') -ine $dir })
$new = $old
if ($env:TWOWEEKS_ON -eq '1') { if ($others.Count -eq $parts.Count) { $new = ($parts + $dir) -join ';' } }
elseif ($others.Count -ne $parts.Count) { $new = $others -join ';' }
if ($new -cne $old) {
    $key.SetValue('Path', $new, $kind)
    [Environment]::SetEnvironmentVariable('TWOWEEKS_PATH_CHANGED', $null, 'User')
}
`

export type Spawnable = { command: string; args: string[]; env: NodeJS.ProcessEnv }

/** The PowerShell that adds `bin` to the user's PATH or takes it out, leaving every other entry as written. */
export function userPathEdit(bin: string, on: boolean, envKey = 'Environment'): Spawnable {
    const system = process.env.SystemRoot ?? 'C:\\Windows'
    return {
        command: path.join(system, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
        args: ['-NoProfile', '-NonInteractive', '-Command', EDIT_USER_PATH],
        env: {
            ...process.env,
            TWOWEEKS_BIN: bin,
            TWOWEEKS_ON: on ? '1' : '0',
            TWOWEEKS_ENV_KEY: envKey,
        },
    }
}
