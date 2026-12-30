import { readFileSync, readdirSync } from 'node:fs'
import { builtinModules } from 'node:module'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUNDLED, SHALLOW } from '../../../scripts/generate-notices'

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

function dependencies() {
    const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
        dependencies: Record<string, string>
    }
    return Object.keys(pkg.dependencies)
}

describe('npm notices', () => {
    // The lists the notices start from, not the packages they end up naming: monaco-editor brings its own
    // marked and dompurify, so those names are there even when the versions the app imports are not
    it('start from every package the app imports, bundled or installed', () => {
        const listed = new Set([...dependencies(), ...BUNDLED, ...SHALLOW])
        const imported = importedPackages()
        // Guards the scan itself: an empty set would pass the check below
        expect(imported).toContain('vue')
        expect([...imported].filter((name) => !listed.has(name))).toEqual([])
    })

    it('a bundled package is not also installed into the app', () => {
        const installed = dependencies()
        expect(BUNDLED.filter((name) => installed.includes(name))).toEqual([])
    })
})
