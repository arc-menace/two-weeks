// The onboarding wizard's validation rules, defaults and conversions; the
// number bounds are in test/shared/userSettings.test.ts. The steps render the
// messages and the page gates Next on the same functions, so a wrong rule here
// lets a bad answer through to the user record. Time is faked; dates are built
// with local constructors so the cases hold in any timezone.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    DEFAULT_GHOSTED_AFTER_DAYS,
    DEFAULT_GOAL_COUNT,
    DEFAULT_GOAL_PERIOD,
    GOAL_PERIOD_OPTIONS,
    emptyDraft,
    onboardingDraftOf,
    onboardingFromDraft,
    parseDateInput,
    startDateError,
    startOfToday,
    todayInput,
    toDateInput,
} from '../../../src/drafts/onboardingDraft'
import { isValidGhostDays, isValidGoalCount } from '../../../src/shared/userSettings'
import { GOAL_PERIODS } from '../../../src/models'

beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 8, 5, 15, 30))
})

afterEach(() => {
    vi.useRealTimers()
})

describe('parseDateInput', () => {
    it('parses to local midnight of that day', () => {
        const date = parseDateInput('2026-09-05')
        expect(date).toEqual(new Date(2026, 8, 5))
        expect(date?.getHours()).toBe(0)
    })

    it('ignores surrounding whitespace', () => {
        expect(parseDateInput(' 2026-09-05 ')).toEqual(new Date(2026, 8, 5))
    })

    it.each(['', 'nope', '2026-9-5', '2026-09', '26-09-05', '2026/09/05', '2026-09-05T00:00'])(
        'is null for %j',
        (value) => {
            expect(parseDateInput(value)).toBeNull()
        },
    )

    it('rolls a well-formed but impossible date over rather than rejecting it', () => {
        expect(parseDateInput('2026-13-40')).toEqual(new Date(2027, 1, 9))
    })
})

describe('toDateInput', () => {
    it.each([
        [new Date(2026, 0, 5), '2026-01-05'],
        [new Date(2026, 11, 31, 23, 59), '2026-12-31'],
        [new Date(2024, 1, 29, 12), '2024-02-29'],
    ])('formats %s as %s', (date, expected) => {
        expect(toDateInput(date)).toBe(expected)
    })

    it('round-trips through parseDateInput', () => {
        const value = '2026-03-08'
        expect(toDateInput(parseDateInput(value)!)).toBe(value)
    })
})

describe('startOfToday and todayInput', () => {
    it('is local midnight of the current day', () => {
        expect(startOfToday()).toEqual(new Date(2026, 8, 5))
    })

    it('tracks the clock', () => {
        vi.setSystemTime(new Date(2026, 11, 31, 23, 59))
        expect(todayInput()).toBe('2026-12-31')
        vi.setSystemTime(new Date(2027, 0, 1, 0, 1))
        expect(todayInput()).toBe('2027-01-01')
    })

    it('returns a fresh Date each call', () => {
        const first = startOfToday()
        first.setFullYear(1999)
        expect(startOfToday().getFullYear()).toBe(2026)
    })
})

describe('startDateError', () => {
    it('accepts today', () => {
        expect(startDateError('2026-09-05')).toBeUndefined()
    })

    it('accepts an earlier day', () => {
        expect(startDateError('2026-01-01')).toBeUndefined()
    })

    it('rejects tomorrow, even late in the evening today', () => {
        vi.setSystemTime(new Date(2026, 8, 5, 23, 59))
        expect(startDateError('2026-09-06')).toBe("That's in the future — pick today or earlier")
    })

    it('still accepts today just after midnight', () => {
        vi.setSystemTime(new Date(2026, 8, 5, 0, 0, 1))
        expect(startDateError('2026-09-05')).toBeUndefined()
    })

    it.each(['', 'soon', '2026-9-5'])('asks for a date when given %j', (value) => {
        expect(startDateError(value)).toBe('Pick the day you started looking')
    })
})

describe('emptyDraft', () => {
    it('starts with nothing accepted, usage data on, AI off and no provider picked', () => {
        expect(emptyDraft()).toMatchObject({
            acceptedTos: false,
            telemetryEnabled: true,
            aiEnabled: false,
            aiProvider: null,
        })
    })

    it('starts the search today, with the default ghosting and goal', () => {
        expect(emptyDraft()).toMatchObject({
            startDate: '2026-09-05',
            autoGhost: true,
            ghostedAfterDays: DEFAULT_GHOSTED_AFTER_DAYS,
            hasGoal: true,
            goalCount: DEFAULT_GOAL_COUNT,
            goalPeriod: DEFAULT_GOAL_PERIOD,
        })
    })

    it('has defaults that pass their own validation', () => {
        const draft = emptyDraft()
        expect(isValidGhostDays(draft.ghostedAfterDays)).toBe(true)
        expect(isValidGoalCount(draft.goalCount)).toBe(true)
        expect(startDateError(draft.startDate)).toBeUndefined()
    })

    it('returns an independent draft each call', () => {
        const draft = emptyDraft()
        draft.goalCount = 3
        expect(emptyDraft().goalCount).toBe(DEFAULT_GOAL_COUNT)
    })
})

