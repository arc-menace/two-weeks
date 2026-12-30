// Settings > "Safari extension", and the script through which the extension reaches the app. Electron-free;
// main/app/safariExtension.ts passes what it needs. See docs/extension.md.
import { chmodSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import {
    isOldSafari,
    SAFARI_EXTENSION_ID,
    SAFARI_HOST_SCRIPT,
    type SafariExtensionState,
} from '../../shared/safariExtension'
import { writeAtomic } from '../atomicWrite'
import { quoted } from '../commandLine/macCommand'

export type SafariExtensionDeps = {
    platform: NodeJS.Platform
    packaged: boolean
    /** The shipped CLI, in resources/cli/. */
    cliExe: string
    homeDir: string
    inApplications: () => boolean
    /** Null when it can't be read. */
    safariVersion: () => Promise<string | null>
}

const hostScriptText = (cliExe: string) => `#!/bin/sh\nexec ${quoted(cliExe)} native-host\n`

/** In the one folder the sandboxed extension may run a script from, outside its sandbox. */
export const hostScriptFile = (homeDir: string) =>
    path.join(homeDir, 'Library/Application Scripts', SAFARI_EXTENSION_ID, SAFARI_HOST_SCRIPT)

export async function readSafariExtension(
    deps: SafariExtensionDeps,
): Promise<SafariExtensionState> {
    if (deps.platform !== 'darwin' || !deps.packaged) return { kind: 'unsupported' }
    if (!deps.inApplications()) return { kind: 'moveToApplications' }
    const version = await deps.safariVersion()
    // An unreadable version gets the button, since most Macs can use it
    return version && isOldSafari(version) ? { kind: 'oldSafari', version } : { kind: 'ready' }
}

function isCurrent(file: string, text: string) {
    try {
        return readFileSync(file, 'utf8') === text && (statSync(file).mode & 0o111) === 0o111
    } catch {
        return false
    }
}

/** Points the extension's script at this copy's CLI. True when it had to change. */
export async function refreshHostScript(deps: SafariExtensionDeps): Promise<boolean> {
    // A copy on a disk image mustn't take the script from the installed one
    if (deps.platform !== 'darwin' || !deps.packaged || !deps.inApplications()) return false
    const file = hostScriptFile(deps.homeDir)
    const text = hostScriptText(deps.cliExe)
    if (isCurrent(file, text)) return false
    await writeAtomic(file, text, { makeFolder: true })
    chmodSync(file, 0o755)
    return true
}
