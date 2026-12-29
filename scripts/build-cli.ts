// Builds the `two-weeks` executable that ships in the app: src/cli bundled into one CommonJS file and
// injected into the pinned Node from vendor/ (a Node single executable, see docs/cli.md). Forge's
// packageAfterCopy hook calls it for each target.
import { spawnSync } from 'node:child_process'
import {
    copyFileSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { build } from 'esbuild'
import { inject } from 'postject'

/** Node looks for this marker to know a script was injected. */
const FUSE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2'

export const cliExeName = (platform: string) =>
    platform === 'win32' ? 'two-weeks.exe' : 'two-weeks'

function vendoredNode(root: string, platform: string, arch: string) {
    const exe = platform === 'win32' ? 'node.exe' : 'node'
    const file = path.join(root, 'vendor', `${platform}-${arch}`, exe)
    if (!existsSync(file)) {
        throw new Error(
            `No ${path.relative(root, file)}. Run: npm run tools:fetch -- --platform ${platform} --arch ${arch}`,
        )
    }
    return file
}

function run(command: string, args: string[]) {
    const result = spawnSync(command, args, { encoding: 'utf8' })
    if (result.status !== 0)
        throw new Error(`${command} failed: ${result.error?.message ?? result.stderr}`)
}

/** The bundled CLI. `version` marks it as shipped, which makes it target the install (src/cli/build.ts). */
export async function bundleCli(root: string, version: string): Promise<string> {
    const result = await build({
        absWorkingDir: root,
        entryPoints: ['src/cli/index.ts'],
        bundle: true,
        write: false,
        platform: 'node',
        // A single executable runs CommonJS only
        format: 'cjs',
        target: 'node26',
        minifySyntax: true,
        minifyWhitespace: true,
        define: { __SHIPPED_CLI_VERSION__: JSON.stringify(version) },
        // Source-only paths use import.meta.url, and none of them run when shipped
        logOverride: { 'empty-import-meta': 'silent' },
        logLevel: 'warning',
    })
    return result.outputFiles[0]!.text
}

/** A PE image without its Authenticode signature. Injecting breaks Node's own, and signtool can refuse
 *  to sign over a broken one. */
export function stripPeSignature(image: Buffer): Buffer {
    const pe = image.readUInt32LE(0x3c)
    if (image.toString('latin1', pe, pe + 4) !== 'PE\0\0') throw new Error('Not a PE image')
    const optional = pe + 24
    const pe32Plus = image.readUInt16LE(optional) === 0x20b
    // The certificate table is data directory 4; its "address" is a file offset
    const entry = optional + (pe32Plus ? 112 : 96) + 4 * 8
    const offset = image.readUInt32LE(entry)
    const size = image.readUInt32LE(entry + 4)
    if (!offset) return image
    if (offset + size !== image.length)
        throw new Error('The signature is not at the end of the file')
    const stripped = Buffer.from(image.subarray(0, offset))
    stripped.fill(0, entry, entry + 8)
    return stripped
}

/** Writes the executable for one target into `outDir` and returns its path. */
export async function buildCli(options: {
    /** The repo. */
    root: string
    platform: string
    arch: string
    version: string
    outDir: string
}): Promise<string> {
    const { root, platform, arch, version, outDir } = options
    const node = vendoredNode(root, platform, arch)
    // The blob's format belongs to the exact Node version, so the pinned one writes it, not the one running this
    const hostNode = vendoredNode(root, process.platform, process.arch)

    const work = mkdtempSync(path.join(os.tmpdir(), 'two-weeks-cli-'))
    try {
        const main = path.join(work, 'cli.cjs')
        const blob = path.join(work, 'cli.blob')
        const config = path.join(work, 'sea.json')
        writeFileSync(main, await bundleCli(root, version))
        writeFileSync(
            config,
            JSON.stringify({
                main,
                output: blob,
                disableExperimentalSEAWarning: true,
                // A code cache only loads on the platform that made it, and macOS builds both arches on one
                useCodeCache: false,
                // NODE_OPTIONS would let any process run its own code as our signed executable
                execArgvExtension: 'none',
            }),
        )
        run(hostNode, ['--experimental-sea-config', config])

        mkdirSync(outDir, { recursive: true })
        const exe = path.join(outDir, cliExeName(platform))
        copyFileSync(node, exe)
        if (platform === 'win32') writeFileSync(exe, stripPeSignature(readFileSync(exe)))
        if (platform === 'darwin') run('codesign', ['--remove-signature', exe])
        await inject(exe, 'NODE_SEA_BLOB', readFileSync(blob), {
            sentinelFuse: FUSE,
            ...(platform === 'darwin' ? { machoSegmentName: 'NODE_SEA' } : {}),
        })
        // Apple silicon runs nothing unsigned; a release's osxSign replaces this
        if (platform === 'darwin') run('codesign', ['--sign', '-', exe])
        return exe
    } finally {
        rmSync(work, { recursive: true, force: true })
    }
}
