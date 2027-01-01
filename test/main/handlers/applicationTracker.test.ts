import { afterEach, describe, expect, it, vi } from 'vitest'
import { getDb } from '../../../src/db'
import * as schema from '../../../src/db/schema'
import {
    CreateApplication,
    DeleteApplicationTracker,
    GetApplicationTracker,
    GetApplicationTrackerParts,
    MarkApplicationTrackerCelebrated,
    RestoreApplicationTracker,
    SetApplicationTrackerFavorite,
    UpdateApplicationTracker,
} from '../../../src/main/handlers/applicationTrackerHandler'
import {
    DeleteApplicationTrackerStatus,
    DeleteApplicationTrackerStatusesAfter,
    RestoreApplicationTrackerStatus,
} from '../../../src/main/handlers/applicationTrackerStatusHandler'
import { AppError } from '../../../src/main/handlers/shared'
import {
    APPLIED_STATUS,
    compareStatuses,
    SAVED_STATUS,
} from '../../../src/shared/applicationStatus'
import { setupTestDb } from '../helpers/db'
import { recordUsage } from '../helpers/usage'
import { initTelemetry, setTelemetryConsent } from '../../../src/main/telemetry/telemetry'
import {
    isoDaysFromNow,
    makeApplicationDocument,
    makeApplicationProCon,
    makeApplicationQuestion,
    makeApplicationStatusOption,
    makeApplicationTracker,
    makeApplicationTrackerStatus,
    makeCompany,
    makeCompensation,
    makeCompensationItem,
    makeJobListing,
    makeJobSearch,
    versionOf,
} from '../helpers/factories'

setupTestDb()
// A failed assertion mustn't leave consent and a fake adapter on for later tests.
afterEach(() => initTelemetry({ crash: null, usage: null }))

/** Every listing row, soft-deleted included, so a refused create shows as writing nothing. */
function listingRows() {
    return getDb().select().from(schema.jobListingTable)
}

async function live(id: string) {
    const tracker = await GetApplicationTracker(id)
    if (!tracker) throw new Error(`tracker ${id} not live`)
    return tracker
}

const trackerVersion = (id: string) => versionOf(schema.applicationTrackerTable, id)

