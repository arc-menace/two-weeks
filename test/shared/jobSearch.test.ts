import { describe, expect, it } from 'vitest'
import { tm } from '../../src/i18n'
import {
    defaultJobSearchName,
    jobSearchDatesError,
    searchSoFar,
    sortJobSearches,
} from '../../src/shared/jobSearch'

describe('defaultJobSearchName', () => {
    it('names the search for its start month', () => {
        expect(defaultJobSearchName(new Date(2026, 9, 3))).toBe('Oct 2026 search')
    })

    it('reads the local month, not the UTC one', () => {
        expect(defaultJobSearchName(new Date(2026, 9, 31, 23, 59))).toBe('Oct 2026 search')
    })

    it('has a plain name with no start date', () => {
        expect(defaultJobSearchName(null)).toBe('Job search')
    })
})

describe('jobSearchDatesError', () => {
    const start = new Date(2026, 8, 10)

    it.each([
        ['an open search', start, null],
        ['an end on the start day', start, new Date(2026, 8, 10)],
        ['an end after the start', start, new Date(2026, 8, 11)],
        ['an end with no start', null, start],
        ['no dates', null, null],
    ])('accepts %s', (_label, startDate, endDate) => {
        expect(jobSearchDatesError(startDate, endDate)).toBeNull()
    })

    it('rejects an end before the start', () => {
        expect(tm(jobSearchDatesError(start, new Date(2026, 8, 9))!)).toMatch(/before/)
    })
})

describe('sortJobSearches', () => {
    const search = (name: string, startDate: Date | null, endDate: Date | null = null) => ({
        name,
        startDate,
        endDate,
    })

    it('puts open searches before finished ones, newest start first in each', () => {
        const sorted = sortJobSearches([
            search('old finished', new Date(2024, 0, 1), new Date(2024, 5, 1)),
            search('old open', new Date(2025, 0, 1)),
            search('new finished', new Date(2026, 0, 1), new Date(2026, 2, 1)),
            search('new open', new Date(2026, 5, 1)),
        ])
        expect(sorted.map((s) => s.name)).toEqual([
            'new open',
            'old open',
            'new finished',
            'old finished',
        ])
    })

    it('puts an undated search last in its group', () => {
        const sorted = sortJobSearches([
            search('undated', null),
            search('dated', new Date(2026, 0, 1)),
        ])
        expect(sorted.map((s) => s.name)).toEqual(['dated', 'undated'])
    })

    it('leaves the input alone', () => {
        const input = [search('a', new Date(2025, 0, 1)), search('b', new Date(2026, 0, 1))]
        sortJobSearches(input)
        expect(input.map((s) => s.name)).toEqual(['a', 'b'])
    })
})

describe('searchSoFar', () => {
    const now = new Date(2026, 10, 2, 9)
    const tracker = (id: string) => ({ jobSearchId: id })

    it("counts calendar days from the start date and the search's applications", () => {
        const search = { id: 'a', startDate: new Date(2026, 9, 1), objectCreated: now }
        const trackers = [tracker('a'), tracker('b'), tracker('a')]
        expect(searchSoFar(search, trackers, now)).toEqual({ days: 32, applications: 2 })
    })

    it('falls back to when the search was created, ignoring the time of day', () => {
        const search = { id: 'a', startDate: null, objectCreated: new Date(2026, 10, 1, 23, 50) }
        expect(searchSoFar(search, [], now)).toEqual({ days: 1, applications: 0 })
    })

    it('never goes below zero for a start date after today', () => {
        const search = { id: 'a', startDate: new Date(2026, 10, 9), objectCreated: now }
        expect(searchSoFar(search, [], now).days).toBe(0)
    })
})
