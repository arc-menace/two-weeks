// The work search report's reads (sc-498): what main takes from the database for one job
// search. The rows' rules are in test/shared/workSearchReport.test.ts; the save is in
// test/main/render/workSearchReportSave.test.ts.
import { describe, expect, it } from 'vitest'
import { AppError } from '../../../src/main/handlers/shared'
import { WorkSearchReportFor } from '../../../src/main/report/workSearchReport'
import { setupTestDb } from '../helpers/db'
import {
    makeApplicationContact,
    makeApplicationTracker,
    makeApplicationTrackerStatus,
    makeCompany,
    makeCompanyLocation,
    makeContact,
    makeJobListing,
    makeJobSearch,
    makeJobSearchActivity,
    makeUser,
} from '../helpers/factories'

setupTestDb()

/** A day of November 2026, as the column stores it. The 1st is a Sunday. */
const nov = (day: number, hour = 12) => new Date(2026, 10, day, hour).toISOString()
const NOW = new Date(2026, 10, 25, 15)
const RANGE = { from: new Date(2026, 10, 8), to: new Date(2026, 10, 21) }
const DELETED = nov(24)

const reportFor = (jobSearchId: string, range = RANGE) =>
    WorkSearchReportFor(jobSearchId, range, NOW, 'en-US')

/** Every row, oldest first. */
const rowsFor = async (jobSearchId: string) =>
    (await reportFor(jobSearchId)).report.weeks.flatMap((w) => w.rows)

/** An application in `jobSearchId` with one step that went out on the 9th. */
async function applied(
    jobSearchId: string,
    listing: Parameters<typeof makeJobListing>[0] = {},
    step: Parameters<typeof makeApplicationTrackerStatus>[0] = {},
) {
    const tracker = await makeApplicationTracker({
        jobSearchId,
        jobListingId: (await makeJobListing(listing)).id,
    })
    await makeApplicationTrackerStatus({
        applicationTrackerId: tracker.id,
        eventDate: nov(9),
        ...step,
    })
    return tracker
}

