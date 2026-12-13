// A date picked in the status editor must come back as the same calendar day,
// whatever the user's timezone. The conversions are checked under real zones
// (TZ is switched per test) including DST change days and a zone whose
// midnight does not exist on the spring-forward day, because a UTC-based
// conversion is the bug these functions exist to avoid.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildApplicationTrackerStatus } from '../helpers/models'
import {
    draftFields,
    draftOf,
    durationOptions,
    followNameKind,
    fromDateInputValue,
    newStatusDraft,
    toDateInputValue,
    type StatusDraft,
} from '../../../src/drafts/statusDraft'

const ZONES = [
    'UTC',
    'America/New_York',
    'America/Los_Angeles',
    'America/Havana',
    'Europe/London',
    'Asia/Calcutta',
    'Australia/Lord_Howe',
    'Pacific/Auckland',
    'Pacific/Pago_Pago',
    'Pacific/Kiritimati',
]

function useZone(zone: string) {
    vi.stubEnv('TZ', zone)
    // Guards against the switch silently not taking effect.
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone)
}

afterEach(() => {
    vi.unstubAllEnvs()
})

describe('toDateInputValue', () => {
    it.each([
        [new Date(2026, 0, 5), '2026-01-05'],
        [new Date(2026, 8, 9), '2026-09-09'],
        [new Date(2026, 11, 31, 23, 59, 59, 999), '2026-12-31'],
        [new Date(2026, 5, 15, 0, 0, 0, 0), '2026-06-15'],
        [new Date(2024, 1, 29, 12), '2024-02-29'],
    ])('formats %s as %s', (date, expected) => {
        expect(toDateInputValue(date)).toBe(expected)
    })

    it('uses the local day for a local evening that is already tomorrow in UTC', () => {
        useZone('America/Los_Angeles')
        const evening = new Date(2026, 5, 15, 21, 30)
        expect(evening.toISOString().slice(0, 10)).toBe('2026-06-16')
        expect(toDateInputValue(evening)).toBe('2026-06-15')
    })

    it('uses the local day for a local morning that is still yesterday in UTC', () => {
        useZone('Pacific/Auckland')
        const morning = new Date(2026, 5, 16, 1, 0)
        expect(morning.toISOString().slice(0, 10)).toBe('2026-06-15')
        expect(toDateInputValue(morning)).toBe('2026-06-16')
    })
})

describe('fromDateInputValue', () => {
    it('parses to local midnight of that day', () => {
        const date = fromDateInputValue('2026-06-15')
        expect(date).toEqual(new Date(2026, 5, 15))
        expect(date?.getHours()).toBe(0)
        expect(date?.getMinutes()).toBe(0)
    })

    it('does not read the value as UTC', () => {
        useZone('America/Los_Angeles')
        expect(fromDateInputValue('2026-06-15')?.getDate()).toBe(15)
        expect(fromDateInputValue('2026-06-15')?.getTime()).not.toBe(Date.parse('2026-06-15'))
    })

    it.each(['', 'nope', '2026-06', '2026', '2026-00-10', '2026-10-00', '0-1-1', '--'])(
        'is null for %j, which an emptied or malformed field can hand back',
        (value) => {
            expect(fromDateInputValue(value)).toBeNull()
        },
    )
})

