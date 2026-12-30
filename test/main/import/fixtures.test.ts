// The committed files in fixtures/clean/, one per format, read end to end. They stay
// byte-for-byte fixed so a parser change or a SheetJS upgrade that reads them
// differently fails here. See fixtures/generate.ts for what each one covers.
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it } from 'vitest'
import { tm } from '../../../src/i18n'
import { GetAllApplicationStatusOptions } from '../../../src/main/handlers/applicationStatusOptionHandler'
import { GetAllApplicationTrackers } from '../../../src/main/handlers/applicationTrackerHandler'
import { GetJobListingDescription } from '../../../src/main/handlers/jobListingHandler'
import { GetAllCompanies } from '../../../src/main/handlers/companyHandler'
import { CommitImport, PreviewImport } from '../../../src/main/import/applicationImport'
import type { ImportPreview } from '../../../src/shared/applicationImport'
import { compareStatuses, DEFAULT_STATUS_OPTIONS } from '../../../src/shared/applicationStatus'
import { firstKeys } from '../../../src/shared/orderKey'
import { setupTestDb } from '../helpers/db'
import { makeApplicationStatusOption, makeCompany, makeJobSearch } from '../helpers/factories'
import { openImport } from './openImport'

setupTestDb()

const fixture = (name: string) => fileURLToPath(new URL(`fixtures/clean/${name}`, import.meta.url))
const day = (year: number, month: number, date: number) => new Date(year, month - 1, date)

let jobSearchId = ''
beforeEach(async () => {
    jobSearchId = (await makeJobSearch({ name: 'Spring' })).id
    // No Withdrawn, so a fixture has a status the user's list lacks
    const options = DEFAULT_STATUS_OPTIONS.filter((o) => o.kind !== 'withdrawn')
    const keys = firstKeys(options.length)
    for (const [i, option] of options.entries()) {
        await makeApplicationStatusOption({ ...option, sortOrder: keys[i] })
    }
    await makeCompany({ name: 'Acme Corp' })
})

/** The review table's columns, one array per row. */
const table = (preview: ImportPreview) =>
    preview.rows.map((r) => [
        r.row,
        r.jobTitle,
        r.companyName,
        r.companyIsNew,
        r.dateApplied,
        r.status,
        r.pay && tm(r.pay),
        [...r.errors, ...r.warnings].map(tm),
        r.duplicate && tm(r.duplicate),
    ])

/** Imports what the dialog checks by default: no errors, no duplicates. */
async function importDefaults(file: string, pick: Parameters<typeof openImport>[2] = {}) {
    const { token, choices } = await openImport(fixture(file), jobSearchId, pick)
    const preview = await PreviewImport(token, choices)
    const skipRows = preview.rows.filter((r) => r.errors.length || r.duplicate).map((r) => r.row)
    return CommitImport(token, choices, skipRows)
}

async function imported(jobTitle: string) {
    const tracker = (await GetAllApplicationTrackers()).find(
        (t) => t.jobListing.jobTitle === jobTitle,
    )
    if (!tracker) throw new Error(`${jobTitle} was not imported`)
    const steps = [...tracker.statuses]
        .sort(compareStatuses)
        .map((s) => [s.status, s.eventDate, s.completed])
    const description = await GetJobListingDescription(tracker.jobListing.id)
    return { ...tracker.jobListing, description, notes: tracker.notes, steps }
}

