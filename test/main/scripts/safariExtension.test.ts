// What the Safari build makes of the shared extension, and how a release signs it. Compiling the Swift needs a
// Mac and is too slow for a unit test; the release workflow checks the signed result (docs/extension.md).
import { mkdtempSync, readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, it } from 'vitest'
import { safariSigning, writeResources } from '../../../scripts/build-safari-extension'

const ROOT = path.resolve(__dirname, '../../..')
const APPEX = '/out/two-weeks.app/Contents/PlugIns/two weeks.appex'

function build() {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'two-weeks-safari-'))
    writeResources(ROOT, dir)
    return (file: string) => readFileSync(path.join(dir, file))
}

it('leaves out what only Firefox or Chrome reads', () => {
    const manifest = JSON.parse(build()('manifest.json').toString('utf8')) as { background: object }
    for (const key of ['browser_specific_settings', 'key', 'minimum_chrome_version'])
        expect(manifest).not.toHaveProperty(key)
    expect(manifest.background).toEqual({ scripts: ['background.js'], persistent: false })
})

it('is the same each time, which the universal merge needs of both halves', () => {
    const [one, two] = [build(), build()]
    for (const file of ['manifest.json', 'icons/icon-16.png', 'icons/icon-128.png'])
        expect(one(file).equals(two(file))).toBe(true)
})

it('sandboxes the extension and nothing else', () => {
    const { ignore, optionsForFile } = safariSigning
    expect(optionsForFile(`${APPEX}/Contents/MacOS/Extension`)).toEqual({
        entitlements: ['com.apple.security.app-sandbox'],
    })
    expect(optionsForFile('/out/two-weeks.app')).toEqual({})
    expect(ignore(`${APPEX}/Contents/Resources/icons/icon-16.png`)).toBe(true)
    expect(ignore(`${APPEX}/Contents/MacOS/Extension`)).toBe(false)
})
