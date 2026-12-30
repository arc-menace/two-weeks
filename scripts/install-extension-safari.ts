// Builds the Safari extension in an app of its own for this checkout, and sets up the script its handler
// runs to reach this checkout's CLI: `npm run extension:safari` (`-- --remove` undoes it). The installed app
// carries the extension itself. macOS only. See docs/extension.md.
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DEMO_PROFILE, devProfileDir } from '../src/rpc/paths'
import { SAFARI_HOST_SCRIPT } from '../src/shared/safariExtension'
import {
    buildSafariExtension,
    bundlePlist,
    compileSwift,
    signLocally,
    writePlist,
} from './build-safari-extension'
import { nativeHostScript, REPO } from './native-host-command'

// Not the installed app's ids, so both extensions can be in Safari at once
const APP_ID = 'net.two-weeks.safari'
/** The app's main.swift repeats this (a test pins it). */
const DEV_EXTENSION_ID = `${APP_ID}.extension`
const { version } = JSON.parse(
    readFileSync(path.join(REPO, 'extension/web/manifest.json'), 'utf8'),
) as { version: string }

// Beside the dev profile: gitignored, and the build is this checkout's alone.
const app = path.join(devProfileDir(REPO, DEMO_PROFILE), 'safari', 'two weeks for Safari.app')
/** The one folder a sandboxed process may run scripts from, outside its sandbox. */
const scripts = path.join(os.homedir(), 'Library/Application Scripts', DEV_EXTENSION_ID)
const LSREGISTER =
    '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister'

const run = (command: string, args: string[]) => execFileSync(command, args, { stdio: 'inherit' })

function build() {
    rmSync(app, { recursive: true, force: true })
    const { arch } = process
    const appex = path.join(app, 'Contents/PlugIns/Extension.appex')
    buildSafariExtension({ root: REPO, appex, id: DEV_EXTENSION_ID, version, arch })

    const executable = 'two-weeks-safari'
    const name = 'two weeks for Safari'
    writePlist(path.join(app, 'Contents/Info.plist'), {
        ...bundlePlist({ id: APP_ID, name, executable, type: 'APPL', version }),
        NSPrincipalClass: 'NSApplication',
    })
    const source = path.join(REPO, 'extension/safari/DevApp/main.swift')
    compileSwift(source, path.join(app, 'Contents/MacOS', executable), arch, [])

    signLocally(appex)
    signLocally(app)
}

function install() {
    if (process.platform !== 'darwin') throw new Error('Safari extensions build only on macOS.')
    build()
    mkdirSync(scripts, { recursive: true })
    const host = path.join(scripts, SAFARI_HOST_SCRIPT)
    writeFileSync(host, nativeHostScript())
    chmodSync(host, 0o755)
    run(LSREGISTER, ['-f', app])
    console.log(`Built ${app}`)
    // Opening it registers the extension with Safari and says how to turn it on.
    run('open', [app])
}

function remove() {
    try {
        run(LSREGISTER, ['-u', app])
    } catch {
        // Not registered.
    }
    rmSync(path.dirname(app), { recursive: true, force: true })
    rmSync(scripts, { recursive: true, force: true })
    console.log('Removed the Safari extension.')
}

if (process.argv.includes('--remove')) remove()
else install()