describe('a picked date round-trips', () => {
    // DST changes in several hemispheres, year ends and a leap day.
    const DAYS = [
        '2026-03-08',
        '2026-03-09',
        '2026-03-29',
        '2026-10-04',
        '2026-10-25',
        '2026-11-01',
        '2026-04-05',
        '2024-02-29',
        '2026-12-31',
        '2027-01-01',
    ]

    it.each(ZONES)('through string -> Date -> string in %s on every day of 2026', (zone) => {
        useZone(zone)
        const start = new Date(2026, 0, 1)
        for (let i = 0; i < 365; i++) {
            const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
            const value = toDateInputValue(day)
            expect(toDateInputValue(fromDateInputValue(value)!), `${zone} ${value}`).toBe(value)
        }
    })

    it.each(ZONES)('through Date -> string -> Date at local midnight in %s', (zone) => {
        useZone(zone)
        for (const value of DAYS) {
            const date = fromDateInputValue(value)!
            expect(toDateInputValue(date)).toBe(value)
            expect(fromDateInputValue(toDateInputValue(date))?.getTime()).toBe(date.getTime())
        }
    })

    it.each(ZONES)('for the last and first moments of a day in %s', (zone) => {
        useZone(zone)
        for (const value of DAYS) {
            const [y, m, d] = value.split('-').map(Number)
            expect(toDateInputValue(new Date(y, m - 1, d, 23, 59, 59, 999))).toBe(value)
            expect(toDateInputValue(new Date(y, m - 1, d, 0, 0, 0, 0))).toBe(value)
        }
    })

    it('keeps the 8th across New York spring-forward, whose day is 23 hours long', () => {
        useZone('America/New_York')
        expect(new Date(2026, 2, 8, 12).getTimezoneOffset()).toBe(240)
        expect(new Date(2026, 2, 7, 12).getTimezoneOffset()).toBe(300)
        expect(toDateInputValue(fromDateInputValue('2026-03-08')!)).toBe('2026-03-08')
        expect(toDateInputValue(new Date(2026, 2, 8, 23, 30))).toBe('2026-03-08')
    })

    it('keeps the 1st across New York fall-back, whose day is 25 hours long', () => {
        useZone('America/New_York')
        expect(toDateInputValue(fromDateInputValue('2026-11-01')!)).toBe('2026-11-01')
        expect(toDateInputValue(new Date(2026, 10, 1, 23, 30))).toBe('2026-11-01')
    })

    it('keeps the day where local midnight does not exist', () => {
        useZone('America/Havana')
        const date = fromDateInputValue('2026-03-08')!
        expect(date.getHours()).toBe(1)
        expect(toDateInputValue(date)).toBe('2026-03-08')
    })
})

describe('newStatusDraft', () => {
    it('opens blank, completed by date, with no look and dated on the given day', () => {
        expect(newStatusDraft(new Date(2026, 5, 15, 21, 30))).toEqual({
            status: '',
            title: '',
            icon: null,
            color: null,
            kind: null,
            eventDate: '2026-06-15',
            completed: null,
            eventTime: '',
            durationMinutes: '60',
            location: '',
            contactMethod: '',
            createStatus: false,
            resumeSent: null,
        })
    })

    it('defaults to today in the local zone', () => {
        vi.useFakeTimers()
        try {
            vi.setSystemTime(new Date(2026, 0, 31, 23, 45))
            expect(newStatusDraft().eventDate).toBe('2026-01-31')
        } finally {
            vi.useRealTimers()
        }
    })

    it('gives each call its own draft', () => {
        const now = new Date(2026, 5, 15)
        expect(newStatusDraft(now)).not.toBe(newStatusDraft(now))
    })
})

