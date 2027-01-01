// The check of the packaged app (`npm run test:packaged`, after `npm run make`). docs/testing.md, "Packaged build".
import { defineConfig } from '@playwright/test'

export default defineConfig({
    testDir: '../test/packaged',
    outputDir: '../.e2e-results',
    workers: 1,
    timeout: 90_000,
    expect: { timeout: 10_000 },
    use: { actionTimeout: 10_000 },
    forbidOnly: !!process.env.CI,
    retries: 0,
    reporter: process.env.CI ? [['list'], ['github']] : 'list',
})
