// Home's "Waiting on you" groups. Dates are built with local constructors so
// every case holds in any timezone.
import { describe, expect, it } from 'vitest'
import type { ApplicationTracker, ApplicationTrackerStatus, JobListing } from '../../src/models'
import type { StatusKind } from '../../src/shared/applicationStatus'
import { firstKeys } from '../../src/shared/orderKey'
import { attentionCount, followUpDays, needsAttention } from '../../src/shared/needsAttention'

const at = (year: number, month: number, day: number, hour = 0) =>
    new Date(year, month - 1, day, hour)

// Wednesday 14 Oct 2026, mid-afternoon.
const NOW = at(2026, 10, 14, 15)
const daysAgo = (n: number) => at(2026, 10, 14 - n)

let seq = 0

function step(
    kind: StatusKind | null,
    eventDate: Date | null,
    extra: Partial<ApplicationTrackerStatus> = {},
): ApplicationTrackerStatus {
    return {
        id: `s${++seq}`,
        objectCreated: at(2026, 1, 1),
        position: 'a0',
        status: kind ?? 'Coffee chat',
        title: null,
        eventDate,
        eventHasTime: false,
        eventDateSetAt: null,
        durationMinutes: null,
        location: null,
        contactMethod: null,
        completed: null,
        icon: null,
        color: null,
        kind,
        compensation: null,
        compensationFromCompany: true,
        ...extra,
    }
}

function tracker(...statuses: ApplicationTrackerStatus[]): ApplicationTracker {
    // Argument order is timeline order.
    const keys = firstKeys(statuses.length)
    statuses.forEach((s, i) => (s.position = keys[i]!))
    return {
        id: `t${++seq}`,
        objectCreated: at(2026, 1, 1),
        objectUpdated: null,
        objectDeleted: null,
        jobSearchId: 'search',
        jobListing: { company: null } as JobListing,
        statuses,
        stepsUpdated: null,
        prosCons: [],
        questions: [],
        documents: [],
        contacts: [],
        favorite: false,
        notes: null,
        folderId: null,
        origin: null,
        celebratedAt: null,
    }
}

const sentDaysAgo = (n: number, ...more: ApplicationTrackerStatus[]) =>
    tracker(step('saved', daysAgo(n + 1)), step('applied', daysAgo(n)), ...more)

const interviewedDaysAgo = (n: number, ...more: ApplicationTrackerStatus[]) =>
    sentDaysAgo(n + 5, step('interview', daysAgo(n)), ...more)

const attention = (
    trackers: ApplicationTracker[],
    autoComplete = true,
    ghost: number | null = 30,
) => needsAttention(trackers, ghost, autoComplete, NOW)

describe('followUpDays', () => {
    it.each([
        [null, 7],
        [30, 7],
        [10, 5],
        [2, 1],
        [1, null],
    ])('with ghosting after %s days, nudges after %s', (ghost, days) => {
        expect(followUpDays(ghost)).toBe(days)
    })
})

