// The settings form's draft. Date conversions themselves are covered across
// timezones in statusDraft.test.ts; this checks the draft uses them both ways.
import { describe, expect, it } from 'vitest'
import {
    jobSearchDraftError,
    jobSearchDraftFrom,
    jobSearchFromDraft,
    newJobSearchDraft,
    type JobSearchDraft,
} from '../../../src/drafts/jobSearchDraft'
import { MAX_JOB_SEARCH_NAME_LENGTH } from '../../../src/shared/jobSearch'
import { buildJobSearch } from '../helpers/models'

const draft = (overrides: Partial<JobSearchDraft> = {}): JobSearchDraft => ({
    name: 'Fall search',
    icon: 'briefcase',
    startDate: '2026-09-01',
    endDate: '',
    ...overrides,
})

describe('newJobSearchDraft', () => {
    it('starts today, open, with the default name and icon', () => {
        expect(newJobSearchDraft(new Date(2026, 9, 3, 15))).toEqual({
            name: 'Oct 2026 search',
            icon: 'briefcase',
            startDate: '2026-10-03',
            endDate: '',
        })
    })
})

describe('jobSearchDraftFrom / jobSearchFromDraft', () => {
    it('round-trips a search', () => {
        const search = buildJobSearch({
            name: 'Fall search',
            icon: 'rocket',
            startDate: new Date(2026, 8, 1),
            endDate: new Date(2026, 11, 15),
        })
        const { name, icon, startDate, endDate } = search
        expect(jobSearchFromDraft(jobSearchDraftFrom(search))).toEqual({
            name,
            icon,
            startDate,
            endDate,
        })
    })

    it('shows missing dates as empty fields', () => {
        const search = buildJobSearch({ startDate: null, endDate: null })
        expect(jobSearchDraftFrom(search)).toMatchObject({ startDate: '', endDate: '' })
    })

    it('saves empty date fields as null', () => {
        expect(jobSearchFromDraft(draft({ startDate: '', endDate: '' }))).toMatchObject({
            startDate: null,
            endDate: null,
        })
    })

    it('trims the name', () => {
        expect(jobSearchFromDraft(draft({ name: '  Fall search ' })).name).toBe('Fall search')
    })
})

describe('jobSearchDraftError', () => {
    it('is null for a valid draft', () => {
        expect(jobSearchDraftError(draft())).toBeNull()
    })

    it('accepts a name at the limit once trimmed', () => {
        const name = ` ${'x'.repeat(MAX_JOB_SEARCH_NAME_LENGTH)} `
        expect(jobSearchDraftError(draft({ name }))).toBeNull()
    })

    it.each([
        ['a blank name', { name: '   ' }],
        ['a name over the limit', { name: 'x'.repeat(MAX_JOB_SEARCH_NAME_LENGTH + 1) }],
        ['an end before the start', { endDate: '2026-08-31' }],
    ])('rejects %s', (_label, patch) => {
        expect(jobSearchDraftError(draft(patch))).toEqual(expect.any(String))
    })
})
