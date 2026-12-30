// Runs everything CI runs plus the local-only checks, and prints one summary. `npm run verify`.
// Exits 1 if any check fails. Nothing tracked is written.
//   --fast     skip the test suite, the gitleaks secrets scan and the built CSS check
//   --smoke    run the smoke subset (npm run test:smoke) instead of the full suite, for the dev loop;
//              no built CSS check either
//   --site     also test and build site/ (on by default when site/ differs from main)
//   --act      also run .github/workflows/ci.yml in Docker through act, as CI would on Linux
//   --remote   also report GitHub Actions runs for HEAD (needs gh and a pushed commit)
//   --ci       only the repo checks ci.yml has no step of its own for (it runs this)
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = new Set(process.argv.slice(2))
const flag = (name: string) => args.has(`--${name}`)
const TTY = process.stdout.isTTY
const paint = (code: number, text: string) => (TTY ? `\x1b[${code}m${text}\x1b[0m` : text)

type Result = { name: string; ok: boolean; warn?: boolean; ms: number; output: string }
type Check = { name: string; run: () => Promise<Omit<Result, 'name' | 'ms'>> }

function sh(command: string, cwd = ROOT): Promise<{ code: number; output: string }> {
    return new Promise((resolve) => {
        const child = spawn(command, {
            cwd,
            shell: true,
            // Color only for a terminal; piped output (agents, logs) stays plain
            env: TTY ? { ...process.env, FORCE_COLOR: '1' } : { ...process.env, NO_COLOR: '1' },
        })
        let output = ''
        child.stdout.on('data', (d) => (output += d))
        child.stderr.on('data', (d) => (output += d))
        child.on('close', (code) => resolve({ code: code ?? 1, output }))
    })
}

const devNull = () => (process.platform === 'win32' ? 'NUL' : '/dev/null')
const git = (cmd: string) =>
    spawnSync(`git ${cmd}`, { cwd: ROOT, shell: true, encoding: 'utf8' }).stdout.trim()

const npmCheck = (name: string, script: string, cwd = ROOT): Check => ({
    name,
    run: async () => {
        const { code, output } = await sh(`npm run ${script}`, cwd)
        return { ok: code === 0, output }
    },
})

function versionAtLeast(actual: string, min: number[]) {
    const parts = actual.replace(/^v/, '').split('.').map(Number)
    for (const [i, want] of min.entries()) if (parts[i] !== want) return (parts[i] ?? 0) > want
    return true
}

const toolchain: Check = {
    name: 'node/npm versions',
    run: async () => {
        const npm = (await sh('npm -v')).output.trim()
        const problems = [
            !versionAtLeast(process.version, [24]) &&
                `node ${process.version} < 24 (nvm use 24 or 26)`,
            // A stale global npm in AppData shadows the bundled one and fails Forge's check
            !versionAtLeast(npm, [10, 9]) &&
                `npm ${npm} < 10.9; a global npm may be shadowing Node's`,
        ].filter(Boolean)
        return {
            ok: !problems.length,
            output: problems.join('\n') || `node ${process.version}, npm ${npm}`,
        }
    },
}

const migrations: Check = {
    name: 'migrations',
    run: async () => {
        const check = await sh('npx drizzle-kit check --config=config/drizzle.config.ts')
        if (check.code !== 0) return { ok: false, output: check.output }
        // generate is the only way to see schema edits without a migration or a stale snapshot after a merge
        const dir = path.join(ROOT, 'drizzle')
        const before = new Set(readdirSync(dir))
        const gen = await sh(
            'npx drizzle-kit generate --config=config/drizzle.config.ts < ' + devNull(),
        )
        const added = readdirSync(dir).filter((f) => !before.has(f))
        for (const f of added) rmSync(path.join(dir, f), { recursive: true, force: true })
        const clean = gen.code === 0 && /No schema changes/.test(gen.output) && !added.length
        return {
            ok: clean,
            output: clean
                ? 'migrations consistent, schema matches the latest snapshot'
                : `db:generate wants a new migration (discarded ${added.join(', ') || 'nothing'}):\n${gen.output}`,
        }
    },
}

