// The ghost sweep: which applications get a ghosted step written, and what it
// looks like. The rule itself is covered in test/shared/ghosting.test.ts.
import { eq } from 'drizzle-orm'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { writeTransaction } from '../../../src/db'
import { initTelemetry } from '../../../src/main/telemetry/telemetry'
import { recordUsage } from '../helpers/usage'
import * as schema from '../../../src/db/schema'
import {
    GetApplicationTrackerStatusesForTracker,
    GhostQuietApplications,
} from '../../../src/main/handlers/applicationTrackerStatusHandler'
import { compareStatuses, GHOSTED_STATUS } from '../../../src/shared/applicationStatus'
import { setupTestDb, writableDb } from '../helpers/db'
import {
    makeApplicationStatusOption,
    makeApplicationTracker,
    makeApplicationTrackerStatus,
    makeJobSearch,
    makeUser,
} from '../helpers/factories'

// Passes through, so a test can fail one sweep write or slip a change in before it.
vi.mock('../../../src/db', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../../../src/db')>()
    return { ...actual, writeTransaction: vi.fn(actual.writeTransaction) }
})
const realWriteTransaction = vi.mocked(writeTransaction).getMockImplementation()!

setupTestDb()
// A failed assertion mustn't leave consent and a fake adapter on for later tests.
afterEach(() => initTelemetry({ crash: null, usage: null }))

const NOW = new Date(2026, 9, 14, 15)
const iso = (month: number, day: number) => new Date(2026, month - 1, day).toISOString()

/** A tracker that applied on `appliedOn` and heard nothing since. */
async function quietTracker(appliedOn = iso(8, 1), jobSearchId?: string) {
    const tracker = await makeApplicationTracker(jobSearchId ? { jobSearchId } : {})
    await makeApplicationTrackerStatus({
        applicationTrackerId: tracker.id,
        status: 'Saved',
        kind: 'saved',
        eventDate: iso(7, 1),
        completed: true,
        position: 'a0',
    })
    await makeApplicationTrackerStatus({
        applicationTrackerId: tracker.id,
        eventDate: appliedOn,
        position: 'a1',
    })
    return tracker
}

const ghostSteps = async (trackerId: string) =>
    (await GetApplicationTrackerStatusesForTracker(trackerId)).filter((s) => s.kind === 'ghosted')

describe('GhostQuietApplications', () => {
    it("writes a happened step dated the day it went quiet, in the user's ghosted look", async () => {
        await makeUser()
        await makeApplicationStatusOption({
            status: 'No reply',
            kind: 'ghosted',
            icon: 'ghost',
            color: '#123456',
            sortOrder: 'a3',
        })
        const tracker = await quietTracker()

        await expect(GhostQuietApplications(NOW)).resolves.toEqual([tracker.id])

        const steps = await GetApplicationTrackerStatusesForTracker(tracker.id)
        const last = steps.sort(compareStatuses).at(-1)
        expect(last).toMatchObject({
            status: 'No reply',
            kind: 'ghosted',
            icon: 'ghost',
            color: '#123456',
            completed: true,
            title: null,
            eventDate: new Date(2026, 7, 31),
        })
    })

    it('falls back to the default look without a live ghosted option', async () => {
        await makeUser()
        await makeApplicationStatusOption({
            status: 'Gone',
            kind: 'ghosted',
            objectDeleted: iso(9, 1),
        })
        const tracker = await quietTracker()

        await GhostQuietApplications(NOW)

        expect(await ghostSteps(tracker.id)).toMatchObject([
            {
                status: GHOSTED_STATUS.status,
                icon: GHOSTED_STATUS.icon,
                color: GHOSTED_STATUS.color,
            },
        ])
    })

    it('writes nothing when ghosting is off', async () => {
        await makeUser({ ghostedAfterDays: null })
        const tracker = await quietTracker()

        await expect(GhostQuietApplications(NOW)).resolves.toEqual([])
        expect(await ghostSteps(tracker.id)).toEqual([])
    })

    it('reads the days off the user', async () => {
        await makeUser({ ghostedAfterDays: 90 })
        const tracker = await quietTracker(iso(8, 1))

        await expect(GhostQuietApplications(NOW)).resolves.toEqual([])
        expect(await ghostSteps(tracker.id)).toEqual([])
    })

    it("reads auto-complete off the user: an unmarked step hasn't happened", async () => {
        await makeUser({ autoCompleteStatuses: false })
        const tracker = await quietTracker()

        await expect(GhostQuietApplications(NOW)).resolves.toEqual([])
        expect(await ghostSteps(tracker.id)).toEqual([])
    })

    it('writes once, however often it runs', async () => {
        await makeUser()
        const tracker = await quietTracker()

        await GhostQuietApplications(NOW)
        await expect(GhostQuietApplications(NOW)).resolves.toEqual([])
        expect(await ghostSteps(tracker.id)).toHaveLength(1)
    })

    it('leaves a dismissed ghosting deleted until new activity', async () => {
        await makeUser()
        const tracker = await quietTracker()
        await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            status: 'Ghosted',
            kind: 'ghosted',
            eventDate: iso(8, 31),
            completed: true,
            position: 'a2',
            objectDeleted: iso(9, 2),
        })

        await expect(GhostQuietApplications(NOW)).resolves.toEqual([])

        await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            status: 'Interview',
            kind: 'interview',
            eventDate: iso(9, 5),
            position: 'a3',
        })
        await expect(GhostQuietApplications(NOW)).resolves.toEqual([tracker.id])
        expect((await ghostSteps(tracker.id)).map((s) => s.eventDate)).toEqual([
            new Date(2026, 9, 5),
        ])
    })

    it('skips finished job searches but not ones ending later', async () => {
        await makeUser()
        const finished = await makeJobSearch({ endDate: iso(10, 1) })
        const ending = await makeJobSearch({ endDate: iso(12, 1) })
        await quietTracker(iso(8, 1), finished.id)
        const live = await quietTracker(iso(8, 1), ending.id)

        await expect(GhostQuietApplications(NOW)).resolves.toEqual([live.id])
    })

    it('skips deleted applications', async () => {
        await makeUser()
        const tracker = await quietTracker()
        await makeApplicationTracker({ objectDeleted: iso(9, 1) }).then((deleted) =>
            makeApplicationTrackerStatus({
                applicationTrackerId: deleted.id,
                eventDate: iso(8, 1),
            }),
        )

        await expect(GhostQuietApplications(NOW)).resolves.toEqual([tracker.id])
    })
})

