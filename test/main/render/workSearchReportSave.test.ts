// Saving the work search report (sc-498): typst's run, the save dialog and what is left on
// disk, with a fake typst. Two cases render with the real one, skipped when vendor/ has no
// binaries (run `npm run tools:fetch`).
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError, type PickSavePath } from '../../../src/main/handlers/shared'
import { pdfPageCount } from '../../../src/main/render/pdfPages'
import { initRenderService, stopAllRenders } from '../../../src/main/render/renderDocument'
import {
    initWorkSearchReport,
    SaveWorkSearchReport,
} from '../../../src/main/report/workSearchReport'
import { addDays, startOfDay } from '../../../src/shared/applicationStats'
import { workSearchReportFileName } from '../../../src/shared/workSearchReport'
import { initTelemetry } from '../../../src/main/telemetry/telemetry'
import { useFakeClock } from '../helpers/clock'
import { setupTestDb, testDir } from '../helpers/db'
import {
    makeApplicationContact,
    makeApplicationTracker,
    makeApplicationTrackerStatus,
    makeCompany,
    makeContact,
    makeJobListing,
    makeJobSearch,
    makeUser,
} from '../helpers/factories'
import { recordUsage } from '../helpers/usage'
import { exe, haveTools, TEMPLATES } from './templatesHarness'

setupTestDb()

const FAKE = fileURLToPath(new URL('./fixtures/fakeRender.mjs', import.meta.url))

// The save reads main's clock, held here at Wednesday 25 Nov 2026; the range is the four weeks up to it.
const NOW = new Date(2026, 10, 25, 15)
const TODAY = startOfDay(NOW)
const RANGE = { from: addDays(TODAY, -27), to: TODAY }
const daysAgo = (days: number) => addDays(TODAY, -days).toISOString()

let workFolder: string
let downloads: string
let scenarioFile: string
let recordFile: string
let searchId: string

type TypstRun = { tool: string; args: string[]; stdin: string }

/** What the fake typst does on its next run. */
const typstWill = (typst: { stderr?: string; exit?: number } = {}) =>
    writeFile(scenarioFile, JSON.stringify({ record: recordFile, typst }))

const typstRuns = async (): Promise<TypstRun[]> =>
    (await readFile(recordFile, 'utf8').catch(() => ''))
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as TypstRun)

const cancel: PickSavePath = () => Promise.resolve(null)
const saveTo = (target: string) => vi.fn<PickSavePath>(() => Promise.resolve(target))

/** An application in the seeded search, applied to `days` ago. */
async function applied(days: number, listing: Parameters<typeof makeJobListing>[0] = {}) {
    const tracker = await makeApplicationTracker({
        jobSearchId: searchId,
        jobListingId: (await makeJobListing(listing)).id,
    })
    await makeApplicationTrackerStatus({
        applicationTrackerId: tracker.id,
        eventDate: daysAgo(days),
        completed: true,
    })
    return tracker
}

beforeEach(async () => {
    useFakeClock(NOW)
    workFolder = path.join(testDir(), 'reports')
    downloads = path.join(testDir(), 'Downloads')
    scenarioFile = path.join(testDir(), 'scenario.json')
    recordFile = path.join(testDir(), 'record.jsonl')
    for (const folder of [workFolder, downloads]) await rm(folder, { recursive: true, force: true })
    await rm(recordFile, { force: true })
    await mkdir(downloads, { recursive: true })
    process.env.FAKE_RENDER_SCENARIO = scenarioFile
    initRenderService({
        cacheFolder: path.join(testDir(), 'render-cache'),
        templateFolder: TEMPLATES,
        tool: (tool) => ({ command: process.execPath, prefixArgs: [FAKE, tool] }),
    })
    initWorkSearchReport({ templateFolder: TEMPLATES, workFolder, downloadsFolder: downloads })
    await makeUser()
    searchId = (await makeJobSearch()).id
    await typstWill()
})

afterEach(() => stopAllRenders())

