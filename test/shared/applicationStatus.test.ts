// The timeline step rules: when a step reads as done, how steps order, and
// which colors and icon names may be stored. Colors go straight into a style
// attribute, so the validators are what keep arbitrary CSS out.
import { setLanguage, SUPPORTED_LOCALES } from '../../src/i18n'
import '../../src/i18n/translations'
import { describe, expect, it, vi } from 'vitest'
import {
    currentStatus,
    DEFAULT_STATUS_COLOR,
    DEFAULT_STATUS_OPTIONS,
    STATUS_COLORS,
    STATUS_KINDS,
    acceptsOffer,
    awaitsUser,
    canCarryPay,
    endedByCompany,
    inFlight,
    isApplicationOpen,
    isClosed,
    isResponse,
    statusPhase,
    wentOut,
    isStatusComplete,
    iconColorOn,
    isValidStatusColor,
    compareStatuses,
    dateSlot,
    guessStatusKind,
    isValidIconName,
    newStepSlot,
    slotKeepsDateOrder,
    statusSortKey,
    type StatusKind,
} from '../../src/shared/applicationStatus'
import { contrastRatio } from '../../src/shared/contrast'
import { firstKeys } from '../../src/shared/orderKey'

const NOW = new Date(2026, 9, 14, 12)
const PAST = new Date(2026, 9, 14, 11, 59)
const FUTURE = new Date(2026, 9, 14, 12, 1)

describe('isValidStatusColor', () => {
    it.each(['#00a389', '#ABCDEF', '#abcdef', '#012345', '#FfFfFf'])('accepts %s', (color) => {
        expect(isValidStatusColor(color)).toBe(true)
    })

    it.each([
        ['an empty string', ''],
        ['a short hex', '#fff'],
        ['a missing hash', '00a389'],
        ['too few digits', '#00a38'],
        ['too many digits', '#00a3899'],
        ['an alpha hex', '#00a389ff'],
        ['non-hex digits', '#gggggg'],
        ['a named color', 'red'],
        ['a css function', 'rgb(0,0,0)'],
        ['a url', 'url(javascript:alert(1))'],
        ['trailing css', '#00a389;background:red'],
        ['a trailing newline', '#00a389\n'],
        ['leading whitespace', ' #00a389'],
    ])('rejects %s', (_label, color) => {
        expect(isValidStatusColor(color)).toBe(false)
    })

    it('accepts every color in the palette', () => {
        expect(STATUS_COLORS.every(isValidStatusColor)).toBe(true)
    })

    it.each([
        ['a light amber', '#f59e0b', '#1c2422'],
        ['a light blue', '#3b82f6', '#1c2422'],
        ['a light violet', '#8b5cf6', '#ffffff'],
        ['slate', '#5c6663', '#ffffff'],
        ['danger red', '#c0453a', '#ffffff'],
        ['white', '#FFFFFF', '#1c2422'],
        ['black', '#000000', '#ffffff'],
    ])('puts the higher-contrast icon on %s', (_label, color, icon) => {
        expect(iconColorOn(color)).toBe(icon)
    })

    it.each(STATUS_COLORS)('holds a white icon at 4.5:1 on palette color %s', (color) => {
        expect(iconColorOn(color)).toBe('#ffffff')
        expect(contrastRatio('#ffffff', color)).toBeGreaterThanOrEqual(4.5)
    })

    it('gives no icon color for a value that is not #rrggbb', () => {
        expect(iconColorOn('var(--color-ink-soft)')).toBeNull()
    })

    it('defaults to the first palette color', () => {
        expect(DEFAULT_STATUS_COLOR).toBe(STATUS_COLORS[0])
    })
})

describe('isValidIconName', () => {
    it.each(['check', 'user-tie', 'a', 'a1', '0', 'x'.repeat(64)])('accepts %s', (icon) => {
        expect(isValidIconName(icon)).toBe(true)
    })

    it.each([
        ['an empty string', ''],
        ['upper case', 'Check'],
        ['an underscore', 'user_tie'],
        ['a dot', 'check.svg'],
        ['a path separator', 'a/b'],
        ['a parent directory', '../etc/passwd'],
        ['a backslash', 'a\\b'],
        ['whitespace', 'user tie'],
        ['a trailing newline', 'check\n'],
        ['more than 64 characters', 'x'.repeat(65)],
    ])('rejects %s', (_label, icon) => {
        expect(isValidIconName(icon)).toBe(false)
    })
})

