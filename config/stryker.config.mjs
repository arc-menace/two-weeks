// @ts-check
// Mutation testing, run by hand with `npm run test:mutation` (it takes hours).
// Report lands in reports/mutation/mutation.html.
/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
    testRunner: 'vitest',
    // Forks, not the default threads: a worker thread cannot switch TZ, and
    // libsql's native addon segfaults when a thread that loaded it exits.
    vitest: { configFile: 'config/vitest.config.mts', pool: 'forks' },
    plugins: ['@stryker-mutator/vitest-runner'],
    mutate: [
        'src/**/*.ts',
        '!src/**/*.d.ts',
        // Types and table definitions, nothing to mutate.
        '!src/models/**',
        '!src/db/schema/**',
        // Electron and app wiring, not reachable from the tests.
        '!src/main.ts',
        '!src/preload.ts',
        '!src/renderer.ts',
        '!src/router.ts',
        '!src/main/app/window.ts',
        '!src/main/app/headless.ts',
        '!src/main/app/background.ts',
        '!src/main/app/paths.ts',
        // Only wires the process into src/cli/run.ts.
        '!src/cli/index.ts',
        // Dev only, and watches the built main bundle.
        '!src/main/app/restartWatch.ts',
        // Need real layout or a real DataTransfer, which jsdom lacks.
        '!src/composables/scrollSpy.ts',
        '!src/composables/tabDrag.ts',
        '!src/scrollbars.ts',
        // Monaco can't load in jsdom; the tests mock it.
        '!src/composables/monaco.ts',
        '!src/composables/spellcheck.ts',
        // Dev seed data; its string literals are all noise.
        '!src/db/seed/**',
    ],
    // A packaged build's framework symlinks can't be copied into the sandbox.
    ignorePatterns: ['out', '.e2e', '.e2e-results'],
    reporters: ['html', 'clear-text', 'progress'],
    htmlReporter: { fileName: 'reports/mutation/mutation.html' },
    incremental: true,
    incrementalFile: 'reports/stryker-incremental.json',
    thresholds: { high: 80, low: 60, break: null },
}
