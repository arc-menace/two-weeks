// The listing form's draft: a saved listing comes back unchanged, a field its
// type hides is written null, and only what is shown can block a save.
import { describe, expect, it } from 'vitest'
import {
    contractLengthProblem,
    jobListingDraftOf,
    jobListingDraftProblem,
    jobListingFromDraft,
    onsiteDaysProblem,
    sameListingDraft,
    travelProblem,
    type JobListingDraft,
} from '../../../src/drafts/jobListingDraft'
import { buildCompany, buildJobListing } from '../helpers/models'

const draft = (fields: Partial<JobListingDraft> = {}): JobListingDraft => ({
    ...jobListingDraftOf(null),
    jobTitle: 'Engineer',
    ...fields,
})

describe('round trip', () => {
    it('saves a listing back as it was read', () => {
        const listing = buildJobListing({
            jobTitle: 'Engineer',
            company: buildCompany({ id: 'acme' }),
            hirer: buildCompany({ id: 'agency' }),
            jobListingUrl: 'https://jobs.example.com/1',
            datePosted: new Date(2026, 9, 6),
            employmentType: 'partTime',
            engagementType: 'contract',
            contractLengthMonths: 6,
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 2,
            location: 'Austin; Denver',
            travelPercent: 25,
            seniority: 'senior',
            companyLocationId: 'hq',
            skills: [{ name: 'Go', years: 3 }],
        })
        expect(jobListingFromDraft(jobListingDraftOf(listing, '<p>Build</p>'))).toEqual({
            jobTitle: 'Engineer',
            companyId: 'acme',
            hirerId: 'agency',
            jobListingUrl: 'https://jobs.example.com/1',
            datePosted: new Date(2026, 9, 6),
            employmentType: 'partTime',
            engagementType: 'contract',
            contractLengthMonths: 6,
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 2,
            location: 'Austin; Denver',
            travelPercent: 25,
            seniority: 'senior',
            companyLocationId: 'hq',
            skills: [{ name: 'Go', years: 3 }],
            description: '<p>Build</p>',
        })
    })

    it('keeps open-text values the selects do not know', () => {
        const listing = buildJobListing({
            employmentType: 'gig',
            engagementType: 'fellowship',
            workplaceType: 'field',
        })
        expect(jobListingFromDraft(jobListingDraftOf(listing))).toMatchObject({
            employmentType: 'gig',
            engagementType: 'fellowship',
            workplaceType: 'field',
        })
    })

    it('reads the posted date as the calendar day it was', () => {
        const listing = buildJobListing({ datePosted: new Date(2026, 0, 1) })
        expect(jobListingDraftOf(listing).datePosted).toBe('2026-01-01')
    })

    it('starts blank with no listing', () => {
        expect(jobListingFromDraft(jobListingDraftOf(null))).toEqual({
            jobTitle: '',
            companyId: null,
            hirerId: null,
            jobListingUrl: null,
            datePosted: null,
            employmentType: null,
            engagementType: null,
            contractLengthMonths: null,
            workplaceType: null,
            onsiteDaysPerWeek: null,
            location: null,
            travelPercent: null,
            seniority: null,
            companyLocationId: null,
            skills: [],
            description: null,
        })
    })

    it.each(['remote', ''])('drops the office when the workplace is %j', (workplaceType) => {
        const draft = { ...jobListingDraftOf(null), workplaceType, companyLocationId: 'hq' }
        expect(jobListingFromDraft(draft).companyLocationId).toBeNull()
    })

    it.each(['onsite', 'hybrid'])('keeps the office when the workplace is %s', (workplaceType) => {
        const draft = { ...jobListingDraftOf(null), workplaceType, companyLocationId: 'hq' }
        expect(jobListingFromDraft(draft).companyLocationId).toBe('hq')
    })
})

