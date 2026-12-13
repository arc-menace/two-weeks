// `npm run lint`: ESLint once per TS program, so no process holds the node and web programs at once
// (sc-544). Together they needed up to 2 GB of heap, Node's default on CI; apart each fits in 1.5 GB.
// The SFCs get a run of their own (sc-543): each hands the program its <script> alone, so a .ts file linted
// after one rechecks against a changed program; mixed in with web's .ts files the run took 4 minutes, not 1.
// Extra arguments (`-- --fix`) go to every run; for one file, `npx eslint <file>`.
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ESLINT = path.join(ROOT, 'node_modules', 'eslint', 'bin', 'eslint.js')

// typed lint's project service puts a file in both programs (src/shared, src/models) in node, the first reference
const nodeConfig = ts.readConfigFile(
    path.join(ROOT, 'config', 'tsconfig.node.json'),
    ts.sys.readFile,
)
const NODE_FILES = (nodeConfig.config as { include: string[] }).include.map((glob) =>
    glob.replace(/^\.\.\//, ''),
)

function eslint(args: string[]): Promise<{ code: number; output: string }> {
    return new Promise((resolve) => {
        // Piped so the two reports don't interleave; --color keeps a terminal's colors
        const color = process.stdout.isTTY ? ['--color'] : []
        const child = spawn(
            process.execPath,
            [ESLINT, ...color, ...args, ...process.argv.slice(2)],
            { cwd: ROOT },
        )
        let output = ''
        child.stdout.on('data', (d) => (output += d))
        child.stderr.on('data', (d) => (output += d))
        child.on('close', (code) => resolve({ code: code ?? 1, output }))
    })
}

const VUE = '**/*.vue'

async function main() {
    const runs = await Promise.all([
        eslint(['--no-error-on-unmatched-pattern', ...NODE_FILES]),
        eslint(['.', ...[...NODE_FILES, VUE].flatMap((glob) => ['--ignore-pattern', glob])]),
        eslint([VUE]),
    ])
    for (const { output } of runs) process.stdout.write(output)
    process.exit(runs.some((r) => r.code !== 0) ? 1 : 0)
}

void main()
