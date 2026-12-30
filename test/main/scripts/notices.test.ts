import { readFileSync, readdirSync } from 'node:fs'
import { builtinModules } from 'node:module'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUNDLED, collectPackages } from '../../../scripts/generate-notices'

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..')
const IMPORTS = [
    /^\s*(?:import\b.*|export\b.*|\}\s*)from\s+['"]([^'"]+)['"]/gm,
    /^\s*import\s+['"]([^'"]+)['"]/gm,
    /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g,
    /^\s*@import\s+['"]([^'"]+)['"]/gm,
]

/** The npm packages named by imports under src/, whichever process they run in. */
function importedPackages() {
    const names = new Set<string>()
    for (const entry of readdirSync(path.join(ROOT, 'src'), {
        recursive: true,
        withFileTypes: true,
    })) {
        if (!entry.isFile() || !/\.(ts|vue|css)$/.test(entry.name)) continue
        const text = readFileSync(path.join(entry.parentPath, entry.name), 'utf8')
        for (const pattern of IMPORTS)
            for (const [, specifier] of text.matchAll(pattern)) {
                if (/^(\.|@\/|node:|virtual:)/.test(specifier!)) continue
                const [scope, name] = specifier!.split('/')
                const pkg = scope!.startsWith('@') ? `${scope}/${name}` : scope!
                if (!builtinModules.includes(pkg)) names.add(pkg)
            }
    }
    return names
}

describe('npm notices', () => {
    it('cover every package the app imports, bundled or installed', () => {
        const noticed = new Set(collectPackages().map((pkg) => pkg.name))
        const imported = importedPackages()
        // Guards the scan itself: an empty set would pass the check below
        expect(imported).toContain('vue')
        expect([...imported].filter((name) => !noticed.has(name))).toEqual([])
    })

    it('a bundled package is not also installed into the app', () => {
        const { dependencies } = JSON.parse(
            readFileSync(path.join(ROOT, 'package.json'), 'utf8'),
        ) as { dependencies: Record<string, string> }
        expect(BUNDLED.filter((name) => name in dependencies)).toEqual([])
    })
})
