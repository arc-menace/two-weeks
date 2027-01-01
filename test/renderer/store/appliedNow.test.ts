// A step added "now" is dated later than the shared clock's last tick, and still counts at once on
// Home and in the sidebar's goal, whichever way it reached the store (sc-831).
import { effectScope, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useGoalProgress } from '../../../src/composables/goal'
import type { ApplicationTracker, ApplicationTrackerStatus } from '../../../src/models'
import { useAppStore } from '../../../src/store/app'
import { useApplicationStore } from '../../../src/store/applications'
import { fakeApi, type FakeApi } from '../helpers/api'
import { HOME_NOW, application, oct, seedSearch, useHomeClock } from '../helpers/home'
import { buildApplicationTrackerStatus, keyAt } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()
useHomeClock()

/** Within the minute the clock takes to tick by itself. */
const ADDED = new Date(HOME_NOW.getTime() + 20_000)

let api: FakeApi
let scope: EffectScope
let goal: ReturnType<typeof useGoalProgress>
let saved: ApplicationTracker

beforeEach(() => {
    api = fakeApi()
    useAppStore().initialized = true
    saved = application([{ status: 'Saved', kind: 'saved', eventDate: oct(13) }])
    seedSearch({ goal: 10 }, [saved])
    scope = effectScope()
    goal = scope.run(useGoalProgress)!
    expect(goal.count.value).toBe(0)
    vi.setSystemTime(ADDED)
})

afterEach(() => scope.stop())

const appliedStep = (fields: Partial<ApplicationTrackerStatus>) =>
    buildApplicationTrackerStatus({
        kind: 'applied',
        objectCreated: ADDED,
        position: keyAt(1),
        ...fields,
    })

const sentNow = () => application([{ eventDate: ADDED, objectCreated: ADDED }])

// covers HOME-54
describe('an Applied step dated now counts at once', () => {
    it('from the Add dialog', async () => {
        const added = sentNow()
        api.createApplication.mockResolvedValue(added.id)
        api.getApplicationTracker.mockResolvedValue(added)
        await useApplicationStore().createApplication({ jobTitle: 'Engineer' } as never)
        expect(goal.count.value).toBe(1)
    })

    it.each([
        ['with a date', ADDED],
        ['undated, which counts from when it was added', null],
    ])('from the timeline, %s', async (_, eventDate) => {
        const step = appliedStep({ eventDate })
        api.createApplicationTrackerStatus.mockResolvedValue(step.id)
        api.getApplicationTracker.mockResolvedValue({
            ...saved,
            statuses: [...saved.statuses, step],
        })
        await useApplicationStore().createApplicationTrackerStatus({
            applicationTrackerId: saved.id,
        } as never)
        expect(goal.count.value).toBe(1)
    })

    it('from a redo of adding the step', async () => {
        const step = appliedStep({ eventDate: ADDED })
        api.restoreApplicationTrackerStatus.mockResolvedValue(true)
        api.getApplicationTracker.mockResolvedValue({
            ...saved,
            statuses: [...saved.statuses, step],
        })
        await useApplicationStore().restoreApplicationTrackerStatus(saved.id, step.id)
        expect(goal.count.value).toBe(1)
    })

    it('from a pushed application', async () => {
        const added = sentNow()
        api.getApplicationTracker.mockResolvedValue(added)
        await useAppStore().applyChanges({ applicationTracker: [added.id] })
        expect(goal.count.value).toBe(1)
    })

    it('from a pushed step', async () => {
        const step = appliedStep({ eventDate: ADDED })
        api.getApplicationTrackerParts.mockResolvedValue({
            rows: { statuses: [step] },
            lists: { [saved.id]: { statuses: [...saved.statuses.map((s) => s.id), step.id] } },
            stepsUpdated: {},
        })
        await useAppStore().applyChanges({ applicationTrackerStatus: [step.id] })
        expect(goal.count.value).toBe(1)
    })

    it('from a full read', async () => {
        api.getAllApplicationTrackers.mockResolvedValue([saved, sentNow()])
        await useApplicationStore().loadApplications()
        expect(goal.count.value).toBe(1)
    })
})

it('leaves a step later today uncounted until its time', async () => {
    const step = appliedStep({ eventDate: oct(14, 18), eventHasTime: true })
    api.getApplicationTracker.mockResolvedValue({ ...saved, statuses: [...saved.statuses, step] })
    await useApplicationStore().refreshApplicationTracker(saved.id)
    expect(goal.count.value).toBe(0)
})