describe('saving the report', () => {
    it('saves the PDF where the dialog says and answers how many activities it lists', async () => {
        await applied(3)
        await applied(10)
        const target = path.join(testDir(), 'picked.pdf')
        const pick = saveTo(target)

        await expect(SaveWorkSearchReport(searchId, RANGE, pick)).resolves.toBe(2)

        expect((await readFile(target, 'latin1')).startsWith('%PDF')).toBe(true)
    })

    it('starts the dialog in Downloads, on a name that gives the range', async () => {
        await applied(3)
        const pick = saveTo(path.join(testDir(), 'picked.pdf'))

        await SaveWorkSearchReport(searchId, RANGE, pick)

        expect(pick).toHaveBeenCalledExactlyOnceWith(
            path.join(downloads, workSearchReportFileName(RANGE)),
        )
    })

    it("compiles the app's own template, able to read only a folder made for this report", async () => {
        await applied(3)

        await SaveWorkSearchReport(searchId, RANGE, saveTo(path.join(testDir(), 'picked.pdf')))

        const runs = await typstRuns()
        expect(runs).toHaveLength(1)
        const { args, stdin } = runs[0]!
        expect(args[0]).toBe('compile')
        expect(stdin).toBe(
            await readFile(path.join(TEMPLATES, 'report', 'work-search.typ'), 'utf8'),
        )
        const root = args.find((a) => a.startsWith('--root='))!.slice('--root='.length)
        expect(path.dirname(root)).toBe(workFolder)
        expect(args).toContain('--ignore-system-fonts')
        expect(args.filter((a) => a.startsWith('--font-path='))).toEqual([
            `--font-path=${path.join(TEMPLATES, 'fonts')}`,
        ])
    })

    describe('usage events', () => {
        afterEach(() => initTelemetry({ crash: null, usage: null }))

        it('reports how many activities and benefit weeks a saved report covers', async () => {
            await applied(3)
            await applied(10)
            const usage = recordUsage()
            const target = path.join(testDir(), 'picked.pdf')
            // Sunday through Wednesday is one benefit week; the four weeks back touch five.
            await SaveWorkSearchReport(
                searchId,
                { from: addDays(TODAY, -3), to: TODAY },
                saveTo(target),
            )
            await SaveWorkSearchReport(searchId, RANGE, saveTo(target))
            expect(usage.named('work report saved')).toEqual([
                { activities: '1-5', weeks: '1', origin: 'app' },
                { activities: '1-5', weeks: '5+', origin: 'app' },
            ])
        })

        it('reports nothing when the dialog is cancelled', async () => {
            await applied(3)
            const usage = recordUsage()
            await SaveWorkSearchReport(searchId, RANGE, cancel)
            expect(usage.named('work report saved')).toEqual([])
        })
    })

    it('writes nothing and answers null when the dialog is cancelled', async () => {
        await applied(3)

        await expect(SaveWorkSearchReport(searchId, RANGE, cancel)).resolves.toBeNull()

        expect(await readdir(downloads)).toEqual([])
    })

    it.each([
        ['saved', () => saveTo(path.join(testDir(), 'picked.pdf')), {}],
        ['cancelled', () => cancel, {}],
        ['failed', () => cancel, { stderr: '<stdin>:3:1: error: boom', exit: 1 }],
    ])("leaves none of the user's records in temp once it has %s", async (_name, pick, typst) => {
        await applied(3)
        await typstWill(typst)

        await SaveWorkSearchReport(searchId, RANGE, pick()).catch(() => undefined)

        expect(await readdir(workFolder)).toEqual([])
    })

    it("fails with typst's message, before any dialog", async () => {
        await applied(3)
        await typstWill({ stderr: '<stdin>:3:1: error: unknown variable: reprot', exit: 1 })
        const pick = vi.fn(cancel)

        const error: unknown = await SaveWorkSearchReport(searchId, RANGE, pick).catch(
            (e: unknown) => e,
        )

        expect(error).toBeInstanceOf(AppError)
        expect((error as AppError).message).toBe('unknown variable: reprot')
        expect(pick).not.toHaveBeenCalled()
    })

    it('refuses a range with no activity without running typst or asking where to save', async () => {
        const pick = vi.fn(cancel)

        await expect(SaveWorkSearchReport(searchId, RANGE, pick)).rejects.toThrow(
            'No activities in those dates.',
        )

        expect(await typstRuns()).toEqual([])
        expect(pick).not.toHaveBeenCalled()
    })
})

describe.skipIf(!haveTools)('the report through real typst', () => {
    beforeEach(() => {
        initRenderService({
            cacheFolder: path.join(testDir(), 'render-cache'),
            templateFolder: TEMPLATES,
            tool: (tool) => ({ command: exe(tool), prefixArgs: [] }),
        })
    })

    const pagesOf = async (target: string) => pdfPageCount(await readFile(target))

    it("renders the user's text as text, whatever typst would read into it", async () => {
        const company = await makeCompany({ name: '#panic("x") $y$ [z] *b* _i_ `r` @ref <l>' })
        const tracker = await applied(3, {
            jobTitle: '#import "x.typ": * \\ // ~ - -- "quoted"',
            companyId: company.id,
            location: '= Heading\n+ list',
            jobListingUrl: 'https://acme.example/jobs/#frag?x=[1]&y=$2',
        })
        const contact = await makeContact({
            firstName: '#let x = 1',
            lastName: '<script>',
            email: 'a#b@acme.example',
        })
        await makeApplicationContact({
            applicationTrackerId: tracker.id,
            contactId: contact.id,
            role: '$role$',
        })
        const target = path.join(testDir(), 'syntax.pdf')

        await expect(SaveWorkSearchReport(searchId, RANGE, saveTo(target))).resolves.toBe(1)

        expect(await pagesOf(target)).toBe(1)
    })

    it('runs a long report over several pages', async () => {
        for (let i = 0; i < 40; i++) await applied(1 + (i % 20), { jobTitle: `Technician ${i}` })
        const target = path.join(testDir(), 'long.pdf')

        await expect(SaveWorkSearchReport(searchId, RANGE, saveTo(target))).resolves.toBe(40)

        expect(await pagesOf(target)).toBeGreaterThan(1)
    })
})
