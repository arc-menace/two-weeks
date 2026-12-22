// Dev runs the stock Electron.app from node_modules, which carries Electron's icon. This
// compiles assets/app-icon/icon-dev.icon the way @electron/packager does and puts the result in
// that bundle, so the Dock shows the app's icon, tagged as dev, with its dark and tinted appearances.
// Run by Forge's preStart hook. Reinstalling Electron undoes it; the next start redoes it.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
    copyFileSync,
    cpSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    readdirSync,
    rmSync,
    statSync,
    utimesSync,
    writeFileSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { appIconName } from '../src/shared/buildChannel'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ICON = path.join(ROOT, `assets/app-icon/${appIconName('dev')}.icon`)
const ELECTRON_APP = path.join(ROOT, 'node_modules/electron/dist/Electron.app')
// Part of the stamp, so changing them recompiles.
const ACTOOL_FLAGS = [
    '--output-format',
    'human-readable-text',
    '--app-icon',
    'Icon',
    '--include-all-app-icons',
    '--enable-on-demand-resources',
    'NO',
    '--development-region',
    'en',
    '--target-device',
    'mac',
    '--minimum-deployment-target',
    '26.0',
    '--platform',
    'macosx',
]

// Part of the stamp too, so switching Xcode retries a failed compile.
function developerDir(): string {
    return (
        process.env.DEVELOPER_DIR ??
        spawnSync('xcode-select', ['-p'], { encoding: 'utf8' }).stdout?.trim() ??
        ''
    )
}

function hashIcon(): string {
    const hash = createHash('sha256').update(ACTOOL_FLAGS.join(' ')).update(developerDir())
    const files = readdirSync(ICON, { recursive: true, encoding: 'utf8' }).sort()
    for (const file of files) {
        const full = path.join(ICON, file)
        if (!statSync(full).isFile()) continue
        hash.update(file).update(readFileSync(full))
    }
    return hash.digest('hex')
}

export function patchDevAppIcon() {
    if (process.platform !== 'darwin' || !existsSync(ICON) || !existsSync(ELECTRON_APP)) return
    const resources = path.join(ELECTRON_APP, 'Contents', 'Resources')
    const stamp = path.join(resources, 'two-weeks-icon.sha256')
    const hash = hashIcon()
    const failed = `failed ${hash}`
    const stamped = existsSync(stamp) ? readFileSync(stamp, 'utf8') : ''
    if (stamped === hash || stamped === failed) return

    const tmp = mkdtempSync(path.join(os.tmpdir(), 'two-weeks-dev-icon-'))
    try {
        // actool names the catalog's icon after the .icon file.
        const icon = path.join(tmp, 'Icon.icon')
        const out = path.join(tmp, 'out')
        cpSync(ICON, icon, { recursive: true })
        mkdirSync(out)
        const result = spawnSync(
            'actool',
            [
                icon,
                '--compile',
                out,
                '--output-partial-info-plist',
                path.join(out, 'info.plist'),
                ...ACTOOL_FLAGS,
            ],
            { encoding: 'utf8' },
        )
        if (result.status !== 0) {
            const reason = result.error?.message ?? `${result.stderr}${result.stdout}`.trim()
            console.warn(
                `[dev icon] actool failed, the Dock keeps Electron's icon. Not retried until the .icon or selected Xcode changes: ${reason}`,
            )
            writeFileSync(stamp, failed)
            return
        }
        copyFileSync(path.join(out, 'Assets.car'), path.join(resources, 'Assets.car'))
        const plist = path.join(ELECTRON_APP, 'Contents', 'Info.plist')
        if (
            spawnSync('plutil', ['-replace', 'CFBundleIconName', '-string', 'Icon', plist]).status
        ) {
            console.warn(`[dev icon] could not set CFBundleIconName in ${plist}`)
            return
        }
        // The Dock caches icons per bundle and looks again when the bundle is newer.
        const now = new Date()
        utimesSync(ELECTRON_APP, now, now)
        writeFileSync(stamp, hash)
        console.log(`[dev icon] put ${path.basename(ICON)} in the dev Electron.app`)
    } finally {
        rmSync(tmp, { recursive: true, force: true })
    }
}
