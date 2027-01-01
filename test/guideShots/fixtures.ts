// The app as the guide's pictures show it: in one of the site's languages and one theme, on a set day,
// with the marketing data and this folder's additions. docs/build.md, "Pictures in the guide".
import type { Locator, Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { setLanguage, t, type Locale } from '../../src/i18n'
import '../../src/i18n/translations'
import { DEFAULT_STATUS_OPTIONS } from '../../src/shared/applicationStatus'
import type { apiChannels, IpcContract } from '../../src/shared/ipcContract'
import { expect, test as base } from '../e2e/fixtures'
import type { TestApp } from '../e2e/testApp'
import { NOW, RESUME, SKILLS, WEEK } from './data'
import { LANGUAGES, type Options } from './options'

// The app and this process must agree on what day NOW is
process.env.TZ = 'America/Denver'
process.env.TWOWEEKS_E2E_PICTURES_AT = NOW

type Api = {
    [K in keyof typeof apiChannels]: (typeof apiChannels)[K] extends keyof IpcContract
        ? IpcContract[(typeof apiChannels)[K]]
        : never
}

const OUT = path.resolve(__dirname, '../../site/public/guide')
export const SCALE = 2
const WINDOW = { width: 1120, height: 860 }

export class Shots {
    constructor(
        readonly app: TestApp,
        readonly language: Options['language'],
        readonly theme: Options['theme'],
    ) {}

    get page(): Page {
        return this.app.page
    }

    file(name: string, extension: string) {
        const folder = path.join(OUT, this.language)
        mkdirSync(folder, { recursive: true })
        return path.join(folder, `${name}-${this.theme}.${extension}`)
    }

    async resize(size: Partial<typeof WINDOW> = {}) {
        const cdp = await this.page.context().newCDPSession(this.page)
        await cdp.send('Emulation.setDeviceMetricsOverride', {
            ...WINDOW,
            ...size,
            deviceScaleFactor: SCALE,
            mobile: false,
        })
    }

    async goTo(page: 'home' | 'applications' | 'companies' | 'journal' | 'resumes' | 'settings') {
        const name = t(`pages.router.titles.${page}`)
        // From the start only: a count can follow Home's name
        await this.page
            .getByRole('navigation')
            .getByRole('link', { name: new RegExp(`^${name}`) })
            .click()
        await this.page.mouse.move(0, 0)
    }

    /** Opens an application beside the list, and returns its pane. */
    async openApplication(title: string) {
        await this.goTo('applications')
        await this.applicationList.getByText(title).first().click()
        // Tabs opened before it stay on the page, hidden
        const details = this.page.locator('[data-tour="application-details"]')
        await expect(details.getByRole('heading', { name: title })).toBeVisible()
        return details
    }

    /** The section under a heading. */
    section(heading: string) {
        return this.page
            .locator('section:visible')
            .filter({ has: this.page.getByRole('heading', { name: heading }) })
            .last()
    }

    get applicationList() {
        return this.page.locator('[data-tour="application-list"]')
    }

    get documents() {
        return this.page.locator('[data-tour="documents-page"]')
    }

    get dialog() {
        return this.page.locator('dialog[open]')
    }

    /** The button in the preview that counts the checks passed. */
    get checks() {
        return this.page.locator('button[aria-expanded]').filter({ hasText: /^\s*\d+\/\d+\s*$/ })
    }

    /** The sample resume beside its PDF, with the room the panels would take. */
    async openResume() {
        const { page } = this
        const details = await this.openApplication('Senior Backend Engineer')
        await details.getByRole('button', { name: 'Resume', exact: true }).click()
        await page.getByRole('button', { name: t('layout.appSidebar.collapseSidebar') }).click()
        await page.getByRole('button', { name: t('resume.resumeWorkspace.collapsePanel') }).click()
        await page.getByRole('button', { name: t('resume.documentHeader.openPdf') }).click()
        // Its checks come in with the PDF
        await this.checks.waitFor()
    }

    /** What is drawn from the first of `parts` to the last, with `pad` around it. */
    async box(parts: Locator[], pad = 12) {
        const boxes = await Promise.all(parts.map((part) => part.boundingBox()))
        const found = boxes.map((box, i) => {
            if (!box) throw new Error(`Not on the page: ${String(parts[i])}`)
            return box
        })
        const x = Math.max(0, Math.min(...found.map((b) => b.x)) - pad)
        const y = Math.max(0, Math.min(...found.map((b) => b.y)) - pad)
        const right = Math.max(...found.map((b) => b.x + b.width)) + pad
        const bottom = Math.max(...found.map((b) => b.y + b.height)) + pad
        // Whole even numbers, which a video needs
        const even = (n: number) => Math.round(n / 2) * 2
        return { x: even(x), y: even(y), width: even(right - x), height: even(bottom - y) }
    }

    /** Clears what differs between runs or comes from the clicks that led here. Returns what lets the
     *  page be clicked again. */
    private async tidy() {
        // Nothing hovered, by this pointer or by the screen's own, which is over the window too
        const untouchable = await this.page.addStyleTag({
            content: '* { pointer-events: none !important }',
        })
        await this.page.mouse.move(0, 0)
        // A click scrolls its target into view, by more or less as the page around it loads. And the
        // resume editor's scrollbar and the ruler in it are sometimes still up after the pointer left.
        await this.page.evaluate(`for (const el of document.querySelectorAll('*'))
            if (el.scrollTop && !el.closest('dialog')) el.scrollTop = 0`)
        await this.page.addStyleTag({
            content:
                '.monaco-scrollable-element > .scrollbar, .decorationsOverviewRuler { opacity: 0 !important }',
        })
        await this.settled()
        // After the rest, since a dialog takes the focus a moment after it opens
        await this.page.evaluate('document.activeElement?.blur()')
        // How long the PDF took
        const took = this.page.getByText(
            new RegExp(`^${t('resume.renderPreview.renderedIn', { duration: '.*' })}$`),
        )
        if (await took.count())
            await took.evaluate((el) => (el as unknown as { remove(): void }).remove())
        return () => untouchable.evaluate((el) => (el as unknown as { remove(): void }).remove())
    }

    /** Saves a picture of `parts`, or of the whole window. */
    async take(name: string, parts: Locator[] = [], pad?: number) {
        const touchable = await this.tidy()
        const { width, height } = await this.page.evaluate<{ width: number; height: number }>(
            '({ width: innerWidth, height: innerHeight })',
        )
        const clip = parts.length ? await this.box(parts, pad) : { x: 0, y: 0, width, height }
        const cdp = await this.page.context().newCDPSession(this.page)
        const capture = async () => {
            const { data } = await cdp.send('Page.captureScreenshot', {
                format: 'webp',
                quality: 78,
                // The guide's column is 640px, so 1.5x is plenty for a whole window
                clip: { ...clip, scale: clip.width > 1000 ? 0.75 : 1 },
            })
            return data
        }
        // A scrollbar or a focus ring fades on a timer that settled() can't see
        let picture = await capture()
        for (let same = 0; same < 3;) {
            await this.page.waitForTimeout(250)
            const next = await capture()
            same = next === picture ? same + 1 : 0
            picture = next
        }
        writeFileSync(this.file(name, 'webp'), Buffer.from(picture, 'base64'))
        await touchable()
    }

    /** `part`, or an error when something in it scrolls sideways and would be pictured cut off. */
    async whole(part: Locator) {
        const cut = await part.evaluate((el) => {
            type Box = { scrollWidth: number; clientWidth: number }
            const view = globalThis as unknown as {
                getComputedStyle(box: Box): { overflowX: string }
            }
            const root = el as unknown as { querySelectorAll(selector: string): Iterable<Box> }
            return [...root.querySelectorAll('*')].some(
                (box) =>
                    box.scrollWidth > box.clientWidth &&
                    ['auto', 'scroll'].includes(view.getComputedStyle(box).overflowX),
            )
        })
        if (cut) throw new Error(`Scrolls sideways, so it would be cut off: ${String(part)}`)
        return part
    }

    /** Animations over, fonts and pictures in. */
    async settled() {
        await this.page.evaluate(`(async () => {
            await document.fonts.ready
            const running = () => document.getAnimations().filter((a) =>
                a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity)
            for (let quiet = 0; quiet < 5; ) {
                await new Promise((done) => setTimeout(done, 60))
                quiet = running().length ? 0 : quiet + 1
            }
        })()`)
    }
}

/** The running app's own clock, moved to NOW. Its first page load was on the real one. */
async function setClock(page: Page) {
    // As launcher.cjs does for main, which runs without this file
    await page.addInitScript(
        (ahead) => {
            const Real = Date
            const now = () => Real.now() + ahead
            globalThis.Date = new Proxy(Real, {
                construct: (target, args: []) =>
                    args.length ? new target(...args) : new target(now()),
                get: (target, key) => (key === 'now' ? now : (Reflect.get(target, key) as unknown)),
            })
        },
        Date.parse(NOW) - Date.now(),
    )
}

/** The default statuses' names, from the seed's English to the language being pictured. */
function translatedStatuses(locale: Locale): Record<string, string> {
    setLanguage('en')
    const english = DEFAULT_STATUS_OPTIONS.map(({ status }) => status)
    setLanguage(locale)
    return Object.fromEntries(DEFAULT_STATUS_OPTIONS.map(({ status }, i) => [english[i]!, status]))
}

async function saveSettings(page: Page, language: Locale, theme: Options['theme']) {
    await page.evaluate(
        async (device) => {
            const { api } = globalThis as unknown as { api: Api }
            await api.updateDeviceSettings(device)
            await api.updateUser({
                applicationGoalCount: 5,
                applicationGoalPeriod: 'week',
                // The seed's example.com reads as a placeholder to the resume checks
                email: 'alex@alexmorgan.example',
                // On, no past event is ever in question, and Home never asks "Did this happen?"
                autoCompleteStatuses: false,
            })
        },
        { language, theme },
    )
}

/** Marks the seed's past events as happened, and names every status as `words` does: what onboarding
 *  does for someone who picks a language there. */
async function finishTimelines(page: Page, words: Record<string, string>) {
    await page.evaluate(
        async ({ words, now }) => {
            const { api } = globalThis as unknown as { api: Api }
            for (const option of await api.getAllApplicationStatusOptions()) {
                const status = words[option.status]
                if (status) await api.updateApplicationStatusOption({ ...option, status })
            }
            for (const { id } of await api.getAllApplicationTrackers()) {
                const steps = await api.getStatusesForApplicationTracker(id)
                const past = steps.filter((s) => s.eventDate && s.eventDate < new Date(now))
                await api.markApplicationTrackerStatusesComplete(
                    past.map((s) => s.id),
                    true,
                )
                for (const step of await api.getStatusesForApplicationTracker(id)) {
                    const status = words[step.status]
                    if (status)
                        await api.updateApplicationTrackerStatus({
                            ...step,
                            status,
                            compensationId: step.compensation?.id ?? null,
                        })
                }
            }
        },
        { words, now: NOW },
    )
}

async function addSkills(page: Page) {
    await page.evaluate(async (skills) => {
        const { api } = globalThis as unknown as { api: Api }
        const trackers = await api.getAllApplicationTrackers()
        for (const [company, names] of Object.entries(skills)) {
            const { jobListing } = trackers.find((t) => t.jobListing.company?.name === company)!
            await api.updateJobListing({
                ...jobListing,
                companyId: jobListing.company?.id ?? null,
                hirerId: jobListing.hirer?.id ?? null,
                compensationId: jobListing.compensation?.id ?? null,
                skills: names.map((name) => ({ name, years: null })),
            })
        }
    }, SKILLS)
}

async function addResume(page: Page) {
    await page.evaluate(
        async ({ company, text }) => {
            const { api } = globalThis as unknown as { api: Api }
            const trackers = await api.getAllApplicationTrackers()
            // The templates a resume is made from, which the app adds when Documents first opens
            await api.createStarterDocuments()
            const { path } = (await api.createApplicationDocument({
                applicationTrackerId: trackers.find((t) => t.jobListing.company?.name === company)!
                    .id,
                kind: 'resume',
                name: 'Resume',
                sourcePath: null,
            })) as { path: string }
            const { content } = await api.readDocument(path)
            const front = content.slice(0, content.indexOf('\n---', 3))
            await api.writeDocument(path, `${front}\n---\n\n${text}`)
        },
        { company: 'Larchmere Labs', text: RESUME },
    )
}

/** No tab open. Otherwise the app opens one by itself, and not the same one each time. */
async function closeTabs(page: Page) {
    await page.evaluate(async () => {
        const { api, localStorage } = globalThis as unknown as {
            api: Api
            localStorage: { setItem(key: string, value: string): void }
        }
        const searches = (await api.getAllApplicationTrackers()).map((t) => t.jobSearchId)
        const none = { panes: [], recent: [], preview: null }
        localStorage.setItem(
            'applicationTabs',
            JSON.stringify(Object.fromEntries(searches.map((id) => [id, none]))),
        )
    })
}

/** Last of the writes, since the list has the newest first. */
async function addWeek(page: Page, words: Record<string, string>) {
    await page.evaluate(
        async ({ week, words, now }) => {
            const { api } = globalThis as unknown as { api: Api }
            const options = await api.getAllApplicationStatusOptions()
            const trackers = await api.getAllApplicationTrackers()
            for (const event of week) {
                const { status, icon, color, kind } = options.find(
                    (o) => o.status === words[event.status],
                )!
                const eventDate = new Date(now)
                eventDate.setDate(eventDate.getDate() + event.day)
                eventDate.setHours(event.hour ?? 9, 0, 0, 0)
                await api.createApplicationTrackerStatus({
                    applicationTrackerId: trackers.find(
                        (t) => t.jobListing.company?.name === event.company,
                    )!.id,
                    status,
                    icon,
                    color,
                    kind,
                    title: event.title ?? null,
                    eventDate,
                    eventHasTime: event.hour !== undefined,
                    durationMinutes: null,
                    location: null,
                    contactMethod: null,
                    completed: event.happened,
                    compensationId: null,
                })
                // Two written in one millisecond would sort either way
                await new Promise((done) => setTimeout(done, 5))
            }
        },
        { week: WEEK, words, now: NOW },
    )
}

async function prepare(shots: Shots) {
    const { page, language, theme } = shots
    const locale = LANGUAGES[language]
    const words = translatedStatuses(locale)
    await setClock(page)
    await saveSettings(page, locale, theme)
    await finishTimelines(page, words)
    await addSkills(page)
    await addResume(page)
    await addWeek(page, words)
    await closeTabs(page)
    await page.reload()
    await expect(page.locator('[data-tour="nav-home"]')).toBeVisible()
    page.setDefaultTimeout(8_000)
    await shots.resize()
}

export const test = base.extend<Options & { shots: Shots }>({
    start: 'seeded',
    language: ['en', { option: true }],
    theme: ['light', { option: true }],
    shots: async ({ app, language, theme }, use) => {
        const shots = new Shots(app, language, theme)
        await prepare(shots)
        await use(shots)
    },
})

export { expect, t }
