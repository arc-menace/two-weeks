// Builds the Safari extension from extension/web/ and extension/safari/: for the packaged app (Forge's
// packageAfterCopy hook) and for a checkout (install-extension-safari.ts). macOS only. See docs/extension.md.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** What Electron itself needs. */
export const MIN_MACOS = '13.0'
const SANDBOX = 'com.apple.security.app-sandbox'

const run = (command: string, args: string[]) => execFileSync(command, args, { stdio: 'inherit' })

/** `process.arch`'s name for an arch, as Apple's compilers spell it. */
const target = (arch: string) => `${arch === 'x64' ? 'x86_64' : 'arm64'}-apple-macos${MIN_MACOS}`

/** Writes a property list, going through JSON so plutil does the escaping. */
export function writePlist(file: string, value: unknown) {
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify(value))
    run('plutil', ['-convert', 'xml1', file])
}

export const bundlePlist = (bundle: {
    id: string
    name: string
    executable: string
    type: string
    version: string
}) => ({
    CFBundleIdentifier: bundle.id,
    CFBundleName: bundle.name,
    CFBundleDisplayName: bundle.name,
    CFBundleExecutable: bundle.executable,
    CFBundlePackageType: bundle.type,
    CFBundleShortVersionString: bundle.version,
    CFBundleVersion: bundle.version,
    LSMinimumSystemVersion: MIN_MACOS,
})

export function compileSwift(source: string, output: string, arch: string, extraArgs: string[]) {
    mkdirSync(path.dirname(output), { recursive: true })
    const args = ['-O', '-target', target(arch), ...extraArgs, source, '-o', output]
    run('xcrun', ['--sdk', 'macosx', 'swiftc', ...args])
}

/** The shared extension, without what only Firefox or Chrome reads, and with a background page that isn't
 *  persistent, as Safari wants. */
export function writeResources(root: string, resources: string) {
    cpSync(path.join(root, 'extension/web'), resources, { recursive: true })
    const manifestFile = path.join(resources, 'manifest.json')
    const manifest = JSON.parse(readFileSync(manifestFile, 'utf8')) as Record<string, unknown>
    delete manifest.browser_specific_settings
    delete manifest.key
    delete manifest.minimum_chrome_version
    manifest.background = { scripts: ['background.js'], persistent: false }
    writeFileSync(manifestFile, JSON.stringify(manifest, null, 4))
}

/** Writes the unsigned extension to `appex`. */
export function buildSafariExtension(options: {
    /** The repo. */
    root: string
    appex: string
    id: string
    version: string
    arch: string
}) {
    const { root, appex, id, version, arch } = options
    rmSync(appex, { recursive: true, force: true })
    const executable = 'Extension'
    writePlist(path.join(appex, 'Contents/Info.plist'), {
        ...bundlePlist({ id, name: 'two weeks', executable, type: 'XPC!', version }),
        NSHumanReadableDescription: "Save the job listing you're looking at to two weeks.",
        NSExtension: {
            NSExtensionPointIdentifier: 'com.apple.Safari.web-extension',
            NSExtensionPrincipalClass: 'SafariWebExtensionHandler',
        },
    })
    compileSwift(
        path.join(root, 'extension/safari/Extension/SafariWebExtensionHandler.swift'),
        path.join(appex, 'Contents/MacOS', executable),
        arch,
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
    writeResources(root, path.join(appex, 'Contents/Resources'))
}

/** The addon through which the app opens Safari's settings. */
export function buildSettingsAddon(root: string, output: string, arch: string) {
    mkdirSync(path.dirname(output), { recursive: true })
    const source = path.join(root, 'extension/safari/App/settings.m')
    const args = ['-O2', '-fobjc-arc', '-Wall', '-Werror', '-target', target(arch), '-bundle']
    const frameworks = ['-framework', 'Foundation', '-framework', 'SafariServices']
    // Node-API's functions are found in the app that loads it
    const late = ['-Wl,-undefined,dynamic_lookup']
    run('xcrun', [
        '--sdk',
        'macosx',
        'clang',
        ...args,
        ...frameworks,
        ...late,
        source,
        '-o',
        output,
    ])
}

/** Signs a sandboxed bundle to run on this Mac only, which Safari loads with Allow unsigned extensions on. */
export function signLocally(bundle: string) {
    const work = mkdtempSync(path.join(os.tmpdir(), 'two-weeks-entitlements-'))
    try {
        const entitlements = path.join(work, 'sandbox.plist')
        writePlist(entitlements, { [SANDBOX]: true })
        run('codesign', ['--force', '--sign', '-', '--entitlements', entitlements, bundle])
    } finally {
        rmSync(work, { recursive: true, force: true })
    }
}

/** For a release's osxSign: Safari loads only a sandboxed extension, and the app itself has no sandbox.
 *  osx-sign signs every binary file by itself, so the extension's icons are left to its own seal. */
export const safariSigning = {
    ignore: (file: string) => file.includes('.appex/Contents/Resources/'),
    optionsForFile: (file: string) => (file.includes('.appex/') ? { entitlements: [SANDBOX] } : {}),
}