describe('onboardingDraftOf', () => {
    const user = {
        acceptedTosTimeStamp: new Date(2026, 0, 2),
        ghostedAfterDays: 21,
        applicationGoalCount: 5,
        applicationGoalPeriod: 'week' as const,
    }
    const device = { telemetryEnabled: true, aiFeaturesEnabled: true, aiProvider: 'claude' }

    it('shows the saved answers back', () => {
        expect(onboardingDraftOf(user, device, new Date(2026, 6, 1))).toEqual({
            acceptedTos: true,
            telemetryEnabled: true,
            startDate: '2026-07-01',
            autoGhost: true,
            ghostedAfterDays: 21,
            hasGoal: true,
            goalCount: 5,
            goalPeriod: 'week',
            aiEnabled: true,
            aiProvider: 'claude',
        })
    })

    it('reads a null ghosting or goal as its switch off, with the field at the default', () => {
        const off = { ...user, ghostedAfterDays: null, applicationGoalCount: null }
        expect(onboardingDraftOf(off, device, null)).toMatchObject({
            autoGhost: false,
            ghostedAfterDays: DEFAULT_GHOSTED_AFTER_DAYS,
            hasGoal: false,
            goalCount: DEFAULT_GOAL_COUNT,
            goalPeriod: 'week',
        })
    })

    it('leaves terms unaccepted and offers usage data on before the terms were accepted', () => {
        const fresh = { ...user, acceptedTosTimeStamp: null }
        expect(
            onboardingDraftOf(fresh, { ...device, telemetryEnabled: false }, null),
        ).toMatchObject({
            acceptedTos: false,
            telemetryEnabled: true,
        })
    })

    it('keeps usage data off on a re-run when the user turned it off', () => {
        expect(onboardingDraftOf(user, { ...device, telemetryEnabled: false }, null)).toMatchObject(
            {
                telemetryEnabled: false,
            },
        )
    })

    it('falls back to the empty draft without device settings or a search', () => {
        expect(onboardingDraftOf(user, null, null)).toMatchObject({
            telemetryEnabled: true,
            aiEnabled: false,
            aiProvider: null,
            startDate: '2026-09-05',
        })
    })

    it('saves back what it read', () => {
        for (const saved of [
            user,
            { ...user, ghostedAfterDays: null, applicationGoalCount: null },
        ]) {
            const { acceptedTosTimeStamp: _, ...fields } = saved
            expect(onboardingFromDraft(onboardingDraftOf(saved, null, null))).toEqual(fields)
        }
    })
})

describe('onboardingFromDraft', () => {
    it("turns the number inputs' strings into numbers", () => {
        const draft = {
            ...emptyDraft(),
            ghostedAfterDays: '45',
            goalCount: '7',
            goalPeriod: 'week' as const,
        }
        expect(onboardingFromDraft(draft)).toEqual({
            ghostedAfterDays: 45,
            applicationGoalCount: 7,
            applicationGoalPeriod: 'week',
        })
    })

    it('saves no ghosting when auto-ghost is off, whatever the field holds', () => {
        const draft = { ...emptyDraft(), autoGhost: false, ghostedAfterDays: '' }
        expect(onboardingFromDraft(draft).ghostedAfterDays).toBeNull()
    })

    it('saves no goal count when the goal is off, but keeps the period', () => {
        const draft = {
            ...emptyDraft(),
            hasGoal: false,
            goalCount: '',
            goalPeriod: 'month' as const,
        }
        expect(onboardingFromDraft(draft)).toMatchObject({
            applicationGoalCount: null,
            applicationGoalPeriod: 'month',
        })
    })

    it('carries the defaults through as the same numbers', () => {
        expect(onboardingFromDraft(emptyDraft())).toEqual({
            ghostedAfterDays: DEFAULT_GHOSTED_AFTER_DAYS,
            applicationGoalCount: DEFAULT_GOAL_COUNT,
            applicationGoalPeriod: DEFAULT_GOAL_PERIOD,
        })
    })
})

describe('GOAL_PERIOD_OPTIONS', () => {
    it('offers every goal period, labelled by its own name', () => {
        expect(GOAL_PERIOD_OPTIONS).toEqual(GOAL_PERIODS.map((p) => ({ value: p, label: p })))
        expect(GOAL_PERIODS).toContain(DEFAULT_GOAL_PERIOD)
    })
})