describe('isStatusComplete', () => {
    // PAST, NOW and FUTURE carry a time; the untimed cases are dates alone.
    // Logged well before, so the untimed ones are booked ahead unless a case says otherwise.
    const BOOKED = new Date(2026, 8, 1)
    const timed = (completed: boolean | null, eventDate: Date | null) => ({
        completed,
        eventDate,
        eventHasTime: eventDate !== null,
        objectCreated: BOOKED,
    })
    const dateOnly = (completed: boolean | null, eventDate: Date, objectCreated = BOOKED) => ({
        completed,
        eventDate,
        eventHasTime: false,
        objectCreated,
    })

    it.each([
        ['true', true],
        ['false', false],
    ])('follows an explicit %s whatever the other inputs say', (_label, completed) => {
        for (const autoComplete of [true, false]) {
            for (const eventDate of [null, PAST, FUTURE]) {
                expect(isStatusComplete(timed(completed, eventDate), autoComplete, NOW)).toBe(
                    completed,
                )
            }
            expect(
                isStatusComplete(dateOnly(completed, new Date(2026, 9, 14)), autoComplete, NOW),
            ).toBe(completed)
        }
    })

    it('is not complete with no choice and auto-complete off, even if the date passed', () => {
        expect(isStatusComplete(timed(null, PAST), false, NOW)).toBe(false)
    })

    it('is not complete with auto-complete on but no date', () => {
        expect(isStatusComplete(timed(null, null), true, NOW)).toBe(false)
    })

    it('is complete with auto-complete on and a time in the past', () => {
        expect(isStatusComplete(timed(null, PAST), true, NOW)).toBe(true)
    })

    it('is complete when the time is exactly now', () => {
        expect(isStatusComplete(timed(null, NOW), true, NOW)).toBe(true)
    })

    it('is not complete when the time is a minute away', () => {
        expect(isStatusComplete(timed(null, FUTURE), true, NOW)).toBe(false)
    })

    it('keeps a step dated today with no time open until the day is over', () => {
        const today = dateOnly(null, new Date(2026, 9, 14))
        expect(isStatusComplete(today, true, NOW)).toBe(false)
        expect(isStatusComplete(today, true, new Date(2026, 9, 14, 23, 59))).toBe(false)
        expect(isStatusComplete(today, true, new Date(2026, 9, 15))).toBe(true)
    })

    it('reads an untimed step stored with a time as lasting that whole day', () => {
        expect(isStatusComplete(dateOnly(null, PAST), true, NOW)).toBe(false)
    })

    it('completes an untimed step logged on its own day at once', () => {
        const loggedToday = dateOnly(null, new Date(2026, 9, 14), new Date(2026, 9, 14, 9))
        expect(isStatusComplete(loggedToday, true, NOW)).toBe(true)
    })

    it('completes an untimed step logged after its day', () => {
        const backfilled = dateOnly(null, new Date(2026, 9, 10), new Date(2026, 9, 14, 9))
        expect(isStatusComplete(backfilled, true, NOW)).toBe(true)
    })

    it('keeps an untimed step logged yesterday for today open until the day is over', () => {
        const booked = dateOnly(null, new Date(2026, 9, 14), new Date(2026, 9, 13, 20))
        expect(isStatusComplete(booked, true, NOW)).toBe(false)
    })

    it('reads a step given today as its date today as a record, whenever it was added', () => {
        const datedToday = {
            ...dateOnly(null, new Date(2026, 9, 14)),
            eventDateSetAt: new Date(2026, 9, 14, 9),
        }
        expect(isStatusComplete(datedToday, true, NOW)).toBe(true)
    })

    it('keeps a step dated ahead open all day, even if added on that day', () => {
        const datedAhead = {
            ...dateOnly(null, new Date(2026, 9, 14), new Date(2026, 9, 14, 9)),
            eventDateSetAt: new Date(2026, 9, 13),
        }
        expect(isStatusComplete(datedAhead, true, NOW)).toBe(false)
    })

    it('still waits for a future untimed step logged today', () => {
        const tomorrow = dateOnly(null, new Date(2026, 9, 15), new Date(2026, 9, 14, 9))
        expect(isStatusComplete(tomorrow, true, NOW)).toBe(false)
    })

    it('completes a step dated yesterday with no time', () => {
        expect(isStatusComplete(dateOnly(null, new Date(2026, 9, 13)), true, NOW)).toBe(true)
    })

    it('ends an untimed step on the next calendar day across a DST change', () => {
        // Local constructors, so this holds whatever the machine's zone.
        const day = dateOnly(null, new Date(2026, 2, 8), new Date(2026, 0, 1))
        expect(isStatusComplete(day, true, new Date(2026, 2, 8, 23, 59))).toBe(false)
        expect(isStatusComplete(day, true, new Date(2026, 2, 9))).toBe(true)
    })

    it('reads the clock when no time is given', () => {
        vi.useFakeTimers()
        try {
            vi.setSystemTime(NOW)
            expect(isStatusComplete(timed(null, PAST), true)).toBe(true)
            expect(isStatusComplete(timed(null, FUTURE), true)).toBe(false)
        } finally {
            vi.useRealTimers()
        }
    })
})

