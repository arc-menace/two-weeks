// `npm run css:check`: fails when a stylesheet means something else once packaged. Packaging runs
// every stylesheet through lightningcss, which dev never does, and it has rewritten a rule into a
// different one (an `animation` shorthand with no name became `animation: none`). This builds the
// renderer twice, with and without that pass, and compares the two rule by rule in Electron, so
// the judge is the engine the app ships with. docs/build.md, "Built CSS check".
// Exits 1 on a difference and 3 when the comparison could not run (no display to open Electron on).
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)
const VITE = path.join(path.dirname(require.resolve('vite/package.json')), 'bin', 'vite.js')
const NOT_RUN = 3

type Finding = { file: string; rule: string; property: string; raw: string; built: string }
type Variant = 'raw' | 'built'

function run(command: string, args: string[], env: NodeJS.ProcessEnv = {}) {
    return new Promise<{ code: number; output: string }>((resolve) => {
        const child = spawn(command, args, { cwd: ROOT, env: { ...process.env, ...env } })
        let output = ''
        child.stdout.on('data', (d) => (output += d))
        child.stderr.on('data', (d) => (output += d))
        child.on('error', (err) => resolve({ code: 1, output: String(err) }))
        child.on('close', (code) => resolve({ code: code ?? 1, output }))
    })
}

async function build(variant: Variant, outDir: string) {
    const { code, output } = await run(
        process.execPath,
        [VITE, 'build', '--config', 'config/vite.cssCheck.config.mts'],
        { TWOWEEKS_CSS_CHECK: variant, TWOWEEKS_CSS_CHECK_OUT: outDir },
    )
    if (code !== 0) throw new Error(`The ${variant} renderer build failed:\n${output}`)
}

/** A build's stylesheets by name, without the content hash that differs between the two builds. */
function stylesheets(outDir: string) {
    const assets = path.join(outDir, 'assets')
    return new Map(
        readdirSync(assets)
            .filter((file) => file.endsWith('.css'))
            .map((file) => [
                file.replace(/-[\w-]{8}\.css$/, '.css'),
                readFileSync(path.join(assets, file), 'utf8'),
            ]),
    )
}

async function main() {
    if (process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
        console.log('Not run: Electron needs a display to compare the stylesheets on.')
        return NOT_RUN
    }
    const work = mkdtempSync(path.join(os.tmpdir(), 'two-weeks-css-check-'))
    try {
        const dirs = { raw: path.join(work, 'raw'), built: path.join(work, 'built') }
        // One after the other: Vite refuses a second build of a project while one is running
        await build('raw', dirs.raw)
        await build('built', dirs.built)
        const raw = stylesheets(dirs.raw)
        const built = stylesheets(dirs.built)
        const unpaired = [...raw.keys(), ...built.keys()].filter(
            (name) => !raw.has(name) || !built.has(name),
        )
        if (unpaired.length) {
            console.log(`In only one of the two builds: ${unpaired.join(', ')}`)
            return 1
        }
        const jobFile = path.join(work, 'job.json')
        const resultFile = path.join(work, 'result.json')
        writeFileSync(
            jobFile,
            JSON.stringify(
                [...raw].map(([name, css]) => ({ name, raw: css, built: built.get(name) })),
            ),
        )
        // The package's main export is the path to its binary
        const electron = require('electron') as unknown as string
        const compared = await run(electron, [
            path.join(ROOT, 'scripts', 'css-check', 'electron-main.mjs'),
            jobFile,
            resultFile,
        ])
        if (compared.code !== 0) {
            console.log(`Not run: Electron could not compare the stylesheets.\n${compared.output}`)
            return NOT_RUN
        }
        const { rules, findings } = JSON.parse(readFileSync(resultFile, 'utf8')) as {
            rules: number
            findings: Finding[]
        }
        if (!findings.length) {
            console.log(`${rules} rules in ${raw.size} stylesheets mean the same once packaged`)
            return 0
        }
        console.log(
            `${findings.length} of ${rules} rules change once packaged. Each line is written, then packaged:\n`,
        )
        for (const { file, rule, property, raw, built } of findings)
            console.log(
                `${file}  ${rule}\n    ${property ? `${property}: ` : ''}${raw}  ->  ${built}`,
            )
        console.log(
            '\nRewrite the rule so both sides agree (say, name the animation in the shorthand).',
        )
        return 1
    } finally {
        // Electron can hold its profile for a moment after it exits
        rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    }
}

void main().then((code) => process.exit(code))
