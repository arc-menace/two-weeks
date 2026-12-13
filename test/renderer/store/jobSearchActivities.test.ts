// The work search activity store (sc-499): what each action records for undo and re-reads after.
// The handler's rules are in test/main/handlers/jobSearchActivity.test.ts.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { redo, resetUndo, setUndoScope, undo } from '../../../src/composables/undo'
import type { JobSearchActivity } from '../../../src/models'
import { useJobSearchActivityStore } from '../../../src/store/jobSearchActivities'
import { fakeApi, type FakeApi } from '../helpers/api'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

function activity(id: string, overrides: Partial<JobSearchActivity> = {}): JobSearchActivity {
    return {
        id,
        objectCreated: new Date(2026, 0, 1),
        objectUpdated: null,
        objectDeleted: null,
        jobSearchId: 'search',
        kind: 'jobFair',
        name: id,
        eventDate: new Date(2026, 10, 4),
        location: null,
        contact: null,
        contactMethod: null,
        notes: null,
        ...overrides,
    }
}

let api: FakeApi
let release: () => void
/** What main holds, live rows only. */
let stored: JobSearchActivity[]

beforeEach(() => {
    api = fakeApi()
    resetUndo()
    release = setUndoScope(() => 'page')
    stored = [activity('a')]
    api.getAllJobSearchActivities.mockImplementation(() =>
        Promise.resolve(stored.map((a) => ({ ...a }))),
    )
    api.deleteJobSearchActivity.mockImplementation((id) => {
        const had = stored.some((a) => a.id === id)
        stored = stored.filter((a) => a.id !== id)
        return Promise.resolve(had)
    })
    api.restoreJobSearchActivity.mockImplementation((id) => {
        stored.push(activity(id))
        return Promise.resolve(true)
    })
})
afterEach(() => release())

const ids = () => useJobSearchActivityStore().activities.map((a) => a.id)

describe('logging an activity', () => {
    // covers HOME-51
    it('undoes by deleting it and redoes by restoring it', async () => {
        const store = useJobSearchActivityStore()
        api.createJobSearchActivity.mockImplementation(() => {
            stored.push(activity('b'))
            return Promise.resolve('b')
        })
        const {
            id: _id,
            objectCreated: _created,
            objectUpdated: _updated,
            objectDeleted: _deleted,
            ...input
        } = activity('b')
        await store.createActivity(input)
        expect(ids()).toEqual(['a', 'b'])
        await undo()
        expect(ids()).toEqual(['a'])
        await redo()
        expect(ids()).toEqual(['a', 'b'])
    })

    // covers HOME-53: a retry after a failed re-read would log it twice.
    it('resolves, undoably, when the write lands but the re-read fails', async () => {
        const store = useJobSearchActivityStore()
        await store.loadActivities()
        api.createJobSearchActivity.mockImplementation(() => {
            stored.push(activity('b'))
            return Promise.resolve('b')
        })
        api.getAllJobSearchActivities.mockRejectedValueOnce(new Error('read failed'))
        const {
            id: _id,
            objectCreated: _c,
            objectUpdated: _u,
            objectDeleted: _d,
            ...input
        } = activity('b')
        await expect(store.createActivity(input)).resolves.toBe('b')
        await undo()
        expect(ids()).toEqual(['a'])
    })
})

describe('deleting an activity', () => {
    // covers HOME-51
    it('undoes by restoring it', async () => {
        const store = useJobSearchActivityStore()
        await store.loadActivities()
        await store.deleteActivity('a')
        expect(ids()).toEqual([])
        await undo()
        expect(ids()).toEqual(['a'])
        await redo()
        expect(ids()).toEqual([])
    })
})

describe('changes pushed from main', () => {
    // covers HOME-51: a search's delete or restore takes its activities with it.
    it('re-reads on a change to an activity or a job search, and not otherwise', async () => {
        const store = useJobSearchActivityStore()
        await store.applyChanges({ company: ['c'] })
        expect(api.getAllJobSearchActivities).not.toHaveBeenCalled()
        await store.applyChanges({ jobSearch: ['s'] })
        await store.applyChanges({ jobSearchActivity: ['a'] })
        expect(api.getAllJobSearchActivities).toHaveBeenCalledTimes(2)
    })

    it("lists a search's activities newest first", async () => {
        stored = [
            activity('old', { eventDate: new Date(2026, 10, 2) }),
            activity('new', { eventDate: new Date(2026, 10, 9) }),
            activity('elsewhere', { jobSearchId: 'other' }),
        ]
        const store = useJobSearchActivityStore()
        await store.loadActivities()
        expect(store.forSearch('search').map((a) => a.id)).toEqual(['new', 'old'])
    })
})
