// What a job search write accepts. Create and update share one validator, so
// each rule runs through both paths. Delete keeps the last search (SET-27).
import { afterEach, describe, expect, it } from 'vitest'
import * as schema from '../../../src/db/schema'
import {
    CreateJobSearch,
    DeleteJobSearch,
    GetJobSearch,
    UpdateJobSearch,
} from '../../../src/main/handlers/jobSearchHandler'
import { AppError } from '../../../src/main/handlers/shared'
import { tm } from '../../../src/i18n'
import type { NewJobSearch } from '../../../src/models'
import { LAST_JOB_SEARCH_ERROR, MAX_JOB_SEARCH_NAME_LENGTH } from '../../../src/shared/jobSearch'
import { initTelemetry } from '../../../src/main/telemetry/telemetry'
import { setupTestDb } from '../helpers/db'
import {
    makeApplicationTracker,
    makeApplicationTrackerStatus,
    makeJobSearch,
    rawRow,
} from '../helpers/factories'
import { recordUsage } from '../helpers/usage'

setupTestDb()

const VALID: NewJobSearch = {
    name: 'Fall search',
    icon: 'briefcase',
    startDate: new Date(2026, 8, 1),
    endDate: null,
}

/** Writes `input` and reads it back, by either path. */
const WRITES = {
    create: async (input: NewJobSearch) => GetJobSearch(await CreateJobSearch(input)),
    update: async (input: NewJobSearch) => {
        const existing = await GetJobSearch((await makeJobSearch()).id)
        return UpdateJobSearch({ ...existing!, ...input })
    },
}

describe.each(Object.entries(WRITES))('%s', (_path, write) => {
    it('writes every field', async () => {
        const input = { ...VALID, endDate: new Date(2026, 11, 1) }
        expect(await write(input)).toMatchObject(input)
    })

    it('trims the name', async () => {
        expect(await write({ ...VALID, name: '  Fall search  ' })).toMatchObject({
            name: 'Fall search',
        })
    })

    it('accepts a name at the length limit', async () => {
        const name = 'x'.repeat(MAX_JOB_SEARCH_NAME_LENGTH)
        expect(await write({ ...VALID, name })).toMatchObject({ name })
    })

    it('accepts a null icon', async () => {
        expect(await write({ ...VALID, icon: null })).toMatchObject({ icon: null })
    })

    it('accepts an end date on the start date', async () => {
        const day = new Date(2026, 8, 1)
        expect(await write({ ...VALID, startDate: day, endDate: day })).toMatchObject({
            endDate: day,
        })
    })

    it('accepts an end date with no start date', async () => {
        const endDate = new Date(2026, 8, 1)
        expect(await write({ ...VALID, startDate: null, endDate })).toMatchObject({ endDate })
    })

    it.each([
        ['an empty name', { name: '' }],
        ['a blank name', { name: '   ' }],
        ['a name that is not text', { name: null as unknown as string }],
        ['a name over the limit', { name: 'x'.repeat(MAX_JOB_SEARCH_NAME_LENGTH + 1) }],
        ['an icon that could be a path', { icon: '../etc/passwd' }],
        ['an upper case icon', { icon: 'Briefcase' }],
        ['an end date before the start date', { endDate: new Date(2026, 7, 31) }],
    ])('rejects %s', async (_label, patch) => {
        await expect(write({ ...VALID, ...patch })).rejects.toThrow(AppError)
    })
})

it('a rejected update leaves the row as it was', async () => {
    const { id } = await makeJobSearch({ name: 'Before' })
    const before = await rawRow(schema.jobSearchTable, id)
    const existing = await GetJobSearch(id)

    await expect(UpdateJobSearch({ ...existing!, name: '' })).rejects.toThrow(AppError)

    expect(await rawRow(schema.jobSearchTable, id)).toEqual(before)
})