describe('needsAttention', () => {
    describe('follow up', () => {
        it('lists an interview quiet for a week, with how long', () => {
            const t = interviewedDaysAgo(8)
            expect(attention([t]).quiet).toEqual([{ tracker: t, days: 8, chased: t.statuses[2] }])
        })

        it('leaves out an application with no reply yet, since there is no one to chase', () => {
            expect(attention([sentDaysAgo(20)]).quiet).toEqual([])
        })

        it('leaves out one quiet for less than the wait', () => {
            expect(attention([interviewedDaysAgo(6)]).quiet).toEqual([])
        })

        it('leaves out one with something dated today or later', () => {
            const scheduled = interviewedDaysAgo(8, step('interview', at(2026, 10, 20)))
            const today = interviewedDaysAgo(8, step('interview', at(2026, 10, 14)))
            expect(attention([scheduled, today]).quiet).toEqual([])
        })

        it.each(['offer', 'rejected', 'ghosted'] as const)(
            'leaves out one whose current step is %s',
            (kind) => {
                const t = interviewedDaysAgo(15, step(kind, daysAgo(10)))
                expect(attention([t]).quiet).toEqual([])
            },
        )

        it('leaves out one followed up within the wait, since that is activity', () => {
            const t = interviewedDaysAgo(10, step('followUp', daysAgo(3), { completed: true }))
            expect(attention([t]).quiet).toEqual([])
        })

        it('lists it again once a follow-up has gone a wait unanswered', () => {
            const t = interviewedDaysAgo(20, step('followUp', daysAgo(8), { completed: true }))
            expect(attention([t]).quiet).toEqual([{ tracker: t, days: 8, chased: t.statuses[2] }])
        })

        it('leaves out one that was only saved', () => {
            expect(attention([tracker(step('saved', daysAgo(20)))]).quiet).toEqual([])
        })

        it('lists none when ghosting comes after a single day', () => {
            expect(attention([interviewedDaysAgo(8)], true, 1).quiet).toEqual([])
        })

        it('sorts the longest quiet first', () => {
            const shorter = interviewedDaysAgo(9)
            const longer = interviewedDaysAgo(15)
            expect(attention([shorter, longer]).quiet.map((q) => q.tracker)).toEqual([
                longer,
                shorter,
            ])
        })
    })

    describe('offers', () => {
        it('lists a current offer with its date', () => {
            const offer = step('offer', daysAgo(3))
            const t = sentDaysAgo(10, offer)
            expect(attention([t]).offers).toEqual([
                { tracker: t, status: offer, since: daysAgo(3) },
            ])
        })

        it('uses when an undated offer was logged', () => {
            const logged = daysAgo(2)
            const offer = step('offer', null, { completed: true, objectCreated: logged })
            expect(attention([sentDaysAgo(10, offer)]).offers[0]?.since).toEqual(logged)
        })

        it('leaves out an offer that was accepted', () => {
            const t = sentDaysAgo(10, step('offer', daysAgo(5)), step('accepted', daysAgo(3)))
            expect(attention([t]).offers).toEqual([])
        })

        it('sorts the oldest offer first', () => {
            const newer = sentDaysAgo(10, step('offer', daysAgo(1)))
            const older = sentDaysAgo(10, step('offer', daysAgo(4)))
            expect(attention([newer, older]).offers.map((o) => o.tracker)).toEqual([older, newer])
        })
    })

    describe('past steps', () => {
        const done = { completed: true }

        it('lists an unmarked past step with auto-complete off, oldest first', () => {
            const later = step('interview', daysAgo(2))
            const earlier = step('interview', daysAgo(5))
            const t = tracker(step('applied', daysAgo(9), done), earlier, later)
            expect(attention([t], false).pastSteps.map((p) => p.status)).toEqual([earlier, later])
        })

        it('skips steps marked either way', () => {
            const t = tracker(
                step('applied', daysAgo(9), done),
                step('interview', daysAgo(5), { completed: false }),
            )
            expect(attention([t], false).pastSteps).toEqual([])
        })

        it('lists a timed step from earlier today', () => {
            const morning = step('interview', at(2026, 10, 14, 9), { eventHasTime: true })
            const t = tracker(step('applied', daysAgo(9), done), morning)
            expect(attention([t], false).pastSteps.map((p) => p.status)).toEqual([morning])
        })

        it('skips untimed steps dated today and undated ones', () => {
            const t = tracker(
                step('applied', daysAgo(9), done),
                step('interview', at(2026, 10, 14)),
                step(null, null),
            )
            expect(attention([t], false).pastSteps).toEqual([])
        })

        it('skips a closed application', () => {
            const t = tracker(step('interview', daysAgo(5)), step('rejected', daysAgo(2), done))
            expect(attention([t], false).pastSteps).toEqual([])
        })

        it('is empty with auto-complete on', () => {
            const t = tracker(step('applied', daysAgo(9)), step('interview', daysAgo(5)))
            expect(attention([t], true).pastSteps).toEqual([])
        })
    })
})

describe('attentionCount', () => {
    it('adds up the three groups', () => {
        const t = sentDaysAgo(8)
        const status = step('offer', daysAgo(1))
        const groups = {
            quiet: [{ tracker: t, days: 8, chased: status }],
            offers: [{ tracker: t, status, since: daysAgo(1) }],
            pastSteps: [
                { tracker: t, status },
                { tracker: t, status },
            ],
        }
        expect(attentionCount(groups)).toBe(4)
    })

    it('is zero with nothing waiting', () => {
        expect(attentionCount(attention([]))).toBe(0)
    })
})
