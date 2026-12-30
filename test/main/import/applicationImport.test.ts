import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { tm } from '../../../src/i18n'
import * as XLSX from 'xlsx'
import { GetAllApplicationStatusOptions } from '../../../src/main/handlers/applicationStatusOptionHandler'
import { GetAllApplicationTrackers } from '../../../src/main/handlers/applicationTrackerHandler'
import { GetAllCompanies } from '../../../src/main/handlers/companyHandler'
import { CommitImport, PreviewImport } from '../../../src/main/import/applicationImport'
import { CloseImport } from '../../../src/main/import/session'
import { OpenImportBytes, OpenImportFile } from '../../../src/main/import/table'
import { headerNames, MAX_IMPORT_BYTES } from '../../../src/shared/applicationImport'
import { openImport } from './openImport'
import { compareStatuses } from '../../../src/shared/applicationStatus'
import { initTelemetry } from '../../../src/main/telemetry/telemetry'
import { setupTestDb, testDir } from '../helpers/db'
import {
    makeApplicationStatusOption,
    makeApplicationTracker,
    makeCompany,
    makeJobListing,
    makeJobSearch,
} from '../helpers/factories'
import { recordUsage } from '../helpers/usage'

setupTestDb()

type Rows = (string | number | Date | null)[][]

async function csvFile(rows: Rows, name = 'apps.csv') {
    const file = path.join(testDir(), name)
    const csv = rows
        .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
        .join('\n')
    await writeFile(file, csv)
    return file
}

async function xlsxFile(sheets: Record<string, Rows>) {
    const workbook = XLSX.utils.book_new()
    for (const [name, rows] of Object.entries(sheets)) {
        XLSX.utils.book_append_sheet(
            workbook,
            XLSX.utils.aoa_to_sheet(rows, { cellDates: true }),
            name,
        )
    }
    const file = path.join(testDir(), 'apps.xlsx')
    await writeFile(file, XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer)
    return file
}

const open = (file: string, jobSearchId: string, sheet?: string) =>
    openImport(file, jobSearchId, { sheet })

async function trackers() {
    const all = await GetAllApplicationTrackers()
    return all.map((t) => ({
        ...t,
        steps: [...t.statuses].sort(compareStatuses),
    }))
}

