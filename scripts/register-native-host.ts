// Registers this checkout's CLI as the browser extension's native messaging host, and undoes it.
// Shared by the Firefox and the Chrome and Edge setup scripts. See docs/extension.md.
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
    foundDefault,
    hostManifest,
    manifestInHome,
    regArgs,
    registryKey,
} from '../src/main/browsers/hostManifest'
import { DEMO_PROFILE, devProfileDir } from '../src/rpc/paths'
import { BROWSER_NAMES, NATIVE_HOST_NAME, type Browser } from '../src/shared/browserExtension'
import { nativeHostCommand, nativeHostScript, REPO } from './native-host-command'

const WINDOWS = process.platform === 'win32'

/** Chrome and Edge share one wrapper and, on Windows, one manifest. */
export const CHROMIUM_HOST_FOLDER = 'chrome-host'

/** Beside the dev profile: gitignored, and the wrapper is this checkout's alone. */
const hostDir = (folder: string) => path.join(devProfileDir(REPO, DEMO_PROFILE), folder)

const wrapperPath = (folder: string) =>
    path.join(hostDir(folder), WINDOWS ? 'two-weeks-host.bat' : 'two-weeks-host.sh')

/** The manifest the setup wrote for `browser`. */
export const manifestPath = (browser: Browser, folder: string) =>
    WINDOWS
        ? path.join(hostDir(folder), `${NATIVE_HOST_NAME}.json`)
        : manifestInHome(browser, os.homedir(), process.platform)

export function installHost(folder: string, browsers: Browser[]) {
    const wrapper = wrapperPath(folder)
    mkdirSync(path.dirname(wrapper), { recursive: true })
    // Without `@echo off` cmd would print the command into the message stream.
    writeFileSync(wrapper, WINDOWS ? `@echo off\r\n${nativeHostCommand()}\r\n` : nativeHostScript())
    if (!WINDOWS) chmodSync(wrapper, 0o755)

    for (const browser of browsers) {
        const file = manifestPath(browser, folder)
        mkdirSync(path.dirname(file), { recursive: true })
        writeFileSync(file, hostManifest(browser, wrapper))
        if (WINDOWS) execFileSync('reg', regArgs.set(registryKey(browser), file))
        console.log(`Registered ${NATIVE_HOST_NAME} for ${BROWSER_NAMES[browser]}: ${file}`)
    }
}

/** Whether the browser still starts this checkout, rather than the installed app or another checkout. */
export function isRegistered(browser: Browser, folder: string) {
    const file = manifestPath(browser, folder)
    try {
        if (!WINDOWS)
            return readFileSync(file, 'utf8').includes(JSON.stringify(wrapperPath(folder)))
        const key = registryKey(browser)
        const query = (args: string[]) =>
            execFileSync('reg', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
        return foundDefault(query(regArgs.find(key, file)), query(regArgs.show(key)))
    } catch {
        return false
    }
}

export function removeHost(folder: string, browsers: Browser[]) {
    for (const browser of browsers) {
        if (!isRegistered(browser, folder)) {
            console.log(`${BROWSER_NAMES[browser]} isn't set up for this checkout.`)
            continue
        }
        if (WINDOWS) execFileSync('reg', regArgs.remove(registryKey(browser)))
        else rmSync(manifestPath(browser, folder), { force: true })
        console.log(`Removed ${NATIVE_HOST_NAME} for ${BROWSER_NAMES[browser]}.`)
    }
    rmSync(hostDir(folder), { recursive: true, force: true })
}
