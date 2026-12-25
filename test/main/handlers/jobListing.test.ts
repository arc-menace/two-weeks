import { describe, expect, it } from 'vitest'
import {
    CreateApplication,
    GetAllApplicationTrackers,
    GetApplicationTracker,
} from '../../../src/main/handlers/applicationTrackerHandler'
import { jobListingUpdateOf } from '../../../src/shared/jobListing'
import { getDb } from '../../../src/db'
import * as schema from '../../../src/db/schema'
import {
    GetJobListing,
    GetJobListingDescription,
    SaveJobListingWithPay,
    UpdateJobListing,
} from '../../../src/main/handlers/jobListingHandler'
import { AppError } from '../../../src/main/handlers/shared'
import type { NewJobListing } from '../../../src/models'
import { setupTestDb } from '../helpers/db'
import {
    isoDaysFromNow,
    makeCompany,
    makeCompensation,
    makeJobListing,
    makeJobSearch,
} from '../helpers/factories'

setupTestDb()

function newListing(overrides: Partial<NewJobListing> = {}): NewJobListing {
    return {
        jobTitle: 'Platform Engineer',
        companyId: null,
        hirerId: null,
        description: 'Keeps the lights on.',
        jobListingUrl: 'https://acme.example/jobs/2',
        datePosted: new Date('2026-09-15T00:00:00.000Z'),
        employmentType: 'fullTime',
        engagementType: 'contract',
        contractLengthMonths: 6,
        workplaceType: 'hybrid',
        onsiteDaysPerWeek: 2,
        location: 'Austin, TX',
        travelPercent: 25,
        seniority: 'senior',
        companyLocationId: null,
        skills: [
            { name: 'Go', years: 3 },
            { name: 'Terraform', years: null },
        ],
        compensationId: null,
        ...overrides,
    }
}

/** Listings are only created with their application. Resolves to the listing's id. */
async function CreateJobListing(input: NewJobListing) {
    const trackerId = await CreateApplication({
        jobSearchId: (await makeJobSearch()).id,
        jobListing: input,
    })
    const tracker = await GetApplicationTracker(trackerId)
    if (!tracker) throw new Error(`tracker ${trackerId} not live`)
    return tracker.jobListing.id
}

async function live(id: string) {
    const listing = await GetJobListing(id)
    if (!listing) throw new Error(`listing ${id} not live`)
    return listing
}

describe('creating a listing', () => {
    it('round-trips every field and hydrates company and pay', async () => {
        const company = await makeCompany()
        const pay = await makeCompensation()
        const input = newListing({ companyId: company.id, compensationId: pay.id })

        const listing = await live(await CreateJobListing(input))

        const { companyId: _c, hirerId: _h, compensationId: _p, description, ...fields } = input
        expect(listing).toMatchObject(fields)
        expect(await GetJobListingDescription(listing.id)).toBe(description)
        expect(listing.company?.id).toBe(company.id)
        expect(listing.compensation?.id).toBe(pay.id)
    })

    it('hydrates the hirer separately from the company', async () => {
        const company = await makeCompany({ name: 'Employer' })
        const agency = await makeCompany({ name: 'Agency' })
        const listing = await live(
            await CreateJobListing(newListing({ companyId: company.id, hirerId: agency.id })),
        )
        expect(listing.company?.name).toBe('Employer')
        expect(listing.hirer?.name).toBe('Agency')
    })

    it('carries only the id and name of the company and hirer', async () => {
        const company = await makeCompany({ name: 'Employer', url: 'https://employer.example' })
        const agency = await makeCompany({ name: 'Agency' })
        const listing = await live(
            await CreateJobListing(newListing({ companyId: company.id, hirerId: agency.id })),
        )
        expect(listing.company).toStrictEqual({ id: company.id, name: 'Employer' })
        expect(listing.hirer).toStrictEqual({ id: agency.id, name: 'Agency' })
    })

    it.each([
        ['a missing company', () => Promise.resolve({ companyId: crypto.randomUUID() })],
        [
            'a deleted company',
            async () => ({
                companyId: (await makeCompany({ objectDeleted: isoDaysFromNow(-1) })).id,
            }),
        ],
        [
            'a deleted hirer',
            async () => ({
                hirerId: (await makeCompany({ objectDeleted: isoDaysFromNow(-1) })).id,
            }),
        ],
        [
            'a deleted compensation',
            async () => ({
                compensationId: (await makeCompensation({ objectDeleted: isoDaysFromNow(-1) })).id,
            }),
        ],
    ])('refuses %s with an AppError', async (_label, link) => {
        await expect(CreateJobListing(newListing(await link()))).rejects.toThrow(AppError)
    })

    it('refuses a compensation another live listing already owns', async () => {
        const pay = await makeCompensation()
        await makeJobListing({ compensationId: pay.id })
        await expect(CreateJobListing(newListing({ compensationId: pay.id }))).rejects.toThrow(
            /already belongs to jobListing/,
        )
    })
})