describe('CreateApplication', () => {
    const listing = {
        jobTitle: 'Backend Engineer',
        companyId: null,
        hirerId: null,
        description: null,
        jobListingUrl: null,
        datePosted: null,
        employmentType: null,
        engagementType: null,
        contractLengthMonths: null,
        workplaceType: null,
        onsiteDaysPerWeek: null,
        location: null,
        travelPercent: null,
        seniority: null,
        companyLocationId: null,
        skills: [],
        compensationId: null,
    }

    it('creates the listing and a tracker that applies to it', async () => {
        const search = await makeJobSearch()
        const company = await makeCompany()
        const tracker = await live(
            await CreateApplication({
                jobSearchId: search.id,
                jobListing: { ...listing, companyId: company.id },
            }),
        )
        expect(tracker.jobSearchId).toBe(search.id)
        expect(tracker.jobListing?.jobTitle).toBe('Backend Engineer')
        expect(tracker.jobListing?.company?.id).toBe(company.id)
    })

    const newCompany = {
        name: 'Fresh Co',
        url: 'https://fresh.example',
        description: null,
        phone: null,
        reviewsUrl: null,
        reviewsRating: null,
    }
    const companyRows = () => getDb().select().from(schema.companyTable)

    it('makes newCompany in the same write and links it as the listing company', async () => {
        const search = await makeJobSearch()
        const tracker = await live(
            await CreateApplication({ jobSearchId: search.id, jobListing: listing, newCompany }),
        )
        expect(tracker.jobListing.company?.name).toBe('Fresh Co')
        expect((await companyRows()).map((c) => c.name)).toEqual(['Fresh Co'])
    })

    it('leaves no company behind when the listing is refused after it was made', async () => {
        const search = await makeJobSearch()
        await expect(
            CreateApplication({
                jobSearchId: search.id,
                jobListing: { ...listing, onsiteDaysPerWeek: 99 },
                newCompany,
            }),
        ).rejects.toThrow(AppError)
        expect(await companyRows()).toEqual([])
    })

    it('refuses newCompany beside a companyId, writing nothing', async () => {
        const search = await makeJobSearch()
        const company = await makeCompany()
        await expect(
            CreateApplication({
                jobSearchId: search.id,
                jobListing: { ...listing, companyId: company.id },
                newCompany,
            }),
        ).rejects.toThrow('pass a new company or a company id, not both')
        expect((await companyRows()).map((c) => c.id)).toEqual([company.id])
        expect(await listingRows()).toEqual([])
    })

    it("reports the listing's board, and nothing else about it, once consent is given", async () => {
        const usage = { send: vi.fn().mockResolvedValue(undefined) }
        initTelemetry({ crash: null, usage })
        setTelemetryConsent(true)
        const search = await makeJobSearch()
        await CreateApplication({
            jobSearchId: search.id,
            jobListing: {
                ...listing,
                jobListingUrl: 'https://acme.greenhouse.io/jobs/123?gh_src=x',
            },
        })
        expect(usage.send).toHaveBeenCalledExactlyOnceWith('listing added', {
            board: 'greenhouse.io',
            start: 'saved',
            has_pay: 'no',
            has_company: 'no',
            origin: 'app',
        })
    })

    it('reports an applied start, pay given and a company, as yes or no only', async () => {
        const usage = recordUsage()
        const search = await makeJobSearch()
        await CreateApplication({
            jobSearchId: search.id,
            jobListing: listing,
            newCompany,
            applied: { eventDate: null },
            compensation: {
                currency: 'USD',
                hoursPerWeek: null,
                notes: null,
                annualOverrideMin: null,
                annualOverrideMax: null,
                items: [],
            },
        })
        const company = await makeCompany()
        await CreateApplication({
            jobSearchId: search.id,
            jobListing: { ...listing, companyId: company.id },
        })
        expect(usage.named('listing added')).toEqual([
            { board: 'none', start: 'applied', has_pay: 'yes', has_company: 'yes', origin: 'app' },
            { board: 'none', start: 'saved', has_pay: 'no', has_company: 'yes', origin: 'app' },
        ])
    })

    it('sends no step added for its own starting steps', async () => {
        const usage = recordUsage()
        const search = await makeJobSearch()
        await CreateApplication({
            jobSearchId: search.id,
            jobListing: listing,
            applied: { eventDate: null },
        })
        expect(usage.named('step added')).toEqual([])
    })

    it('starts the timeline with a happened "Saved" step, dated now', async () => {
        const search = await makeJobSearch()
        const before = Date.now()
        const tracker = await live(
            await CreateApplication({ jobSearchId: search.id, jobListing: listing }),
        )
        expect(tracker.statuses).toHaveLength(1)
        const [saved] = tracker.statuses
        expect(saved).toMatchObject({ ...SAVED_STATUS, title: null, completed: true })
        expect(saved?.eventDate?.getTime()).toBeGreaterThanOrEqual(before)
        expect(saved?.eventDate?.getTime()).toBeLessThanOrEqual(Date.now())
    })

    it('dates the "Saved" step at savedAt when given', async () => {
        const search = await makeJobSearch()
        const savedAt = new Date('2026-01-02T09:00:00.000Z')
        const tracker = await live(
            await CreateApplication({ jobSearchId: search.id, jobListing: listing, savedAt }),
        )
        expect(tracker.statuses[0]?.eventDate).toEqual(savedAt)
    })

    it('adds a happened "Applied" step after "Saved", both on its date', async () => {
        const search = await makeJobSearch()
        const appliedAt = new Date('2026-01-02T09:00:00.000Z')
        const tracker = await live(
            await CreateApplication({
                jobSearchId: search.id,
                jobListing: listing,
                applied: { eventDate: appliedAt },
            }),
        )
        expect(tracker.statuses).toHaveLength(2)
        const [saved, applied] = [...tracker.statuses].sort(compareStatuses)
        expect(saved).toMatchObject({ kind: 'saved', position: 'a0', eventDate: appliedAt })
        expect(applied).toMatchObject({
            ...APPLIED_STATUS,
            completed: true,
            position: 'a1',
            eventDate: appliedAt,
        })
    })

    it('adds an undated "Applied" step, with "Saved" dated now', async () => {
        const search = await makeJobSearch()
        const before = Date.now()
        const tracker = await live(
            await CreateApplication({
                jobSearchId: search.id,
                jobListing: listing,
                applied: { eventDate: null },
            }),
        )
        const [saved, applied] = [...tracker.statuses].sort(compareStatuses)
        expect(saved?.eventDate?.getTime()).toBeGreaterThanOrEqual(before)
        expect(applied).toMatchObject({ kind: 'applied', completed: true, eventDate: null })
    })

    it('keeps savedAt for "Saved" when an Applied date is also given', async () => {
        const search = await makeJobSearch()
        const savedAt = new Date('2026-01-01T09:00:00.000Z')
        const appliedAt = new Date('2026-01-05T09:00:00.000Z')
        const tracker = await live(
            await CreateApplication({
                jobSearchId: search.id,
                jobListing: listing,
                savedAt,
                applied: { eventDate: appliedAt },
            }),
        )
        const byKind = Object.fromEntries(
            tracker.statuses.map((s): [string, Date | null] => [s.kind ?? '', s.eventDate]),
        )
        expect(byKind).toEqual({ saved: savedAt, applied: appliedAt })
    })

    it('copies text, icon and colour off the first live "applied" kind option', async () => {
        const search = await makeJobSearch()
        await makeApplicationStatusOption({
            status: 'Applied',
            kind: 'applied',
            sortOrder: 'a0',
            objectDeleted: isoDaysFromNow(-1),
        })
        await makeApplicationStatusOption({
            status: 'Submitted',
            kind: 'applied',
            icon: 'paper-plane',
            color: '#3b82f6',
            sortOrder: 'a1',
        })
        await makeApplicationStatusOption({ status: 'Sent', kind: 'applied', sortOrder: 'a2' })
        const tracker = await live(
            await CreateApplication({
                jobSearchId: search.id,
                jobListing: listing,
                applied: { eventDate: new Date() },
            }),
        )
        expect(tracker.statuses.find((s) => s.kind === 'applied')).toMatchObject({
            status: 'Submitted',
            icon: 'paper-plane',
            color: '#3b82f6',
        })
    })

    it.each([
        ['savedAt', { savedAt: new Date(Date.now() + 2 * 86_400_000) }],
        ['an Applied date', { applied: { eventDate: new Date(Date.now() + 2 * 86_400_000) } }],
        ['an invalid date', { applied: { eventDate: new Date('nope') } }],
        [
            'savedAt on a day after the Applied date',
            { savedAt: new Date(2026, 0, 6), applied: { eventDate: new Date(2026, 0, 5, 23) } },
        ],
    ])('refuses %s, and writes nothing', async (_label, dates) => {
        const search = await makeJobSearch()
        await expect(
            CreateApplication({ jobSearchId: search.id, jobListing: listing, ...dates }),
        ).rejects.toThrow(AppError)
        expect(await listingRows()).toEqual([])
    })

    it('allows savedAt later than the Applied date on the same day', async () => {
        const search = await makeJobSearch()
        const savedAt = new Date(2026, 0, 5, 15)
        const appliedAt = new Date(2026, 0, 5)
        const tracker = await live(
            await CreateApplication({
                jobSearchId: search.id,
                jobListing: listing,
                savedAt,
                applied: { eventDate: appliedAt },
            }),
        )
        expect(tracker.statuses.map((s) => s.eventDate)).toEqual(
            expect.arrayContaining([savedAt, appliedAt]),
        )
    })

    it('saves notes when given, and none otherwise', async () => {
        const search = await makeJobSearch()
        const withNotes = await live(
            await CreateApplication({
                jobSearchId: search.id,
                jobListing: listing,
                notes: '**Referred** by Sam',
            }),
        )
        const without = await live(
            await CreateApplication({ jobSearchId: search.id, jobListing: listing }),
        )
        expect(withNotes.notes).toBe('**Referred** by Sam')
        expect(without.notes).toBeNull()
    })

    it('saves the origin when given, and none otherwise', async () => {
        const search = await makeJobSearch()
        const create = async (origin?: string) =>
            live(await CreateApplication({ jobSearchId: search.id, jobListing: listing, origin }))
        expect((await create('recruiter')).origin).toBe('recruiter')
        expect((await create(' A sign in the window ')).origin).toBe('A sign in the window')
        expect((await create('  ')).origin).toBeNull()
        expect((await create()).origin).toBeNull()
    })

    it('copies text, icon and colour off the live "saved" kind option', async () => {
        const search = await makeJobSearch()
        await makeApplicationStatusOption({
            status: 'Saved',
            kind: 'saved',
            icon: 'star',
            color: '#111111',
            objectDeleted: isoDaysFromNow(-1),
        })
        await makeApplicationStatusOption({ status: 'Saved', kind: null, icon: 'pen' })
        await makeApplicationStatusOption({
            status: 'Wishlist',
            kind: 'saved',
            icon: 'heart',
            color: '#123456',
        })
        const tracker = await live(
            await CreateApplication({ jobSearchId: search.id, jobListing: listing }),
        )
        expect(tracker.statuses[0]).toMatchObject({
            status: 'Wishlist',
            kind: 'saved',
            icon: 'heart',
            color: '#123456',
        })
    })

    it.each([
        ['a missing job search', () => Promise.resolve(crypto.randomUUID())],
        [
            'a deleted job search',
            async () => (await makeJobSearch({ objectDeleted: isoDaysFromNow(-1) })).id,
        ],
    ])('refuses %s with an AppError', async (_label, searchId) => {
        await expect(
            CreateApplication({ jobSearchId: await searchId(), jobListing: listing }),
        ).rejects.toThrow(AppError)
    })

    it('refuses a listing naming a deleted company, and writes no tracker', async () => {
        const search = await makeJobSearch()
        const dead = await makeCompany({ objectDeleted: isoDaysFromNow(-1) })
        await expect(
            CreateApplication({
                jobSearchId: search.id,
                jobListing: { ...listing, companyId: dead.id },
            }),
        ).rejects.toThrow(AppError)
        expect(await listingRows()).toEqual([])
    })

    it('leaves no listing behind when the tracker is refused', async () => {
        const dead = await makeJobSearch({ objectDeleted: isoDaysFromNow(-1) })
        await expect(
            CreateApplication({ jobSearchId: dead.id, jobListing: listing }),
        ).rejects.toThrow(AppError)
        expect(await listingRows()).toEqual([])
    })
})