describe('writing', () => {
    it('trims text and writes a blank field as null', () => {
        expect(
            jobListingFromDraft(
                draft({ jobTitle: '  Engineer ', location: '   ', description: ' x ' }),
            ),
        ).toMatchObject({ jobTitle: 'Engineer', location: null, description: 'x' })
    })

    it('takes a number input that has handed back a number', () => {
        const saved = jobListingFromDraft(
            draft({
                workplaceType: 'hybrid',
                onsiteDaysPerWeek: 3,
                engagementType: 'temporary',
                contractLengthMonths: 4,
            }),
        )
        expect(saved).toMatchObject({ onsiteDaysPerWeek: 3, contractLengthMonths: 4 })
    })

    it.each(['onsite', 'remote', ''])('writes no onsite days for workplace %j', (workplaceType) => {
        const saved = jobListingFromDraft(draft({ workplaceType, onsiteDaysPerWeek: '3' }))
        expect(saved.onsiteDaysPerWeek).toBeNull()
    })

    it.each(['permanent', ''])('writes no contract length for engagement %j', (engagementType) => {
        const saved = jobListingFromDraft(draft({ engagementType, contractLengthMonths: '6' }))
        expect(saved.contractLengthMonths).toBeNull()
    })

    it('writes a contract length for an engagement it does not know', () => {
        const saved = jobListingFromDraft(
            draft({ engagementType: 'fellowship', contractLengthMonths: '12' }),
        )
        expect(saved.contractLengthMonths).toBe(12)
    })
})

describe('problems', () => {
    it('needs a title', () => {
        expect(jobListingDraftProblem(draft({ jobTitle: '  ' }))).toBe('Add a job title.')
    })

    it.each([
        ['0', null],
        ['7', null],
        ['', null],
        ['8', 'A whole number from 0 to 7'],
        ['-1', 'A whole number from 0 to 7'],
        ['2.5', 'A whole number from 0 to 7'],
    ])('onsite days %j', (onsiteDaysPerWeek, expected) => {
        expect(onsiteDaysProblem(draft({ workplaceType: 'hybrid', onsiteDaysPerWeek }))).toBe(
            expected,
        )
    })

    it.each([
        ['1', null],
        ['120', null],
        ['', null],
        ['0', 'A whole number from 1 to 120'],
        ['121', 'A whole number from 1 to 120'],
        ['1.5', 'A whole number from 1 to 120'],
    ])('contract length %j', (contractLengthMonths, expected) => {
        expect(
            contractLengthProblem(draft({ engagementType: 'contract', contractLengthMonths })),
        ).toBe(expected)
    })

    it.each([
        ['0', null],
        ['100', null],
        ['', null],
        ['101', 'A whole number from 0 to 100'],
        ['-5', 'A whole number from 0 to 100'],
        ['12.5', 'A whole number from 0 to 100'],
    ])('travel %j', (travelPercent, expected) => {
        expect(travelProblem(draft({ travelPercent }))).toBe(expected)
    })

    it('ignores a hidden field', () => {
        const hidden = draft({
            workplaceType: 'remote',
            onsiteDaysPerWeek: '99',
            engagementType: 'permanent',
            contractLengthMonths: '999',
        })
        expect(jobListingDraftProblem(hidden)).toBeNull()
    })

    it('names the field in the draft problem', () => {
        expect(
            jobListingDraftProblem(draft({ workplaceType: 'hybrid', onsiteDaysPerWeek: '9' })),
        ).toBe('Onsite days: A whole number from 0 to 7')
        expect(
            jobListingDraftProblem(
                draft({ engagementType: 'contract', contractLengthMonths: '0' }),
            ),
        ).toBe('Contract length: A whole number from 1 to 120')
        expect(jobListingDraftProblem(draft({ travelPercent: '150' }))).toBe(
            'Travel: A whole number from 0 to 100',
        )
    })

    it('passes a complete draft', () => {
        expect(jobListingDraftProblem(draft())).toBeNull()
    })
})

describe('sameListingDraft', () => {
    it('treats a number and its string as the same', () => {
        expect(
            sameListingDraft(draft({ onsiteDaysPerWeek: 3 }), draft({ onsiteDaysPerWeek: '3' })),
        ).toBe(true)
    })

    it('sees any field change', () => {
        const base = draft()
        for (const key of Object.keys(base) as (keyof JobListingDraft)[]) {
            const edited = { ...base, [key]: key.endsWith('Id') ? 'other' : 'changed' }
            expect(sameListingDraft(edited, base), key).toBe(false)
        }
    })
})