describe('reading files', () => {
    it('imports a csv', async () => {
        const search = await makeJobSearch()
        const file = await csvFile([
            ['Job title', 'Company', 'Pay', 'Location'],
            ['Backend Engineer', 'Initech', '$120,000 - $150,000', 'Austin, TX'],
        ])
        const { token, choices } = await open(file, search.id)

        const result = await CommitImport(token, choices, [])
        expect(result).toEqual({ created: 1, skipped: 0, failed: [] })
        const [tracker] = await trackers()
        expect(tracker!.jobListing).toMatchObject({
            jobTitle: 'Backend Engineer',
            location: 'Austin, TX',
            company: { name: 'Initech' },
        })
        expect(tracker!.jobListing.compensation?.items[0]).toMatchObject({
            amountMin: 12_000_000,
            amountMax: 15_000_000,
            period: 'year',
        })
    })

    it('lets the file go once committed, so a second commit adds nothing', async () => {
        const search = await makeJobSearch()
        const file = await csvFile([['Job title'], ['Backend Engineer']])
        const { token, choices } = await open(file, search.id)

        await CommitImport(token, choices, [])

        await expect(CommitImport(token, choices, [])).rejects.toThrow('no longer open')
        expect(await trackers()).toHaveLength(1)
    })

    it('keeps the file when the commit is refused, so it can be fixed and tried again', async () => {
        const search = await makeJobSearch()
        const file = await csvFile([['Job title'], ['Backend Engineer']])
        const { token, choices } = await open(file, search.id)

        await expect(
            CommitImport(token, { ...choices, mapping: { jobTitle: 0, company: 9 } }, []),
        ).rejects.toThrow('is not a column')
        await expect(CommitImport(token, choices, [])).resolves.toMatchObject({ created: 1 })
    })

    it('lists every sheet of a workbook and imports the chosen one', async () => {
        const search = await makeJobSearch()
        const file = await xlsxFile({
            Notes: [['Anything'], ['ignored']],
            Apps: [
                ['Title', 'Applied', 'Salary'],
                ['Data Engineer', new Date(2026, 4, 3), 95000],
            ],
        })
        const { token, opened, choices } = await open(file, search.id, 'Apps')
        expect(opened.sheets.map((s) => [s.name, s.rowNumbers])).toEqual([
            ['Notes', [1, 2]],
            ['Apps', [1, 2]],
        ])
        expect(opened.sheets[1]!.topRows[1]!.cells).toEqual([
            'Data Engineer',
            '2026-05-03',
            '95000',
        ])

        await CommitImport(token, choices, [])
        const [tracker] = await trackers()
        expect(tracker!.jobListing.jobTitle).toBe('Data Engineer')
        expect(tracker!.steps[0]!.eventDate).toEqual(new Date(2026, 4, 3))
        expect(tracker!.jobListing.compensation?.items[0]).toMatchObject({
            amountMin: 9_500_000,
            period: 'year',
        })
    })

    it('reads the header and data from the rows the user picks', async () => {
        const search = await makeJobSearch()
        const file = await xlsxFile({
            Apps: [
                ['My job hunt 2026'],
                [],
                ['Title', 'Company'],
                ['e.g. Engineer', 'e.g. Acme'],
                ['Designer', 'Initech'],
            ],
        })
        const { token, choices } = await openImport(file, search.id, {
            headerRow: 3,
            firstDataRow: 5,
        })
        expect(choices.mapping).toEqual({ jobTitle: 0, company: 1 })

        const preview = await PreviewImport(token, choices)
        expect(preview.rows.map((r) => [r.row, r.jobTitle])).toEqual([[5, 'Designer']])
    })

    it('names blank header cells by column letter', async () => {
        const search = await makeJobSearch()
        const { sheet } = await openImport(
            await csvFile([
                ['Title', '', 'Pay'],
                ['A', 'x', '1'],
            ]),
            search.id,
        )
        expect(headerNames(sheet.topRows[0]!.cells, sheet.width)).toEqual([
            'Title',
            'Column B',
            'Pay',
        ])
    })

    it('refuses a blank header row and data that does not start below it', async () => {
        const search = await makeJobSearch()
        const { token, choices } = await open(await csvFile([['Title'], ['A']]), search.id)
        await expect(PreviewImport(token, { ...choices, headerRow: 7 })).rejects.toThrow(
            'Row 7 is blank.',
        )
        await expect(PreviewImport(token, { ...choices, firstDataRow: 1 })).rejects.toThrow(
            'The data must start below the header row.',
        )
    })

    it('refuses a file that is not a spreadsheet type', async () => {
        const file = path.join(testDir(), 'apps.txt')
        await writeFile(file, 'Title\nEngineer')
        await expect(OpenImportFile(file)).rejects.toThrow('Choose a .csv')
    })

    it('reads a dropped file from its bytes, keeping only the name', () => {
        const csv = new TextEncoder().encode('Title,Company\nEngineer,Acme')
        const opened = OpenImportBytes('C:\\Users\\me\\Downloads\\apps.csv', csv)
        expect(opened.fileName).toBe('apps.csv')
        expect(opened.sheets[0]!.topRows[1]!.cells).toEqual(['Engineer', 'Acme'])

        const workbook = XLSX.utils.book_new()
        XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Title'], ['A']]), 'Jobs')
        const xlsx = new Uint8Array(XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }))
        expect(OpenImportBytes('../apps.xlsx', xlsx).sheets[0]!.name).toBe('Jobs')
    })

    it('refuses a dropped file of the wrong type, size or shape', () => {
        const bytes = new TextEncoder().encode('Title\nEngineer')
        expect(() => OpenImportBytes('apps.txt', bytes)).toThrow('Choose a .csv')
        expect(() => OpenImportBytes('apps.csv', new Uint8Array(MAX_IMPORT_BYTES + 1))).toThrow(
            'over 20 MB',
        )
        expect(() => OpenImportBytes('apps.csv', 'Title\nEngineer')).toThrow("couldn't be read")
        expect(() => OpenImportBytes(7, bytes)).toThrow("couldn't be read")
    })

    it('forgets the file once discarded', async () => {
        const search = await makeJobSearch()
        const { token, choices } = await open(await csvFile([['Title'], ['A']]), search.id)
        await CloseImport(token)
        await expect(PreviewImport(token, choices)).rejects.toThrow('no longer open')
    })
})