describe('GetApplicationTracker', () => {
    it('hydrates search, listing with company and compensation, and live statuses', async () => {
        const company = await makeCompany()
        const pay = await makeCompensation()
        const listing = await makeJobListing({ companyId: company.id, compensationId: pay.id })
        const tracker = await makeApplicationTracker({ jobListingId: listing.id })
        const kept = await makeApplicationTrackerStatus({ applicationTrackerId: tracker.id })
        await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            objectDeleted: isoDaysFromNow(-1),
        })

        const read = await live(tracker.id)

        expect(read.jobSearchId).toBe(tracker.jobSearchId)
        // The renderer holds the searches, so each tracker read carrying one was waste (sc-475).
        expect(read).not.toHaveProperty('jobSearch')
        expect(read.jobListing?.company?.id).toBe(company.id)
        expect(read.jobListing?.compensation?.id).toBe(pay.id)
        expect(read.statuses.map((s) => s.id)).toEqual([kept.id])
    })

    it('leaves out the stamps no reader uses on steps and pay (sc-731)', async () => {
        const pay = await makeCompensation()
        await makeCompensationItem({ compensationId: pay.id })
        const tracker = await makeApplicationTracker()
        await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            compensationId: pay.id,
        })

        const [step] = (await live(tracker.id)).statuses

        expect(Object.keys(step!)).toEqual(expect.arrayContaining(['id', 'objectCreated']))
        expect(step).not.toHaveProperty('objectUpdated')
        expect(step).not.toHaveProperty('objectDeleted')
        expect(step!.compensation).not.toHaveProperty('objectDeleted')
        const [item] = step!.compensation!.items
        expect(item).toHaveProperty('id')
        for (const stamp of ['objectCreated', 'objectUpdated', 'objectDeleted'])
            expect(item).not.toHaveProperty(stamp)
    })

    it('dates its steps by the newest write to a live step or its pay', async () => {
        const tracker = await makeApplicationTracker()
        const pay = await makeCompensation({
            objectCreated: isoDaysFromNow(-9),
            objectUpdated: isoDaysFromNow(-2),
        })
        await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            objectCreated: isoDaysFromNow(-8),
            compensationId: pay.id,
        })
        await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            objectCreated: isoDaysFromNow(-6),
            objectUpdated: isoDaysFromNow(-4),
        })
        await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            objectCreated: isoDaysFromNow(-1),
            objectDeleted: isoDaysFromNow(-1),
        })

        expect((await live(tracker.id)).stepsUpdated).toEqual(new Date(pay.objectUpdated!))
    })

    it('has no step date without steps', async () => {
        const tracker = await makeApplicationTracker()
        expect((await live(tracker.id)).stepsUpdated).toBeNull()
    })
})