describe('acceptsOffer', () => {
    const step = (
        kind: StatusKind | null,
        completed: boolean | null,
        eventDate: Date | null = null,
    ) => ({
        kind,
        completed,
        eventDate,
        eventHasTime: eventDate !== null,
        objectCreated: new Date(2026, 0, 1),
    })

    it('is true for a new done accepted step', () => {
        expect(acceptsOffer(undefined, step('accepted', true), false, NOW)).toBe(true)
    })

    it('is true for a new accepted step dated in the past with auto-complete on', () => {
        expect(acceptsOffer(undefined, step('accepted', null, PAST), true, NOW)).toBe(true)
    })

    it('is false for a new accepted step that has not happened', () => {
        expect(acceptsOffer(undefined, step('accepted', null, FUTURE), true, NOW)).toBe(false)
        expect(acceptsOffer(undefined, step('accepted', false), true, NOW)).toBe(false)
    })

    it('is true when an accepted step is marked done', () => {
        expect(acceptsOffer(step('accepted', false), step('accepted', true), true, NOW)).toBe(true)
    })

    it('is true when a done step becomes accepted', () => {
        expect(acceptsOffer(step('offer', true), step('accepted', true), true, NOW)).toBe(true)
    })

    it('is false for a later edit of a step that was already a done accepted one', () => {
        expect(acceptsOffer(step('accepted', true), step('accepted', true), true, NOW)).toBe(false)
    })

    it('is false for any other kind', () => {
        for (const kind of ['offer', 'rejected', null] as const) {
            expect(acceptsOffer(undefined, step(kind, true), true, NOW)).toBe(false)
        }
    })
})

describe('status phases', () => {
    it.each([
        ['saved', 'unsent'],
        ['applied', 'waiting'],
        ['interview', 'waiting'],
        ['counter', 'waiting'],
        ['offer', 'yours'],
        ['accepted', 'over'],
        ['rejected', 'over'],
        ['withdrawn', 'over'],
        ['ghosted', 'over'],
        ['followUp', null],
        [null, null],
    ] as const)('%s is %s', (kind, phase) => {
        expect(statusPhase(kind)).toBe(phase)
    })

    const kindsWhere = (is: (kind: StatusKind | null) => boolean) =>
        [...STATUS_KINDS, null].filter(is)

    it('names each grouping the consumers read', () => {
        expect(kindsWhere(isClosed)).toEqual(['accepted', 'rejected', 'withdrawn', 'ghosted'])
        expect(kindsWhere(awaitsUser)).toEqual(['offer'])
        expect(kindsWhere(wentOut)).toEqual(
            STATUS_KINDS.filter((k) => k !== 'saved' && k !== 'followUp'),
        )
        expect(kindsWhere(inFlight)).toEqual(['applied', 'interview', 'offer', 'counter'])
        expect(kindsWhere(isResponse)).toEqual(['interview', 'offer', 'accepted', 'rejected'])
        expect(kindsWhere(endedByCompany)).toEqual(['rejected', 'ghosted'])
    })
})