describe('app-export.csv', () => {
    it('opens with the byte order mark stripped and the blank row left out', async () => {
        const { opened, choices } = await openImport(fixture('app-export.csv'), jobSearchId)
        expect(opened.sheets.map((s) => [s.name, s.rowNumbers])).toEqual([
            ['Sheet1', [1, 2, 3, 4, 6, 7, 8, 9]],
        ])
        expect(opened.sheets[0]!.topRows[0]!.cells[0]).toBe('Job title')
        expect(Object.keys(choices.mapping)).toHaveLength(12)
        expect(choices.mapping).toMatchObject({ jobTitle: 0, datePosted: 11 })
    })

    it('reads every row', async () => {
        const { token, choices } = await openImport(fixture('app-export.csv'), jobSearchId)
        expect(table(await PreviewImport(token, choices))).toEqual([
            [
                2,
                'Backend Engineer',
                'Initech, Inc.',
                true,
                day(2026, 5, 3),
                'Applied',
                '$120,000–$150,000 / year',
                [],
                null,
            ],
            [
                3,
                'Data Analyst',
                'Globex',
                true,
                day(2026, 5, 3),
                'Interview',
                '45 / hour',
                [],
                null,
            ],
            [
                4,
                'Frontend Engineer',
                'Acme Corp',
                false,
                day(2026, 5, 3),
                'Offer Received',
                '120,000 / year',
                [],
                null,
            ],
            [6, null, 'Umbrella', true, day(2026, 5, 10), 'Applied', null, ['No job title'], null],
            [
                7,
                'Platform Engineer',
                'Hooli',
                true,
                null,
                'Rejected',
                null,
                ["Date applied isn't a date", "Pay couldn't be read"],
                null,
            ],
            [
                8,
                'backend engineer',
                'Initech',
                true,
                day(2026, 5, 4),
                'Applied',
                null,
                [],
                'Same as row 2',
            ],
            [
                9,
                'QA Engineer',
                'Vandelay',
                true,
                null,
                'Waiting to hear back',
                '€92,000 / year',
                [],
                null,
            ],
        ])
    })

    it('imports every field of a row, quoted line breaks and quotes included', async () => {
        expect(await importDefaults('app-export.csv')).toEqual({
            created: 5,
            skipped: 2,
            failed: [],
        })
        expect(await imported('Backend Engineer')).toMatchObject({
            company: { name: 'Initech, Inc.' },
            jobListingUrl: 'https://jobs.initech.example/123?utm_source=board',
            location: 'Austin, TX',
            description: 'Build APIs.\nOwn the "billing" service.',
            notes: 'Referred by Sam',
            employmentType: 'fullTime',
            workplaceType: 'hybrid',
            datePosted: day(2026, 4, 28),
            compensation: {
                currency: 'USD',
                items: [{ kind: 'base', amountMin: 12_000_000, amountMax: 15_000_000 }],
            },
            steps: [
                ['Saved', day(2026, 5, 3), true],
                ['Applied', day(2026, 5, 3), true],
            ],
        })
        expect(await imported('Data Analyst')).toMatchObject({
            jobListingUrl: 'https://globex.example/careers/9',
            engagementType: 'contract',
            workplaceType: 'remote',
            datePosted: day(2026, 5, 1),
        })
    })

    it('creates the unmatched status as an option', async () => {
        await importDefaults('app-export.csv')
        const options = await GetAllApplicationStatusOptions()
        expect(options.at(-1)).toMatchObject({ status: 'Waiting to hear back', kind: null })
        expect((await imported('QA Engineer')).steps.at(-1)).toEqual([
            'Waiting to hear back',
            null,
            true,
        ])
    })
})

describe('job-hunt.xlsx', () => {
    const rows = { sheet: 'Applications', headerRow: 3, firstDataRow: 5 }

    it('lists both sheets, with the title, header and example rows offered', async () => {
        const { opened, choices } = await openImport(fixture('job-hunt.xlsx'), jobSearchId, rows)
        expect(opened.sheets.map((s) => [s.name, s.rowNumbers])).toEqual([
            ['Summary', [1, 2]],
            ['Applications', [1, 3, 4, 5, 6, 7]],
        ])
        expect(opened.sheets[1]!.topRows.map((r) => r.cells[0])).toEqual([
            'My job hunt 2026',
            'Role',
            'e.g. Engineer',
            'Site Reliability Engineer',
            'Product Designer',
            'Support Lead',
        ])
        expect(choices.mapping).toEqual({
            jobTitle: 0,
            company: 1,
            dateApplied: 2,
            status: 3,
            pay: 4,
            workplaceType: 5,
            url: 6,
        })
    })

    it('reads typed date and number cells', async () => {
        const { token, choices } = await openImport(fixture('job-hunt.xlsx'), jobSearchId, rows)
        expect(table(await PreviewImport(token, choices))).toEqual([
            [
                5,
                'Site Reliability Engineer',
                'Initrode',
                true,
                day(2026, 3, 14),
                'Recruiter Screening',
                '165,000 / year',
                [],
                null,
            ],
            [
                6,
                'Product Designer',
                'Soylent',
                true,
                day(2026, 3, 20),
                'Ghosted',
                '52.5 / hour',
                [],
                null,
            ],
            [7, 'Support Lead', 'Acme Corp', false, day(2026, 3, 1), 'Saved', null, [], null],
        ])
    })

    it('imports into the existing company and builds each timeline', async () => {
        expect(await importDefaults('job-hunt.xlsx', rows)).toEqual({
            created: 3,
            skipped: 0,
            failed: [],
        })
        const acme = (await GetAllCompanies()).filter((c) => c.name === 'Acme Corp')
        expect(acme).toHaveLength(1)
        expect(await imported('Support Lead')).toMatchObject({
            company: { id: acme[0]!.id },
            jobListingUrl: 'https://acme.example/jobs/lead',
            workplaceType: 'remote',
            steps: [
                ['Saved', day(2026, 3, 1), true],
                ['Applied', day(2026, 3, 1), true],
            ],
        })
        expect((await imported('Site Reliability Engineer')).steps).toEqual([
            ['Saved', day(2026, 3, 14), true],
            ['Applied', day(2026, 3, 14), true],
            ['Recruiter Screening', null, true],
        ])
    })
})