// One table per schema file keeps each model's definition, relations and checks in one place
const schemaFiles: Check = {
    name: 'one table per schema file',
    run: async () => {
        const dir = path.join(ROOT, 'src', 'db', 'schema')
        const bad = readdirSync(dir)
            .filter((f) => f.endsWith('.ts') && f !== 'index.ts')
            .map(
                (f) =>
                    [
                        f,
                        readFileSync(path.join(dir, f), 'utf8').match(/\bsqliteTable\(/g)?.length ??
                            0,
                    ] as const,
            )
            .filter(([, n]) => n !== 1)
        return {
            ok: !bad.length,
            output: bad.length
                ? bad.map(([f, n]) => `src/db/schema/${f}: ${n} tables`).join('\n')
                : 'ok',
        }
    },
}

const featureIds: Check = {
    name: 'features.md ids',
    run: async () => {
        const text = readFileSync(path.join(ROOT, 'docs', 'features.md'), 'utf8')
        const seen = new Map<string, number>()
        for (const [, id] of text.matchAll(/^- ([A-Z][A-Z0-9-]*-\d+):/gm))
            seen.set(id!, (seen.get(id!) ?? 0) + 1)
        const dupes = [...seen].filter(([, n]) => n > 1).map(([id]) => id)
        return {
            ok: !dupes.length,
            output: dupes.length ? `duplicate ids: ${dupes.join(', ')}` : `${seen.size} ids`,
        }
    },
}

const worktree: Check = {
    name: 'git status',
    run: async () => {
        const status = git('status --short')
        return {
            ok: true,
            warn: !!status,
            output: status ? `uncommitted changes:\n${status}` : 'clean',
        }
    },
}

// Local only: it opens Electron, which CI's Linux runner has no display for
const builtCss: Check = {
    name: 'built css',
    run: async () => {
        const { code, output } = await sh('npm run css:check')
        // 3 is "could not run", which is not a reason to fail the rest
        return { ok: code === 0 || code === 3, warn: code === 3, output }
    },
}

// Without the hook an unformatted commit is only caught by CI's format check, after the push
const hooks: Check = {
    name: 'pre-commit hook',
    run: async () => {
        const hooksPath = git('config --get core.hooksPath')
        const on = hooksPath === '.githooks'
        return {
            ok: true,
            warn: !on,
            output: on ? 'on' : 'off: run `npm run prepare` to format staged files on commit',
        }
    },
}

type Leak = { Fingerprint: string; Commit: string }

// No shell, so paths need no quoting; gitleaks prints its JSON report to stdout
function gitleaks(args: string[]): Promise<{ leaks: Leak[]; error?: string }> {
    return new Promise((resolve) => {
        const child = spawn(
            'gitleaks',
            [
                ...args,
                '--no-banner',
                '--log-level=error',
                '--redact',
                '--exit-code=0',
                '--report-format=json',
                '--report-path=-',
            ],
            { cwd: ROOT },
        )
        let out = ''
        let err = ''
        child.stdout.on('data', (d) => (out += d))
        child.stderr.on('data', (d) => (err += d))
        child.on('error', (e) =>
            resolve({
                leaks: [],
                error:
                    (e as NodeJS.ErrnoException).code === 'ENOENT'
                        ? 'gitleaks is not installed: `winget install Gitleaks.Gitleaks` or `brew install gitleaks`'
                        : String(e),
            }),
        )
        child.on('close', (code) =>
            resolve(
                code === 0
                    ? { leaks: JSON.parse(out || '[]') as Leak[] }
                    : { leaks: [], error: err || out },
            ),
        )
    })
}

// The repo goes public before launch, so every commit on every branch is scanned, not just the diff from main.
// dir mode takes one path, and each file is scanned from the root so .gitleaksignore fingerprints read `path:rule:line`.
const secrets: Check = {
    name: 'secrets (gitleaks)',
    run: async () => {
        const uncommitted = [
            ...new Set(git('ls-files --modified --others --exclude-standard').split('\n')),
        ].filter((f) => f && existsSync(path.join(ROOT, f)))
        const history = gitleaks(['git', '--log-opts=--all', '.'])
        const results = []
        // Batched so a big untracked tree doesn't start hundreds of processes at once
        for (let i = 0; i < uncommitted.length; i += 8)
            results.push(
                ...(await Promise.all(
                    uncommitted.slice(i, i + 8).map((f) => gitleaks(['dir', f])),
                )),
            )
        results.push(await history)
        const error = results.find((r) => r.error)?.error
        if (error) return { ok: false, output: error }
        const leaks = results.flatMap((r) => r.leaks)
        return {
            ok: !leaks.length,
            output: leaks.length
                ? leaks.map((l) => l.Fingerprint + (l.Commit ? '' : ' (uncommitted)')).join('\n') +
                  // An uncommitted fingerprint changes once committed, so the inline comment is the lasting fix there
                  '\nA false positive: add a `gitleaks:allow` comment on its line, or a committed fingerprint above to .gitleaksignore'
                : `all commits and ${uncommitted.length} uncommitted files clean`,
        }
    },
}

const act: Check = {
    name: 'ci.yml in act',
    run: async () => {
        if ((await sh('docker info')).code !== 0)
            return { ok: false, output: 'Docker is not running' }
        // Naming the image skips act's interactive first-run prompt
        const { code, output } = await sh(
            'act -W .github/workflows/ci.yml -j check -P ubuntu-latest=catthehacker/ubuntu:act-latest',
        )
        return { ok: code === 0, output }
    },
}

const remote: Check = {
    name: 'GitHub Actions',
    run: async () => {
        const sha = git('rev-parse HEAD')
        const { code, output } = await sh(
            `gh run list --commit ${sha} --json name,status,conclusion,url`,
        )
        if (code !== 0) return { ok: false, output }
        const runs = JSON.parse(output) as {
            name: string
            status: string
            conclusion: string
            url: string
        }[]
        if (!runs.length)
            return { ok: true, warn: true, output: `no runs for ${sha.slice(0, 7)}; is it pushed?` }
        const lines = runs.map((r) => `${r.name}: ${r.conclusion || r.status} ${r.url}`)
        const failed = runs.some(
            (r) => r.conclusion && r.conclusion !== 'success' && r.conclusion !== 'skipped',
        )
        const pending = runs.some((r) => r.status !== 'completed')
        return { ok: !failed, warn: pending, output: lines.join('\n') }
    },
}

// What the site is built or tested from; keep in step with the paths in .github/workflows/site.yml.
const SITE_INPUTS = [
    'site/',
    'src/assets/logo/',
    'src/assets/icons/',
    'src/main/company/',
    'src/shared/',
    'test/main/company/',
]

function siteChanged() {
    const base = git('merge-base HEAD origin/main') || git('merge-base HEAD main')
    const changed =
        git(`diff --name-only ${base}`) +
        '\n' +
        git(`ls-files --others --exclude-standard ${SITE_INPUTS.join(' ')}`)
    return changed.split('\n').some((f) => SITE_INPUTS.some((dir) => f.startsWith(dir)))
}

async function timed(check: Check): Promise<Result> {
    const start = Date.now()
    try {
        const result = await check.run()
        return { name: check.name, ms: Date.now() - start, ...result }
    } catch (e) {
        return { name: check.name, ok: false, ms: Date.now() - start, output: String(e) }
    }
}

const results: Result[] = []
const report = (r: Result) => {
    results.push(r)
    const mark = !r.ok ? paint(31, 'FAIL') : r.warn ? paint(33, 'WARN') : paint(32, ' ok ')
    console.log(`[${mark}] ${r.name} (${(r.ms / 1000).toFixed(1)}s)`)
    if (!r.ok || r.warn) console.log(r.output.trim().replace(/^/gm, '    ') + '\n')
}
const runAll = (checks: Check[]) => Promise.all(checks.map((c) => timed(c).then(report)))

// Checks of the repo itself that CI has no step for, so ci.yml runs them through `verify --ci`
const REPO_CHECKS = [migrations, schemaFiles, featureIds]

async function local() {
    // Static checks share no state, so they run together; tests and the site are CPU-heavy and go after.
    await runAll([
        toolchain,
        npmCheck('typecheck', 'typecheck'),
        npmCheck('lint', 'lint'),
        npmCheck('format', 'format:check'),
        ...REPO_CHECKS,
        hooks,
        worktree,
    ])
    if (flag('smoke')) await runAll([npmCheck('smoke test', 'test:smoke'), secrets])
    else if (!flag('fast')) {
        await runAll([npmCheck('test', 'test'), secrets])
        // After the tests: it builds the renderer twice
        await runAll([builtCss])
    }
    if (flag('site') || siteChanged()) {
        const site = path.join(ROOT, 'site')
        if (!existsSync(path.join(site, 'node_modules'))) await sh('npm ci', site)
        await runAll([npmCheck('site test', 'test', site)])
        await runAll([npmCheck('site build', 'build', site)])
    }
    if (flag('act')) await runAll([act])
    if (flag('remote')) await runAll([remote])
}

async function main() {
    await (flag('ci') ? runAll(REPO_CHECKS) : local())

    const failed = results.filter((r) => !r.ok)
    console.log(
        failed.length
            ? `\n${failed.length} failed: ${failed.map((r) => r.name).join(', ')}`
            : '\nall checks passed',
    )
    process.exit(failed.length ? 1 : 0)
}

void main()
