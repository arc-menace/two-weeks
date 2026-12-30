// The store zips of the browser extension: what each store refuses is left out, and nothing else changes.
import { strFromU8, unzipSync } from 'fflate'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { packageExtension, STORES, type Store } from '../../../scripts/package-extension'

const folder = path.join(__dirname, '../../../extension/web')
const shared = JSON.parse(readFileSync(path.join(folder, 'manifest.json'), 'utf8')) as Record<
    string,
    unknown
>

function unzipped(store: Store) {
    const files = unzipSync(packageExtension(folder, store))
    const manifest = JSON.parse(strFromU8(files['manifest.json']!)) as Record<string, unknown>
    return { files, manifest }
}

/** Every file path a manifest names, however deep. */
function filesNamed(value: unknown): string[] {
    if (typeof value === 'string') return /\.(js|html|png)$/.test(value) ? [value] : []
    return value && typeof value === 'object' ? Object.values(value).flatMap(filesNamed) : []
}

describe.each(STORES)('the %s zip', (store) => {
    it('has every file its manifest names, and no key', () => {
        const { files, manifest } = unzipped(store)
        const named = filesNamed(manifest)
        expect(named).toContain('background.js')
        for (const file of named) expect(Object.keys(files)).toContain(file)
        expect(manifest).not.toHaveProperty('key')
    })

    it('keeps the name, version and permissions', () => {
        const { name, version, permissions } = shared
        expect(unzipped(store).manifest).toMatchObject({ name, version, permissions })
    })
})

it.each(['chrome', 'edge'] as const)("%s gets no field that is Firefox's", (store) => {
    const { manifest } = unzipped(store)
    expect(manifest.background).toEqual({ service_worker: 'background.js' })
    expect(manifest).not.toHaveProperty('browser_specific_settings')
    expect(manifest).toHaveProperty('minimum_chrome_version')
})

it("Firefox gets its id and no field that is Chrome's", () => {
    const { manifest } = unzipped('firefox')
    expect(manifest.background).toEqual({ scripts: ['background.js'] })
    expect(manifest.browser_specific_settings).toEqual(shared.browser_specific_settings)
    expect(manifest).not.toHaveProperty('minimum_chrome_version')
})
