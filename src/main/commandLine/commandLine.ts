// Settings > "Command line" and the Windows installer's hooks: puts the shipped `two-weeks`, and a short name
// beside it, on PATH. Electron-free; main/app/commandLine.ts passes what it needs. See docs/cli.md.
import { readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'
import {
    CLI_COMMAND,
    DEFAULT_SHORT_NAME,
    isShortName,
    type CommandLineChange,
    type CommandLineState,
} from '../../shared/commandLine'
import { writeAtomic } from '../atomicWrite'
import { AppError } from '../handlers/shared'
import { findCommand } from './findCommand'
import { isOnMac, MAC_BIN, macConflict, macLinkScript } from './macCommand'
import {
    isCurrentOnWindows,
    isOnWindows,
    isSquirrelInstall,
    placeWindowsCommands,
    removeWindowsCommands,
    windowsBin,
} from './windowsCommand'

const LINUX_BIN = '/usr/bin'

export type CommandLineDeps = {
    platform: NodeJS.Platform
    packaged: boolean
    /** The shipped CLI, in resources/cli/. */
    cliExe: string
    /** What the user picked, kept for the next update: `cli-path.json` in userData. */
    prefsFile: string
    /** Whether TWOWEEKS_USER_DATA gives this run its own data, which doesn't hold the user's choice. */
    otherProfile: boolean
    /** macOS: whether the app is in an Applications folder. */
    inApplications: () => boolean
    /** The folders a terminal looks in. */
    searchPath: () => Promise<string[]>
    /** Windows: adds the folder to the user's PATH, or takes it out. */
    editUserPath: (bin: string, on: boolean) => Promise<void>
    /** macOS: runs a shell command as an administrator; false when the user cancels. */
    runAsAdmin: (script: string) => Promise<boolean>
}

/** What `file` holds, or on with `tw`: the installer's own choice until the user makes one. */
export function readPrefs(file: string): CommandLineChange {
    const prefs: CommandLineChange = { on: true, shortName: DEFAULT_SHORT_NAME }
    try {
        const saved = JSON.parse(readFileSync(file, 'utf8')) as Partial<CommandLineChange> | null
        if (typeof saved?.on === 'boolean') prefs.on = saved.on
        const name = saved?.shortName
        if (name === null || (typeof name === 'string' && isShortName(name))) prefs.shortName = name
    } catch {
        // Not written until the user changes something.
    }
    return prefs
}

/** The program that has `name`, when it isn't this CLI. */
function takenBy(name: string, dirs: string[], { platform, cliExe }: CommandLineDeps) {
    if (platform === 'win32') return findCommand(name, dirs, windowsBin(cliExe), platform)
    return findCommand(name, dirs, MAC_BIN, platform) ?? macConflict(name)
}

function runsThisCli(file: string, cliExe: string) {
    try {
        return realpathSync(file) === realpathSync(cliExe)
    } catch {
        return false
    }
}

const isOnPath = (platform: NodeJS.Platform, cliExe: string) =>
    platform === 'win32'
        ? isOnWindows(cliExe)
        : platform === 'darwin'
          ? isOnMac(cliExe)
          : runsThisCli(`${LINUX_BIN}/${CLI_COMMAND}`, cliExe)

export async function readCommandLine(deps: CommandLineDeps): Promise<CommandLineState> {
    const { platform, cliExe } = deps
    if (!deps.packaged) return { kind: 'unsupported' }
    if (platform === 'linux') {
        if (!isOnPath(platform, cliExe)) return { kind: 'unsupported' }
        const short = runsThisCli(`${LINUX_BIN}/${DEFAULT_SHORT_NAME}`, cliExe)
        return { kind: 'package', shortName: short ? DEFAULT_SHORT_NAME : null }
    }
    const isWindows = platform === 'win32'
    if (isWindows && !isSquirrelInstall(cliExe)) return { kind: 'unsupported' }
    if (!isWindows && !deps.inApplications()) return { kind: 'moveToApplications' }
    const { shortName } = readPrefs(deps.prefsFile)
    const isLinked = isWindows ? isOnWindows : isOnMac
    return {
        kind: 'switch',
        on: isOnPath(platform, cliExe),
        shortName,
        shortNameTakenBy: shortName ? takenBy(shortName, await deps.searchPath(), deps) : null,
        shortNameLinked: shortName !== null && isLinked(cliExe, shortName),
        needsAdmin: !isWindows,
    }
}

export async function changeCommandLine(
    change: CommandLineChange,
    deps: CommandLineDeps,
): Promise<CommandLineState> {
    const before = await readCommandLine(deps)
    if (before.kind !== 'switch') return before
    const { on, shortName } = change
    if (shortName !== null && !isShortName(shortName))
        throw new AppError('errors.commandLine.shortName')
    const file = shortName ? takenBy(shortName, await deps.searchPath(), deps) : null
    // A name just typed is refused; the one already saved is only left out, as the installer does.
    if (shortName && file && shortName !== before.shortName)
        throw new AppError('errors.commandLine.taken', { name: shortName, file })
    const names = [CLI_COMMAND, ...(shortName && !file ? [shortName] : [])]

    if (deps.platform === 'win32') await changeWindows(on ? names : [], before.on, deps)
    else if (!(await changeMac(on ? names : [], before, deps))) return before
    await writeAtomic(
        deps.prefsFile,
        JSON.stringify({ on, shortName } satisfies CommandLineChange) + '\n',
    )
    return readCommandLine(deps)
}

/** The files and PATH change together: a PATH edit that fails leaves the command as it was. */
async function changeWindows(names: string[], wasOn: boolean, deps: CommandLineDeps) {
    const bin = windowsBin(deps.cliExe)
    if (!names.length) {
        await deps.editUserPath(bin, false)
        removeWindowsCommands(deps.cliExe)
        return
    }
    if (wasOn) {
        await deps.editUserPath(bin, true)
        placeWindowsCommands(deps.cliExe, names)
        return
    }
    placeWindowsCommands(deps.cliExe, names)
    try {
        await deps.editUserPath(bin, true)
    } catch (err) {
        removeWindowsCommands(deps.cliExe)
        throw err
    }
}

/** At startup on Windows: finishes what an installer hook couldn't (it has seconds, and PowerShell can be slow),
 *  replaces links that a still-running older version remade after the update, and adds a short name now free. */
export async function refreshWindowsCommand(deps: CommandLineDeps) {
    const { platform, packaged, cliExe } = deps
    if (platform !== 'win32' || !packaged || deps.otherProfile) return
    if (!isSquirrelInstall(cliExe)) return
    const { on, shortName } = readPrefs(deps.prefsFile)
    if (!on) return
    const bin = windowsBin(cliExe)
    const dirs = await deps.searchPath()
    const isStale = (name: string) => !isCurrentOnWindows(cliExe, name)
    if (isStale(CLI_COMMAND) || (shortName && isStale(shortName))) {
        const free = shortName && !findCommand(shortName, dirs, bin, platform)
        const names = [CLI_COMMAND, ...(free ? [shortName] : [])]
        if (names.some(isStale)) placeWindowsCommands(cliExe, names)
    }
    if (!dirs.some((dir) => dir && path.relative(bin, dir) === ''))
        await deps.editUserPath(bin, true)
}

/** Leaves exactly `names` linked. False when the user cancels the password prompt. */
async function changeMac(
    names: string[],
    before: { on: boolean; shortName: string | null },
    deps: CommandLineDeps,
): Promise<boolean> {
    if (!names.length && !before.on) return true
    const conflict = names.length ? macConflict(CLI_COMMAND) : null
    if (conflict)
        throw new AppError('errors.commandLine.taken', { name: CLI_COMMAND, file: conflict })
    const linked = [CLI_COMMAND, ...(before.shortName ? [before.shortName] : [])]
    const stale = linked.filter((name) => !names.includes(name))
    const script = macLinkScript(deps.cliExe, names, stale)
    return script ? deps.runAsAdmin(script) : true
}

/** The Windows installer's hooks: an install or update puts the new version's CLI on PATH unless the user
 *  turned that off, and an uninstall takes it out. */
export function runInstallerHook(
    event: string,
    deps: {
        cliExe: string
        prefsFile: string
        searchPath: string[]
        editUserPath: (bin: string, on: boolean) => void
    },
) {
    const { cliExe } = deps
    const bin = windowsBin(cliExe)
    if (event === '--squirrel-uninstall') {
        deps.editUserPath(bin, false)
        removeWindowsCommands(cliExe)
        return
    }
    if (event !== '--squirrel-install' && event !== '--squirrel-updated') return
    const { on, shortName } = readPrefs(deps.prefsFile)
    if (!on) return
    const free = shortName && !findCommand(shortName, deps.searchPath, bin, 'win32')
    placeWindowsCommands(cliExe, [CLI_COMMAND, ...(free ? [shortName] : [])])
    deps.editUserPath(bin, true)
}

/** What a CLI that isn't this install's own is told: the command to use instead, and how to get it. English,
 *  like the rest of the CLI's output. */
export function officialCliNotice(platform: NodeJS.Platform, cliExe: string) {
    const start =
        'This two-weeks CLI is from source or an older version. The installed app comes with its own, which always matches it: '
    if (isOnPath(platform, cliExe))
        return `${start}run \`two-weeks\` (from a new terminal if it isn't found).`
    const byPath = `${start}run "${cliExe}"`
    return platform === 'linux'
        ? `${byPath}.`
        : `${byPath}, or turn on Settings > "Command line" in the app to run it as \`two-weeks\`.`
}
