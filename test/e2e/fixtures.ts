// `test` for the end-to-end suites: import it from here, not from Playwright.
import { test as base } from '@playwright/test'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { TestApp, type Start } from './testApp'

export { expect } from '@playwright/test'

export type Site = {
    /** Serves `body` at `path` and returns its url. Any other path is a 404. */
    serve(path: string, body: string): string
    /** Every path asked for so far, in order. */
    requests: string[]
}

export const test = base.extend<{ start: Start; userData: string; app: TestApp; site: Site }>({
    /** `test.use({ start: 'blank' })` for a suite that begins elsewhere (see `Start`). */
    start: ['fresh', { option: true }],

    // eslint-disable-next-line no-empty-pattern -- Playwright reads fixture names off this pattern
    userData: async ({}, use) => {
        const folder = await mkdtemp(path.join(os.tmpdir(), 'two-weeks-e2e-'))
        await use(folder)
        // Windows lets go of a closed app's files a moment after it exits
        await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
    },

    app: [
        async ({ userData, start }, use, testInfo) => {
            const app = new TestApp(userData, start)
            let passed = false
            try {
                await app.launch()
                if (start !== 'blank') await app.skipOnboarding()
                await use(app)
                passed = testInfo.status === testInfo.expectedStatus
            } finally {
                // Before the quit, which can still fail the test. Best effort: a window that never opened or
                // can't be drawn must not hide why the test failed, nor skip the cleanup below
                const picture = path.join(userData, 'window.png')
                await app.screenshot(picture).catch(() => null)
                // Or the quit waits on the box about edits the failed test left unsaved, and hides why it failed
                if (!passed) await app.answerUnsavedOnClose('discard').catch(() => null)
                let quitClean = false
                try {
                    await app.finish()
                    quitClean = true
                } finally {
                    // By path, which Playwright copies into the results folder; a body stays in memory
                    if (!(passed && quitClean) && existsSync(picture))
                        await testInfo.attach('window', { path: picture })
                    const log = path.join(userData, 'logs', 'main.log')
                    if (existsSync(log)) await testInfo.attach('main.log', { path: log })
                }
            }
        },
        // Apart from the test's own. Playwright drops a fixture that runs out of time without its cleanup,
        // so this outlasts the slowest start and kill in testApp.ts.
        { timeout: 120_000 },
    ],

    // A stand-in for a job board or company site: the app reaches nothing but this machine
    // eslint-disable-next-line no-empty-pattern -- as above
    site: async ({}, use) => {
        const pages = new Map<string, string>()
        const requests: string[] = []
        const server = createServer((req, res) => {
            requests.push(req.url ?? '')
            const body = pages.get(req.url ?? '')
            res.writeHead(body === undefined ? 404 : 200, {
                'content-type': 'text/html; charset=utf-8',
            })
            res.end(body ?? 'Not found')
        })
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
        const { port } = server.address() as AddressInfo
        await use({
            requests,
            serve(page, body) {
                pages.set(page, body)
                return `http://127.0.0.1:${port}${page}`
            },
        })
        server.closeAllConnections()
        await new Promise((resolve) => server.close(resolve))
    },
})
