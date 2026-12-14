// Work search activity that belongs to no application (sc-499). Soft delete, version and payload
// columns are covered for every entity in lifecycle.test.ts.
import { afterEach, describe, expect, it } from 'vitest'
import { DeleteJobSearch, RestoreJobSearch } from '../../../src/main/handlers/jobSearchHandler'
import {
    CreateJobSearchActivity,
    DeleteJobSearchActivity,
    GetAllJobSearchActivities,
    RestoreJobSearchActivity,
    UpdateJobSearchActivity,
} from '../../../src/main/handlers/jobSearchActivityHandler'
import { AppError } from '../../../src/main/handlers/shared'
import type { JobSearchActivity, NewJobSearchActivity } from '../../../src/models'
import { initTelemetry } from '../../../src/main/telemetry/telemetry'
import { setupTestDb } from '../helpers/db'
import { makeJobSearch } from '../helpers/factories'
import { recordUsage } from '../helpers/usage'

setupTestDb()

const FAIR_DAY = new Date(2026, 10, 4)

async function newActivity(overrides: Partial<NewJobSearchActivity> = {}) {
    return {
        jobSearchId: (await makeJobSearch()).id,
        kind: 'jobFair' as const,
        name: 'Denver Tech Job Fair',
        eventDate: FAIR_DAY,
        location: null,
        contact: null,
        contactMethod: null,
        notes: null,
        ...overrides,
    }
}

/** A search that can be deleted: the last one can't. */
async function deletableActivity() {
    await makeJobSearch()
    return newActivity()
}

async function activity(id: string): Promise<JobSearchActivity | undefined> {
    return (await GetAllJobSearchActivities()).find((a) => a.id === id)
}

const INVALID: [string, Partial<NewJobSearchActivity>][] = [
    ['an unknown kind', { kind: 'party' as never }],
    ['a blank name', { name: '   ' }],
    ['no date', { eventDate: null as never }],
    ['an invalid date', { eventDate: new Date(Number.NaN) }],
    ['an unknown contact method', { contactMethod: 'fax' as never }],
]

describe('CreateJobSearchActivity', () => {
    it('trims the text, stores blanks as null and round-trips the rest', async () => {
        const input = await newActivity({
            name: '  Denver Tech Job Fair ',
            location: ' Colorado Convention Center ',
            contact: '   ',
            contactMethod: 'inPerson',
            notes: ' Talked to six employers ',
        })
        expect(await activity(await CreateJobSearchActivity(input))).toMatchObject({
            jobSearchId: input.jobSearchId,
            kind: 'jobFair',
            name: 'Denver Tech Job Fair',
            eventDate: FAIR_DAY,
            location: 'Colorado Convention Center',
            contact: null,
            contactMethod: 'inPerson',
            notes: 'Talked to six employers',
        })
    })

    it.each(INVALID)('refuses %s', async (_label, bad) => {
        await expect(CreateJobSearchActivity(await newActivity(bad))).rejects.toThrow(AppError)
    })

    it('refuses a deleted job search', async () => {
        const input = await deletableActivity()
        await DeleteJobSearch(input.jobSearchId)
        await expect(CreateJobSearchActivity(input)).rejects.toThrow(AppError)
    })
})

describe('UpdateJobSearchActivity', () => {
    async function created() {
        const id = await CreateJobSearchActivity(await newActivity())
        const { jobSearchId: _search, ...update } = (await activity(id))!
        return update
    }

    it('changes every field but the search', async () => {
        const before = await created()
        const updated = await UpdateJobSearchActivity({
            ...before,
            kind: 'workshop',
            name: 'Resume workshop',
            eventDate: new Date(2026, 10, 5),
            location: 'https://example.org/workshop',
            contact: 'Confirmation 4417',
            contactMethod: 'online',
            notes: 'Rewrote my summary',
            jobSearchId: 'another search',
        } as never)
        expect(updated).toMatchObject({
            kind: 'workshop',
            name: 'Resume workshop',
            eventDate: new Date(2026, 10, 5),
            location: 'https://example.org/workshop',
            contact: 'Confirmation 4417',
            contactMethod: 'online',
            notes: 'Rewrote my summary',
        })
        expect((await activity(before.id))?.jobSearchId).not.toBe('another search')
    })

    it.each(INVALID)('refuses %s', async (_label, bad) => {
        const before = await created()
        await expect(UpdateJobSearchActivity({ ...before, ...bad })).rejects.toThrow(AppError)
    })
})

describe('GetAllJobSearchActivities', () => {
    it('lists live activities across searches, oldest first', async () => {
        const later = await CreateJobSearchActivity(
            await newActivity({ eventDate: new Date(2026, 10, 9) }),
        )
        const earlier = await CreateJobSearchActivity(await newActivity())
        const gone = await CreateJobSearchActivity(await newActivity())
        await DeleteJobSearchActivity(gone)
        expect((await GetAllJobSearchActivities()).map((a) => a.id)).toEqual([earlier, later])
    })
})

describe('delete and restore', () => {
    it('restores a deleted activity', async () => {
        const id = await CreateJobSearchActivity(await newActivity())
        expect(await DeleteJobSearchActivity(id)).toBe(true)
        expect(await activity(id)).toBeUndefined()
        expect(await RestoreJobSearchActivity(id)).toBe(true)
        expect(await activity(id)).toBeDefined()
    })

    it('goes with its job search and comes back with it', async () => {
        const input = await deletableActivity()
        const id = await CreateJobSearchActivity(input)
        await DeleteJobSearch(input.jobSearchId)
        expect(await activity(id)).toBeUndefined()
        await RestoreJobSearch(input.jobSearchId)
        expect(await activity(id)).toBeDefined()
    })

    it('will not restore under a deleted job search', async () => {
        const input = await deletableActivity()
        const id = await CreateJobSearchActivity(input)
        await DeleteJobSearchActivity(id)
        await DeleteJobSearch(input.jobSearchId)
        await expect(RestoreJobSearchActivity(id)).rejects.toThrow(AppError)
    })
})

describe('activity logged usage', () => {
    afterEach(() => initTelemetry({ crash: null, usage: null }))

    it('reports the kind of activity, and none of what was typed', async () => {
        const usage = recordUsage()
        await CreateJobSearchActivity(await newActivity())
        await CreateJobSearchActivity(await newActivity({ kind: 'workshop' }))
        expect(usage.named('activity logged')).toEqual([
            { type: 'jobFair', origin: 'app' },
            { type: 'workshop', origin: 'app' },
        ])
    })

    it('reports nothing for an activity refused', async () => {
        const usage = recordUsage()
        await expect(CreateJobSearchActivity(await newActivity({ name: '' }))).rejects.toThrow()
        expect(usage.sent()).toEqual([])
    })
})
