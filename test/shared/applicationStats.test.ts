// The home page's numbers: week/month starts, applied dates, totals, activity
// buckets and upcoming events. Dates are built with local constructors so every
// case holds in any timezone; the DST block exercises a real transition when
// the machine's zone has one.
import { describe, expect, it } from 'vitest'
import type {
    ApplicationTracker,
    ApplicationTrackerStatus,
    Company,
    Compensation,
    JobListing,
} from '../../src/models'
import { payCurrencyLabel } from '../../src/shared/compensation'
import {
    activityBuckets,
    addDays,
    appliedDate,
    appliedDates,
    applicationTotals,
    countSince,
    goalDaysLeft,
    eventsToExport,
    goalPeriodStart,
    isAfterToday,
    median,
    payHistogram,
    paySpread,
    responseStats,
    skillCounts,
    startOfDay,
    startOfWeek,
    startingStepDate,
    upcomingEvents,
    weekBoard,
    type EventExportChoice,
} from '../../src/shared/applicationStats'
import { DEFAULT_STATUS_OPTIONS, type StatusKind } from '../../src/shared/applicationStatus'

const at = (year: number, month: number, day: number, hour = 0, minute = 0) =>
    new Date(year, month - 1, day, hour, minute)

// Wednesday 14 Oct 2026, mid-afternoon.
const NOW = at(2026, 10, 14, 15)

let seq = 0

function status(
    text: string,
    eventDate: Date | null = null,
    extra: Partial<ApplicationTrackerStatus> = {},
): ApplicationTrackerStatus {
    return {
        id: `s${++seq}`,
        objectCreated: at(2026, 1, 1),
        position: 'a0',
        status: text,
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
        // The default option's kind when the text names one.
        kind: DEFAULT_STATUS_OPTIONS.find((o) => o.status === text)?.kind ?? null,
        compensation: null,
        compensationFromCompany: true,
        ...extra,
    }
}