describe('listing field validation', () => {
    it('keeps a type value outside the known lists', async () => {
        const listing = await live(await CreateJobListing(newListing({ employmentType: 'gig' })))
        expect(listing.employmentType).toBe('gig')
    })

    it('keeps a seniority outside the known list', async () => {
        const listing = await live(await CreateJobListing(newListing({ seniority: 'fellow' })))
        expect(listing.seniority).toBe('fellow')
    })

    it('saves travel from 0 to 100', async () => {
        for (const travelPercent of [0, 100]) {
            const listing = await live(await CreateJobListing(newListing({ travelPercent })))
            expect(listing.travelPercent).toBe(travelPercent)
        }
    })

    it('saves a skill asking for 0 years as asking for none (sc-171)', async () => {
        const skills = [{ name: 'Go', years: 0 }]
        const listing = await live(await CreateJobListing(newListing({ skills })))
        expect(listing.skills).toEqual([{ name: 'Go', years: null }])
    })

    const invalid: [string, Partial<NewJobListing>][] = [
        ['eight onsite days', { onsiteDaysPerWeek: 8 }],
        ['fractional onsite days', { onsiteDaysPerWeek: 2.5 }],
        ['a zero-month contract', { contractLengthMonths: 0 }],
        ['travel over 100%', { travelPercent: 101 }],
        ['negative travel', { travelPercent: -1 }],
        ['fractional travel', { travelPercent: 2.5 }],
        ['an empty job title', { jobTitle: '' }],
        ['a whitespace job title', { jobTitle: '   ' }],
        // A renderer can send anything, so a non-string is checked rather than left to the driver.
        ['a non-string job title', { jobTitle: 42 as unknown as string }],
    ]

    it.each(invalid)('create refuses %s and writes nothing', async (_label, fields) => {
        await expect(CreateJobListing(newListing(fields))).rejects.toThrow(AppError)
        expect(await getDb().select().from(schema.jobListingTable)).toEqual([])
    })

    it.each(invalid)('update refuses %s', async (_label, fields) => {
        const listing = jobListingUpdateOf(await live((await makeJobListing()).id))
        await expect(UpdateJobListing({ ...listing, ...fields })).rejects.toThrow(AppError)
    })
})