describe('GetApplicationTrackerParts', () => {
    it("returns only the asked rows, with their tracker's whole list in a tracker read's order", async () => {
        const tracker = await makeApplicationTracker()
        const first = await makeApplicationQuestion({
            applicationTrackerId: tracker.id,
            objectCreated: isoDaysFromNow(-2),
        })
        const asked = await makeApplicationQuestion({ applicationTrackerId: tracker.id })

        const parts = await GetApplicationTrackerParts({ questions: [asked.id] })

        expect(parts.lists).toEqual({ [tracker.id]: { questions: [first.id, asked.id] } })
        expect(parts.rows.questions?.map((q) => q.id)).toEqual([asked.id])
        expect(parts.rows.questions).toEqual((await live(tracker.id)).questions.slice(1))
    })

    it('lists the tracker of a deleted row without it, and leaves the row out', async () => {
        const tracker = await makeApplicationTracker()
        const kept = await makeApplicationProCon({ applicationTrackerId: tracker.id })
        const gone = await makeApplicationProCon({
            applicationTrackerId: tracker.id,
            objectDeleted: isoDaysFromNow(-1),
        })

        const parts = await GetApplicationTrackerParts({ prosCons: [gone.id] })

        expect(parts.lists).toEqual({ [tracker.id]: { prosCons: [kept.id] } })
        expect(parts.rows.prosCons).toEqual([])
    })

    it('leaves out a deleted tracker, which its own announcement drops', async () => {
        const tracker = await makeApplicationTracker({ objectDeleted: isoDaysFromNow(-1) })
        const step = await makeApplicationTrackerStatus({ applicationTrackerId: tracker.id })

        expect(await GetApplicationTrackerParts({ statuses: [step.id] })).toEqual({
            lists: {},
            rows: {},
            stepsUpdated: {},
        })
    })

    it("dates each listed tracker's steps as a tracker read does (sc-731)", async () => {
        const tracker = await makeApplicationTracker()
        const question = await makeApplicationQuestion({ applicationTrackerId: tracker.id })
        await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            objectUpdated: isoDaysFromNow(-1),
        })

        const parts = await GetApplicationTrackerParts({ questions: [question.id] })

        const { stepsUpdated } = await live(tracker.id)
        expect(stepsUpdated).not.toBeNull()
        expect(parts.stepsUpdated).toEqual({ [tracker.id]: stepsUpdated })
    })

    it('lists each kind asked, for every tracker owning an asked row', async () => {
        const [a, b] = [await makeApplicationTracker(), await makeApplicationTracker()]
        const step = await makeApplicationTrackerStatus({ applicationTrackerId: a.id })
        const doc = await makeApplicationDocument({ applicationTrackerId: b.id })

        const parts = await GetApplicationTrackerParts({
            statuses: [step.id],
            documents: [doc.id],
        })

        expect(parts.lists).toEqual({
            [a.id]: { statuses: [step.id], documents: [] },
            [b.id]: { statuses: [], documents: [doc.id] },
        })
        expect(parts.rows.statuses?.map((s) => s.id)).toEqual([step.id])
        expect(parts.rows.documents?.map((d) => d.id)).toEqual([doc.id])
    })
})