describe('timeline', () => {
    it('starts Saved on the date applied, then Applied on it, then the current status', async () => {
        const search = await makeJobSearch()
        await makeApplicationStatusOption({ status: 'Applied', kind: 'applied', sortOrder: 'a0' })
        await makeApplicationStatusOption({
            status: 'Interview',
            kind: 'interview',
            sortOrder: 'a1',
        })
        const file = await csvFile([
            ['Title', 'Date applied', 'Status'],
            ['A', '2026-05-03', 'interview'],
        ])
        const { token, choices } = await open(file, search.id)
        await CommitImport(token, choices, [])

        const [tracker] = await trackers()
        expect(tracker!.steps.map((s) => [s.status, s.eventDate, s.completed])).toEqual([
            ['Saved', new Date(2026, 4, 3), true],
            ['Applied', new Date(2026, 4, 3), true],
            ['Interview', null, true],
        ])
    })

    it('imports travel and seniority when their columns are present, null otherwise', async () => {
        const search = await makeJobSearch()
        const file = await csvFile([
            ['Title', 'Travel', 'Seniority'],
            ['A', 'up to 25%', 'Sr.'],
            ['B', '', ''],
        ])
        const { token, choices } = await open(file, search.id)
        await CommitImport(token, choices, [])
        const listings = (await trackers()).map((t) => t.jobListing)
        const byTitle = Object.fromEntries(listings.map((l) => [l.jobTitle, l]))
        expect(byTitle.A).toMatchObject({ travelPercent: 25, seniority: 'senior' })
        expect(byTitle.B).toMatchObject({ travelPercent: null, seniority: null })
    })

    // covers APPS-IMP-35
    it('saves the origin on the application', async () => {
        const search = await makeJobSearch()
        const file = await csvFile([
            ['Title', 'Origin'],
            ['A', 'Referral'],
            ['B', 'A friend'],
            ['C', ''],
        ])
        const { token, choices } = await open(file, search.id)
        await CommitImport(token, choices, [])
        const origins = Object.fromEntries(
            (await trackers()).map((t) => [t.jobListing.jobTitle, t.origin]),
        )
        expect(origins).toEqual({ A: 'referral', B: 'A friend', C: null })
    })

    it('reads a percent-formatted xlsx cell by its percent, so 100% is not 1%', async () => {
        const search = await makeJobSearch()
        const sheet = XLSX.utils.aoa_to_sheet([
            ['Title', 'Travel'],
            ['A', 1],
            ['B', 0.25],
            ['C', 1],
        ])
        for (const address of ['B2', 'B3']) (sheet[address] as XLSX.CellObject).z = '0%'
        const workbook = XLSX.utils.book_new()
        XLSX.utils.book_append_sheet(workbook, sheet, 'Apps')
        const file = path.join(testDir(), 'travel.xlsx')
        await writeFile(file, XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer)
        const { token, choices } = await open(file, search.id)
        await CommitImport(token, choices, [])
        const travel = Object.fromEntries(
            (await trackers()).map((t) => [t.jobListing.jobTitle, t.jobListing.travelPercent]),
        )
        expect(travel).toEqual({ A: 100, B: 25, C: 1 })
    })

    it('imports a date applied after today as an undated Applied step', async () => {
        const search = await makeJobSearch()
        await makeApplicationStatusOption({ status: 'Applied', kind: 'applied', sortOrder: 'a0' })
        await makeApplicationStatusOption({
            status: 'Interview',
            kind: 'interview',
            sortOrder: 'a1',
        })
        const file = await csvFile([
            ['Title', 'Date applied', 'Status'],
            ['A', '2999-01-01', 'interview'],
        ])
        const { token, choices } = await open(file, search.id)
        const before = Date.now()
        await CommitImport(token, choices, [])

        const [tracker] = await trackers()
        expect(tracker!.steps.map((s) => [s.status, s.eventDate === null])).toEqual([
            ['Saved', false],
            ['Applied', true],
            ['Interview', true],
        ])
        expect(tracker!.steps[0]!.eventDate!.getTime()).toBeGreaterThanOrEqual(before)
    })

    it('adds no second step when the current status is Saved or Applied', async () => {
        const search = await makeJobSearch()
        await makeApplicationStatusOption({ status: 'Saved', kind: 'saved', sortOrder: 'a0' })
        await makeApplicationStatusOption({ status: 'Applied', kind: 'applied', sortOrder: 'a1' })
        const file = await csvFile([
            ['Title', 'Date applied', 'Status'],
            ['dated applied', '2026-05-03', 'Applied'],
            ['undated applied', null, 'Applied'],
            ['saved', null, 'saved'],
        ])
        const { token, choices } = await open(file, search.id)
        await CommitImport(token, choices, [])

        const steps = Object.fromEntries(
            (await trackers()).map((t) => [t.jobListing.jobTitle, t.steps.map((s) => s.status)]),
        )
        expect(steps).toEqual({
            'dated applied': ['Saved', 'Applied'],
            'undated applied': ['Saved', 'Applied'],
            saved: ['Saved'],
        })
    })

    it("gives the Saved or Applied step the look of the option the row's status maps to", async () => {
        const search = await makeJobSearch()
        await makeApplicationStatusOption({ status: 'Saved', kind: 'saved', sortOrder: 'a0' })
        await makeApplicationStatusOption({ status: 'Applied', kind: 'applied', sortOrder: 'a1' })
        await makeApplicationStatusOption({
            status: 'Referred',
            kind: 'applied',
            icon: 'handshake',
            color: '#3b82f6',
            sortOrder: 'a2',
        })
        await makeApplicationStatusOption({ status: 'Bookmarked', kind: 'saved', sortOrder: 'a3' })
        const file = await csvFile([
            ['Title', 'Date applied', 'Status'],
            ['referral', '2026-05-03', 'Referred'],
            ['bookmark', null, 'Bookmarked'],
        ])
        const { token, choices } = await open(file, search.id)
        await CommitImport(token, choices, [])

        const steps = Object.fromEntries(
            (await trackers()).map((t) => [
                t.jobListing.jobTitle,
                t.steps.map((s) => [s.status, s.kind, s.icon]),
            ]),
        )
        expect(steps).toEqual({
            referral: [
                ['Saved', 'saved', null],
                ['Referred', 'applied', 'handshake'],
            ],
            bookmark: [['Bookmarked', 'saved', null]],
        })
    })

    it('previews a row with a date applied and no status as at Applied, future date or not', async () => {
        const search = await makeJobSearch()
        await makeApplicationStatusOption({ status: 'Submitted', kind: 'applied', sortOrder: 'a0' })
        const file = await csvFile([
            ['Title', 'Date applied'],
            ['future', '2999-01-01'],
            ['past', '2026-05-03'],
            ['none', null],
        ])
        const { token, choices } = await open(file, search.id)
        const preview = await PreviewImport(token, choices)

        expect(preview.rows.map((r) => [r.jobTitle, r.dateApplied, r.status])).toEqual([
            ['future', null, 'Submitted'],
            ['past', new Date(2026, 4, 3), 'Submitted'],
            ['none', null, null],
        ])
    })
})