describe('GhostQuietApplications, per application', () => {
    it('keeps going past one that fails, and returns the rest', async () => {
        await makeUser()
        const ids = [(await quietTracker()).id, (await quietTracker()).id]
        const error = vi.spyOn(console, 'error').mockImplementation(() => {})
        // Whichever the sweep reaches first.
        vi.mocked(writeTransaction).mockRejectedValueOnce(new Error('disk full'))

        const ghosted = await GhostQuietApplications(NOW)
        expect(ghosted).toHaveLength(1)
        const failed = ids.find((id) => id !== ghosted[0])!
        expect(await ghostSteps(failed)).toEqual([])
        expect(await ghostSteps(ghosted[0]!)).toHaveLength(1)
        expect(error).toHaveBeenCalledOnce()
        error.mockRestore()
    })

    it('reports each step it writes as added automatically, and none for one that failed', async () => {
        await makeUser()
        await quietTracker()
        await quietTracker()
        await quietTracker()
        const error = vi.spyOn(console, 'error').mockImplementation(() => {})
        vi.mocked(writeTransaction).mockRejectedValueOnce(new Error('disk full'))
        const usage = recordUsage()

        await GhostQuietApplications(NOW)
        expect(usage.named('step added')).toEqual([
            { kind: 'ghosted', source: 'auto', origin: 'app' },
            { kind: 'ghosted', source: 'auto', origin: 'app' },
        ])
        error.mockRestore()
    })

    it('re-reads the steps before writing, so activity since the first read counts', async () => {
        await makeUser()
        const tracker = await quietTracker()
        vi.mocked(writeTransaction).mockImplementationOnce(async (fn) => {
            await makeApplicationTrackerStatus({
                applicationTrackerId: tracker.id,
                status: 'Interview',
                kind: 'interview',
                eventDate: iso(10, 13),
                completed: true,
                position: 'a2',
            })
            return realWriteTransaction(fn)
        })

        await expect(GhostQuietApplications(NOW)).resolves.toEqual([])
        expect(await ghostSteps(tracker.id)).toEqual([])
    })

    it('skips an application deleted since the first read', async () => {
        await makeUser()
        const tracker = await quietTracker()
        vi.mocked(writeTransaction).mockImplementationOnce(async (fn) => {
            await writableDb()
                .update(schema.applicationTrackerTable)
                .set({ objectDeleted: NOW.toISOString() })
                .where(eq(schema.applicationTrackerTable.id, tracker.id))
            return realWriteTransaction(fn)
        })

        await expect(GhostQuietApplications(NOW)).resolves.toEqual([])
    })
})
