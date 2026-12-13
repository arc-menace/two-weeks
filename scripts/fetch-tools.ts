// Downloads the pinned pandoc and typst into vendor/<platform>-<arch>/ and checks
// each archive's sha256. `npm run tools:fetch` fetches for this machine; pass
// `--platform darwin --arch x64` (Node's names) to fetch for another build target.
// `--force` re-downloads a tool whose pinned version is already there.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
    chmodSync,
    copyFileSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    readdirSync,
    rmSync,
    writeFileSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const PANDOC = '3.12.1'
const TYPST = '0.15.1'

type Tool = 'pandoc' | 'typst'
type Asset = { url: string; sha256: string }

const PANDOC_URL = `https://github.com/jgm/pandoc/releases/download/${PANDOC}`
const TYPST_URL = `https://github.com/typst/typst/releases/download/v${TYPST}`

// From the GitHub release pages. Bumping a version means replacing every hash and
// the matching sections of THIRD_PARTY_NOTICES.txt.
const ASSETS: Record<string, Record<Tool, Asset>> = {
    'win32-x64': {
        pandoc: {
            url: `${PANDOC_URL}/pandoc-${PANDOC}-windows-x86_64.zip`,
            sha256: '6ef431cb20b2c24a0371fc19200dc49d452be54b1b5c9239f3462841ef53e587',
        },
        typst: {
            url: `${TYPST_URL}/typst-x86_64-pc-windows-msvc.zip`,
            sha256: '19ce3551153c2fe7ee9fa2f95208310c8f4d3209fedb699e0333faf8913f6736',
        },
    },
    'linux-x64': {
        pandoc: {
            url: `${PANDOC_URL}/pandoc-${PANDOC}-linux-amd64.tar.gz`,
            sha256: 'd0c90410e90204c9ca83b8539fac5c7aed01fd537207e4585849f8abc5df20b8',
        },
        typst: {
            url: `${TYPST_URL}/typst-x86_64-unknown-linux-musl.tar.xz`,
            sha256: 'a6d077d0a95eed5a2eba715b2dae06be954f624ccbf85758a03f389ded33118c',
        },
    },
    'darwin-arm64': {
        pandoc: {
            url: `${PANDOC_URL}/pandoc-${PANDOC}-arm64-macOS.zip`,
            sha256: 'c2146cf33a583f3ac93eccddf1bb662371d5cfcce1aad1c87ad860cca1435d46',
        },
        typst: {
            url: `${TYPST_URL}/typst-aarch64-apple-darwin.tar.xz`,
            sha256: '48f62ed034aa3a7978309579ac6ca00045e2ef0da73114e8af27cfd8e74dc05a',
        },
    },
    'darwin-x64': {
        pandoc: {
            url: `${PANDOC_URL}/pandoc-${PANDOC}-x86_64-macOS.zip`,
            sha256: '81ed3e2cfecf096df15d407152f89a684fd65221082b919963f738e977fad3bc',
        },
        typst: {
            url: `${TYPST_URL}/typst-x86_64-apple-darwin.tar.xz`,
            sha256: '7f9fdd9584866245de9a79e0add8f9236fae6f40a8a45e2c4771ccc14db4e0fa',
        },
    },
}

const VERSIONS: Record<Tool, string> = { pandoc: PANDOC, typst: TYPST }

// Thrown rather than exiting so fetchTool's finally still removes its temp folder.
class FetchError extends Error {}

function fail(message: string): never {
    throw new FetchError(message)
}

function option(name: string) {
    const index = process.argv.indexOf(`--${name}`)
    if (index === -1) return undefined
    const value = process.argv[index + 1]
    if (!value || value.startsWith('--')) fail(`--${name} needs a value`)
    return value
}

function walk(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name)
        return entry.isDirectory() ? walk(full) : [full]
    })
}