// Each date goes through its own optional chain, so both are checked apart.
describe('dates', () => {
    it('create with both dates round-trips them as ISO text', async () => {
        const startDate = new Date(2026, 8, 1)
        const endDate = new Date(2026, 11, 1)
        const id = await CreateJobSearch({ ...VALID, startDate, endDate })
        expect(await rawRow(schema.jobSearchTable, id)).toMatchObject({
            startDate: startDate.toISOString(),
            endDate: endDate.toISOString(),
        })
        expect(await GetJobSearch(id)).toMatchObject({ startDate, endDate })
    })

    it('create without dates stores null', async () => {
        const id = await CreateJobSearch({ ...VALID, startDate: null, endDate: null })
        expect(await rawRow(schema.jobSearchTable, id)).toMatchObject({
            startDate: null,
            endDate: null,
        })
    })

    it('update sets, changes and clears each date', async () => {
        const id = await CreateJobSearch({ ...VALID, startDate: null, endDate: null })
        const steps: [Date | null, Date | null][] = [
            [new Date(2026, 8, 1), null],
            [new Date(2026, 8, 1), new Date(2026, 11, 1)],
            [new Date(2026, 9, 1), new Date(2027, 0, 1)],
            [null, new Date(2027, 0, 1)],
            [null, null],
        ]
        for (const [startDate, endDate] of steps) {
            const existing = await GetJobSearch(id)
            expect(await UpdateJobSearch({ ...existing!, startDate, endDate })).toMatchObject({
                startDate,
                endDate,
            })
            expect(await GetJobSearch(id)).toMatchObject({ startDate, endDate })
        }
    })
})

it('an update of a missing id rejects as a missing jobSearch', async () => {
    const existing = await GetJobSearch((await makeJobSearch()).id)
    const id = crypto.randomUUID()
    await expect(UpdateJobSearch({ ...existing!, id })).rejects.toThrow(
        new AppError('errors.data.shared.notFound.jobSearch', { id }),
    )
})

describe('finishing a search', () => {
    afterEach(() => initTelemetry({ crash: null, usage: null }))

    /** Ends a fresh search `days` after its start. */
    async function finish(days: number, overrides: Parameters<typeof makeJobSearch>[0] = {}) {
        const start = new Date(2026, 0, 1)
        const search = await GetJobSearch(
            (await makeJobSearch({ startDate: start.toISOString(), ...overrides })).id,
        )
        const endDate = new Date(2026, 0, 1 + days)
        return UpdateJobSearch({ ...search!, endDate })
    }

    it.each([
        [0, '0-30'],
        [30, '0-30'],
        [31, '31-90'],
        [91, '91-180'],
        [180, '91-180'],
        [181, '181+'],
        [200, '181+'],
    ])('reports a search ended %i days after its start as %s', async (days, range) => {
        const usage = recordUsage()
        await finish(days)
        expect(usage.named('job search finished')).toEqual([
            { days: range, accepted_offer: 'no', origin: 'app' },
        ])
    })

    it('says whether any live application in it has an accepted step', async () => {
        const accepted = await makeJobSearch()
        const tracker = await makeApplicationTracker({ jobSearchId: accepted.id })
        await makeApplicationTrackerStatus({ applicationTrackerId: tracker.id, kind: 'accepted' })
        const deleted = await makeJobSearch()
        const gone = await makeApplicationTracker({
            jobSearchId: deleted.id,
            objectDeleted: new Date().toISOString(),
        })
        await makeApplicationTrackerStatus({ applicationTrackerId: gone.id, kind: 'accepted' })
        const usage = recordUsage()
        for (const { id } of [accepted, deleted]) {
            const search = await GetJobSearch(id)
            await UpdateJobSearch({ ...search!, endDate: new Date() })
        }
        expect(usage.named('job search finished').map((e) => e.accepted_offer)).toEqual([
            'yes',
            'no',
        ])
    })

    it('reports only an end date being set, not one changed or cleared', async () => {
        const search = await finish(10)
        const usage = recordUsage()
        const moved = await UpdateJobSearch({ ...search, endDate: new Date(2026, 0, 20) })
        await UpdateJobSearch({ ...moved, endDate: null })
        await UpdateJobSearch({ ...moved, name: 'Renamed', endDate: null })
        expect(usage.named('job search finished')).toEqual([])
    })
})

describe('DeleteJobSearch', () => {
    it('refuses the only live search and leaves it live', async () => {
        const { id } = await makeJobSearch()
        await expect(DeleteJobSearch(id)).rejects.toThrow(new AppError(LAST_JOB_SEARCH_ERROR.key))
        expect(await GetJobSearch(id)).not.toBeNull()
    })

    it('counts only live searches', async () => {
        const { id } = await makeJobSearch()
        await makeJobSearch({ objectDeleted: new Date().toISOString() })
        await expect(DeleteJobSearch(id)).rejects.toThrow(tm(LAST_JOB_SEARCH_ERROR))
    })

    it('deletes one of two', async () => {
        const { id } = await makeJobSearch()
        const other = await makeJobSearch()
        expect(await DeleteJobSearch(id)).toBe(true)
        expect(await GetJobSearch(id)).toBeNull()
        expect(await GetJobSearch(other.id)).not.toBeNull()
    })
})
