// Data Export (sc-67): what each table's rows hold, the files written, and that an export imports back.
import { mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { strFromU8, unzipSync } from 'fflate'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as XLSX from 'xlsx'
import {
    DataExportSheets,
    initDataExport,
    SaveDataExport,
} from '../../../src/main/export/dataExport'
import { csvContent, MAX_CELL_TEXT, workbookBytes } from '../../../src/main/export/exportFiles'
import { GetAllApplicationTrackers } from '../../../src/main/handlers/applicationTrackerHandler'
import { GetJobListingDescription } from '../../../src/main/handlers/jobListingHandler'
import { CommitImport } from '../../../src/main/import/applicationImport'
import { autoMapHeaders, IMPORT_FIELDS } from '../../../src/shared/applicationImport'
import { APPLICATION_ORIGINS } from '../../../src/shared/applicationTracker'
import {
    EMPLOYMENT_TYPES,
    ENGAGEMENT_TYPES,
    SENIORITY_LEVELS,
    WORKPLACE_TYPES,
} from '../../../src/shared/jobListing'
import { readImportRow } from '../../../src/main/import/rows'
import type { DataExportOptions } from '../../../src/shared/dataExport'
import { useFakeClock } from '../helpers/clock'
import { setupTestDb, testDir } from '../helpers/db'
import {
    makeApplicationContact,
    makeApplicationStatusOption,
    makeApplicationTracker,
    makeApplicationTrackerStatus,
    makeCompany,
    makeCompanyLocation,
    makeCompensation,
    makeCompensationItem,
    makeContact,
    makeJobListing,
    makeJobSearch,
    makeUser,
} from '../helpers/factories'
import { openImport } from '../import/openImport'

setupTestDb()

const NOW = new Date(2026, 10, 25, 15)
const DELETED = { objectDeleted: '2026-11-01T00:00:00.000Z' }

const ALL: DataExportOptions = {
    tables: ['applications', 'companies', 'contacts'],
    format: 'xlsx',
    jobSearchId: null,
    longText: true,
}

let downloads: string

beforeEach(async () => {
    useFakeClock(NOW)
    await makeUser()
    // testDir() is the file's, not the test's.
    downloads = await mkdtemp(path.join(testDir(), 'downloads-'))
    initDataExport({ downloadsFolder: downloads })
})

/** One table's rows as header → cell. */
async function rowsOf(
    table: DataExportOptions['tables'][number],
    options: Partial<DataExportOptions> = {},
) {
    const [built] = await DataExportSheets({ ...ALL, ...options, tables: [table] })
    const { header, rows } = built!.sheet
    return rows.map((row) => Object.fromEntries(header.map((name, i) => [name, row[i]])))
}

async function makePay(
    item: Parameters<typeof makeCompensationItem>[0],
    pkg: Parameters<typeof makeCompensation>[0] = {},
) {
    const compensation = await makeCompensation({ currency: 'USD', ...pkg })
    await makeCompensationItem({ compensationId: compensation.id, ...item })
    return compensation.id
}

/** An application with every imported field filled, and text that is hard on a csv. */
async function makeFullApplication(jobSearchId: string) {
    const company = await makeCompany({ name: 'Café "Zoë", Inc.' })
    const listing = await makeJobListing({
        jobTitle: 'Engineer, Senior',
        companyId: company.id,
        description: '- Builds "things", fast\n- Likes naïve text\n\n=1+1',
        jobListingUrl: 'https://acme.example/jobs/7',
        datePosted: new Date(2026, 9, 1).toISOString(),
        location: 'Austin, TX',
        employmentType: 'fullTime',
        engagementType: 'contractToHire',
        workplaceType: 'hybrid',
        travelPercent: 25,
        seniority: 'senior',
        compensationId: await makePay({
            amountMin: 12_000_000,
            amountMax: 15_000_050,
            period: 'year',
        }),
    })
    const tracker = await makeApplicationTracker({
        jobSearchId,
        jobListingId: listing.id,
        notes: '=HYPERLINK("https://evil.example")',
    })
    await makeApplicationTrackerStatus({
        applicationTrackerId: tracker.id,
        status: 'Applied',
        kind: 'applied',
        eventDate: new Date(2026, 9, 3).toISOString(),
        completed: true,
        position: 'a0',
    })
    await makeApplicationTrackerStatus({
        applicationTrackerId: tracker.id,
        status: 'Phone screen',
        kind: 'interview',
        eventDate: new Date(2026, 9, 10).toISOString(),
        completed: true,
        position: 'a1',
    })
    return tracker
}

describe('the applications table', () => {
    it('has the current status only, with its date and the date applied', async () => {
        await makeFullApplication((await makeJobSearch({ name: 'Fall' })).id)

        const [row, ...rest] = await rowsOf('applications')

        expect(rest).toEqual([])
        expect(row).toMatchObject({
            'Current status': 'Phone screen',
            'Status date': new Date(2026, 9, 10),
            'Date applied': new Date(2026, 9, 3),
            'Job search': 'Fall',
            'Employment type': 'Full-time, Contract to hire',
        })
    })

    it('leaves the date applied blank for an undated Applied step or one not done', async () => {
        const undated = await makeApplicationTracker()
        await makeApplicationTrackerStatus({
            applicationTrackerId: undated.id,
            status: 'Applied',
            kind: 'applied',
            eventDate: null,
            completed: true,
        })
        const notDone = await makeApplicationTracker()
        await makeApplicationTrackerStatus({
            applicationTrackerId: notDone.id,
            status: 'Applied',
            kind: 'applied',
            eventDate: new Date(2026, 9, 3).toISOString(),
            completed: false,
        })
        const rows = await rowsOf('applications')
        expect(rows.map((r) => r['Date applied'])).toEqual([null, null])
    })

    it('names every known origin and keeps custom text', async () => {
        for (const { value } of APPLICATION_ORIGINS) await makeApplicationTracker({ origin: value })
        await makeApplicationTracker({ origin: 'A friend' })
        const written = (await rowsOf('applications')).map((r) => r['Origin'])
        expect(written).toContain('Cold email sent')
        expect(written).toContain('A friend')
        for (const { value } of APPLICATION_ORIGINS) expect(written).not.toContain(value)
    })

    it("writes the user's own origin as typed when it spells another column's value", async () => {
        for (const origin of ['phone', 'lead', 'remote']) await makeApplicationTracker({ origin })
        const written = (await rowsOf('applications')).map((r) => r['Origin'])
        expect(written.sort()).toEqual(['lead', 'phone', 'remote'])
    })

    it('writes origins the import reads back as stored', async () => {
        const stored = [...APPLICATION_ORIGINS.map((o) => o.value), 'A friend']
        for (const origin of stored) await makeApplicationTracker({ origin })
        const [built] = await DataExportSheets({ ...ALL, tables: ['applications'] })
        const { header, rows } = built!.sheet
        const mapping = autoMapHeaders(header)
        const read = rows.map((cells, i) => readImportRow({ row: i, cells }, mapping).origin)
        expect(read.sort()).toEqual([...stored].sort())
    })

    it('gives pay as numbers with a currency and period', async () => {
        await makeFullApplication((await makeJobSearch()).id)
        const [row] = await rowsOf('applications')
        expect(row).toMatchObject({
            Pay: '120000-150000.5 USD / year',
            'Pay min': 120000,
            'Pay max': 150000.5,
            'Pay period': 'year',
            Currency: 'USD',
            'Pay from': 'Listing',
        })
    })

    it('prefers an offer to the listing', async () => {
        const tracker = await makeFullApplication((await makeJobSearch()).id)
        await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            status: 'Offer',
            kind: 'offer',
            eventDate: new Date(2026, 9, 20).toISOString(),
            completed: true,
            position: 'a2',
            compensationId: await makePay({ amountMin: 6000, period: 'hour' }),
        })
        const [row] = await rowsOf('applications')
        expect(row).toMatchObject({ Pay: '60 USD / hour', 'Pay min': 60, 'Pay from': 'Offer' })
    })

    it('uses the yearly figure when no base pay is stated', async () => {
        const compensationId = await makePay(
            { kind: 'commission' },
            { annualOverrideMax: 9_000_000, estimatedAnnualMax: 9_000_000 },
        )
        const listing = await makeJobListing({ compensationId })
        await makeApplicationTracker({ jobListingId: listing.id })
        const [row] = await rowsOf('applications')
        expect(row).toMatchObject({ Pay: 'up to 90000 USD / year', 'Yearly pay max': 90000 })
    })

    it('can be limited to one job search', async () => {
        const search = await makeJobSearch()
        await makeApplicationTracker({ jobSearchId: search.id })
        await makeApplicationTracker()
        expect(await rowsOf('applications')).toHaveLength(2)
        expect(await rowsOf('applications', { jobSearchId: search.id })).toHaveLength(1)
    })
})