describe('UpdateApplicationTracker', () => {
    it('moves to another search but keeps its own listing', async () => {
        const mine = await makeJobListing({ jobTitle: 'Mine' })
        const tracker = await live((await makeApplicationTracker({ jobListingId: mine.id })).id)
        const other = await live((await makeApplicationTracker()).id)
        const search = await makeJobSearch()

        // A variable, not a literal, so the stray listing gets past the type as a raw payload would.
        const payload = { ...tracker, jobSearchId: search.id, jobListing: other.jobListing }
        const moved = await UpdateApplicationTracker(payload)
        expect(moved.jobSearchId).toBe(search.id)
        expect(moved.jobListing.id).toBe(mine.id)
    })

    it('writes notes and stamps objectUpdated', async () => {
        const tracker = await live((await makeApplicationTracker()).id)
        expect(tracker.objectUpdated).toBeNull()

        const updated = await UpdateApplicationTracker({ ...tracker, notes: 'Ask about on-call' })
        expect(updated.notes).toBe('Ask about on-call')
        expect(updated.objectUpdated).toBeInstanceOf(Date)

        const cleared = await UpdateApplicationTracker({ ...updated, notes: null })
        expect((await live(cleared.id)).notes).toBeNull()
    })

    it('writes the origin, with blank as none', async () => {
        const tracker = await live((await makeApplicationTracker()).id)
        expect(tracker.origin).toBeNull()

        const updated = await UpdateApplicationTracker({ ...tracker, origin: 'referral' })
        expect(updated.origin).toBe('referral')

        const cleared = await UpdateApplicationTracker({ ...updated, origin: ' ' })
        expect((await live(cleared.id)).origin).toBeNull()
    })

    it('refuses a deleted tracker', async () => {
        const tracker = await live((await makeApplicationTracker()).id)
        await DeleteApplicationTracker(tracker.id)
        await expect(UpdateApplicationTracker({ ...tracker, notes: 'Too late' })).rejects.toThrow(
            AppError,
        )
    })

    it('refuses to move to a deleted search', async () => {
        const tracker = await live((await makeApplicationTracker()).id)
        const dead = await makeJobSearch({ objectDeleted: isoDaysFromNow(-1) })
        await expect(
            UpdateApplicationTracker({ ...tracker, jobSearchId: dead.id }),
        ).rejects.toThrow(AppError)
    })
})