describe('status mapping', () => {
    it('matches existing options ignoring case and creates each unmatched value once', async () => {
        const search = await makeJobSearch()
        const offer = await makeApplicationStatusOption({ status: 'Offer', kind: 'offer' })
        const file = await csvFile([
            ['Title', 'Status'],
            ['A', 'OFFER'],
            ['B', 'Phone screen'],
            ['C', 'phone screen'],
        ])
        const { token, choices } = await open(file, search.id)

        const preview = await PreviewImport(token, choices)
        expect(preview.statusValues).toEqual([
            { key: 'offer', value: 'OFFER', count: 1, matchId: offer.id },
            { key: 'phone screen', value: 'Phone screen', count: 2, matchId: null },
        ])

        await CommitImport(token, choices, [])
        const created = (await GetAllApplicationStatusOptions()).filter(
            (o) => o.status === 'Phone screen',
        )
        expect(created).toHaveLength(1)
        expect(created[0]!.kind).toBe('interview')
        const current = (await trackers()).map((t) => t.steps.at(-1)!.status).sort()
        expect(current).toEqual(['Offer', 'Phone screen', 'Phone screen'])
    })

    it('maps a value to a chosen option, or to no step when ignored', async () => {
        const search = await makeJobSearch()
        const rejected = await makeApplicationStatusOption({ status: 'Rejected', kind: 'rejected' })
        const file = await csvFile([
            ['Title', 'Status'],
            ['A', 'No'],
            ['B', 'who knows'],
        ])
        const { token, choices } = await open(file, search.id)
        choices.statuses = {
            no: { action: 'option', optionId: rejected.id },
            'who knows': { action: 'ignore' },
        }
        await CommitImport(token, choices, [])

        const steps = Object.fromEntries(
            (await trackers()).map((t) => [t.jobListing.jobTitle, t.steps.map((s) => s.status)]),
        )
        expect(steps).toEqual({ A: ['Saved', 'Rejected'], B: ['Saved'] })
        expect(await GetAllApplicationStatusOptions()).toHaveLength(1)
    })
})