it('lists a company with its offices and how many applications name it', async () => {
    const company = await makeCompany({ name: 'Initech', reviewsRating: 38 })
    await makeCompanyLocation({ companyId: company.id, address: '1 Main St' })
    await makeCompanyLocation({
        companyId: company.id,
        address: '2 Side St',
        objectCreated: '2026-12-01T00:00:00.000Z',
    })
    const listing = await makeJobListing({ companyId: company.id })
    await makeApplicationTracker({ jobListingId: listing.id })
    expect(await rowsOf('companies')).toMatchObject([
        { Company: 'Initech', Locations: '1 Main St; 2 Side St', Applications: 1, Rating: 3.8 },
    ])
})

it('lists a contact with their company and applications', async () => {
    const company = await makeCompany({ name: 'Initech' })
    const contact = await makeContact({
        firstName: 'Bill',
        lastName: 'L',
        companyId: company.id,
        preferredContactMethod: 'linkedin',
    })
    const listing = await makeJobListing({ jobTitle: 'Engineer', companyId: company.id })
    const tracker = await makeApplicationTracker({ jobListingId: listing.id })
    await makeApplicationContact({ applicationTrackerId: tracker.id, contactId: contact.id })
    expect(await rowsOf('contacts')).toMatchObject([
        {
            Name: 'Bill L',
            Company: 'Initech',
            'Preferred contact': 'LinkedIn',
            Reference: 'No',
            Applications: 'Engineer at Initech',
        },
    ])
})

