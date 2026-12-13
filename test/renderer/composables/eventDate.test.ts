// Timeline dates. Output follows the machine's locale, so these check what the
// text holds rather than exact strings.
import { describe, expect, it } from 'vitest'
import {
    formatEventDate,
    formatJobSearchDates,
    relativeEventDay,
} from '../../../src/composables/eventDate'

const NOW = new Date(2026, 9, 14, 16)
const days = (n: number) =>
    new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(n, 'day')
const month = (d: Date) => d.toLocaleDateString(undefined, { month: 'short' })

describe('formatEventDate', () => {
    it('leaves the year off a date in the current year', () => {
        const date = new Date(2026, 2, 27)
        const text = formatEventDate(date, NOW)
        expect(text).not.toContain('2026')
        expect(text).toContain('27')
        expect(text).toContain(month(date))
    })

    it('shows the year of a date in another year', () => {
        expect(formatEventDate(new Date(2025, 2, 27), NOW)).toContain('2025')
        expect(formatEventDate(new Date(2027, 2, 27), NOW)).toContain('2027')
    })

    it('shows the year of yesterday when yesterday was last year', () => {
        expect(formatEventDate(new Date(2025, 11, 31), new Date(2026, 0, 1))).toContain('2025')
    })
})

describe('relativeEventDay', () => {
    it('calls any time on the same day today', () => {
        expect(relativeEventDay(new Date(2026, 9, 14, 8), NOW)).toBe(days(0))
        expect(relativeEventDay(new Date(2026, 9, 14, 23), NOW)).toBe(days(0))
    })

    it('counts calendar days, not 24 hour spans', () => {
        expect(relativeEventDay(new Date(2026, 9, 15, 10), NOW)).toBe(days(1))
        expect(relativeEventDay(new Date(2026, 9, 13, 23), new Date(2026, 9, 14, 1))).toBe(days(-1))
    })

    it('counts days ahead and behind', () => {
        expect(relativeEventDay(new Date(2026, 9, 19, 9), NOW)).toBe(days(5))
        expect(relativeEventDay(new Date(2026, 9, 12, 9), NOW)).toBe(days(-2))
    })

    it('counts whole days across a daylight saving change', () => {
        expect(relativeEventDay(new Date(2026, 2, 10), new Date(2026, 2, 7))).toBe(days(3))
        expect(relativeEventDay(new Date(2026, 10, 3), new Date(2026, 9, 31))).toBe(days(3))
    })

    it('counts across a month and year end', () => {
        expect(relativeEventDay(new Date(2027, 0, 2), new Date(2026, 11, 30))).toBe(days(3))
    })
})

describe('formatJobSearchDates', () => {
    const start = new Date(2026, 2, 3)
    const end = new Date(2026, 5, 1)

    it('reads "Since" while the search is open', () => {
        expect(formatJobSearchDates({ startDate: start, endDate: null }, NOW)).toBe(
            `Since ${formatEventDate(start, NOW)}`,
        )
    })

    it('says so when there are no dates', () => {
        expect(formatJobSearchDates({ startDate: null, endDate: null }, NOW)).toBe('No start date')
    })

    it('shows the range once ended', () => {
        expect(formatJobSearchDates({ startDate: start, endDate: end }, NOW)).toBe(
            `${formatEventDate(start, NOW)} – ${formatEventDate(end, NOW)}`,
        )
    })

    it('marks a missing start in an ended search', () => {
        expect(formatJobSearchDates({ startDate: null, endDate: end }, NOW)).toBe(
            `? – ${formatEventDate(end, NOW)}`,
        )
    })

    it('shows the year of a search from another year', () => {
        const text = formatJobSearchDates(
            { startDate: new Date(2025, 2, 3), endDate: new Date(2025, 5, 1) },
            NOW,
        )
        expect(text.match(/2025/g)).toHaveLength(2)
    })
})
