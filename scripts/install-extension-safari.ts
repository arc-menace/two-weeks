// Builds the Safari extension's app from extension/web/ and extension/safari/, and sets up the
// script its handler runs to reach this checkout's CLI: `npm run extension:safari`
// (`-- --remove` undoes it). macOS only. See docs/extension.md.
import { execFileSync } from 'node:child_process'
import {
    chmodSync,
    cpSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DEMO_PROFILE, devProfileDir } from '../src/rpc/paths'
import { nativeHostScript, REPO } from './native-host-command'

const APP_ID = 'net.two-weeks.safari'
/** The app's main.swift repeats this (a test pins it). */
const SAFARI_EXTENSION_ID = `${APP_ID}.extension`
/** The handler repeats this (a test pins it). */
const HOST_SCRIPT = 'two-weeks-host'
const MIN_MACOS = '14.0'
const VERSION = (
    JSON.parse(readFileSync(path.join(REPO, 'extension/web/manifest.json'), 'utf8')) as {
        version: string
    }
).version

const SOURCES = path.join(REPO, 'extension/safari')
// Beside the dev profile: gitignored, and the build is this checkout's alone.
const app = path.join(devProfileDir(REPO, DEMO_PROFILE), 'safari', 'two weeks for Safari.app')
const appex = path.join(app, 'Contents/PlugIns/Extension.appex')
/** The one folder a sandboxed process may run scripts from, outside its sandbox. */
const scripts = path.join(os.homedir(), 'Library/Application Scripts', SAFARI_EXTENSION_ID)
const LSREGISTER =
    '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister'

const run = (command: string, args: string[]) => execFileSync(command, args, { stdio: 'inherit' })

/** Writes a property list, going through JSON so plutil does the escaping. */
function writePlist(file: string, value: unknown) {
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify(value))
    run('plutil', ['-convert', 'xml1', file])
}

const bundle = (id: string, name: string, executable: string, type: string) => ({
    CFBundleIdentifier: id,
    CFBundleName: name,
    CFBundleDisplayName: name,
    CFBundleExecutable: executable,
    CFBundlePackageType: type,
    CFBundleShortVersionString: VERSION,
    CFBundleVersion: '1',
    LSMinimumSystemVersion: MIN_MACOS,
})

function compile(sources: string[], output: string, extraArgs: string[]) {
    const arch = process.arch === 'arm64' ? 'arm64' : 'x86_64'
    mkdirSync(path.dirname(output), { recursive: true })
    run('xcrun', [
        '--sdk',
        'macosx',
        'swiftc',
        '-O',
        '-target',
        `${arch}-apple-macos${MIN_MACOS}`,
        ...extraArgs,
        ...sources,
        '-o',
        output,
    ])
}

/** Safari wants raster icons, so the extension's SVG is drawn at each size it lists. */
function drawIcons(resources: string, sizes: number[]) {
    const scratch = mkdtempSync(path.join(os.tmpdir(), 'two-weeks-icons-'))
    try {
        for (const size of sizes) {
            const out = path.join(scratch, String(size))
            mkdirSync(out)
            execFileSync(
                'qlmanage',
                ['-t', '-s', String(size), '-o', out, path.join(resources, 'icons/icon.svg')],
                {
                    stdio: 'ignore',
                },
            )
            cpSync(path.join(out, 'icon.svg.png'), path.join(resources, `icons/icon-${size}.png`))
        }
    } finally {
        rmSync(scratch, { recursive: true, force: true })
    }
}

/** The shared extension, with what only Firefox reads swapped for what Safari needs. */
function writeResources(resources: string) {
    cpSync(path.join(REPO, 'extension/web'), resources, { recursive: true })
    const sizes = [16, 32, 48, 96, 128]
    drawIcons(resources, sizes)
    const manifestFile = path.join(resources, 'manifest.json')
    const manifest = JSON.parse(readFileSync(manifestFile, 'utf8')) as Record<string, unknown> & {
        action: Record<string, unknown>
    }
    delete manifest.browser_specific_settings
    const icons = Object.fromEntries(sizes.map((size) => [String(size), `icons/icon-${size}.png`]))
    manifest.icons = icons
    manifest.action.default_icon = icons
    manifest.background = { scripts: ['background.js'], persistent: false }
    writeFileSync(manifestFile, JSON.stringify(manifest, null, 4))
}

function entitlements(name: string) {
    const file = path.join(path.dirname(app), `${name}.entitlements`)
    writePlist(file, { 'com.apple.security.app-sandbox': true })
    return file
}

function build() {
    rmSync(app, { recursive: true, force: true })

    writePlist(path.join(appex, 'Contents/Info.plist'), {
        ...bundle(SAFARI_EXTENSION_ID, 'two weeks', 'Extension', 'XPC!'),
        NSHumanReadableDescription: "Save the job listing you're looking at to two weeks.",
        NSExtension: {
            NSExtensionPointIdentifier: 'com.apple.Safari.web-extension',
            NSExtensionPrincipalClass: 'SafariWebExtensionHandler',
        },
    })
    compile(
        [path.join(SOURCES, 'Extension/SafariWebExtensionHandler.swift')],
        path.join(appex, 'Contents/MacOS/Extension'),
        [
            // Swift takes a lone file for a script and sets its globals in `main`, which an extension never runs
            '-parse-as-library',
            '-application-extension',
            '-Xlinker',
            '-e',
            '-Xlinker',
            '_NSExtensionMain',
        ],
    )
    writeResources(path.join(appex, 'Contents/Resources'))

    writePlist(path.join(app, 'Contents/Info.plist'), {
        ...bundle(APP_ID, 'two weeks for Safari', 'two-weeks-safari', 'APPL'),
        NSPrincipalClass: 'NSApplication',
    })
    compile(
        [path.join(SOURCES, 'App/main.swift')],
        path.join(app, 'Contents/MacOS/two-weeks-safari'),
        [],
    )

    // Signed to run locally: Safari loads it once Allow unsigned extensions is on.
    run('codesign', ['--force', '--sign', '-', '--entitlements', entitlements('extension'), appex])
    run('codesign', ['--force', '--sign', '-', '--entitlements', entitlements('app'), app])
}

function install() {
    if (process.platform !== 'darwin') throw new Error('Safari extensions build only on macOS.')
    build()
    mkdirSync(scripts, { recursive: true })
    const host = path.join(scripts, HOST_SCRIPT)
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