describe('isApplicationOpen', () => {
    const step = (kind: StatusKind | null, position: number, completed: boolean | null = true) => ({
        id: `s${position}`,
        kind,
        position: firstKeys(position + 1)[position]!,
        completed,
        eventDate: null,
        eventHasTime: false,
        objectCreated: NOW,
    })

    it('is open with no steps, or a current step that does not end it', () => {
        expect(isApplicationOpen([], true, NOW)).toBe(true)
        expect(isApplicationOpen([step('applied', 0), step('offer', 1)], true, NOW)).toBe(true)
        expect(isApplicationOpen([step(null, 0)], true, NOW)).toBe(true)
    })

    it.each(['accepted', 'rejected', 'withdrawn', 'ghosted'] as const)(
        'is closed when the current step is %s',
        (kind) => {
            expect(isApplicationOpen([step('applied', 0), step(kind, 1)], true, NOW)).toBe(false)
        },
    )

    it('reads the current step, not a planned one', () => {
        const steps = [step('interview', 0), step('rejected', 1, null)]
        expect(isApplicationOpen(steps, true, NOW)).toBe(true)
    })

    it('stays closed after a follow-up on a rejection', () => {
        const steps = [step('rejected', 0), step('followUp', 1)]
        expect(isApplicationOpen(steps, true, NOW)).toBe(false)
    })
})

describe('currentStatus', () => {
    const step = (kind: StatusKind | null, position: number, completed: boolean | null = true) => ({
        id: `s${position}`,
        kind,
        position: firstKeys(position + 1)[position]!,
        completed,
        eventDate: null,
        eventHasTime: false,
        objectCreated: NOW,
    })

    it('passes over a follow-up to the step it chases', () => {
        const interview = step('interview', 1)
        const steps = [step('applied', 0), interview, step('followUp', 2), step('followUp', 3)]
        expect(currentStatus(steps, true, NOW)).toBe(interview)
    })

    it('still counts a step of no kind', () => {
        const chat = step(null, 1)
        expect(currentStatus([step('interview', 0), chat], true, NOW)).toBe(chat)
    })

    it('is null with only follow-ups done', () => {
        expect(currentStatus([step('followUp', 0)], true, NOW)).toBeNull()
    })
})

describe('statusSortKey', () => {
    const created = new Date(2026, 0, 5)

    it('uses the event date when there is one', () => {
        const eventDate = new Date(2026, 5, 1)
        expect(statusSortKey({ eventDate, objectCreated: created })).toBe(eventDate.getTime())
    })

    it('falls back to when the step was logged', () => {
        expect(statusSortKey({ eventDate: null, objectCreated: created })).toBe(created.getTime())
    })

    it('puts an undated step where it was logged among dated ones', () => {
        const steps = [
            { name: 'late', eventDate: new Date(2026, 3, 1), objectCreated: new Date(2026, 0, 1) },
            { name: 'undated', eventDate: null, objectCreated: new Date(2026, 2, 1) },
            { name: 'early', eventDate: new Date(2026, 1, 1), objectCreated: new Date(2026, 0, 2) },
        ]
        const sorted = [...steps].sort((a, b) => statusSortKey(a) - statusSortKey(b))
        expect(sorted.map((s) => s.name)).toEqual(['early', 'undated', 'late'])
    })
})

describe('compareStatuses', () => {
    it('orders by position as plain strings, then by id for equal keys', () => {
        const steps = [
            { id: 'c', position: 'a1' },
            { id: 'b', position: 'a0V' },
            { id: 'a2', position: 'a0' },
            { id: 'a1', position: 'a0' },
            // 'Z' sorts before 'a', which localeCompare would put after.
            { id: 'z', position: 'Zz' },
        ]
        expect(steps.sort(compareStatuses).map((s) => s.id)).toEqual(['z', 'a1', 'a2', 'b', 'c'])
    })
})

const may = (day: number, hour = 0) => ({ eventDate: new Date(2026, 4, day, hour) })
const undated = { eventDate: null }

describe('dateSlot', () => {
    it('goes after every step on the same day', () => {
        expect(dateSlot([may(1), may(3), may(3, 15), may(5)], new Date(2026, 4, 3))).toBe(3)
    })

    it('goes before the first later step, after any undated ones between', () => {
        expect(dateSlot([may(1), undated, may(5)], new Date(2026, 4, 3))).toBe(2)
    })

    it('goes at the end when nothing is later', () => {
        expect(dateSlot([may(1), undated], new Date(2026, 4, 3))).toBe(2)
    })
})

