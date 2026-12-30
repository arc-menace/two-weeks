// Registers this checkout's CLI as the Firefox extension's native messaging host, so the
// extension in extension/web/ can reach the dev app: `npm run extension:firefox`
// (`-- --remove` undoes it). See docs/extension.md.
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { EXTENSION_ID, NATIVE_HOST_NAME } from '../src/cli/nativeHost'
import { DEMO_PROFILE, devProfileDir } from '../src/rpc/paths'
import { nativeHostCommand, nativeHostScript, REPO } from './native-host-command'

const WINDOWS = process.platform === 'win32'
const REGISTRY_KEY = `HKCU\\Software\\Mozilla\\NativeMessagingHosts\\${NATIVE_HOST_NAME}`

// Beside the dev profile: gitignored, and the wrapper is this checkout's alone.
const hostDir = path.join(devProfileDir(REPO, DEMO_PROFILE), 'firefox-host')
const wrapper = path.join(hostDir, WINDOWS ? 'two-weeks-host.bat' : 'two-weeks-host.sh')

/** Where Firefox looks for the manifest; on Windows the registry points at it instead. */
function manifestPath() {
    const name = `${NATIVE_HOST_NAME}.json`
    if (WINDOWS) return path.join(hostDir, name)
    return process.platform === 'darwin'
        ? path.join(os.homedir(), 'Library/Application Support/Mozilla/NativeMessagingHosts', name)
        : path.join(os.homedir(), '.mozilla/native-messaging-hosts', name)
}

function install() {
    mkdirSync(hostDir, { recursive: true })
    // Without `@echo off` cmd would print the command into the message stream.
    writeFileSync(wrapper, WINDOWS ? `@echo off\r\n${nativeHostCommand()}\r\n` : nativeHostScript())
    if (!WINDOWS) chmodSync(wrapper, 0o755)

    const manifest = manifestPath()
    mkdirSync(path.dirname(manifest), { recursive: true })
    writeFileSync(
        manifest,
        JSON.stringify(
            {
                name: NATIVE_HOST_NAME,
                description: 'two weeks: saves job listings from the browser',
                path: wrapper,
                type: 'stdio',
                allowed_extensions: [EXTENSION_ID],
            },
            null,
            4,
        ),
    )
    if (WINDOWS) {
        execFileSync('reg', ['add', REGISTRY_KEY, '/ve', '/t', 'REG_SZ', '/d', manifest, '/f'])
    }
    console.log(`Registered ${NATIVE_HOST_NAME} for Firefox: ${manifest}`)
    console.log(
        `Now load ${path.join(REPO, 'extension/web/manifest.json')} from about:debugging > This Firefox > Load Temporary Add-on.`,
    )
}

function remove() {
    if (WINDOWS) {
        try {
            execFileSync('reg', ['delete', REGISTRY_KEY, '/f'], { stdio: 'ignore' })
        } catch {
            // Not registered.
        }
    }
    rmSync(manifestPath(), { force: true })
    rmSync(hostDir, { recursive: true, force: true })
    console.log(`Removed ${NATIVE_HOST_NAME}.`)
}

if (process.argv.includes('--remove')) remove()
else install()
