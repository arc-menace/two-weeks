// Writes .generated/npm-notices.txt: the license of every npm package the packaged app carries.
// That is the production dependency tree (Forge prunes the rest of node_modules), plus the
// dev packages whose code ends up in the build (SHALLOW and BUNDLED below). Run by Forge's
// generateAssets hook, so start and package both refresh it, or by hand with `npm run notices`.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const NPM_NOTICES = path.join(ROOT, '.generated', 'npm-notices.txt')

// Shipped without their dependencies: tailwindcss's preflight is in the CSS, vite's preload
// helper in the JS, and electron is the runtime itself.
export const SHALLOW = ['electron', 'tailwindcss', 'vite']

// Dev dependencies compiled into the renderer bundle with everything they import, so their trees are
// walked like production ones. They stay out of `dependencies` because Forge copies those into the
// app's node_modules, where the renderer's would ship a second time (monaco-editor alone is 76 MB).
export const BUNDLED = [
    '@fontsource-variable/figtree',
    'dompurify',
    'marked',
    'monaco-editor',
    'pinia',
    'vue',
    'vue-i18n',
    'vue-router',
]

const HEADER = `two weeks npm package notices

These packages ship inside two weeks, in its node_modules folder or compiled into its
JavaScript and CSS. Each is under its own license, reproduced below.

Font Awesome Free 7.3.1 icons
  Copyright Fonticons, Inc.
  License: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)
  Home: https://fontawesome.com/license/free
`

type Pkg = { name: string; version: string; license: string; text: string }
type PackageJson = {
    name: string
    version: string
    license?: string | { type: string }
    dependencies?: Record<string, string>
    optionalDependencies?: Record<string, string>
}

const readJson = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as PackageJson

/** Node's lookup: the nearest node_modules/<name> at or above `from`. */
function resolve(name: string, from: string): string | null {
    for (let dir = from; ; dir = path.dirname(dir)) {
        const candidate = path.join(dir, 'node_modules', name)
        if (existsSync(path.join(candidate, 'package.json'))) return candidate
        if (path.dirname(dir) === dir) return null
    }
}

function licenseText(dir: string, declared: string) {
    const files = readdirSync(dir)
        .filter((f) => /^(licen[cs]e|copying|notice)/i.test(f))
        .filter((f) => statSync(path.join(dir, f)).isFile())
        .sort()
    if (!files.length) return `No license file in the package. Its package.json says ${declared}.`
    return files.map((f) => readFileSync(path.join(dir, f), 'utf8').trim()).join('\n\n')
}

export function collectPackages(): Pkg[] {
    const root = readJson(path.join(ROOT, 'package.json'))
    const queue = [
        ...[...Object.keys(root.dependencies ?? {}), ...BUNDLED].map((name) => ({
            name,
            from: ROOT,
            deep: true,
        })),
        ...SHALLOW.map((name) => ({ name, from: ROOT, deep: false })),
    ].map((dep) => ({ ...dep, optional: false }))
    const seen = new Map<string, Pkg>()
    const visited = new Set<string>()

    while (queue.length) {
        const { name, from, deep, optional } = queue.shift()!
        const dir = resolve(name, from)
        if (!dir) {
            // Optional deps for other platforms (@libsql/linux-x64-gnu on a Mac) aren't installed.
            if (optional) continue
            throw new Error(`${name} is not installed. Run npm install.`)
        }
        if (visited.has(dir)) continue
        visited.add(dir)

        const pkg = readJson(path.join(dir, 'package.json'))
        const license =
            typeof pkg.license === 'object' ? pkg.license.type : (pkg.license ?? 'UNKNOWN')
        seen.set(`${pkg.name}@${pkg.version}`, {
            name: pkg.name,
            version: pkg.version,
            license,
            text: licenseText(dir, license),
        })
        if (!deep) continue
        for (const dep of Object.keys(pkg.dependencies ?? {}))
            queue.push({ name: dep, from: dir, deep, optional: false })
        for (const dep of Object.keys(pkg.optionalDependencies ?? {}))
            queue.push({ name: dep, from: dir, deep, optional: true })
    }
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/** Packages sharing a license text are listed together above one copy of it. */
export function formatNotices(packages: Pkg[]) {
    const groups = new Map<string, Pkg[]>()
    for (const pkg of packages) groups.set(pkg.text, [...(groups.get(pkg.text) ?? []), pkg])
    const rule = '='.repeat(78)
    const sections = [...groups].map(([text, pkgs]) =>
        [rule, ...pkgs.map((p) => `${p.name} ${p.version} (${p.license})`), rule, '', text].join(
            '\n',
        ),
    )
    return [HEADER, ...sections].join('\n\n') + '\n'
}

export function writeNpmNotices() {
    mkdirSync(path.dirname(NPM_NOTICES), { recursive: true })
    writeFileSync(NPM_NOTICES, formatNotices(collectPackages()))
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    writeNpmNotices()
    console.log(`Wrote ${path.relative(ROOT, NPM_NOTICES)}`)
}
