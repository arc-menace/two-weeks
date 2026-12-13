// A fixed "now" and a seeded job search for the Home and sidebar suites, which read the
// shared clock and the stores rather than props.
//
//     useHomeClock()                       // Wednesday 14 Oct 2026, 3pm
//     seedSearch({ goal: 10 }, [sentOn(13)])
import { afterEach, beforeEach, vi } from 'vitest'
import type {
    ApplicationTracker,
    ApplicationTrackerStatus,
    GoalPeriod,
    User,
} from '../../../src/models'
import { useUserStore } from '../../../src/store/user'
import { seedApplicationTrackers } from './applications'
import {
    buildApplicationTracker,
    buildApplicationTrackerStatus,
    buildCompany,
    buildJobListing,
    buildJobSearch,
    buildUser,
    keyAt,
} from './models'

/** A link that shows where it goes, for components that render a RouterLink. */
export const RouterLink = { props: ['to'], template: '<a :href="to"><slot /></a>' }

/** A day of October 2026. The 14th is a Wednesday. */
export const oct = (day: number, hour = 0) => new Date(2026, 9, day, hour)
export const HOME_NOW = oct(14, 15)

/** Only the clock is faked: flushPromises waits on a real timer. */
export function useHomeClock() {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
        vi.setSystemTime(HOME_NOW)
    })
    afterEach(() => {
        vi.useRealTimers()
    })
}

const search = buildJobSearch({ startDate: oct(1) })
const company = buildCompany({ name: 'Initech' })

/** An application in the seeded search, with these steps in timeline order. */
export function application(
    statuses: Partial<ApplicationTrackerStatus>[],
    jobTitle = 'Software Engineer',
): ApplicationTracker {
    return buildApplicationTracker({
        jobSearchId: search.id,
        jobListing: buildJobListing({ jobTitle, company }),
        statuses: statuses.map((s, position) =>
            buildApplicationTrackerStatus({
                objectCreated: oct(1),
                position: keyAt(position),
                ...s,
            }),
        ),
    })
}

export const sentOn = (day: number, ...later: Partial<ApplicationTrackerStatus>[]) =>
    application([{ eventDate: oct(day) }, ...later])

export const interviewOn = (day: number, hour?: number) => ({
    status: 'Interview',
    kind: 'interview' as const,
    eventDate: oct(day, hour),
    eventHasTime: hour !== undefined,
})

/** Interviewed long enough ago, with nothing since, to be due a follow-up. */
export const quietApplication = () =>
    application([
        { status: 'Saved', kind: 'saved', eventDate: oct(1) },
        { eventDate: oct(2) },
        interviewOn(6),
    ])

export function seedSearch(
    user: { goal?: number | null; period?: GoalPeriod } & Partial<User>,
    trackers: ApplicationTracker[],
) {
    const { goal = null, period = 'week', ...rest } = user
    useUserStore().user = buildUser({
        applicationGoalCount: goal,
        applicationGoalPeriod: period,
        ...rest,
    })
    seedApplicationTrackers(trackers)
}
