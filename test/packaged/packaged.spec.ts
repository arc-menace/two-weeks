// The app as `npm run make` packages it: its asar, database module, preload and fuses. What the app does is
// test/e2e's to check, on a build that can be driven more closely.
import { chromium, expect, test } from '@playwright/test'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { finishOnboarding } from '../e2e/onboard'

const START_MS = 30_000
const QUIT_MS = 15_000

/** Where Forge leaves the app for this machine, beside the installers made from it. */
function packagedApp() {
    const folder = path.resolve(
        __dirname,
        '../../out',
        `two-weeks-${process.platform}-${process.arch}`,
    )
    const exe = {
        win32: 'two-weeks.exe',
        darwin: 'two-weeks.app/Contents/MacOS/two-weeks',
    }[process.platform as string]
    return path.join(folder, exe ?? 'two-weeks')
}

// covers APP-3
test('the packaged app starts on a clean profile, shows its pages and quits', async () => {
    const exe = packagedApp()
    expect(existsSync(exe), `${exe} exists: run npm run make first`).toBe(true)

    const userData = mkdtempSync(path.join(os.tmpdir(), 'two-weeks-packaged-'))
    const temp = path.join(userData, 'Temp')
    mkdirSync(temp)
    const { TWOWEEKS_SEED: _seed, ...env } = process.env
    // Over Chromium's own port: the fuses turn off the Node debugger Playwright's Electron launch needs
    const app = spawn(
        exe,
        [
            '--remote-debugging-port=0',
            '--lang=en-US',
            '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost',
            '--disable-backgrounding-occluded-windows',
        ],
        {
            env: { ...env, TWOWEEKS_USER_DATA: userData, TEMP: temp, TMP: temp, TMPDIR: temp },
            stdio: ['ignore', 'ignore', 'pipe'],
        },
    )
    let stderr = ''
    app.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
    const exited = new Promise<number | null>((resolve) => app.once('exit', resolve))
    const log = path.join(userData, 'logs', 'main.log')

    try {
        const address = () => /DevTools listening on (ws:\S+)/.exec(stderr)?.[1] ?? ''
        await expect.poll(address, { timeout: START_MS }).not.toBe('')
        const browser = await chromium.connectOverCDP(address())
        const context = browser.contexts()[0]!
        const page = context.pages()[0] ?? (await context.waitForEvent('page'))

        await expect(page.getByText('Step 1 of 4')).toBeVisible({ timeout: START_MS })
        await finishOnboarding(page)
        const sidebar = page.getByRole('navigation').filter({ hasText: 'Career Journal' })
        await expect(sidebar).toBeVisible()

        // Quits the whole app, on macOS too
        const session = await browser.newBrowserCDPSession()
        await session.send('Browser.close').catch(() => {})
        let timer: NodeJS.Timeout | undefined
        const hung = new Promise<'hung'>((resolve) => {
            timer = setTimeout(() => resolve('hung'), QUIT_MS)
        })
        expect(await Promise.race([exited, hung]), 'exit code').toBe(0)
        clearTimeout(timer)

        // Both sides' errors since launch, most of them from before anything could connect
        const lines = readFileSync(log, 'utf8').split('\n')
        expect(lines.some((line) => / INFO +\[main\] .*\[startup\] ready/.test(line))).toBe(true)
        const errors = lines.filter((line) => / ERROR \[/.test(line))
        expect(errors, 'errors logged by the app').toEqual([])
    } finally {
        if (app.exitCode === null) {
            app.kill('SIGKILL')
            await exited
        }
        if (existsSync(log)) await test.info().attach('main.log', { path: log })
        // By path, which lands in the folder CI uploads; a body doesn't
        const output = path.join(userData, 'stderr.log')
        writeFileSync(output, stderr)
        await test.info().attach('stderr.log', { path: output })
        rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
    }
})