describe('newStepSlot', () => {
    it('places an undated step last, past later-dated ones', () => {
        expect(newStepSlot([may(1), may(9)], null)).toBe(2)
        expect(newStepSlot([], null)).toBe(0)
    })

    it('places a dated step by its date', () => {
        expect(newStepSlot([may(1), may(9)], new Date(2026, 4, 3))).toBe(1)
    })
})

describe('slotKeepsDateOrder', () => {
    const others = [may(1), may(3), undated, may(5)]

    it('lets an undated step go anywhere', () => {
        expect(slotKeepsDateOrder(others, undated, 0)).toBe(true)
    })

    it('lets a dated step move among its own day and the undated steps', () => {
        expect(slotKeepsDateOrder(others, may(3, 9), 1)).toBe(true)
        expect(slotKeepsDateOrder(others, may(3, 9), 3)).toBe(true)
    })

    it('refuses a dated step before an earlier one or after a later one', () => {
        expect(slotKeepsDateOrder(others, may(3), 0)).toBe(false)
        expect(slotKeepsDateOrder(others, may(3), 4)).toBe(false)
    })
})

describe('DEFAULT_STATUS_OPTIONS', () => {
    it.each(SUPPORTED_LOCALES)('are guessed as their own kind in %s', (locale) => {
        setLanguage(locale)
        const guesses = DEFAULT_STATUS_OPTIONS.map((o) => guessStatusKind(o.status))
        setLanguage(null)
        expect(guesses).toEqual(DEFAULT_STATUS_OPTIONS.map((o) => o.kind))
    })

    it('names each option once', () => {
        const names = DEFAULT_STATUS_OPTIONS.map((o) => o.status)
        expect(new Set(names).size).toBe(names.length)
    })

    it('uses only valid icons', () => {
        expect(DEFAULT_STATUS_OPTIONS.every((o) => isValidIconName(o.icon))).toBe(true)
    })

    it('gives each option the kind its name guesses', () => {
        expect(DEFAULT_STATUS_OPTIONS.map((o) => guessStatusKind(o.status))).toEqual(
            DEFAULT_STATUS_OPTIONS.map((o) => o.kind),
        )
    })

    it('uses only valid colors, or none', () => {
        expect(
            DEFAULT_STATUS_OPTIONS.every((o) => o.color === null || isValidStatusColor(o.color)),
        ).toBe(true)
    })
})

describe('guessStatusKind', () => {
    it.each([
        ['Saved', 'saved'],
        ['Applied via referral', 'applied'],
        ['Application sent', 'applied'],
        ['Phone screen', 'interview'],
        ['Technical interview', 'interview'],
        ['Onsite loop', 'interview'],
        ['Take-home assessment', 'interview'],
        ['Verbal offer', 'offer'],
        ['Counter offer', 'counter'],
        ['Counteroffer sent', 'counter'],
        ['Countered on base', 'counter'],
        ['Offer accepted', 'accepted'],
        ['Rejection email', 'rejected'],
        ['Withdrew', 'withdrawn'],
        ['Ghosted', 'ghosted'],
        ['Followed up', 'followUp'],
        ['Follow-up interview', 'interview'],
        ['Followed up on interview', 'followUp'],
        ['Followed up - rejected', 'rejected'],
        ['Offer after followed up', 'offer'],
        ['  APPLIED  ', 'applied'],
    ] as const)('guesses "%s" is %s', (name, kind) => {
        expect(guessStatusKind(name)).toBe(kind)
    })

    it.each([
        'Not applied',
        'No offer',
        "Haven't applied yet",
        'Coffee chat',
        'Screenshot sent',
        '',
    ])('guesses nothing for "%s"', (name) => {
        expect(guessStatusKind(name)).toBeNull()
    })
})

describe('canCarryPay', () => {
    it.each(['offer', 'counter', 'accepted'] as const)('lets a %s step carry pay', (kind) => {
        expect(canCarryPay(kind)).toBe(true)
    })

    it.each(['saved', 'applied', 'interview', 'rejected', 'withdrawn', 'ghosted', null] as const)(
        'keeps pay off a %s step',
        (kind) => {
            expect(canCarryPay(kind)).toBe(false)
        },
    )
})
