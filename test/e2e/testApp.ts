// The real app on a throwaway profile, driven through Playwright. Tests get one from fixtures.ts.
import { _electron, expect, type ElectronApplication, type Page } from '@playwright/test'
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { CLI_START_FLAG } from '../../src/rpc/protocol'

const ROOT = path.resolve(__dirname, '..', '..')
// Together under the app fixture's timeout, so a hung app is killed here before its profile is deleted
const START_MS = 20_000
const QUIT_MS = 15_000

/** `blank`: first launch, at onboarding. `fresh`: past onboarding with one empty job search.
 *  `seeded`: past onboarding with the invented marketing set (src/db/seed/marketing). */
export type Start = 'blank' | 'fresh' | 'seeded'

export type SidebarPage =
    'Home' | 'Applications' | 'Companies' | 'Documents' | 'Career Journal' | 'Settings'

// What the launcher adds to main's globals, and the calls made from the page by hand
type MainGlobals = { e2eOpened: string[] }
type PageGlobals = {
    api: {
        updateUser(patch: {
            acceptedTosTimeStamp: Date
            onboardingCompletedAt: Date
        }): Promise<unknown>
    }
}

export class TestApp {
    private electron: ElectronApplication | null = null
    private window: Page | null = null
    /** The app's own: on Windows Playwright's process() is the shell it starts Electron through. */
    private pid = 0
    private readonly allowed: RegExp[] = []

    constructor(
        /** The profile: database, `Documents/` (resumes), `Downloads/`, `logs/main.log`. */
        readonly userData: string,
        private readonly start: Start,
    ) {}

    get running() {
        return this.electron !== null
    }

    /** The window. `relaunch()` opens a new one, so ask again then: a locator made before it finds nothing. */
    get page(): Page {
        if (!this.window) throw new Error('The app is not running')
        return this.window
    }

    /** Main's side, for what no helper here covers. */
    get main(): ElectronApplication {
        if (!this.electron) throw new Error('The app is not running')
        return this.electron
    }

    async launch() {
        await this.startElectron()
        await this.awaitWindow()
    }

    /** As the CLI starts it: running with no window. `flag` is for the one an older CLI passes. */
    async launchHeadless(flag = CLI_START_FLAG) {
        await this.startElectron([flag])
    }

    /** Runs the CLI from source against this app, and returns what it printed. */
    async cli(...args: string[]) {
        const { stdout } = await promisify(execFile)(
            process.execPath,
            ['--import', 'tsx', path.join(ROOT, 'src', 'cli', 'index.ts'), ...args],
            {
                cwd: ROOT,
                env: { ...process.env, TWOWEEKS_USER_DATA: this.userData },
                timeout: START_MS,
                windowsHide: true,
            },
        )
        return stdout.trim()
    }

    private async startElectron(flags: string[] = []) {
        const { TWOWEEKS_CRASH_KEY: _crash, TWOWEEKS_USAGE_KEY: _usage, ...env } = process.env
        // Its own temp folder too: startup clears the tour's example documents out of the shared one
        const temp = path.join(this.userData, 'Temp')
        mkdirSync(temp, { recursive: true })
        // No executablePath: only when it finds Electron itself does Playwright hold startup until it listens
        this.electron = await _electron.launch({
            args: [
                path.join(ROOT, '.e2e'),
                '--lang=en-US',
                ...flags,
                // The launcher stops main's requests; this stops Chromium's own, like spellcheck dictionaries
                '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost',
                // A covered window stops drawing, and pages wait on a frame to show
                '--disable-backgrounding-occluded-windows',
                '--disable-renderer-backgrounding',
                '--disable-background-timer-throttling',
            ],
            env: {
                ...(env as Record<string, string>),
                TWOWEEKS_USER_DATA: this.userData,
                TEMP: temp,
                TMP: temp,
                TMPDIR: temp,
                TWOWEEKS_SEED: this.start === 'seeded' ? 'marketing' : 'off',
            },
            // Playwright turns it off on Linux, and the app ships with it on
            chromiumSandbox: true,
            timeout: START_MS,
        })
        this.pid = await this.electron.evaluate(() => process.pid)
    }

    /** The first window, once it has loaded. */
    async awaitWindow() {
        this.window = await this.main.firstWindow({ timeout: START_MS })
        await this.ready()
    }

    /** The splash is gone and the app or onboarding shows. */
    private async ready() {
        await expect(this.sidebar.or(this.onboarding)).toBeVisible({ timeout: START_MS })
    }

    get sidebar() {
        return this.page.getByRole('navigation').filter({ hasText: 'Career Journal' })
    }

    get onboarding() {
        return this.page.getByText(/^Step \d of 4$/)
    }