describe('SetApplicationTrackerFavorite', () => {
    it('starts off, sets and clears without touching objectUpdated', async () => {
        const { id } = await makeApplicationTracker()
        expect((await live(id)).favorite).toBe(false)

        await SetApplicationTrackerFavorite(id, true)
        const starred = await live(id)
        expect(starred.favorite).toBe(true)
        expect(starred.objectUpdated).toBeNull()

        await SetApplicationTrackerFavorite(id, false)
        expect((await live(id)).favorite).toBe(false)
    })

    it('moves the sync version, so sync ships the star', async () => {
        const { id } = await makeApplicationTracker()
        const before = await trackerVersion(id)
        await SetApplicationTrackerFavorite(id, true)
        expect((await trackerVersion(id)) > before).toBe(true)
    })

    it('refuses a deleted tracker', async () => {
        const { id } = await makeApplicationTracker({ objectDeleted: isoDaysFromNow(-1) })
        await expect(SetApplicationTrackerFavorite(id, true)).rejects.toThrow(AppError)
    })

    it("reports starring by the current step's kind, and not unstarring", async () => {
        const usage = recordUsage()
        const { id } = await makeApplicationTracker()
        await makeApplicationTrackerStatus({ applicationTrackerId: id, completed: true })
        await makeApplicationTrackerStatus({
            applicationTrackerId: id,
            kind: 'interview',
            completed: false,
        })
        await SetApplicationTrackerFavorite(id, true)
        await SetApplicationTrackerFavorite(id, false)
        expect(usage.named('application favorited')).toEqual([{ kind: 'applied', origin: 'app' }])
    })

    it('reports a current step of no kind, or none done, as other', async () => {
        const usage = recordUsage()
        const coffee = await makeApplicationTracker()
        await makeApplicationTrackerStatus({
            applicationTrackerId: coffee.id,
            status: 'Coffee chat',
            kind: null,
            completed: true,
        })
        const empty = await makeApplicationTracker()
        await SetApplicationTrackerFavorite(coffee.id, true)
        await SetApplicationTrackerFavorite(empty.id, true)
        expect(usage.named('application favorited')).toEqual([
            { kind: 'other', origin: 'app' },
            { kind: 'other', origin: 'app' },
        ])
    })
})