it('leaves deleted rows out everywhere', async () => {
    const company = await makeCompany({ name: 'Gone Co', ...DELETED })
    const contact = await makeContact({ companyId: company.id })
    const listing = await makeJobListing({ jobTitle: 'Gone job', companyId: company.id })
    const tracker = await makeApplicationTracker({ jobListingId: listing.id, ...DELETED })
    await makeApplicationContact({ applicationTrackerId: tracker.id, contactId: contact.id })
    await makeContact({ firstName: 'Goner', ...DELETED })
    const live = await makeJobListing({ jobTitle: 'Live job', companyId: company.id })
    await makeApplicationTracker({ jobListingId: live.id })

    const text = JSON.stringify(await DataExportSheets(ALL))

    expect(text).toContain('Live job')
    expect(text).not.toMatch(/Gone/)
})

it('leaves descriptions and notes out unless asked for', async () => {
    const headers = (await DataExportSheets({ ...ALL, longText: false })).flatMap(
        (b) => b.sheet.header,
    )
    expect(headers).not.toContain('Description')
    expect(headers).not.toContain('Notes')
})

it('refuses an export of nothing', async () => {
    await expect(DataExportSheets({ ...ALL, tables: [] })).rejects.toThrow('at least one thing')
})

it.each([
    ['employmentType', EMPLOYMENT_TYPES],
    ['engagementType', ENGAGEMENT_TYPES],
    ['workplaceType', WORKPLACE_TYPES],
    ['seniority', SENIORITY_LEVELS],
] as const)('names every %s so the import reads it back', async (field, options) => {
    for (const { value } of options) {
        const listing = await makeJobListing({ [field]: value })
        await makeApplicationTracker({ jobListingId: listing.id })
    }
    const [built] = await DataExportSheets({ ...ALL, tables: ['applications'] })
    const { header, rows } = built!.sheet
    const mapping = autoMapHeaders(header)
    const read = rows.map((cells, i) => readImportRow({ row: i, cells }, mapping)[field])
    expect(read.sort()).toEqual(options.map((o) => o.value).sort())
    for (const { value } of options) expect(JSON.stringify(rows)).not.toContain(`"${value}"`)
})

it('writes a header for every import field, each found on its own column', async () => {
    const [built] = await DataExportSheets({ ...ALL, tables: ['applications'] })
    const { header } = built!.sheet
    const mapping = autoMapHeaders(header)
    for (const field of IMPORT_FIELDS) {
        expect(header[mapping[field.key]!], field.key).toBe(field.headers[0])
    }
})