    /** Gets past onboarding for a test that isn't about it. */
    async skipOnboarding() {
        if (this.start === 'fresh') {
            await this.page.getByRole('button', { name: 'Get started' }).click()
            // The kit's checkboxes are hidden inside their label, which is what a user clicks
            await this.page.getByText('I accept the terms').click()
            await this.page.getByRole('button', { name: 'Next' }).click()
            await this.page.getByLabel('I started looking on').waitFor()
            await this.page.getByRole('button', { name: 'Next' }).click()
            await this.page.getByRole('button', { name: 'Finish' }).click()
            await this.page.getByRole('button', { name: 'Not now' }).click()
        } else {
            // Not through the steps: Finish would move the seeded search's start date
            await this.page.evaluate(() => {
                const { api } = globalThis as unknown as PageGlobals
                const now = new Date()
                return api.updateUser({ acceptedTosTimeStamp: now, onboardingCompletedAt: now })
            })
            await this.page.reload()
        }
        await expect(this.sidebar).toBeVisible({ timeout: START_MS })
    }

    async goTo(name: SidebarPage) {
        // From the start only: Home's name goes on to say what waits, and the goal's ends in "applications today"
        const link = this.sidebar.getByRole('link', { name: new RegExp(`^${name}`) })
        await link.click()
        await expect(link).toHaveAttribute('aria-current', 'page')
    }

    /** Quits as a user would. Fails on a hang or a bad exit code. */
    async quit() {
        const electron = this.main
        const child = electron.process()
        const exited = new Promise<number | null>((resolve) => {
            if (child.exitCode !== null) resolve(child.exitCode)
            else child.once('exit', resolve)
        })
        // Calls app.quit(), then drops the debugger, which would otherwise hold the process open
        const closed = electron.close().catch(() => {})
        let timer: NodeJS.Timeout | undefined
        const hung = new Promise<'hung'>((resolve) => {
            timer = setTimeout(() => resolve('hung'), QUIT_MS)
        })
        const code = await Promise.race([exited, hung])
        clearTimeout(timer)
        const { pid } = this
        this.electron = null
        this.window = null
        this.pid = 0
        if (code === 'hung') {
            // Not SIGTERM, which the app answers with the quit that just hung. 0 would be this whole process group.
            if (pid) process.kill(pid, 'SIGKILL')
            else child.kill('SIGKILL')
            await exited
            throw new Error(`The app did not quit within ${QUIT_MS / 1000}s`)
        }
        await closed
        expect(code, 'exit code').toBe(0)
    }

    /** Quits and starts again on the same profile: what is still there was saved. */
    async relaunch() {
        await this.quit()
        await this.launch()
    }

    /** Ends a test: quits if it is still running, then fails on any error either side logged. */
    async finish() {
        if (this.running) await this.quit()
        const file = path.join(this.userData, 'e2e-errors.jsonl')
        const errors = existsSync(file)
            ? readFileSync(file, 'utf8')
                  .trim()
                  .split('\n')
                  .map((line) => JSON.parse(line) as string)
            : []
        const unexpected = errors.filter((e) => !this.allowed.some((a) => a.test(e)))
        expect(unexpected, 'errors logged by the app').toEqual([])
    }

    // async, so having no window rejects rather than throws
    async screenshot(file: string) {
        await this.page.screenshot({ path: file, timeout: 5_000 })
    }

    /** For a test that provokes a failure: a logged error matching this doesn't fail it. */
    allowError(pattern: RegExp) {
        this.allowed.push(pattern)
    }

    /** The next save dialogs answer with this path, or as cancelled for null. */
    async answerSaveDialog(file: string | null) {
        await this.main.evaluate(({ dialog }, filePath) => {
            dialog.showSaveDialog = () =>
                Promise.resolve({ canceled: filePath === null, filePath: filePath ?? '' })
        }, file)
    }

    /** The next open dialogs answer with these paths, or as cancelled for none. */
    async answerOpenDialog(files: string[]) {
        await this.main.evaluate(({ dialog }, filePaths) => {
            dialog.showOpenDialog = () =>
                Promise.resolve({ canceled: filePaths.length === 0, filePaths })
        }, files)
    }

    /** The next "unsaved changes" box on closing the window: discard them, or stay. */
    async answerUnsavedOnClose(answer: 'discard' | 'cancel') {
        await this.main.evaluate(
            ({ dialog }, button) => {
                dialog.showMessageBoxSync = () => button
            },
            answer === 'discard' ? 0 : 1,
        )
    }

    /** Every link, file and folder the app handed to the OS since launch. None really opens. */
    opened(): Promise<string[]> {
        return this.main.evaluate(() => (globalThis as unknown as MainGlobals).e2eOpened)
    }
}
