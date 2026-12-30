// The electron side of the Safari extension: this install's paths, Safari's version and the addon that opens
// Safari's settings. The rules are in main/safari/.
import { app } from 'electron'
import { execFile } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import { promisify } from 'node:util'
import { SAFARI_EXTENSION_ID, type SafariExtensionState } from '../../shared/safariExtension'
import { AppError } from '../handlers/shared'
import {
    readSafariExtension,
    refreshHostScript,
    type SafariExtensionDeps,
} from '../safari/safariExtension'

const run = promisify(execFile)

const SAFARI_PLIST = '/Applications/Safari.app/Contents/Info.plist'

async function safariVersion() {
    try {
        const args = ['-extract', 'CFBundleShortVersionString', 'raw', SAFARI_PLIST]
        return (await run('/usr/bin/plutil', args)).stdout.trim()
    } catch (err) {
        console.warn('[safari] version not read:', err)
        return null
    }
}

const deps = (): SafariExtensionDeps => ({
    platform: process.platform,
    packaged: app.isPackaged,
    cliExe: path.join(process.resourcesPath, 'cli', 'two-weeks'),
    homeDir: app.getPath('home'),
    inApplications: () => app.isInApplicationsFolder(),
    safariVersion,
})

export const GetSafariExtension = (): Promise<SafariExtensionState> => readSafariExtension(deps())

type SettingsAddon = { openSettings: (extensionId: string) => Promise<void> }

export async function OpenSafariExtensionSettings(): Promise<void> {
    try {
        const file = path.join(process.resourcesPath, 'safari', 'settings.node')
        const addon = createRequire(file)(file) as SettingsAddon
        await addon.openSettings(SAFARI_EXTENSION_ID)
    } catch (err) {
        console.error('[safari] settings not opened:', err)
        throw new AppError('errors.safariExtension.settingsNotOpened')
    }
}

/** In the background at startup; a failure is logged and tried again next time. */
export function refreshSafariExtension() {
    refreshHostScript(deps()).catch((err: unknown) =>
        console.warn('[safari] host script not written:', err),
    )
}
