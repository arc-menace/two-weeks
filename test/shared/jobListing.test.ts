import { describe, expect, it } from 'vitest'
import type { JobListing } from '../../src/models'
import { jobListingUpdateOf } from '../../src/shared/jobListing'

describe('jobListingUpdateOf', () => {
    it('copies each skill rather than passing the original', () => {
        const skill = { name: 'Go', years: 3 }
        const listing = { skills: [skill], company: null, hirer: null, compensation: null }
        const update = jobListingUpdateOf(listing as unknown as JobListing)
        expect(update.skills).toEqual([skill])
        expect(update.skills[0]).not.toBe(skill)
    })

    const held = { skills: [], company: null, hirer: null, compensation: null }

    it('leaves the description out when the listing has none loaded (sc-474)', () => {
        expect(jobListingUpdateOf(held as unknown as JobListing)).not.toHaveProperty('description')
    })

    it.each(['Text.', null])('sends a description it is given, null included: %j', (text) => {
        const listing = { ...held, description: text } as unknown as JobListing
        expect(jobListingUpdateOf(listing)).toHaveProperty('description', text)
    })
})
