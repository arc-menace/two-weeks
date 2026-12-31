import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import svgLoader from 'vite-svg-loader'
import path from 'node:path'
import { iconsModule } from './iconsModule.mjs'
import { SOURCE_MAPS } from './sourceMaps.mjs'
import { VUE_I18N_FLAGS } from './vueI18nFlags.mjs'
import { VUE_PLUGIN_OPTIONS } from './vuePluginOptions.mjs'

// Baseline policy for the packaged app.
//   script-src has no 'unsafe-inline'/'unsafe-eval': SFCs are compiled at build
//     time, so Vue's runtime template compiler (the part that needs eval) is
//     never loaded.
//   style-src needs 'unsafe-inline' because Vue injects <style> elements for
//     SFC and scoped styles at runtime.
//   img-src carries the image asset scheme: cached logos and photos are served by
//     main over two-weeks-asset:// (see main.ts), and a scheme absent from this
//     list is blocked with nothing but a console violation to show for it.
//     Spelled out rather than imported from src/shared/imageAsset.ts: a config
//     importing app source trips Vite's native config loader. assetProtocol.test.ts
//     keeps the two in sync. blob: is for template thumbnails, drawn from a PDF
//     into an object url by the page itself (sc-303).
//   object-src/base-uri/form-action are shut off outright — nothing here uses
//     them and they are the usual injection footholds.
// Tighten connect-src the day something legitimately needs the network; today
// every byte the renderer sees arrives over IPC.
const PROD_CSP = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: two-weeks-asset: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-src 'none'",
]

// Dev adds exactly one thing: the HMR websocket back to the Vite dev server.
// ws:// is a different scheme from the http:// document, so 'self' does not
// reliably cover it. Deliberately no extra script-src slack — dev should fail
// the same way production would, not hide a violation until packaging.
const DEV_CSP = PROD_CSP.map((d) =>
    d.startsWith('connect-src') ? `${d} ws://localhost:* http://localhost:*` : d,
)

// Injected as <meta http-equiv> rather than sent as a response header:
// webRequest.onHeadersReceived does not reliably fire for the file:// load a
// packaged build uses, and a policy that silently vanishes in production is
// worse than no policy at all. 'head-prepend' places it ahead of every script
// tag, so it governs them.
function csp(isDev: boolean): Plugin {
    return {
        name: 'two-weeks:csp',
        transformIndexHtml() {
            return [
                {
                    tag: 'meta',
                    attrs: {
                        'http-equiv': 'Content-Security-Policy',
                        content: (isDev ? DEV_CSP : PROD_CSP).join('; '),
                    },
                    injectTo: 'head-prepend',
                },
            ]
        },
    }
}

const repoRoot = path.resolve(import.meta.dirname, '..')
const UNWATCHED = new Set([
    '.stryker-tmp',
    '.claude',
    'profiles',
    '.vite',
    '.e2e',
    '.e2e-results',
    'out',
    'reports',
    'coverage',
    'logs',
    'site',
    'extension',
])

// https://vitejs.dev/config
export default defineConfig(({ command }) => ({
    plugins: [
        vue(VUE_PLUGIN_OPTIONS),
        tailwindcss(),
        // Font Awesome SVGs (src/assets/icons) import as Vue components, e.g.
        // `import IconHouse from '@/assets/icons/house.svg?component'`. They
        // already ship with fill="currentColor" and no fixed width/height, so
        // they size and recolor with the same Tailwind classes as any icon.
        svgLoader(),
        iconsModule(path.join(import.meta.dirname, '..', 'src', 'assets', 'icons')),
        csp(command === 'serve'),
    ],
    define: VUE_I18N_FLAGS,
    build: { sourcemap: SOURCE_MAPS },
    // TWOWEEKS_HMR=off (npm run start:no-hmr) keeps the page as-is while editing; off also drops
    // the ws client, so the full reload Forge sends after a preload rebuild never lands either
    server: {
        hmr: process.env.TWOWEEKS_HMR !== 'off',
        // On Windows the watcher opens one fs.watch per folder; Stryker sandboxes and agent worktrees
        // alone were ~2,500 folders, ~11s of blocked event loop before the first page request
        watch: { ignored: isUnwatched },
    },
    optimizeDeps: {
        // Without entries Vite crawls every .html in the repo, build output and mutation reports included
        entries: ['index.html', 'dev/harness/index.html'],
    },
}))

// Matched below the repo root, not as `**/.claude/**` globs: an agent worktree lives inside `.claude/`,
// so a glob there ignored every file and nothing reloaded on edit
function isUnwatched(file: string) {
    return path
        .relative(repoRoot, file)
        .split(path.sep)
        .some((segment) => UNWATCHED.has(segment))
}