describe('DeleteApplicationTracker usage', () => {
    it.each([
        ['same_day', 0],
        ['week', -3],
        ['month', -20],
        ['older', -40],
    ] as const)('reports an application made %s ago', async (age, days) => {
        const usage = recordUsage()
        const { id } = await makeApplicationTracker({ objectCreated: isoDaysFromNow(days) })
        await DeleteApplicationTracker(id)
        expect(usage.named('application deleted')).toEqual([{ age, stage: 'other', origin: 'app' }])
    })

    it('reports the stage it was at before the delete took its steps', async () => {
        const usage = recordUsage()
        const { id } = await makeApplicationTracker()
        await makeApplicationTrackerStatus({
            applicationTrackerId: id,
            kind: 'offer',
            completed: true,
        })
        await DeleteApplicationTracker(id)
        expect(usage.named('application deleted')).toEqual([
            { age: 'same_day', stage: 'offer', origin: 'app' },
        ])
    })

    it('reports nothing for an undo or redo, which still deletes (sc-752)', async () => {
        const usage = recordUsage()
        const { id } = await makeApplicationTracker()
        expect(await DeleteApplicationTracker(id, true)).toBe(true)
        expect(usage.named('application deleted')).toEqual([])
    })

    it('reports nothing when there was nothing live to delete', async () => {
        const usage = recordUsage()
        const { id } = await makeApplicationTracker({ objectDeleted: isoDaysFromNow(-1) })
        expect(await DeleteApplicationTracker(id)).toBe(false)
        expect(usage.named('application deleted')).toEqual([])
    })
})