describe('draftFields', () => {
    const draft = (completed: boolean | null): StatusDraft => ({
        ...newStatusDraft(),
        status: 'Applied',
        completed,
    })

    it.each([true, false, null])('keeps completed = %s as the user chose it', (completed) => {
        expect(draftFields(draft(completed)).completed).toBe(completed)
    })

    const timed = (patch: Partial<StatusDraft>): StatusDraft => ({
        ...draft(null),
        eventDate: '2026-03-08',
        eventTime: '14:30',
        durationMinutes: '45',
        ...patch,
    })

    it.each(ZONES)('reads a date and time as that local time, with its duration, in %s', (zone) => {
        useZone(zone)
        expect(draftFields(timed({}))).toMatchObject({
            eventDate: new Date(2026, 2, 8, 14, 30),
            eventHasTime: true,
            durationMinutes: 45,
        })
    })

    it('reads no time as all-day, dropping the duration', () => {
        expect(draftFields(timed({ eventTime: '' }))).toMatchObject({
            eventDate: new Date(2026, 2, 8),
            eventHasTime: false,
            durationMinutes: null,
        })
    })

    it('drops a time without a date', () => {
        expect(draftFields(timed({ eventDate: '' }))).toMatchObject({
            eventDate: null,
            eventHasTime: false,
            durationMinutes: null,
        })
    })

    it('trims the location and reads a blank one as none', () => {
        expect(draftFields(timed({ location: '  Room 4 ' })).location).toBe('Room 4')
        expect(draftFields(timed({ location: '  ' })).location).toBeNull()
    })

    // covers TL-42
    it('reads how contact was made, and Not recorded as none', () => {
        expect(draftFields(timed({ contactMethod: 'phone' })).contactMethod).toBe('phone')
        expect(draftFields(timed({ contactMethod: '' })).contactMethod).toBeNull()
    })
})

describe('draftOf, how contacted', () => {
    // covers TL-42
    it('opens a recorded method as the select value and none as Not recorded', () => {
        const phoned = buildApplicationTrackerStatus({ contactMethod: 'phone' })
        expect(draftOf(phoned).contactMethod).toBe('phone')
        expect(draftOf(buildApplicationTrackerStatus()).contactMethod).toBe('')
    })
})

describe('draftOf', () => {
    it.each(ZONES)('opens a timed step on its local date and time in %s', (zone) => {
        useZone(zone)
        const status = buildApplicationTrackerStatus({
            eventDate: new Date(2026, 2, 8, 9, 5),
            eventHasTime: true,
            durationMinutes: 90,
            location: 'Room 4',
        })
        const draft = draftOf(status)
        expect(draft).toMatchObject({
            eventDate: '2026-03-08',
            eventTime: '09:05',
            durationMinutes: '90',
            location: 'Room 4',
        })
        expect(draftFields(draft)).toMatchObject({
            eventDate: status.eventDate,
            eventHasTime: true,
            durationMinutes: 90,
            location: 'Room 4',
        })
    })

    it('opens an all-day step with no time, whatever time it is stored with', () => {
        const draft = draftOf(
            buildApplicationTrackerStatus({ eventDate: new Date(2026, 2, 8, 17, 45) }),
        )
        expect(draft).toMatchObject({ eventTime: '', durationMinutes: '60', location: '' })
    })
})

describe('durationOptions', () => {
    it('offers the fixed lengths, labelled', () => {
        expect(durationOptions('60').map((o) => o.label)).toEqual([
            '15 min',
            '30 min',
            '45 min',
            '1 hour',
            '1.5 hours',
            '2 hours',
            '3 hours',
            '4 hours',
        ])
    })

    it('adds a stored length not in the list, in order', () => {
        const values = durationOptions('50').map((o) => o.value)
        expect(values.slice(2, 5)).toEqual(['45', '50', '60'])
    })
})

describe('followNameKind', () => {
    it('picks the guess for a new name while the select is empty', () => {
        expect(followNameKind('', '', 'Phone screen')).toBe('interview')
    })

    it('follows the guess as the name changes', () => {
        expect(followNameKind('applied', 'Applied', 'Offer')).toBe('offer')
    })

    it('clears a guess the new name no longer supports', () => {
        expect(followNameKind('applied', 'Applied', 'Coffee chat')).toBe('')
    })

    it('keeps a kind the user picked, even when it matches no guess', () => {
        expect(followNameKind('interview', 'Coffee chat', 'Coffee chat with the CTO')).toBe(
            'interview',
        )
    })

    it('keeps a picked kind that differs from the guess', () => {
        expect(followNameKind('rejected', 'Applied', 'Applied twice')).toBe('rejected')
    })
})
