// `npm run test:e2e` runs this first: the production bundles, built into .e2e/ for Playwright to launch
// unpackaged. Its own folder, since Forge's .vite/ belongs to an `npm start` that may be running.
// An .mts file, since as .ts (CommonJS here) the build fails inside Vite's manifest plugin.
// The settings Forge's Vite plugin adds are repeated here, as it exports none of them; keep them in step
// with @electron-forge/plugin-vite's dist/config. docs/testing.md, "End-to-end tests".
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, type InlineConfig } from 'vite'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, '.e2e')
const WINDOW = 'main_window'

// A shell holding the release keys must not bake them into a test build
delete process.env.TWOWEEKS_CRASH_KEY
delete process.env.TWOWEEKS_USAGE_KEY

const shared: InlineConfig = { root: ROOT, mode: 'production', logLevel: 'warn' }

const main: InlineConfig = {
    ...shared,
    configFile: path.join(ROOT, 'config', 'vite.main.config.mts'),
    define: {
        MAIN_WINDOW_VITE_DEV_SERVER_URL: 'undefined',
        MAIN_WINDOW_VITE_NAME: JSON.stringify(WINDOW),
    },
    resolve: { conditions: ['node'], mainFields: ['module', 'jsnext:main', 'jsnext'] },
    build: {
        outDir: path.join(OUT, 'build'),
        emptyOutDir: false,
        copyPublicDir: false,
        minify: true,
        lib: { entry: 'src/main.ts', fileName: () => '[name].cjs', formats: ['cjs'] },
    },
}

const preload: InlineConfig = {
    ...shared,
    configFile: path.join(ROOT, 'config', 'vite.preload.config.mts'),
    build: {
        outDir: path.join(OUT, 'build'),
        emptyOutDir: false,
        copyPublicDir: false,
        minify: true,
        rollupOptions: {
            input: 'src/preload.ts',
            output: { format: 'cjs', codeSplitting: false, entryFileNames: '[name].cjs' },
        },
    },
}

const renderer: InlineConfig = {
    ...shared,
    configFile: path.join(ROOT, 'config', 'vite.renderer.config.mts'),
    base: './',
    resolve: { preserveSymlinks: true },
    build: { outDir: path.join(OUT, 'renderer', WINDOW) },
}

async function run() {
    // Electron downloads itself on first use, and tests starting together would run a half-written binary
    execFileSync(process.execPath, [path.join(ROOT, 'node_modules', 'electron', 'install.js')], {
        stdio: 'inherit',
    })
    rmSync(OUT, { recursive: true, force: true })
    mkdirSync(OUT)
    await Promise.all([build(main), build(preload), build(renderer)])

    // Electron reads the app's name and version from the package.json beside its entry
    const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
        name: string
        productName: string
        version: string
    }
    const { name, productName, version } = pkg
    writeFileSync(
        path.join(OUT, 'package.json'),
        JSON.stringify({ name, productName, version, main: 'launcher.cjs' }),
    )
    cpSync(path.join(ROOT, 'test', 'e2e', 'launcher.cjs'), path.join(OUT, 'launcher.cjs'))
}

run().catch((err: unknown) => {
    console.error(err)
    process.exit(1)
})