describe('companies', () => {
    it('uses a matching company and creates each new one once', async () => {
        const search = await makeJobSearch()
        const acme = await makeCompany({ name: 'Acme' })
        const file = await csvFile([
            ['Title', 'Company'],
            ['A', 'Acme, Inc.'],
            ['B', 'Globex'],
            ['C', 'globex'],
        ])
        const { token, choices } = await open(file, search.id)

        const preview = await PreviewImport(token, choices)
        expect(preview.rows.map((r) => r.companyIsNew)).toEqual([false, true, true])

        await CommitImport(token, choices, [])
        const companies = await GetAllCompanies()
        expect(companies.map((c) => c.name).sort()).toEqual(['Acme', 'Globex'])
        const byTitle = Object.fromEntries(
            (await trackers()).map((t) => [t.jobListing.jobTitle, t.jobListing.company?.id]),
        )
        expect(byTitle.A).toBe(acme.id)
        expect(byTitle.B).toBe(byTitle.C)
    })
})

describe('duplicates', () => {
    it('flags rows already in the target search by url or by company and title', async () => {
        const search = await makeJobSearch({ name: 'Spring' })
        const acme = await makeCompany({ name: 'Acme' })
        await makeApplicationTracker({
            jobSearchId: search.id,
            jobListingId: (
                await makeJobListing({
                    jobTitle: 'Engineer',
                    companyId: acme.id,
                    jobListingUrl: 'https://jobs.example/1',
                })
            ).id,
        })
        const elsewhere = await makeJobSearch()
        const file = await csvFile([
            ['Title', 'Company', 'URL'],
            ['Other title', null, 'https://JOBS.example/1/?utm_source=x'],
            ['engineer', 'Acme Inc', null],
            ['Engineer', 'Initech', null],
        ])
        const { token, choices } = await open(file, search.id)

        const preview = await PreviewImport(token, choices)
        expect(preview.rows.map((r) => r.duplicate && tm(r.duplicate))).toEqual([
            'Already in Spring',
            'Already in Spring',
            null,
        ])

        const other = await PreviewImport(token, { ...choices, jobSearchId: elsewhere.id })
        expect(other.rows.every((r) => r.duplicate === null)).toBe(true)
    })

    it('flags a later row that repeats an earlier one in the file', async () => {
        const search = await makeJobSearch()
        const file = await csvFile([
            ['Title', 'Company'],
            ['Engineer', 'Acme'],
            ['Designer', 'Acme'],
            ['ENGINEER', 'acme'],
        ])
        const { token, choices } = await open(file, search.id)
        const preview = await PreviewImport(token, choices)
        expect(preview.rows.map((r) => r.duplicate && tm(r.duplicate))).toEqual([
            null,
            null,
            'Same as row 2',
        ])
    })

    it('imports only the rows not skipped', async () => {
        const search = await makeJobSearch()
        const file = await csvFile([['Title'], ['A'], ['B'], ['C']])
        const { token, choices } = await open(file, search.id)
        const result = await CommitImport(token, choices, [3])
        expect(result).toEqual({ created: 2, skipped: 1, failed: [] })
        expect((await trackers()).map((t) => t.jobListing.jobTitle).sort()).toEqual(['A', 'C'])
    })
})