// Picked by the archive, not the target: a cross-target fetch gets the other OS's
// formats. macOS and Windows tar are bsdtar, which reads zip too. On Windows it's
// System32's, since Git Bash's GNU tar, often first on PATH, reads neither zip nor
// a C: path (tar.xz needs Windows 11's newer bsdtar). Linux's GNU tar reads no zip.
function extractor(archive: string, into: string): [string, string[]] {
    if (process.platform === 'win32') {
        const tar = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
        return [tar, ['-xf', archive, '-C', into]]
    }
    if (process.platform === 'linux' && archive.endsWith('.zip')) {
        return ['unzip', ['-q', archive, '-d', into]]
    }
    return ['tar', ['-xf', archive, '-C', into]]
}

function extract(archive: string, into: string) {
    const [command, args] = extractor(archive, into)
    const result = spawnSync(command, args, { stdio: 'inherit' })
    if (result.status !== 0) {
        const reason = result.error ? `: ${result.error.message}` : ''
        fail(`Could not extract ${path.basename(archive)} with ${command}${reason}`)
    }
}

async function download(asset: Asset, into: string) {
    const response = await fetch(asset.url)
    if (!response.ok) fail(`${asset.url}: HTTP ${response.status}`)
    const bytes = Buffer.from(await response.arrayBuffer())
    const actual = createHash('sha256').update(bytes).digest('hex')
    if (actual !== asset.sha256) {
        fail(`Checksum mismatch for ${asset.url}\n  expected ${asset.sha256}\n  got      ${actual}`)
    }
    const file = path.join(into, path.basename(new URL(asset.url).pathname))
    writeFileSync(file, bytes)
    return file
}

const exeName = (tool: Tool, target: string) => (target.startsWith('win32') ? `${tool}.exe` : tool)

async function fetchTool(tool: Tool, asset: Asset, target: string, dest: string) {
    const exe = exeName(tool, target)
    const work = mkdtempSync(path.join(os.tmpdir(), `two-weeks-${tool}-`))
    try {
        console.log(`[tools] ${tool} ${VERSIONS[tool]} for ${target}: ${asset.url}`)
        const archive = await download(asset, work)
        const out = path.join(work, 'out')
        mkdirSync(out)
        extract(archive, out)
        const binary = walk(out).find((file) => path.basename(file) === exe)
        if (!binary) fail(`No ${exe} in ${path.basename(archive)}`)
        copyFileSync(binary, path.join(dest, exe))
        chmodSync(path.join(dest, exe), 0o755)
    } finally {
        rmSync(work, { recursive: true, force: true })
    }
}

async function main() {
    const target = `${option('platform') ?? process.platform}-${option('arch') ?? process.arch}`
    const assets = ASSETS[target]
    if (!assets)
        fail(`No pinned pandoc/typst for ${target}. Known: ${Object.keys(ASSETS).join(', ')}`)

    const dest = fileURLToPath(new URL(`../vendor/${target}`, import.meta.url))
    mkdirSync(dest, { recursive: true })
    const stampFile = path.join(dest, 'versions.json')
    const stamp: Partial<Record<Tool, string>> = existsSync(stampFile)
        ? JSON.parse(readFileSync(stampFile, 'utf8'))
        : {}
    const force = process.argv.includes('--force')

    for (const tool of ['pandoc', 'typst'] as const) {
        const present = existsSync(path.join(dest, exeName(tool, target)))
        if (!force && present && stamp[tool] === VERSIONS[tool]) {
            console.log(`[tools] ${tool} ${VERSIONS[tool]} already in vendor/${target}`)
            continue
        }
        await fetchTool(tool, assets[tool], target, dest)
        stamp[tool] = VERSIONS[tool]
        writeFileSync(stampFile, JSON.stringify(stamp, null, 4) + '\n')
    }
}

main().catch((err: unknown) => {
    console.error('[tools] failed:', err instanceof FetchError ? err.message : err)
    process.exitCode = 1
})
