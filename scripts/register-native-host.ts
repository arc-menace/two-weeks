// Registers this checkout's CLI as the browser extension's native messaging host, and undoes it.
// Shared by the Firefox and the Chrome and Edge setup scripts. See docs/extension.md.
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { NATIVE_HOST_NAME } from '../src/cli/nativeHost'
import { DEMO_PROFILE, devProfileDir } from '../src/rpc/paths'
import { nativeHostCommand, nativeHostScript, REPO } from './native-host-command'

const WINDOWS = process.platform === 'win32'

/** Where one browser looks for host manifests; on Windows a registry key points at the file instead. */
export type Browser = {
    name: string
    /** Under HKCU\Software. */
    registry: string
    /** Under the home folder. */
    mac: string
    linux: string
}

/** Who may start the host: Firefox and Chromium name the field differently. */
type Allowed = { allowed_extensions: string[] } | { allowed_origins: string[] }

const registryKey = (browser: Browser) =>
    `HKCU\\Software\\${browser.registry}\\NativeMessagingHosts\\${NATIVE_HOST_NAME}`

/** Beside the dev profile: gitignored, and the wrapper is this checkout's alone. */
const hostDir = (folder: string) => path.join(devProfileDir(REPO, DEMO_PROFILE), folder)

function manifestPath(browser: Browser, folder: string) {
    const name = `${NATIVE_HOST_NAME}.json`
    if (WINDOWS) return path.join(hostDir(folder), name)
    const dir = process.platform === 'darwin' ? browser.mac : browser.linux
    return path.join(os.homedir(), dir, name)
}

export function installHost(folder: string, browsers: Browser[], allowed: Allowed) {
    const dir = hostDir(folder)
    const wrapper = path.join(dir, WINDOWS ? 'two-weeks-host.bat' : 'two-weeks-host.sh')
    mkdirSync(dir, { recursive: true })
    // Without `@echo off` cmd would print the command into the message stream.
    writeFileSync(wrapper, WINDOWS ? `@echo off\r\n${nativeHostCommand()}\r\n` : nativeHostScript())
    if (!WINDOWS) chmodSync(wrapper, 0o755)

    const manifest = {
        name: NATIVE_HOST_NAME,
        description: 'two weeks: saves job listings from the browser',
        path: wrapper,
        type: 'stdio',
        ...allowed,
    }
    for (const browser of browsers) {
        const file = manifestPath(browser, folder)
        mkdirSync(path.dirname(file), { recursive: true })
        writeFileSync(file, JSON.stringify(manifest, null, 4))
        if (WINDOWS) {
            const key = registryKey(browser)
            execFileSync('reg', ['add', key, '/ve', '/t', 'REG_SZ', '/d', file, '/f'])
        }
        console.log(`Registered ${NATIVE_HOST_NAME} for ${browser.name}: ${file}`)
    }
}

export function removeHost(folder: string, browsers: Browser[]) {
    for (const browser of browsers) {
        if (WINDOWS) {
            try {
                execFileSync('reg', ['delete', registryKey(browser), '/f'], { stdio: 'ignore' })
            } catch {
                // Not registered.
            }
        }
        rmSync(manifestPath(browser, folder), { force: true })
        console.log(`Removed ${NATIVE_HOST_NAME} for ${browser.name}.`)
    }
    rmSync(hostDir(folder), { recursive: true, force: true })
}
