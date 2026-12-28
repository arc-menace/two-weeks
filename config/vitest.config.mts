// Two projects. `main` runs the data layer in plain node: that layer imports no
// electron by design, so the handlers are callable directly. `renderer` runs
// the Vue side under jsdom with the plugins the renderer build needs.
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import svgLoader from 'vite-svg-loader'
import { configDefaults, defineConfig } from 'vitest/config'
import { iconsModule } from './iconsModule.mjs'
import { VUE_I18N_FLAGS } from './vueI18nFlags.mjs'
import { VUE_PLUGIN_OPTIONS } from './vuePluginOptions.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))

// `npm run test:smoke` (`--mode smoke`): the core rules, CRUD, contract and stores, ~1/7 of the full
// run's time. Per-file startup dominates, so this is a short file list, not "all but the slow ones".
// Why each area is in or out: docs/testing.md
const SMOKE = [
    'test/shared/**/*.test.ts',
    'test/main/db/{changes,constraints,mappers,writeTransaction,ownership}.test.ts',
    'test/main/handlers/{jobSearch,applicationTracker,jobListing,cascade,restore,compensation,applicationContact}.test.ts',
    'test/main/ipc/{preload,navigation,ipc}.test.ts',
    'test/main/rpc/protocol.test.ts',
    'test/main/listing/{normalize,pay,payExtras,jsonLd,heuristics,toMarkdown,readListing}.test.ts',
    'test/main/ai/{prompts,taskPrompts,resumeChatEdits,taggedBlocks,workExperienceUpdate,resumeImportResult}.test.ts',
    'test/renderer/store/**/*.test.ts',
    'test/renderer/drafts/**/*.test.ts',
    'test/renderer/composables/{documentSync,applicationFilter,shortcuts}.test.ts',
    'test/renderer/composables/tour/*.test.ts',
]

export default defineConfig(({ mode }) => {
    // Smoke narrows each project to its share of SMOKE, so environments and setup stay per project
    const include = (globs: string[]) =>
        mode === 'smoke'
            ? SMOKE.filter((s) => globs.some((g) => s.startsWith(g.slice(0, g.indexOf('**')))))
            : globs
    const diskSuites = [
        'test/main/documents/**/*.test.ts',
        'test/main/render/**/*.test.ts',
        'test/main/scripts/worktreeVendorHook.test.ts',
    ]
    return {
        test: {
            coverage: {
                provider: 'v8',
                include: ['src/**/*.{ts,vue}'],
                reporter: ['text', 'html'],
                reportsDirectory: 'coverage',
                // Floors 1-2 points under the numbers when set, so a change that drops coverage fails
                // `test:coverage`; raising one is in docs/testing.md. The global floor covers every file.
                thresholds: {
                    lines: 83,
                    statements: 81,
                    branches: 77,
                    functions: 74,
                    'src/shared/**': { lines: 95, statements: 95, branches: 94, functions: 90 },
                    'src/main/**': { lines: 93, statements: 91, branches: 86, functions: 90 },
                    'src/db/**': { lines: 97, statements: 96, branches: 88, functions: 96 },
                    'src/components/**': { lines: 60, statements: 58, branches: 53, functions: 48 },
                    'src/pages/**': { lines: 59, statements: 56, branches: 47, functions: 45 },
                    'src/{cli,composables,drafts,i18n,models,rpc,store}/**': {
                        lines: 88,
                        statements: 87,
                        branches: 86,
                        functions: 85,
                    },
                },
            },
            projects: [
                {
                    root,
                    test: {
                        name: 'main',
                        environment: 'node',
                        include: include(['test/main/**/*.test.ts', 'test/shared/**/*.test.ts']),
                        exclude: [...configDefaults.exclude, ...diskSuites],
                        globalSetup: ['./test/main/helpers/globalSetup.ts'],
                        // Every stamp comes from src/db/clock.ts, which main starts at launch
                        setupFiles: [
                            './test/main/helpers/clockSetup.ts',
                            './test/main/helpers/siteQueueSetup.ts',
                        ],
                    },
                },
                {
                    root,
                    test: {
                        // Real git, watchers and typst/pandoc wait seconds on the disk under load (docs/testing.md)
                        name: 'main-disk',
                        environment: 'node',
                        include: include(diskSuites),
                        globalSetup: ['./test/main/helpers/globalSetup.ts'],
                        // Every stamp comes from src/db/clock.ts, which main starts at launch
                        setupFiles: [
                            './test/main/helpers/clockSetup.ts',
                            './test/main/helpers/siteQueueSetup.ts',
                        ],
                        testTimeout: 20_000,
                        hookTimeout: 20_000,
                    },
                },
                {
                    root,
                    plugins: [
                        vue(VUE_PLUGIN_OPTIONS),
                        svgLoader(),
                        iconsModule(`${root}src/assets/icons`),
                    ],
                    define: VUE_I18N_FLAGS,
                    test: {
                        name: 'renderer',
                        environment: 'jsdom',
                        // Mounts get the i18n plugin, and a missing message fails the test
                        setupFiles: [
                            './test/renderer/helpers/i18nSetup.ts',
                            './test/renderer/helpers/domSetup.ts',
                        ],
                        include: include(['test/renderer/**/*.test.ts']),
                        // Node 25+ has its own localStorage global that shadows jsdom's
                        execArgv: ['--no-experimental-webstorage'],
                        // One jsdom per worker, not per file, and a process so TZ can switch (docs/testing.md)
                        pool: 'vmForks',
                    },
                },
            ],
        },
    }
})
