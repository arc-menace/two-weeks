// Builds the zips the browser stores take, from the files every browser shares: `npm run extension:package`.
// See docs/extension.md.
import { zipSync } from 'fflate'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { REPO } from './native-host-command'

export const STORES = ['chrome', 'edge', 'firefox'] as const
export type Store = (typeof STORES)[number]

type Manifest = {
    version: string
    key?: string
    minimum_chrome_version?: string
    browser_specific_settings?: unknown
    background: { service_worker?: string; scripts?: string[] }
}

/** The shared manifest without what `store` refuses or has no use for. */
export function storeManifest(shared: Manifest, store: Store): Manifest {
    const manifest = { ...shared, background: { ...shared.background } }
    // It fixes an unpacked copy's id. A store gives its own, and Edge's refuses the field
    delete manifest.key
    if (store === 'firefox') {
        delete manifest.background.service_worker
        delete manifest.minimum_chrome_version
    } else {
        // Edge's store refuses it
        delete manifest.background.scripts
        delete manifest.browser_specific_settings
    }
    return manifest
}

/** The zip for `store` of the extension in `folder`, with its manifest at the top as every store wants. */
export function packageExtension(folder: string, store: Store): Uint8Array {
    const files: Record<string, Uint8Array> = {}
    for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
        // Not a hidden file (.DS_Store), nor a zip made by hand in the folder
        if (!entry.isFile() || entry.name.startsWith('.') || entry.name.endsWith('.zip')) continue
        const file = path.join(entry.parentPath, entry.name)
        // A zip's names use / on every system
        files[path.relative(folder, file).split(path.sep).join('/')] = readFileSync(file)
    }
    const shared = JSON.parse(readFileSync(path.join(folder, 'manifest.json'), 'utf8')) as Manifest
    files['manifest.json'] = Buffer.from(JSON.stringify(storeManifest(shared, store), null, 4))
    return zipSync(files)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const folder = path.join(REPO, 'extension/web')
    const { version } = JSON.parse(
        readFileSync(path.join(folder, 'manifest.json'), 'utf8'),
    ) as Manifest
    const out = path.join(REPO, 'out/extension')
    mkdirSync(out, { recursive: true })
    for (const store of STORES) {
        const file = path.join(out, `two-weeks-${store}-${version}.zip`)
        writeFileSync(file, packageExtension(folder, store))
        console.log(file)
    }
}
