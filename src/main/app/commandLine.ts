// The electron side of the command line: this install's paths, and the programs that edit PATH. The rules are
// in main/commandLine/.
import { app } from 'electron'
import { execFile, spawnSync } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'
import type { CommandLineChange, CommandLineState } from '../../shared/commandLine'
import { t } from '../../i18n'
import { loginShellPath } from '../ai/loginShell'
import {
    changeCommandLine,
    officialCliNotice,
    readCommandLine,
    refreshWindowsCommand,
    runInstallerHook,
    type CommandLineDeps,
} from '../commandLine/commandLine'
import { AS_ADMIN, wasCancelled } from '../commandLine/macCommand'
import { userPathEdit } from '../commandLine/windowsCommand'
import { AppError } from '../handlers/shared'
import { userDataOverride } from '../../rpc/paths'

const run = promisify(execFile)

/** Squirrel 2.0.1 kills an install or update hook after 15 seconds and an uninstall one after 10. Electron's
 *  start and the shortcut need some of them. */
const HOOK_EDIT_MS = { install: 8000, uninstall: 5000 }
const EDIT_MS = 30_000

export const cliExe = () =>
    path.join(
        process.resourcesPath,
        'cli',
        process.platform === 'win32' ? 'two-weeks.exe' : 'two-weeks',
    )
const prefsFile = () => path.join(app.getPath('userData'), 'cli-path.json')
const splitPath = (value: string | null | undefined) => value?.split(path.delimiter) ?? []

async function editUserPath(bin: string, on: boolean) {
    const { command, args, env } = userPathEdit(bin, on)
    try {
        await run(command, args, { env, windowsHide: true, timeout: EDIT_MS })
    } catch (err) {
        console.error('[command-line] PATH not changed:', err)
        throw new AppError('errors.commandLine.failed')
    }
}

async function runAsAdmin(script: string) {
    const prompt = t('settings.commandLineSettings.adminPrompt')
    try {
        // No time limit: it waits on the user's password
        await run('/usr/bin/osascript', ['-e', AS_ADMIN, script, prompt])
        return true
    } catch (err) {
        if (wasCancelled(String((err as { stderr?: string }).stderr))) return false
        console.error('[command-line] links not changed:', err)
        throw new AppError('errors.commandLine.failed')
    }
}

const deps = (): CommandLineDeps => ({
    platform: process.platform,
    packaged: app.isPackaged,
    cliExe: cliExe(),
    prefsFile: prefsFile(),
    otherProfile: userDataOverride() !== null,
    inApplications: () => app.isInApplicationsFolder(),
    searchPath: async () => [...splitPath(await loginShellPath()), ...splitPath(process.env.PATH)],
    editUserPath,
    runAsAdmin,
})

export const GetCommandLine = (): Promise<CommandLineState> => readCommandLine(deps())
export const SetCommandLine = (change: CommandLineChange): Promise<CommandLineState> =>
    changeCommandLine(change, deps())

/** In the background at startup; a failure is logged and tried again next time. */
export function refreshCommandLine() {
    refreshWindowsCommand(deps()).catch((err: unknown) =>
        console.warn('[command-line] not refreshed:', err),
    )
}

/** For the Windows installer's events. Never throws: a failed hook must not fail the install. */
export function handleInstallerEvent(event: string) {
    try {
        runInstallerHook(event, {
            cliExe: cliExe(),
            prefsFile: prefsFile(),
            searchPath: splitPath(process.env.PATH),
            editUserPath: (bin, on) => {
                const { command, args, env } = userPathEdit(bin, on)
                const timeout = on ? HOOK_EDIT_MS.install : HOOK_EDIT_MS.uninstall
                const options = { env, windowsHide: true, timeout }
                const { status, error } = spawnSync(command, args, options)
                // The next start tries again (refreshCommandLine)
                if (status !== 0)
                    console.error(
                        '[command-line] PATH not changed by the installer:',
                        status,
                        error,
                    )
            },
        })
    } catch (err) {
        console.error('[command-line] installer hook failed:', err)
    }
}

/** For a CLI from source or an older version against an install; null in dev, where running from source is the point. */
export const officialCli = () =>
    app.isPackaged ? officialCliNotice(process.platform, cliExe()) : null

/** Beside the asar when packaged, so a CLI can read the file by path. */
export const easterEgg = () =>
    app.isPackaged
        ? path.join(process.resourcesPath, 'easter-egg.png')
        : path.join(app.getAppPath(), 'assets', 'easter-egg.png')