describe.each(['xlsx', 'csv'] as const)('an %s export', (format) => {
    async function save(options: Partial<DataExportOptions> = {}) {
        const file = path.join(downloads, 'out.xlsx')
        const counts = await SaveDataExport(
            { ...ALL, format, ...options },
            () => Promise.resolve(downloads),
            () => Promise.resolve(file),
        )
        const applications =
            format === 'xlsx'
                ? file
                : path.join(downloads, 'two weeks export 2026-11-25', 'applications.csv')
        return { counts, applications }
    }

    it('imports back as the same application', async () => {
        const tracker = await makeFullApplication((await makeJobSearch()).id)
        const { applications, counts } = await save()
        expect(counts).toEqual({ applications: 1, companies: 1, contacts: 0 })

        const target = await makeJobSearch()
        const { token, choices } = await openImport(applications, target.id)
        const result = await CommitImport(token, choices, [])

        expect(result).toEqual({ created: 1, skipped: 0, failed: [] })
        const all = await GetAllApplicationTrackers()
        const before = all.find((t) => t.id === tracker.id)!
        const after = all.find((t) => t.jobSearchId === target.id)!
        const facts = (t: typeof before) => ({
            title: t.jobListing.jobTitle,
            company: t.jobListing.company?.name,
            url: t.jobListing.jobListingUrl,
            posted: t.jobListing.datePosted,
            location: t.jobListing.location,
            types: [
                t.jobListing.employmentType,
                t.jobListing.engagementType,
                t.jobListing.workplaceType,
                t.jobListing.seniority,
                t.jobListing.travelPercent,
            ],
            pay: t.jobListing.compensation?.items.map((i) => [i.amountMin, i.amountMax, i.period]),
            currency: t.jobListing.compensation?.currency,
            applied: t.statuses.find((s) => s.kind === 'applied')?.eventDate,
            notes: t.notes,
        })
        expect(facts(after)).toEqual(facts(before))
        expect(after.statuses.map((s) => s.status)).toContain('Phone screen')
        expect(await GetJobListingDescription(after.jobListing.id)).toBe(
            await GetJobListingDescription(before.jobListing.id),
        )
    })

    it.each<[string, { amountMin?: number; amountMax?: number; period: string }, string | null]>([
        ['a range with no currency', { amountMin: 3000, amountMax: 4000, period: 'hour' }, null],
        ['a top figure with no currency', { amountMax: 15_000_000, period: 'year' }, null],
        ['a top figure', { amountMax: 15_000_000, period: 'year' }, 'EUR'],
        ['a lone monthly figure', { amountMin: 500_000, period: 'month' }, 'GBP'],
    ])('keeps %s', async (_name, item, currency) => {
        await makeApplicationTracker({
            jobListingId: (
                await makeJobListing({ compensationId: await makePay(item, { currency }) })
            ).id,
        })
        const target = await makeJobSearch()
        const { token, choices } = await openImport((await save()).applications, target.id)
        await CommitImport(token, choices, [])
        const after = (await GetAllApplicationTrackers()).find((t) => t.jobSearchId === target.id)!
        expect(after.jobListing.compensation?.items[0]).toMatchObject({
            amountMin: item.amountMin ?? null,
            amountMax: item.amountMax ?? item.amountMin,
            period: item.period,
        })
    })

    it('writes nothing when the dialog is cancelled', async () => {
        const cancel = vi.fn(() => Promise.resolve(null))
        expect(await SaveDataExport({ ...ALL, format }, cancel, cancel)).toBeNull()
        expect(cancel).toHaveBeenCalledOnce()
        expect(await readdir(downloads)).toEqual([])
    })

    it('says so when it cannot be saved', async () => {
        const missing = () => Promise.resolve(path.join(downloads, 'missing', 'x'))
        await expect(SaveDataExport({ ...ALL, format }, missing, missing)).rejects.toThrow(
            "Couldn't save the export",
        )
    })
})