describe('bad rows', () => {
    it('fails a malformed row and still imports the rest', async () => {
        const search = await makeJobSearch()
        const file = await csvFile([
            ['Title', 'Date applied', 'Pay'],
            ['A', 'yesterday-ish', 'a lot'],
            [null, '2026-05-03', null],
            ['C', null, null],
        ])
        const { token, choices } = await open(file, search.id)

        const preview = await PreviewImport(token, choices)
        expect(preview.rows[0]!.warnings.map(tm)).toEqual([
            "Date applied isn't a date",
            "Pay couldn't be read",
        ])
        expect(preview.rows[1]!.errors.map(tm)).toEqual(['No job title'])

        const result = await CommitImport(token, choices, [])
        expect(result).toMatchObject({ created: 2, skipped: 0 })
        expect(result.failed.map((f) => [f.row, f.messages.map(tm)])).toEqual([
            [3, ['No job title']],
        ])
    })

    it('refuses a mapping that points past the columns', async () => {
        const search = await makeJobSearch()
        const { token, choices } = await open(await csvFile([['Title'], ['A']]), search.id)
        await expect(
            CommitImport(token, { ...choices, mapping: { jobTitle: 0, company: 9 } }, []),
        ).rejects.toThrow('is not a column')
        expect(await trackers()).toHaveLength(0)
    })
})

describe('applications imported usage', () => {
    afterEach(() => initTelemetry({ crash: null, usage: null }))

    const titles = (count: number): Rows => [
        ['Title'],
        ...Array.from({ length: count }, (_, i) => [`Role ${i}`]),
    ]

    it.each([
        [1, '1-5'],
        [6, '6-20'],
        [21, '21-100'],
    ])('reports %i rows written as %s, with no listing added for each', async (count, range) => {
        const search = await makeJobSearch()
        const { token, choices } = await open(await csvFile(titles(count)), search.id)
        const usage = recordUsage()
        await CommitImport(token, choices, [])
        expect(usage.named('applications imported')).toEqual([
            { count: range, failed: 'none', ai_rewrite: 'no', read_listings: 'no', origin: 'app' },
        ])
        expect(usage.named('listing added')).toEqual([])
    })

    it('says whether some rows failed and the listing reads were used', async () => {
        const search = await makeJobSearch()
        const file = await csvFile([
            ['Title', 'Company'],
            ['A', null],
            [null, 'Initech'],
        ])
        const { token, choices } = await open(file, search.id)
        const usage = recordUsage()
        await CommitImport(token, { ...choices, readListings: true }, [])
        expect(usage.named('applications imported')).toEqual([
            { count: '1-5', failed: 'some', ai_rewrite: 'no', read_listings: 'yes', origin: 'app' },
        ])
    })

    it('reports nothing when no row was written', async () => {
        const search = await makeJobSearch()
        const { token, choices } = await open(await csvFile(titles(1)), search.id)
        const usage = recordUsage()
        await CommitImport(token, choices, [2])
        expect(usage.named('applications imported')).toEqual([])
    })
})