function tracker(
    statuses: ApplicationTrackerStatus[],
    companyId: string | null = null,
): ApplicationTracker {
    const company = companyId ? ({ id: companyId } as Company) : null
    return {
        id: `t${++seq}`,
        objectCreated: at(2026, 1, 1),
        objectUpdated: null,
        objectDeleted: null,
        jobSearchId: 'search',
        jobListing: { company } as JobListing,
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

const applied = (date: Date | null = at(2026, 10, 1)) => status('Applied', date)
const total = (buckets: { count: number }[]) => buckets.reduce((sum, b) => sum + b.count, 0)

describe('startOfDay', () => {
    it('drops the time of day', () => {
        expect(startOfDay(at(2026, 10, 14, 15, 42))).toEqual(at(2026, 10, 14))
    })

    it('leaves midnight alone', () => {
        expect(startOfDay(at(2026, 10, 14))).toEqual(at(2026, 10, 14))
    })

    it('does not mutate its argument', () => {
        const input = at(2026, 10, 14, 15)
        startOfDay(input)
        expect(input).toEqual(at(2026, 10, 14, 15))
    })
})

describe('addDays', () => {
    it.each([
        ['forward within a month', at(2026, 10, 14), 3, at(2026, 10, 17)],
        ['backward within a month', at(2026, 10, 14), -3, at(2026, 10, 11)],
        ['across a month end', at(2026, 1, 31), 1, at(2026, 2, 1)],
        ['across a month start', at(2026, 3, 1), -1, at(2026, 2, 28)],
        ['across a year end', at(2026, 12, 31), 1, at(2027, 1, 1)],
        ['across a year start', at(2027, 1, 1), -1, at(2026, 12, 31)],
        ['over a leap day', at(2024, 2, 28), 2, at(2024, 3, 1)],
        ['by zero', at(2026, 10, 14), 0, at(2026, 10, 14)],
    ])('moves %s', (_label, from, days, expected) => {
        expect(addDays(from, days)).toEqual(expected)
    })

    it('returns midnight even when given a time of day', () => {
        expect(addDays(at(2026, 10, 14, 15, 30), 1)).toEqual(at(2026, 10, 15))
    })
})

describe('startOfWeek', () => {
    it.each([
        ['a Monday at midnight', at(2026, 10, 12), at(2026, 10, 12)],
        ['a Monday late in the day', at(2026, 10, 12, 23, 59), at(2026, 10, 12)],
        ['a Tuesday', at(2026, 10, 13), at(2026, 10, 12)],
        ['a Saturday', at(2026, 10, 17), at(2026, 10, 12)],
        ['a Sunday, which closes the week before', at(2026, 10, 11), at(2026, 10, 5)],
        ['a Sunday at 23:59', at(2026, 10, 11, 23, 59), at(2026, 10, 5)],
        ['the Monday after that Sunday', at(2026, 10, 12, 0, 1), at(2026, 10, 12)],
        ['a week that began last month', at(2026, 9, 2), at(2026, 8, 31)],
        ['a week that began last year', at(2027, 1, 1), at(2026, 12, 28)],
        ['a week that began before a leap day', at(2024, 3, 1), at(2024, 2, 26)],
    ])('puts %s in the right week', (_label, date, expected) => {
        expect(startOfWeek(date)).toEqual(expected)
    })
})

describe('goalPeriodStart', () => {
    it.each([
        ['day', at(2026, 10, 14)],
        ['week', at(2026, 10, 12)],
        ['month', at(2026, 10, 1)],
    ] as const)('starts a %s period at its first midnight', (period, expected) => {
        expect(goalPeriodStart(period, NOW)).toEqual(expected)
    })

    it('starts a month on the 1st even on the last day of it', () => {
        expect(goalPeriodStart('month', at(2026, 10, 31, 23, 59))).toEqual(at(2026, 10, 1))
    })

    it('starts a January week in the previous December', () => {
        expect(goalPeriodStart('week', at(2027, 1, 1))).toEqual(at(2026, 12, 28))
    })

    it('starts a January month in January', () => {
        expect(goalPeriodStart('month', at(2027, 1, 1))).toEqual(at(2027, 1, 1))
    })
})

describe('goalDaysLeft', () => {
    it('is always 1 for a daily goal', () => {
        expect(goalDaysLeft('day', NOW)).toBe(1)
    })

    it.each([
        [12, 7],
        [14, 5],
        [18, 1],
    ])('counts Oct %i through Sunday as %i days of the week', (day, left) => {
        expect(goalDaysLeft('week', at(2026, 10, day, 9))).toBe(left)
    })

    it.each([
        ['the 1st of a 31 day month', at(2026, 10, 1), 31],
        ['the last day of a month', at(2026, 10, 31, 23), 1],
        ['the 1st of a leap February', at(2028, 2, 1), 29],
        ['the last day of a plain February', at(2027, 2, 28), 1],
    ])('counts through the end of the month from %s', (_name, now, left) => {
        expect(goalDaysLeft('month', now)).toBe(left)
    })
})

describe('countSince', () => {
    const dates = [at(2026, 10, 1), at(2026, 10, 5), at(2026, 10, 5, 12), at(2026, 10, 9)]

    it('counts dates on or after the start', () => {
        expect(countSince(dates, at(2026, 10, 5))).toBe(3)
    })

    it('excludes a date one minute before the start', () => {
        expect(countSince([at(2026, 10, 4, 23, 59)], at(2026, 10, 5))).toBe(0)
    })

    it('counts nothing for no dates', () => {
        expect(countSince([], at(2026, 10, 5))).toBe(0)
    })
})

describe('appliedDate', () => {
    it('is the earliest Applied step', () => {
        const t = tracker([
            status('Applied', at(2026, 10, 5)),
            status('Applied', at(2026, 10, 3)),
            status('Applied', at(2026, 10, 9)),
        ])
        expect(appliedDate(t, NOW)).toEqual(at(2026, 10, 3))
    })

    it('falls back to the logged time for an undated step', () => {
        const t = tracker([status('Applied', null, { objectCreated: at(2026, 9, 20, 8) })])
        expect(appliedDate(t, NOW)).toEqual(at(2026, 9, 20, 8))
    })

    it('prefers the event date over the logged time', () => {
        const t = tracker([status('Applied', at(2026, 9, 1), { objectCreated: at(2026, 9, 20) })])
        expect(appliedDate(t, NOW)).toEqual(at(2026, 9, 1))
    })

    it('ignores an Applied step dated in the future', () => {
        const t = tracker([status('Applied', at(2026, 10, 20)), status('Applied', at(2026, 10, 2))])
        expect(appliedDate(t, NOW)).toEqual(at(2026, 10, 2))
    })

    it('is null when every Applied step is in the future', () => {
        expect(appliedDate(tracker([status('Applied', at(2026, 10, 20))]), NOW)).toBeNull()
    })

    it('counts a step dated exactly now', () => {
        expect(appliedDate(tracker([status('Applied', NOW)]), NOW)).toEqual(NOW)
    })

    it('ignores steps that are not Applied', () => {
        const t = tracker([status('Saved', at(2026, 10, 1)), status('Interview', at(2026, 10, 2))])
        expect(appliedDate(t, NOW)).toBeNull()
    })

    it('is null for a tracker with no steps', () => {
        expect(appliedDate(tracker([]), NOW)).toBeNull()
    })
})

describe('appliedDates', () => {
    it('keeps one date per applied tracker and drops the rest', () => {
        const trackers = [
            tracker([status('Applied', at(2026, 10, 1))]),
            tracker([status('Saved', at(2026, 10, 2))]),
            tracker([status('Applied', at(2026, 10, 3))]),
        ]
        expect(appliedDates(trackers, NOW)).toEqual([at(2026, 10, 1), at(2026, 10, 3)])
    })

    it('is empty for no trackers', () => {
        expect(appliedDates([], NOW)).toEqual([])
    })
})

describe('status classification', () => {
    const NONE = { applied: 0, interviews: 0, offers: 0 }
    const countsAs = (text: string, kind?: StatusKind | null) => {
        const step = status(text, at(2026, 10, 1), kind === undefined ? {} : { kind })
        const totals = applicationTotals([tracker([step])], NOW)
        return { applied: totals.applied, interviews: totals.interviews, offers: totals.offers }
    }

    it.each([
        ['saved', NONE],
        ['applied', { ...NONE, applied: 1 }],
        ['interview', { ...NONE, interviews: 1 }],
        ['offer', { ...NONE, offers: 1 }],
        ['accepted', { ...NONE, offers: 1 }],
        ['rejected', NONE],
        ['withdrawn', NONE],
        ['ghosted', NONE],
        [null, NONE],
    ] as const)('counts kind %s in its own bucket', (kind, expected) => {
        expect(countsAs('Step', kind)).toEqual(expected)
    })

    it.each([
        ['Not applied', null, NONE],
        ['Applied elsewhere', null, NONE],
        ['Sent', 'applied', { ...NONE, applied: 1 }],
        ['Interview declined', null, NONE],
        ['Coffee chat', 'interview', { ...NONE, interviews: 1 }],
        ['No offer', 'rejected', NONE],
    ] as const)('reads "%s" by its kind, not its name', (text, kind, expected) => {
        expect(countsAs(text, kind)).toEqual(expected)
    })

    it.each([
        ['Saved', NONE],
        ['Applied', { ...NONE, applied: 1 }],
        ['Recruiter Screening', { ...NONE, interviews: 1 }],
        ['Interview', { ...NONE, interviews: 1 }],
        ['Offer Received', { ...NONE, offers: 1 }],
        ['Offer Accepted', { ...NONE, offers: 1 }],
        ['Ghosted', NONE],
        ['Rejected', NONE],
    ])('keeps the default option "%s" in its own bucket', (name, expected) => {
        expect(DEFAULT_STATUS_OPTIONS.map((o) => o.status)).toContain(name)
        expect(countsAs(name)).toEqual(expected)
    })
})

describe('applicationTotals', () => {
    it('is all zeros for no trackers', () => {
        expect(applicationTotals([], NOW)).toEqual({
            applied: 0,
            interviews: 0,
            offers: 0,
            companies: 0,
        })
    })

    it('counts trackers, not events', () => {
        const t = tracker([
            applied(),
            status('Phone Screen', at(2026, 10, 3), { kind: 'interview' }),
            status('Interview', at(2026, 10, 4)),
            status('Onsite', at(2026, 10, 5), { kind: 'interview' }),
            status('Offer Received', at(2026, 10, 6)),
            status('Offer Accepted', at(2026, 10, 7)),
        ])
        expect(applicationTotals([t], NOW)).toEqual({
            applied: 1,
            interviews: 1,
            offers: 1,
            companies: 0,
        })
    })

    it('does not count a tracker that was only saved as applied', () => {
        const totals = applicationTotals([tracker([status('Saved', at(2026, 10, 1))], 'c1')], NOW)
        expect(totals).toMatchObject({ applied: 0, companies: 0 })
    })

    it('does not count an application dated in the future', () => {
        const totals = applicationTotals([tracker([applied(at(2026, 10, 20))], 'c1')], NOW)
        expect(totals).toMatchObject({ applied: 0, companies: 0 })
    })

    it('counts each company once however many applications went to it', () => {
        const trackers = [
            tracker([applied()], 'c1'),
            tracker([applied()], 'c1'),
            tracker([applied()], 'c2'),
        ]
        expect(applicationTotals(trackers, NOW)).toMatchObject({ applied: 3, companies: 2 })
    })

    it('ignores companies of trackers that never applied', () => {
        const trackers = [tracker([applied()], 'c1'), tracker([status('Saved')], 'c2')]
        expect(applicationTotals(trackers, NOW).companies).toBe(1)
    })

    it('counts an applied tracker with no company as an application only', () => {
        const noCompany = tracker([applied()], null)
        expect(applicationTotals([noCompany], NOW)).toMatchObject({
            applied: 1,
            companies: 0,
        })
    })

    it('counts interviews and offers on trackers without an Applied step', () => {
        const trackers = [
            tracker([status('Interview', at(2026, 10, 1))]),
            tracker([status('Offer Received', at(2026, 10, 1))]),
        ]
        expect(applicationTotals(trackers, NOW)).toEqual({
            applied: 0,
            interviews: 1,
            offers: 1,
            companies: 0,
        })
    })
})

describe('activityBuckets', () => {
    const countsOf = (buckets: { count: number }[]) => buckets.map((b) => b.count)

    describe('with a fixed number of days', () => {
        it('has one bucket per day ending today, oldest first', () => {
            const buckets = activityBuckets([], 7, NOW)
            expect(buckets.map((b) => b.start)).toEqual([
                at(2026, 10, 8),
                at(2026, 10, 9),
                at(2026, 10, 10),
                at(2026, 10, 11),
                at(2026, 10, 12),
                at(2026, 10, 13),
                at(2026, 10, 14),
            ])
            expect(buckets.every((b) => b.days === 1 && b.count === 0)).toBe(true)
        })

        it('is a single bucket for one day', () => {
            expect(activityBuckets([at(2026, 10, 14, 9)], 1, NOW)).toEqual([
                { start: at(2026, 10, 14), days: 1, count: 1 },
            ])
        })

        it('counts applications on the day they went out, keeping empty days at zero', () => {
            const dates = [at(2026, 10, 8, 9), at(2026, 10, 10), at(2026, 10, 10, 23, 59), NOW]
            expect(countsOf(activityBuckets(dates, 7, NOW))).toEqual([1, 0, 2, 0, 0, 0, 1])
        })

        it('includes the first and last moments of the window', () => {
            const dates = [at(2026, 10, 8), at(2026, 10, 14, 23, 59)]
            expect(countsOf(activityBuckets(dates, 7, NOW))).toEqual([1, 0, 0, 0, 0, 0, 1])
        })

        it('leaves out an application from before the window', () => {
            expect(total(activityBuckets([at(2026, 10, 7, 23, 59)], 7, NOW))).toBe(0)
        })

        it('ignores a date after today', () => {
            expect(total(activityBuckets([at(2026, 10, 15)], 7, NOW))).toBe(0)
        })

        it('spans month and year boundaries one calendar day at a time', () => {
            const buckets = activityBuckets([], 5, at(2027, 1, 2, 10))
            expect(buckets.map((b) => b.start)).toEqual([
                at(2026, 12, 29),
                at(2026, 12, 30),
                at(2026, 12, 31),
                at(2027, 1, 1),
                at(2027, 1, 2),
            ])
        })
    })

    describe('daily versus weekly at the 60 day threshold', () => {
        it('stays daily for exactly 60 days', () => {
            const buckets = activityBuckets([], 60, NOW)
            expect(buckets).toHaveLength(60)
            expect(buckets.every((b) => b.days === 1)).toBe(true)
            expect(buckets[0]!.start).toEqual(addDays(startOfDay(NOW), -59))
        })

        it('goes weekly at 61 days', () => {
            const buckets = activityBuckets([], 61, NOW)
            expect(buckets.every((b) => b.days === 7)).toBe(true)
            expect(buckets.length).toBeLessThan(61)
        })

        it('goes weekly for all-time when the span reaches 61 days', () => {
            const first = addDays(startOfDay(NOW), -60)
            const buckets = activityBuckets([first], null, NOW)
            expect(buckets.every((b) => b.days === 7)).toBe(true)
        })

        it('stays daily for all-time when the span is 60 days', () => {
            const first = addDays(startOfDay(NOW), -59)
            const buckets = activityBuckets([first], null, NOW)
            expect(buckets).toHaveLength(60)
            expect(buckets.every((b) => b.days === 1)).toBe(true)
        })
    })

    describe('weekly buckets', () => {
        it('start on the Monday on or before the first day and step seven days', () => {
            const buckets = activityBuckets([], 61, NOW)
            // 61 days ending Wed 14 Oct begins Sat 15 Aug, whose Monday is 10 Aug.
            expect(buckets[0]!.start).toEqual(at(2026, 8, 10))
            expect(buckets.at(-1)!.start).toEqual(at(2026, 10, 12))
            for (let i = 1; i < buckets.length; i++) {
                expect(buckets[i]!.start).toEqual(addDays(buckets[i - 1]!.start, 7))
                expect(buckets[i]!.start.getDay()).toBe(1)
            }
            expect(buckets).toHaveLength(10)
        })

        it('put a Sunday in the week that ends with it and the next Monday in a new one', () => {
            const dates = [
                at(2026, 10, 11, 23, 59),
                at(2026, 10, 12),
                at(2026, 10, 5),
                at(2026, 6, 1),
            ]
            const buckets = activityBuckets(dates, null, NOW)
            const countAt = (start: Date) =>
                buckets.find((b) => b.start.getTime() === start.getTime())!.count
            expect(countAt(at(2026, 10, 5))).toBe(2)
            expect(countAt(at(2026, 10, 12))).toBe(1)
        })

        it('keep the current partial week as the last bucket', () => {
            const buckets = activityBuckets([NOW], 90, NOW)
            expect(buckets.at(-1)).toEqual({ start: at(2026, 10, 12), days: 7, count: 1 })
        })

        it('run across a year boundary on Mondays', () => {
            const now = at(2027, 1, 6, 12)
            const dates = [at(2026, 10, 1), at(2026, 12, 31), at(2027, 1, 1), at(2027, 1, 4)]
            const buckets = activityBuckets(dates, null, now)
            const byStart = new Map(buckets.map((b) => [b.start.getTime(), b.count]))
            expect(byStart.get(at(2026, 9, 28).getTime())).toBe(1)
            expect(byStart.get(at(2026, 12, 28).getTime())).toBe(2)
            expect(byStart.get(at(2027, 1, 4).getTime())).toBe(1)
            expect(buckets.at(-1)!.start).toEqual(at(2027, 1, 4))
            expect(buckets.every((b) => b.start.getDay() === 1)).toBe(true)
        })

        it('drop an application from before the first week', () => {
            expect(total(activityBuckets([at(2026, 8, 9)], 61, NOW))).toBe(0)
        })

        it('count an application from earlier in the first week of a fixed window', () => {
            // The window starts Sat 15 Aug but its first bucket is the week of 10 Aug.
            const buckets = activityBuckets([at(2026, 8, 11)], 61, NOW)
            expect(buckets[0]!.count).toBe(1)
        })
    })

    describe('for all time', () => {
        it('is one empty bucket for today when there are no applications', () => {
            expect(activityBuckets([], null, NOW)).toEqual([
                { start: at(2026, 10, 14), days: 1, count: 0 },
            ])
        })

        it('starts at the earliest application', () => {
            const buckets = activityBuckets([at(2026, 10, 10, 18), at(2026, 10, 12)], null, NOW)
            expect(buckets[0]).toEqual({ start: at(2026, 10, 10), days: 1, count: 1 })
            expect(buckets).toHaveLength(5)
        })

        it('is a single bucket when the only application is later today', () => {
            expect(activityBuckets([at(2026, 10, 14, 20)], null, NOW)).toEqual([
                { start: at(2026, 10, 14), days: 1, count: 1 },
            ])
        })
    })
})

describe('upcomingEvents', () => {
    const upcoming = (trackers: ApplicationTracker[], autoComplete = false, limit = 10) =>
        upcomingEvents(trackers, autoComplete, NOW, limit).map((e) => e.status.status)

    it('lists dated future steps soonest first across trackers', () => {
        const trackers = [
            tracker([status('C', at(2026, 10, 20)), status('A', at(2026, 10, 15))]),
            tracker([status('B', at(2026, 10, 18))]),
        ]
        expect(upcoming(trackers)).toEqual(['A', 'B', 'C'])
    })

    it('pairs each step with its own tracker', () => {
        const t1 = tracker([status('A', at(2026, 10, 15))])
        const t2 = tracker([status('B', at(2026, 10, 16))])
        const events = upcomingEvents([t2, t1], false, NOW, 10)
        expect(events.map((e) => e.tracker)).toEqual([t1, t2])
    })

    it('leaves out undated steps', () => {
        expect(upcoming([tracker([status('Someday', null)])])).toEqual([])
    })

    it('keeps a step from earlier today', () => {
        expect(upcoming([tracker([status('Morning call', at(2026, 10, 14, 9))])])).toEqual([
            'Morning call',
        ])
    })

    it('leaves out a step from yesterday', () => {
        expect(upcoming([tracker([status('Old', at(2026, 10, 13, 23, 59))])])).toEqual([])
    })

    it('drops a timed step already past today when auto-complete is on', () => {
        const trackers = [
            tracker([status('Morning call', at(2026, 10, 14, 9), { eventHasTime: true })]),
        ]
        expect(upcoming(trackers, true)).toEqual([])
    })

    it('drops a timed step already past today even with auto-complete off', () => {
        const trackers = [
            tracker([status('Morning call', at(2026, 10, 14, 9), { eventHasTime: true })]),
        ]
        expect(upcoming(trackers, false)).toEqual([])
    })

    it('keeps a step dated today with no time until the day is over (sc-223)', () => {
        const trackers = [tracker([status('Interview', at(2026, 10, 14))])]
        expect(upcoming(trackers, true)).toEqual(['Interview'])
        const lateTonight = upcomingEvents(trackers, true, at(2026, 10, 14, 23, 59), 10)
        expect(lateTonight.map((e) => e.status.status)).toEqual(['Interview'])
    })

    it('drops a step dated today once the user marks it done', () => {
        const trackers = [tracker([status('Interview', at(2026, 10, 14), { completed: true })])]
        expect(upcoming(trackers, true)).toEqual([])
    })

    it('keeps a later step today when auto-complete is on', () => {
        const trackers = [tracker([status('Evening call', at(2026, 10, 14, 18))])]
        expect(upcoming(trackers, true)).toEqual(['Evening call'])
    })

    it('leaves out steps the user marked complete', () => {
        const trackers = [
            tracker([
                status('Done', at(2026, 10, 15), { completed: true }),
                status('Open', at(2026, 10, 16)),
            ]),
        ]
        expect(upcoming(trackers)).toEqual(['Open'])
    })

    it('keeps a past-today step the user marked incomplete even with auto-complete on', () => {
        const trackers = [tracker([status('Pending', at(2026, 10, 14, 9), { completed: false })])]
        expect(upcoming(trackers, true)).toEqual(['Pending'])
    })

    it('stops at the limit, keeping the soonest', () => {
        const trackers = [
            tracker([
                status('D', at(2026, 10, 19)),
                status('B', at(2026, 10, 16)),
                status('A', at(2026, 10, 15)),
                status('C', at(2026, 10, 17)),
            ]),
        ]
        expect(upcoming(trackers, false, 2)).toEqual(['A', 'B'])
    })

    it('starts from a later day when given one, that day included', () => {
        const trackers = [
            tracker([
                status('This week', at(2026, 10, 16)),
                status('On the day', at(2026, 10, 19)),
                status('After', at(2026, 10, 21)),
            ]),
        ]
        const events = upcomingEvents(trackers, false, NOW, 10, at(2026, 10, 19))
        expect(events.map((e) => e.status.status)).toEqual(['On the day', 'After'])
    })

    it('is empty with a limit of zero or no trackers', () => {
        expect(upcoming([tracker([status('A', at(2026, 10, 15))])], false, 0)).toEqual([])
        expect(upcoming([])).toEqual([])
    })
})

describe('weekBoard', () => {
    // NOW is Wednesday, so the week runs Monday 12 to Sunday 18 Oct.
    const names = (steps: { status: ApplicationTrackerStatus }[]) =>
        steps.map((s) => s.status.status)

    it('covers Monday to Sunday of the current week', () => {
        const days = weekBoard([], NOW)
        expect(days.map((d) => d.date)).toEqual(
            [12, 13, 14, 15, 16, 17, 18].map((day) => at(2026, 10, day)),
        )
    })

    it('ends on today when today is Sunday', () => {
        const days = weekBoard([], at(2026, 10, 18, 9))
        expect(days[0]!.date).toEqual(at(2026, 10, 12))
        expect(days[6]!.date).toEqual(at(2026, 10, 18))
    })

    it('puts a sent application on the day it went out', () => {
        const t = tracker([applied(at(2026, 10, 13))])
        const days = weekBoard([t], NOW)
        expect(days[1]!.sent).toEqual([t])
        expect(days.flatMap((d) => d.sent)).toHaveLength(1)
    })

    it('puts an application with an undated Applied step on the day it was logged', () => {
        const t = tracker([status('Applied', null, { objectCreated: at(2026, 10, 12, 9) })])
        expect(weekBoard([t], NOW)[0]!.sent).toEqual([t])
    })

    it('leaves out an application sent before the week', () => {
        const days = weekBoard([tracker([applied(at(2026, 10, 9))])], NOW)
        expect(days.flatMap((d) => d.sent)).toEqual([])
    })

    it("lists a day's dated steps in timeline order, each with its tracker", () => {
        const late = tracker([status('Interview', at(2026, 10, 15, 14), { eventHasTime: true })])
        const early = tracker([status('Coffee chat', at(2026, 10, 15, 9), { eventHasTime: true })])
        const { steps } = weekBoard([late, early], NOW)[3]!
        expect(names(steps)).toEqual(['Coffee chat', 'Interview'])
        expect(steps.map((s) => s.tracker)).toEqual([early, late])
    })

    it('keeps a step on a past day of the week, happened or not', () => {
        const t = tracker([
            status('Rejected', at(2026, 10, 12), { completed: true }),
            status('Interview', at(2026, 10, 13)),
        ])
        const days = weekBoard([t], NOW)
        expect(names(days[0]!.steps)).toEqual(['Rejected'])
        expect(names(days[1]!.steps)).toEqual(['Interview'])
    })

    it('leaves out Saved steps', () => {
        const days = weekBoard([tracker([status('Saved', at(2026, 10, 13))])], NOW)
        expect(days.flatMap((d) => d.steps)).toEqual([])
    })

    it('does not list the Applied step of a sent application as a step too', () => {
        const days = weekBoard([tracker([applied(at(2026, 10, 13))])], NOW)
        expect(days.flatMap((d) => d.steps)).toEqual([])
    })

    it('lists an Applied step still ahead as a step, not as sent', () => {
        const days = weekBoard([tracker([applied(at(2026, 10, 16))])], NOW)
        expect(names(days[4]!.steps)).toEqual(['Applied'])
        expect(days.flatMap((d) => d.sent)).toEqual([])
    })

    it('lists a re-application as a step, since only the first Applied step is "sent"', () => {
        const t = tracker([applied(at(2026, 10, 5)), applied(at(2026, 10, 13))])
        const days = weekBoard([t], NOW)
        expect(names(days[1]!.steps)).toEqual(['Applied'])
        expect(days.flatMap((d) => d.sent)).toEqual([])
    })

    it('leaves out undated steps and steps outside the week', () => {
        const t = tracker([
            status('Someday', null),
            status('Last Sunday', at(2026, 10, 11)),
            status('Next Monday', at(2026, 10, 19)),
        ])
        expect(weekBoard([t], NOW).flatMap((d) => d.steps)).toEqual([])
    })
})

describe('eventsToExport (sc-424)', () => {
    const exported = (trackers: ApplicationTracker[], choice: EventExportChoice) =>
        eventsToExport(trackers, choice, true, NOW).map((e) => e.status.status)

    const trackers = () => [
        tracker([
            status('Past', at(2026, 10, 1)),
            status('Done', at(2026, 10, 20), { completed: true }),
            status('Undated', null),
        ]),
        tracker([status('Soon', at(2026, 10, 16)), status('Later', at(2026, 11, 2))]),
    ]

    it('exports every dated step for all, past and done ones included, soonest first', () => {
        expect(exported(trackers(), { kind: 'all' })).toEqual(['Past', 'Soon', 'Done', 'Later'])
    })

    it("follows the Upcoming card's rule for upcoming, with no limit", () => {
        const many = tracker(
            Array.from({ length: 7 }, (_, i) => status(`S${i}`, at(2026, 10, 17 + i))),
        )
        expect(exported([...trackers(), many], { kind: 'upcoming' })).toEqual([
            'Soon',
            'S0',
            'S1',
            'S2',
            'S3',
            'S4',
            'S5',
            'S6',
            'Later',
        ])
    })

    it('keeps a range to whole local days, both ends included, past ones too', () => {
        const edges = tracker([
            status('Before', at(2026, 9, 30, 23, 59)),
            status('First', at(2026, 10, 1, 6)),
            status('Last', at(2026, 10, 16, 23, 59)),
            status('After', at(2026, 10, 17, 0, 0)),
        ])
        // Times on the range ends are ignored: a range is days.
        const choice = {
            kind: 'range',
            from: at(2026, 10, 1, 12),
            to: at(2026, 10, 16, 8),
        } as const
        expect(exported([...trackers(), edges], choice)).toEqual(['Past', 'First', 'Soon', 'Last'])
    })

    it('takes a one-day range', () => {
        const day = at(2026, 10, 16)
        expect(exported(trackers(), { kind: 'range', from: day, to: day })).toEqual(['Soon'])
    })
})

describe('across a daylight saving transition', () => {
    // First day in 2026-27 whose UTC offset differs from the next day's. A zone
    // without DST (such as UTC) has none; the same assertions then run on a
    // plain stretch of calendar, which is still a valid check of the invariant.
    function findTransition(): Date | null {
        for (let day = at(2026, 1, 1); day < at(2028, 1, 1); day = addDays(day, 1)) {
            if (day.getTimezoneOffset() !== addDays(day, 1).getTimezoneOffset()) return day
        }
        return null
    }

    const found = findTransition()
    const transition = found ?? at(2026, 10, 25)
    const now = addDays(transition, 10)
    const noon = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 12)

    it('sees a 23 or 25 hour day exactly when the zone has DST', () => {
        const lengths: number[] = []
        for (let day = at(2026, 1, 1); day < at(2028, 1, 1); day = addDays(day, 1)) {
            lengths.push((addDays(day, 1).getTime() - day.getTime()) / 3_600_000)
        }
        expect(lengths.some((h) => h !== 24)).toBe(found !== null)
    })

    it('keeps one bucket per calendar day, each at local midnight', () => {
        const buckets = activityBuckets([], 40, now)
        expect(buckets).toHaveLength(40)
        buckets.forEach((b, i) => {
            expect(b.start).toEqual(addDays(startOfDay(now), i - 39))
            expect([b.start.getHours(), b.start.getMinutes()]).toEqual([0, 0])
        })
    })

    it('puts early-morning and late-night applications on the right day', () => {
        const dates: Date[] = []
        for (let i = 0; i < 40; i++) {
            const day = addDays(startOfDay(now), -i)
            dates.push(at(day.getFullYear(), day.getMonth() + 1, day.getDate(), 0, 30))
            dates.push(at(day.getFullYear(), day.getMonth() + 1, day.getDate(), 23, 30))
        }
        const buckets = activityBuckets(dates, 40, now)
        expect(buckets.map((b) => b.count)).toEqual(Array(40).fill(2))
    })

    it('puts every day of a long weekly chart in its Monday week', () => {
        const dates = Array.from({ length: 100 }, (_, i) => noon(addDays(now, -i)))
        const buckets = activityBuckets(dates, null, now)
        expect(buckets.every((b) => b.days === 7 && b.start.getDay() === 1)).toBe(true)
        expect(total(buckets)).toBe(100)
        expect(buckets.slice(1, -1).every((b) => b.count === 7)).toBe(true)
    })

    it('keeps week starts on Monday midnight on both sides of the change', () => {
        for (let i = -3; i <= 3; i++) {
            const start = startOfWeek(addDays(transition, i))
            expect([start.getDay(), start.getHours()]).toEqual([1, 0])
        }
    })

    it('steps from one midnight to the next across the change', () => {
        const next = addDays(transition, 1)
        expect(next.getHours()).toBe(0)
        expect(next.getDate()).not.toBe(transition.getDate())
    })
})

const withListing = (t: ApplicationTracker, listing: Partial<JobListing>) => {
    t.jobListing = { ...t.jobListing, skills: [], compensation: null, ...listing }
    return t
}

const skilled = (names: string[], statuses = [status('Saved'), applied()]) =>
    withListing(tracker(statuses), { skills: names.map((name) => ({ name, years: null })) })

describe('skillCounts', () => {
    it('counts listings naming each skill, most first, then by name', () => {
        const { skills, applications } = skillCounts([
            skilled(['Vue', 'TypeScript']),
            skilled(['TypeScript', 'SQL']),
            skilled(['typescript']),
        ])
        expect(skills).toEqual([
            { name: 'TypeScript', count: 3 },
            { name: 'SQL', count: 1 },
            { name: 'Vue', count: 1 },
        ])
        expect(applications).toBe(3)
    })

    it('counts a skill once per listing and ignores blank names', () => {
        const { skills } = skillCounts([skilled(['Go', 'go ', '  '])])
        expect(skills).toEqual([{ name: 'Go', count: 1 }])
    })

    it('leaves out applications still at Saved', () => {
        const { skills, applications } = skillCounts([
            skilled(['Rust'], [status('Saved')]),
            skilled(['Go'], [status('Saved'), status('Rejected')]),
        ])
        expect(skills).toEqual([{ name: 'Go', count: 1 }])
        expect(applications).toBe(1)
    })

    it('does not count applications without skills', () => {
        expect(skillCounts([skilled([]), skilled(['Go'])]).applications).toBe(1)
    })
})

describe('responseStats', () => {
    const sent = at(2026, 10, 1)
    const logged = (text: string, date: Date) => status(text, date, { objectCreated: date })

    it('counts an interview, offer or rejection as a reply', () => {
        const stats = responseStats(
            [
                tracker([applied(sent), logged('Interview', at(2026, 10, 4))]),
                tracker([applied(sent), logged('Rejected', at(2026, 10, 8))]),
                tracker([applied(sent), logged('Offer Received', at(2026, 10, 10))]),
            ],
            NOW,
        )
        expect(stats).toEqual({ applied: 3, responded: 3, medianDays: 7 })
    })

    it('does not count ghosted, withdrawn or no-reply applications', () => {
        const withdrew = status('Withdrew', at(2026, 10, 3), { kind: 'withdrawn' })
        const stats = responseStats(
            [
                tracker([applied(sent), logged('Ghosted', at(2026, 10, 12))]),
                tracker([applied(sent), withdrew]),
                tracker([applied(sent)]),
                tracker([applied(sent), logged('Interview', at(2026, 10, 3))]),
            ],
            NOW,
        )
        expect(stats).toEqual({ applied: 4, responded: 1, medianDays: 2 })
    })

    it('skips applications that were never sent', () => {
        const stats = responseStats([tracker([status('Saved'), logged('Rejected', NOW)])], NOW)
        expect(stats).toEqual({ applied: 0, responded: 0, medianDays: null })
    })

    it('times a scheduled interview from when it was booked', () => {
        const booked = status('Interview', at(2026, 10, 20), { objectCreated: at(2026, 10, 6) })
        expect(responseStats([tracker([applied(sent), booked])], NOW).medianDays).toBe(5)
    })

    it('takes the first reply and never goes below zero days', () => {
        const stats = responseStats(
            [
                tracker([
                    applied(sent),
                    logged('Interview', at(2026, 10, 9)),
                    logged('Recruiter Screening', at(2026, 10, 3)),
                ]),
                tracker([applied(sent), logged('Rejected', at(2026, 9, 28))]),
            ],
            NOW,
        )
        expect(stats.medianDays).toBe(1)
    })
})

describe('median', () => {
    it.each([
        [[], null],
        [[4], 4],
        [[9, 1, 5], 5],
        [[1, 2, 3, 10], 2.5],
    ])('of %j is %s', (values, expected) => {
        expect(median(values)).toBe(expected)
    })
})

describe('paySpread', () => {
    const pkg = (amount: number, currency: string | null) =>
        ({
            currency,
            hoursPerWeek: null,
            items: [],
            annualOverrideMin: amount,
            annualOverrideMax: amount,
            estimatedAnnualMin: amount,
            estimatedAnnualMax: amount,
        }) as unknown as Compensation
    const paying = (amount: number | null, currency: string | null = 'USD') =>
        withListing(tracker([status('Saved')]), {
            compensation: amount === null ? null : pkg(amount, currency),
        })

    it('lists yearly pay lowest first and counts the ones without', () => {
        const spread = paySpread(
            [paying(150_000_00), paying(null), paying(90_000_00), paying(null)],
            null,
            true,
            NOW,
        )
        expect(spread).toEqual({
            currency: 'USD',
            values: [90_000_00, 150_000_00],
            missing: 2,
            otherCurrency: 0,
        })
    })

    it('keeps the most common currency and counts the rest, pay naming none among them', () => {
        const spread = paySpread(
            [paying(1, 'EUR'), paying(2, 'USD'), paying(3, 'EUR'), paying(4, null)],
            null,
            true,
            NOW,
        )
        expect(spread).toMatchObject({ currency: 'EUR', values: [1, 3], otherCurrency: 2 })
    })

    it("leaves pay naming no currency out of the user's", () => {
        const spread = paySpread([paying(1, 'USD'), paying(4, null)], 'USD', true, NOW)
        expect(spread).toMatchObject({ currency: 'USD', values: [1], otherCurrency: 1 })
    })

    it("uses the user's currency when set", () => {
        const trackers = [paying(1, 'EUR'), paying(2, 'USD'), paying(3, 'EUR')]
        const spread = paySpread(trackers, 'USD', true, NOW)
        expect(spread).toMatchObject({ currency: 'USD', values: [2], otherCurrency: 2 })
    })

    describe('payCurrencyLabel', () => {
        it('is null with a single stated currency, unnamed pay aside', () => {
            const trackers = [paying(1, 'USD'), paying(2, 'USD'), paying(3, null), paying(null)]
            expect(payCurrencyLabel(trackers, 'USD', true, NOW)).toBeNull()
        })

        it("is the user's currency with more than one in play", () => {
            const trackers = [paying(1, 'EUR'), paying(2, 'USD'), paying(3, 'EUR')]
            expect(payCurrencyLabel(trackers, 'USD', true, NOW)).toBe('USD')
        })

        it('is the most common one when the user has none', () => {
            const trackers = [paying(1, 'EUR'), paying(2, 'USD'), paying(3, 'EUR')]
            expect(payCurrencyLabel(trackers, null, true, NOW)).toBe('EUR')
        })
    })

    it('has no currency when no package names one', () => {
        const spread = paySpread([paying(5, null)], null, true, NOW)
        expect(spread).toMatchObject({ currency: null, values: [5], otherCurrency: 0 })
    })
})

describe('payHistogram', () => {
    it('is null with no figures', () => {
        expect(payHistogram([], 100, 4)).toBeNull()
    })

    it('splits the range into equal bins, the last including its end', () => {
        const histogram = payHistogram([0, 10, 49, 50, 100], null, 4)!
        expect(histogram.bins.map((b) => [b.start, b.end, b.count])).toEqual([
            [0, 25, 2],
            [25, 50, 1],
            [50, 75, 1],
            [75, 100, 1],
        ])
    })

    it('widens the range to take in the target', () => {
        const histogram = payHistogram([50, 55], 100, 5)!
        expect([histogram.min, histogram.max]).toEqual([50, 100])
        expect(histogram.bins.map((b) => b.count)).toEqual([2, 0, 0, 0, 0])
    })

    it('uses one bin when every figure is the same', () => {
        expect(payHistogram([7, 7], 7, 4)!.bins).toEqual([{ start: 7, end: 7, count: 2 }])
    })
})

describe('isAfterToday', () => {
    it.each([
        ['earlier today', new Date(2026, 9, 14, 0, 0)],
        ['the last moment of today', new Date(2026, 9, 14, 23, 59, 59, 999)],
        ['yesterday', new Date(2026, 9, 13)],
    ])('allows %s', (_label, date) => {
        expect(isAfterToday(date, NOW)).toBe(false)
    })

    it('refuses tomorrow from its first moment', () => {
        expect(isAfterToday(new Date(2026, 9, 15), NOW)).toBe(true)
    })
})

describe('startingStepDate', () => {
    it('is now for a day that is today', () => {
        expect(startingStepDate(new Date(2026, 9, 14), NOW)).toBe(NOW)
    })

    it('is the day as given for any other day', () => {
        const day = new Date(2026, 9, 10)
        expect(startingStepDate(day, NOW)).toBe(day)
    })
})