describe('the csv folder', () => {
    const save = (tables = ALL.tables) =>
        SaveDataExport(
            { ...ALL, format: 'csv', tables },
            () => Promise.resolve(downloads),
            () => Promise.reject(new Error('no save dialog for csv')),
        )

    it('holds one file per table, and a second export gets its own', async () => {
        await save()
        const first = path.join(downloads, 'two weeks export 2026-11-25')
        expect((await readdir(first)).sort()).toEqual([
            'applications.csv',
            'companies.csv',
            'contacts.csv',
        ])
        await writeFile(path.join(first, 'contacts.csv'), 'edited')

        await save(['contacts'])

        expect(await readdir(`${first} (2)`)).toEqual(['contacts.csv'])
        expect(await readFile(path.join(first, 'contacts.csv'), 'utf8')).toBe('edited')
    })

    it('marks text a spreadsheet would run as a formula, phone numbers too', () => {
        const csv = csvContent({
            name: 'T',
            header: ['A'],
            rows: [['=1+1'], ['@x'], ['- a'], ["+cmd|' /C calc'!A0"], ['+1-555-010-9999'], [-3]],
        })
        expect(csv).toBe(
            "\uFEFFA\r\n'=1+1\r\n'@x\r\n'- a\r\n'+cmd|' /C calc'!A0\r\n'+1-555-010-9999\r\n-3\r\n",
        )
    })
})

describe('the workbook', () => {
    const build = async () =>
        workbookBytes((await DataExportSheets(ALL)).map((built) => built.sheet))
    const cellOf = (workbook: XLSX.WorkBook, sheet: string, cell: string) =>
        workbook.Sheets[sheet]![cell] as XLSX.CellObject
    const xmlOf = (bytes: Uint8Array, name: string) => strFromU8(unzipSync(bytes)[name]!)

    it('has a sheet per table and hides the list the dropdown reads', async () => {
        await makeApplicationStatusOption({ status: 'Applied' })
        const workbook = XLSX.read(await build(), { type: 'array' })
        expect(workbook.SheetNames).toEqual(['Applications', 'Companies', 'Contacts', 'Statuses'])
        expect(workbook.Workbook?.Sheets?.map((s) => s.Hidden)).toEqual([0, 0, 0, 1])
        expect(cellOf(workbook, 'Statuses', 'A1').v).toBe('Applied')
    })

    it('stores dates as whole days', async () => {
        await makeFullApplication((await makeJobSearch()).id)
        const sheet = XLSX.read(await build(), { type: 'array', cellNF: true }).Sheets.Applications!
        // Status date: 10 Oct 2026 as Excel counts days.
        expect(sheet.D2).toMatchObject({ t: 'n', v: 46305, z: 'yyyy-mm-dd' })
    })

    it('colors each status and offers the options in a dropdown', async () => {
        await makeFullApplication((await makeJobSearch()).id)
        await makeApplicationStatusOption({ status: 'R&D "chat"', color: '#2b72e5' })
        const bytes = await build()
        const sheet = xmlOf(bytes, 'xl/worksheets/sheet1.xml')
        const styles = xmlOf(bytes, 'xl/styles.xml')

        expect(sheet).toContain('<conditionalFormatting sqref="C2:C5001">')
        expect(sheet).toContain(
            '<formula>&quot;R&amp;D &quot;&quot;chat&quot;&quot;&quot;</formula>',
        )
        // The option is gone, so the step's own text is what gets a color.
        expect(sheet).toContain('<formula>&quot;Phone screen&quot;</formula>')
        expect(sheet).toMatch(/<formula1>Statuses!\$A\$1:\$A\$\d+<\/formula1>/)
        expect(styles).toContain('<bgColor rgb="FF2B72E5"/>')
        const rules = sheet.match(/<cfRule /g)!.length
        expect(styles).toContain(`<dxfs count="${rules}">`)
    })

    it('gives no color to a status XML cannot hold', async () => {
        await makeApplicationStatusOption({ status: 'Bad\u0002one' })
        expect(xmlOf(await build(), 'xl/worksheets/sheet1.xml')).not.toContain('\u0002')
    })

    it('freezes and fills the header row on every sheet', async () => {
        const bytes = await build()
        for (const n of [1, 2, 3]) {
            const sheet = xmlOf(bytes, `xl/worksheets/sheet${n}.xml`)
            expect(sheet).toContain('state="frozen"')
            expect(sheet).toMatch(/<row r="1"[^>]*><c s="\d+" r="A1"/)
        }
    })

    it('cuts text longer than a cell holds', () => {
        const bytes = workbookBytes([
            { name: 'T', header: ['A'], rows: [['x'.repeat(MAX_CELL_TEXT + 1)]] },
        ])
        const text = cellOf(XLSX.read(bytes, { type: 'array' }), 'T', 'A2').v as string
        expect(text).toHaveLength(MAX_CELL_TEXT)
        expect(text.endsWith('…')).toBe(true)
    })
})