describe('the report main reads for a job search', () => {
    it('builds a row from the step, its listing, the company, the office and the people', async () => {
        await makeUser({ firstName: 'Sam', lastName: 'Example' })
        const search = await makeJobSearch()
        const acme = await makeCompany({
            name: 'Acme',
            url: 'https://www.acme.example',
            phone: '(303) 555-0100',
        })
        const office = await makeCompanyLocation({
            companyId: acme.id,
            address: '1200 17th St, Denver, CO',
        })
        const tracker = await applied(search.id, {
            jobTitle: 'Controls Engineer',
            companyId: acme.id,
            companyLocationId: office.id,
            location: 'Denver',
            jobListingUrl: 'https://boards.example/acme/1',
        })
        const ada = await makeContact({
            firstName: 'Ada',
            lastName: 'Byron',
            email: 'ada@acme.example',
            phone: '303-555-0142',
            jobTitle: 'Talent Partner',
        })
        await makeApplicationContact({
            applicationTrackerId: tracker.id,
            contactId: ada.id,
            role: 'Recruiter',
        })

        const { count, report } = await reportFor(search.id)

        expect(count).toBe(1)
        expect(report.claimant).toBe('Sam Example')
        expect(report.weeks.map((w) => w.rows)).toEqual([
            [
                {
                    date: 'Mon, Nov 9, 2026',
                    activity: 'Application submitted',
                    details: [],
                    employer: 'Acme',
                    employerLines: ['1200 17th St, Denver, CO', '(303) 555-0100'],
                    links: [
                        { text: 'acme.example', url: 'https://www.acme.example/' },
                        { text: 'boards.example/acme/1', url: 'https://boards.example/acme/1' },
                    ],
                    contacts: [['Ada Byron, Recruiter', 'ada@acme.example · 303-555-0142']],
                    method: 'Online',
                    position: 'Controls Engineer',
                    result: 'Awaiting response',
                },
            ],
            [],
        ])
    })

    it("lists only the asked job search's applications", async () => {
        await makeUser()
        const search = await makeJobSearch()
        const other = await makeJobSearch()
        await applied(search.id, { jobTitle: 'Mine' })
        await applied(other.id, { jobTitle: 'Another search' })

        expect((await rowsFor(search.id)).map((r) => r.position)).toEqual(['Mine'])
    })

    it("lists the asked job search's live logged activities, and a report of only those (sc-499)", async () => {
        await makeUser()
        const search = await makeJobSearch()
        const other = await makeJobSearch()
        const day = new Date(2026, 10, 10).toISOString()
        await makeJobSearchActivity({ jobSearchId: search.id, name: 'Mine', eventDate: day })
        await makeJobSearchActivity({
            jobSearchId: other.id,
            name: 'Another search',
            eventDate: day,
        })
        await makeJobSearchActivity({
            jobSearchId: search.id,
            name: 'Deleted',
            eventDate: day,
            objectDeleted: DELETED,
        })

        const { count, report } = await reportFor(search.id)
        expect(count).toBe(1)
        expect(report.weeks.flatMap((w) => w.rows).map((r) => r.employer)).toEqual(['Mine'])
    })

    it('counts every activity it lists', async () => {
        await makeUser()
        const search = await makeJobSearch()
        const tracker = await applied(search.id)
        await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            status: 'Interview',
            kind: 'interview',
            eventDate: nov(17),
        })
        await applied(search.id, {}, { eventDate: nov(10) })

        const { count, report } = await reportFor(search.id)
        expect(count).toBe(3)
        expect(report.weeks.map((w) => w.rows.length)).toEqual([2, 1])
    })

    describe('deleted rows', () => {
        it('lists no deleted application or step', async () => {
            await makeUser()
            const search = await makeJobSearch()
            const kept = await applied(search.id, { jobTitle: 'Kept' })
            await makeApplicationTrackerStatus({
                applicationTrackerId: kept.id,
                status: 'Interview',
                kind: 'interview',
                eventDate: nov(12),
                objectDeleted: DELETED,
            })
            const gone = await makeApplicationTracker({
                jobSearchId: search.id,
                jobListingId: (await makeJobListing({ jobTitle: 'Gone' })).id,
                objectDeleted: DELETED,
            })
            await makeApplicationTrackerStatus({
                applicationTrackerId: gone.id,
                eventDate: nov(10),
            })

            const rows = await rowsFor(search.id)
            expect(rows.map((r) => [r.position, r.activity])).toEqual([
                ['Kept', 'Application submitted'],
            ])
        })

        it('names no deleted company, office or contact', async () => {
            await makeUser()
            const search = await makeJobSearch()
            const company = await makeCompany({
                name: 'Gone Corp',
                phone: '(303) 555-0100',
                objectDeleted: DELETED,
            })
            const office = await makeCompanyLocation({
                address: '1 Gone St',
                objectDeleted: DELETED,
            })
            const tracker = await applied(search.id, {
                companyId: company.id,
                companyLocationId: office.id,
                location: 'Remote',
                jobListingUrl: null,
            })
            const former = await makeContact({ firstName: 'Former', objectDeleted: DELETED })
            const unlinked = await makeContact({ firstName: 'Unlinked' })
            await makeApplicationContact({ applicationTrackerId: tracker.id, contactId: former.id })
            await makeApplicationContact({
                applicationTrackerId: tracker.id,
                contactId: unlinked.id,
                objectDeleted: DELETED,
            })

            expect(await rowsFor(search.id)).toEqual([
                expect.objectContaining({
                    employer: 'Unknown employer',
                    employerLines: ['Remote'],
                    links: [],
                    contacts: [],
                }),
            ])
        })
    })

    describe('the user', () => {
        it.each([
            [{ firstName: 'Sam', lastName: 'Example' }, 'Sam Example'],
            [{ firstName: 'Sam', lastName: null }, 'Sam'],
            [{ firstName: null, lastName: null }, null],
        ])('is the claimant by the profile name: %j', async (name, claimant) => {
            await makeUser(name)
            const search = await makeJobSearch()
            await applied(search.id)
            expect((await reportFor(search.id)).report.claimant).toBe(claimant)
        })

        it("decides whether an unmarked step happened by the user's auto-complete setting", async () => {
            await makeUser({ autoCompleteStatuses: false })
            const search = await makeJobSearch()
            await applied(search.id, {}, { completed: null })
            await applied(search.id, { jobTitle: 'Marked done' }, { completed: true })

            expect((await rowsFor(search.id)).map((r) => r.position)).toEqual(['Marked done'])
        })
    })

    describe('refuses', () => {
        const refusal = async (run: Promise<unknown>) => {
            const error: unknown = await run.catch((e: unknown) => e)
            expect(error).toBeInstanceOf(AppError)
            return (error as AppError).message
        }

        it('a range with no activity, so no empty report is saved', async () => {
            await makeUser()
            const search = await makeJobSearch()
            await applied(search.id, {}, { status: 'Saved', kind: 'saved' })
            expect(await refusal(reportFor(search.id))).toBe('No activities in those dates.')
        })

        it('a job search that does not exist', async () => {
            await makeUser()
            expect(await refusal(reportFor('no-such-search'))).toBe('No activities in those dates.')
        })

        it.each([
            [
                'ending before it starts',
                { from: RANGE.to, to: RANGE.from },
                'The end date is before the start date.',
            ],
            [
                'over two years',
                { from: new Date(2024, 0, 1), to: new Date(2026, 10, 21) },
                'Pick a range of two years or less.',
            ],
        ])('a range %s, in the words the dialog shows', async (_name, range, message) => {
            await makeUser()
            const search = await makeJobSearch()
            await applied(search.id)
            expect(await refusal(reportFor(search.id, range))).toBe(message)
        })
    })
})
