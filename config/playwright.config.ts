// The end-to-end tests (`npm run test:e2e`), which drive the real app. docs/testing.md, "End-to-end tests".
import { defineConfig } from '@playwright/test'

export default defineConfig({
    testDir: '../test/e2e',
    outputDir: '../.e2e-results',
    // Each test has its own app and profile. More at once on a busy machine left windows that never
    // loaded and quits that crashed.
    fullyParallel: true,
    workers: 2,
    timeout: 60_000,
    expect: { timeout: 10_000 },
    use: { actionTimeout: 10_000 },
    forbidOnly: !!process.env.CI,
    // A test that passes only on a second try hides a race a user can hit
    retries: 0,
    reporter: process.env.CI ? [['list'], ['github']] : 'list',
})
