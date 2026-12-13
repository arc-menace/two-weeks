import { describe, expect, it } from 'vitest'
import {
    appleMapsCommuteUrl,
    commuteDaysPerWeek,
    formatCommuteMiles,
    formatCommuteMinutes,
    googleMapsCommuteUrl,
    hasCommute,
    isValidCommuteMiles,
    isValidCommuteMinutes,
    nextTypicalCommute,
    weeklyCommuteMinutes,
} from '../../src/shared/commute'

describe('bounds', () => {
    it.each([0, 45, 600])('takes %i minutes', (n) => expect(isValidCommuteMinutes(n)).toBe(true))
    it.each([-1, 601, 2.5, NaN])('refuses %d minutes', (n) =>
        expect(isValidCommuteMinutes(n)).toBe(false),
    )
    it.each([0, 1000])('takes %i miles', (n) => expect(isValidCommuteMiles(n)).toBe(true))
    it.each([-1, 1001, 0.5])('refuses %d miles', (n) => expect(isValidCommuteMiles(n)).toBe(false))
})

describe('commute days', () => {
    it.each(['onsite', 'hybrid'])('%s jobs have a commute', (type) =>
        expect(hasCommute(type)).toBe(true),
    )
    it.each(['remote', null, 'field'])('%s jobs have none', (type) =>
        expect(hasCommute(type)).toBe(false),
    )

    it('uses the onsite days when given', () => {
        expect(commuteDaysPerWeek('hybrid', 3)).toBe(3)
        expect(commuteDaysPerWeek('onsite', 4)).toBe(4)
    })

    it('reads onsite with no count as every workday', () => {
        expect(commuteDaysPerWeek('onsite', null)).toBe(5)
    })

    it('has no count for hybrid without days, or for remote', () => {
        expect(commuteDaysPerWeek('hybrid', null)).toBeNull()
        expect(commuteDaysPerWeek('remote', 3)).toBeNull()
    })
})

describe('weekly minutes', () => {
    it('is there and back on each day', () => {
        expect(weeklyCommuteMinutes(25, 4)).toBe(200)
    })

    it('needs both the time and the days', () => {
        expect(weeklyCommuteMinutes(null, 4)).toBeNull()
        expect(weeklyCommuteMinutes(25, null)).toBeNull()
    })
})

describe('formatting', () => {
    it.each([
        [0, '0 min'],
        [45, '45 min'],
        [60, '1h'],
        [200, '3h 20m'],
    ])('%i minutes read %s', (minutes, text) => {
        expect(formatCommuteMinutes(minutes)).toBe(text)
    })

    it('names one mile in the singular', () => {
        expect(formatCommuteMiles(1)).toBe('1 mile')
        expect(formatCommuteMiles(12)).toBe('12 miles')
    })
})

describe('nextTypicalCommute', () => {
    // Nov 2026: the 10th is a Tuesday.
    it.each([
        ['a Sunday', new Date(2026, 10, 8, 12), new Date(2026, 10, 10, 8)],
        ['a Monday', new Date(2026, 10, 9, 12), new Date(2026, 10, 10, 8)],
        ['a Tuesday before the hour', new Date(2026, 10, 10, 7, 59), new Date(2026, 10, 10, 8)],
        ['a Tuesday at the hour', new Date(2026, 10, 10, 8), new Date(2026, 10, 17, 8)],
        ['a Tuesday after the hour', new Date(2026, 10, 10, 9), new Date(2026, 10, 17, 8)],
        ['a Wednesday', new Date(2026, 10, 11, 12), new Date(2026, 10, 17, 8)],
        ['a Saturday at month end', new Date(2026, 9, 31, 12), new Date(2026, 10, 3, 8)],
    ])('from %s is the next Tuesday at 8', (_label, now, expected) => {
        expect(nextTypicalCommute(now, 8)).toEqual(expected)
    })

    it('keeps the hour across a DST change', () => {
        // US clocks fall back on Nov 1, 2026, between these two days.
        const at = nextTypicalCommute(new Date(2026, 9, 29, 12), 17)
        expect([at.getDate(), at.getHours()]).toEqual([3, 17])
    })
})

describe('googleMapsCommuteUrl', () => {
    const at = new Date(2026, 10, 10, 8)
    // The local wall-clock time, read as UTC: what Google writes for a local time.
    const seconds = Date.UTC(2026, 10, 10, 8) / 1000

    it('arrives by the time with !6e1', () => {
        expect(googleMapsCommuteUrl('Home', 'Work', 'arrive', at)).toBe(
            `https://www.google.com/maps/dir/Home/Work/data=!4m6!4m5!2m3!6e1!7e2!8j${seconds}!3e0`,
        )
    })

    it('leaves at the time with !6e0', () => {
        expect(googleMapsCommuteUrl('Work', 'Home', 'leave', at)).toContain(
            `/dir/Work/Home/data=!4m6!4m5!2m3!6e0!7e2!8j${seconds}!3e0`,
        )
    })

    it('encodes each address as one path segment', () => {
        const url = googleMapsCommuteUrl(' 1 Main St, Apt #2/B ', 'Café Ünter', 'arrive', at)
        const [, from, to] = new URL(url).pathname.split('/').slice(2)
        expect(decodeURIComponent(from!)).toBe('1 Main St, Apt #2/B')
        expect(decodeURIComponent(to!)).toBe('Café Ünter')
        expect(url).not.toContain('#')
    })
})

describe('appleMapsCommuteUrl', () => {
    it('asks for driving directions between the two addresses', () => {
        const url = appleMapsCommuteUrl(' 1 Main St, #2 ', 'Café')
        const params = new URL(url).searchParams
        expect(url.startsWith('maps://?')).toBe(true)
        expect(params.get('saddr')).toBe('1 Main St, #2')
        expect(params.get('daddr')).toBe('Café')
        expect(params.get('dirflg')).toBe('d')
    })
})
