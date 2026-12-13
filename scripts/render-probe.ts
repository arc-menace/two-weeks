// Shows what a document's real render reads back as: `npm run render:probe -- <file.md> [--look sans]`.
// Renders with the bundled pandoc and typst through test/main/render/probe.test.ts (it needs the
// test db setup) and prints its report: pdf.js lines with fonts, OpenResume's parse, the checks.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const args = process.argv.slice(2)
const lookAt = args.indexOf('--look')
const look = lookAt >= 0 ? args.splice(lookAt, 2)[1] : 'classic'
const file = args[0]
if (!file || !existsSync(file)) {
    console.error('usage: npm run render:probe -- <file.md> [--look classic|sans]')
    process.exit(1)
}

const dir = mkdtempSync(path.join(os.tmpdir(), 'render-probe-'))
const out = path.join(dir, 'report.txt')
const run = spawnSync('npm test -- test/main/render/probe.test.ts', {
    shell: true,
    encoding: 'utf8',
    env: {
        ...process.env,
        RENDER_PROBE: path.resolve(file),
        RENDER_PROBE_OUT: out,
        RENDER_PROBE_LOOK: look,
    },
})
const wrote = existsSync(out)
if (wrote) console.log(readFileSync(out, 'utf8'))
else
    console.error(
        run.stdout + run.stderr + '\nNo report: is vendor/ populated? (npm run tools:fetch)',
    )
rmSync(dir, { recursive: true, force: true })
process.exit(wrote ? 0 : 1)