describe('applications.ods', () => {
    it('maps the alias headers and leaves the unknown column out', async () => {
        const { opened, choices } = await openImport(fixture('applications.ods'), jobSearchId)
        expect(opened.sheets.map((s) => [s.name, s.rowNumbers])).toEqual([
            ['Sheet1', [1, 2, 3, 4, 5]],
        ])
        expect(choices.mapping).toEqual({
            jobTitle: 0,
            company: 1,
            status: 2,
            pay: 3,
            dateApplied: 4,
            url: 5,
            workplaceType: 7,
            employmentType: 8,
        })
    })

    it('reads every row', async () => {
        const { token, choices } = await openImport(fixture('applications.ods'), jobSearchId)
        const preview = await PreviewImport(token, choices)
        expect(preview.statusValues.map((v) => [v.value, v.count, v.matchId !== null])).toEqual([
            ['Interview', 2, true],
            ['Withdrawn', 1, false],
            ['Applied', 1, true],
        ])
        expect(table(preview)).toEqual([
            [
                2,
                'Mobile Developer',
                'Pied Piper',
                true,
                day(2026, 1, 12),
                'Interview',
                '$90,000–$110,000 / year',
                [],
                null,
            ],
            [
                3,
                'Mobile Developer',
                'Pied Piper Inc.',
                true,
                day(2026, 1, 13),
                'Interview',
                '$90,000–$110,000 / year',
                [],
                'Same as row 2',
            ],
            [
                4,
                'Data Scientist',
                'Massive Dynamic',
                true,
                day(2026, 1, 20),
                'Withdrawn',
                '130,000–150,000 / year',
                [],
                null,
            ],
            [
                5,
                'Intern',
                'Wayne Enterprises',
                true,
                day(2026, 1, 25),
                'Applied',
                '$22 / hour',
                ["Listing URL isn't a web address"],
                null,
            ],
        ])
    })

    it('imports employment text as the app values', async () => {
        expect(await importDefaults('applications.ods')).toEqual({
            created: 3,
            skipped: 1,
            failed: [],
        })
        expect(await imported('Mobile Developer')).toMatchObject({
            jobListingUrl: 'https://piedpiper.example/jobs/m1',
            employmentType: 'fullTime',
            workplaceType: 'hybrid',
        })
        expect(await imported('Data Scientist')).toMatchObject({
            engagementType: 'contractToHire',
            workplaceType: 'onsite',
            steps: [
                ['Saved', day(2026, 1, 20), true],
                ['Applied', day(2026, 1, 20), true],
                ['Withdrawn', null, true],
            ],
        })
        expect(await imported('Intern')).toMatchObject({
            jobListingUrl: null,
            engagementType: 'internship',
        })
        const withdrawn = (await GetAllApplicationStatusOptions()).find(
            (o) => o.status === 'Withdrawn',
        )
        expect(withdrawn?.kind).toBe('withdrawn')
    })
})
