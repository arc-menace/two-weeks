// The electron side of Settings > "Browser extension": this install's paths and reg.exe. The rules are in
// main/browsers/.
import { app } from 'electron'
import { execFile, spawnSync } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'
import type { BrowserChange, BrowserConnections } from '../../shared/browserExtension'
import {
    changeBrowser,
    readBrowsers,
    refreshBrowsers,
    runBrowserHook,
    type BrowserDeps,
} from '../browsers/browserConnections'
import { cliExe } from './commandLine'

const run = promisify(execFile)

const REG_MS = 5000
/** For all of an uninstall hook's calls together: Squirrel kills it after 10 seconds, shared with the PATH edit. */
const HOOK_REG_MS = 3000
const regExe = () => path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'reg.exe')

async function reg(args: string[]) {
    try {
        const { stdout } = await run(regExe(), args, { windowsHide: true, timeout: REG_MS })
        return stdout
    } catch {
        return null
    }
}

const deps = (): BrowserDeps => ({
    platform: process.platform,
    packaged: app.isPackaged,
    cliExe: cliExe(),
    home: app.getPath('home'),
    inApplications: () => app.isInApplicationsFolder(),
    reg,
})

export const GetBrowserConnections = (): Promise<BrowserConnections> => readBrowsers(deps())
export const SetBrowserConnection = (change: BrowserChange): Promise<BrowserConnections> =>
    changeBrowser(change, deps())

/** At startup; a failure is logged and tried again next time. */
export function refreshBrowserConnections() {
    try {
        refreshBrowsers(deps())
    } catch (err) {
        console.warn('[browsers] connections not refreshed:', err)
    }
}

/** For the Windows installer's events. Never throws: a failed hook must not fail the install. */
export function handleBrowserInstallerEvent(event: string) {
    const deadline = Date.now() + HOOK_REG_MS
    try {
        runBrowserHook(event, {
            platform: process.platform,
            cliExe: cliExe(),
            home: app.getPath('home'),
            reg: (args) => {
                // At least 1, since 0 means no limit
                const timeout = Math.max(1, deadline - Date.now())
                const { status, error, stdout } = spawnSync(regExe(), args, {
                    windowsHide: true,
                    timeout,
                    encoding: 'utf8',
                })
                // A search that finds nothing is no error; one that didn't finish is
                if (error) console.error('[browsers] reg.exe failed in the installer hook:', error)
                return status === 0 ? stdout : null
            },
        })
    } catch (err) {
        console.error('[browsers] installer hook failed:', err)
    }
}