describe('UpdateJobListing', () => {
    const newCompany = {
        name: 'Fresh Co',
        url: null,
        description: null,
        phone: null,
        reviewsUrl: null,
        reviewsRating: null,
    }

    it('trims the job title', async () => {
        const listing = jobListingUpdateOf(await live((await makeJobListing()).id))
        const updated = await UpdateJobListing({ ...listing, jobTitle: '  Staff Engineer ' })
        expect(updated.jobTitle).toBe('Staff Engineer')
    })

    it('lets a listing send back the compensation it already owns', async () => {
        const pay = await makeCompensation()
        const listing = await makeJobListing({ compensationId: pay.id })
        const updated = await UpdateJobListing({
            ...jobListingUpdateOf(await live(listing.id)),
            jobTitle: 'Renamed',
        })
        expect(updated.jobTitle).toBe('Renamed')
        expect(updated.compensation?.id).toBe(pay.id)
    })

    it("refuses to take another listing's compensation", async () => {
        const pay = await makeCompensation()
        await makeJobListing({ compensationId: pay.id })
        const thief = await makeJobListing()
        await expect(
            UpdateJobListing({
                ...jobListingUpdateOf(await live(thief.id)),
                compensationId: pay.id,
            }),
        ).rejects.toThrow(AppError)
    })

    it('makes newCompany and newHirer in the same write and links them', async () => {
        const listing = await makeJobListing()
        const updated = await UpdateJobListing({
            ...jobListingUpdateOf(await live(listing.id)),
            newCompany: { ...newCompany, name: 'Maker' },
            newHirer: { ...newCompany, name: 'Agency' },
        })
        expect(updated.company?.name).toBe('Maker')
        expect(updated.hirer?.name).toBe('Agency')
    })

    it('leaves no company behind when the listing write is refused', async () => {
        const listing = await makeJobListing()
        await expect(
            UpdateJobListing({
                ...jobListingUpdateOf(await live(listing.id)),
                hirerId: 'no-such-company',
                newCompany,
            }),
        ).rejects.toThrow(AppError)
        expect(await getDb().select().from(schema.companyTable)).toEqual([])
    })

    it('re-points the company and returns the hydrated result', async () => {
        const before = await makeCompany({ name: 'Before' })
        const after = await makeCompany({ name: 'After' })
        const listing = await makeJobListing({ companyId: before.id })
        const updated = await UpdateJobListing({
            ...jobListingUpdateOf(await live(listing.id)),
            companyId: after.id,
        })
        expect(updated.company?.name).toBe('After')
    })

    it('clears the company and nullable fields', async () => {
        const company = await makeCompany()
        const listing = await makeJobListing({ companyId: company.id })
        const updated = await UpdateJobListing({
            ...jobListingUpdateOf(await live(listing.id)),
            companyId: null,
            description: null,
            datePosted: null,
        })
        expect(updated).toMatchObject({ company: null, datePosted: null })
        expect(await GetJobListingDescription(listing.id)).toBeNull()
    })
})

describe('the description (sc-474)', () => {
    const withDescription = () => CreateJobListing(newListing({ description: 'Long words.' }))

    it('is left out of every listing read', async () => {
        const id = await withDescription()
        const [tracker] = await GetAllApplicationTrackers()
        expect(tracker?.jobListing).not.toHaveProperty('description')
        expect(await live(id)).not.toHaveProperty('description')
        const updated = await UpdateJobListing(jobListingUpdateOf(await live(id)))
        expect(updated).not.toHaveProperty('description')
    })

    it('is read on its own', async () => {
        expect(await GetJobListingDescription(await withDescription())).toBe('Long words.')
    })

    it('reads as null for a listing that is not there', async () => {
        expect(await GetJobListingDescription(crypto.randomUUID())).toBeNull()
    })

    it('is kept by an update that leaves it out', async () => {
        const id = await withDescription()
        await UpdateJobListing({ ...jobListingUpdateOf(await live(id)), jobTitle: 'Renamed' })
        expect(await GetJobListingDescription(id)).toBe('Long words.')
    })

    it('is kept by a save with pay that leaves it out', async () => {
        const id = await withDescription()
        await SaveJobListingWithPay(jobListingUpdateOf(await live(id)), null)
        expect(await GetJobListingDescription(id)).toBe('Long words.')
    })

    it('is written by an update that sends it', async () => {
        const id = await withDescription()
        await UpdateJobListing({ ...jobListingUpdateOf(await live(id)), description: 'New.' })
        expect(await GetJobListingDescription(id)).toBe('New.')
    })
})