describe('MarkApplicationTrackerCelebrated', () => {
    it('stamps once and keeps the first stamp', async () => {
        const { id } = await makeApplicationTracker()
        expect((await live(id)).celebratedAt).toBeNull()

        await MarkApplicationTrackerCelebrated(id)
        const first = (await live(id)).celebratedAt
        expect(first).toBeInstanceOf(Date)

        await MarkApplicationTrackerCelebrated(id)
        expect((await live(id)).celebratedAt).toEqual(first)
    })

    it('moves the sync version but not objectUpdated', async () => {
        const { id } = await makeApplicationTracker()
        const before = await trackerVersion(id)
        await MarkApplicationTrackerCelebrated(id)
        expect((await trackerVersion(id)) > before).toBe(true)
        expect((await live(id)).objectUpdated).toBeNull()
    })

    it('refuses a deleted tracker', async () => {
        const { id } = await makeApplicationTracker({ objectDeleted: isoDaysFromNow(-1) })
        await expect(MarkApplicationTrackerCelebrated(id)).rejects.toThrow(AppError)
    })

    async function celebratedWith(firstKind: 'accepted' | 'offer', secondKind: 'accepted') {
        const { id } = await makeApplicationTracker()
        const step = (kind: string) =>
            makeApplicationTrackerStatus({ applicationTrackerId: id, kind })
        const first = await step(firstKind)
        const second = await step(secondKind)
        await MarkApplicationTrackerCelebrated(id)
        return { id, first, second }
    }

    it('clears when the last accepted step is deleted, and a restore keeps it cleared', async () => {
        const { id, second } = await celebratedWith('offer', 'accepted')
        await DeleteApplicationTrackerStatus(second.id)
        expect((await live(id)).celebratedAt).toBeNull()

        await RestoreApplicationTrackerStatus(second.id)
        expect((await live(id)).celebratedAt).toBeNull()
    })

    it('clears when taking the timeline back to a step deletes every accepted one', async () => {
        const { id } = await makeApplicationTracker()
        const step = (kind: string, position: string) =>
            makeApplicationTrackerStatus({ applicationTrackerId: id, kind, position })
        const applied = await step('applied', 'a0')
        const accepted = [await step('accepted', 'a1'), await step('accepted', 'a2')]
        await MarkApplicationTrackerCelebrated(id)
        await DeleteApplicationTrackerStatusesAfter(
            applied.id,
            accepted.map((s) => s.id),
        )
        expect((await live(id)).celebratedAt).toBeNull()
    })

    it('keeps the stamp while another accepted step is live', async () => {
        const { id, first } = await celebratedWith('accepted', 'accepted')
        await DeleteApplicationTrackerStatus(first.id)
        expect((await live(id)).celebratedAt).toBeInstanceOf(Date)
    })

    it('keeps the stamp when a step of another kind is deleted', async () => {
        const { id, first } = await celebratedWith('offer', 'accepted')
        await DeleteApplicationTrackerStatus(first.id)
        expect((await live(id)).celebratedAt).toBeInstanceOf(Date)
    })
})

describe('sync version', () => {
    async function versions(trackerId: string, listingId: string, stepId: string) {
        return [
            await trackerVersion(trackerId),
            await versionOf(schema.jobListingTable, listingId),
            await versionOf(schema.applicationTrackerStatusTable, stepId),
        ]
    }

    it('moves on every row a delete cascades to, and again on restore', async () => {
        const tracker = await makeApplicationTracker()
        const step = await makeApplicationTrackerStatus({ applicationTrackerId: tracker.id })
        const created = await versions(tracker.id, tracker.jobListingId, step.id)

        await DeleteApplicationTracker(tracker.id)
        const deleted = await versions(tracker.id, tracker.jobListingId, step.id)
        deleted.forEach((v, i) => expect(v > created[i]!).toBe(true))

        await RestoreApplicationTracker(tracker.id)
        const restored = await versions(tracker.id, tracker.jobListingId, step.id)
        restored.forEach((v, i) => expect(v > deleted[i]!).toBe(true))
    })
})
