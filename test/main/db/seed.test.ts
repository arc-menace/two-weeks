// The demo data the app writes into a fresh dev database. It goes through the
// handlers, so a handler change that breaks it fails here instead of on the
// next fresh database.
import { describe, expect, it } from 'vitest'
import { getDb } from '../../../src/db'
import { isDatabaseEmpty, seedIfEmpty } from '../../../src/db/seed'
import { seedMarketingData } from '../../../src/db/seed/marketing'
import { GetAllApplicationTrackers } from '../../../src/main/handlers/applicationTrackerHandler'
import { GetAllCompanies } from '../../../src/main/handlers/companyHandler'
import { GetAllContacts } from '../../../src/main/handlers/contactHandler'
import { GetAllJobSearches } from '../../../src/main/handlers/jobSearchHandler'
import { GetAllWorkExperiences } from '../../../src/main/handlers/workExperienceHandler'
import { ALL_TABLES, setupTestDb } from '../helpers/db'
import { isoDaysFromNow, makeCompany, makeUser } from '../helpers/factories'

setupTestDb()

async function rowCounts() {
    return Promise.all(ALL_TABLES.map(async (t) => (await getDb().select().from(t)).length))
}

describe('isDatabaseEmpty', () => {
    it('is true for a fresh database', async () => {
        expect(await isDatabaseEmpty()).toBe(true)
    })

    it('counts a lone user row', async () => {
        await makeUser()
        expect(await isDatabaseEmpty()).toBe(false)
    })

    it('counts soft-deleted rows, so a cleared-out database is not re-seeded', async () => {
        await makeCompany({ objectDeleted: isoDaysFromNow(-1) })
        expect(await isDatabaseEmpty()).toBe(false)
    })
})

describe('seedIfEmpty', () => {
    it('seeds once, then leaves the database alone', async () => {
        expect(await seedIfEmpty()).toBe(true)
        const counts = await rowCounts()

        expect(await seedIfEmpty()).toBe(false)
        expect(await rowCounts()).toEqual(counts)
    })

    it('writes data every list read can load', async () => {
        await seedIfEmpty()

        expect(await GetAllJobSearches()).toHaveLength(5)
        // Listings have no list read; the tracker read hydrates them.
        for (const read of [
            GetAllCompanies,
            GetAllApplicationTrackers,
            GetAllWorkExperiences,
            GetAllContacts,
        ]) {
            expect((await read()).length, read.name).toBeGreaterThan(0)
        }
    })

    it('gives every tracker at least one timeline step', async () => {
        await seedIfEmpty()
        for (const tracker of await GetAllApplicationTrackers()) {
            expect(tracker.statuses.length, tracker.id).toBeGreaterThan(0)
        }
    })
})

describe('seedMarketingData', () => {
    it('writes one search with a timeline on every application', async () => {
        await seedIfEmpty(seedMarketingData)

        expect(await GetAllJobSearches()).toHaveLength(1)
        const trackers = await GetAllApplicationTrackers()
        expect(trackers.length).toBeGreaterThan(0)
        for (const tracker of trackers) {
            expect(tracker.statuses.length, tracker.id).toBeGreaterThan(0)
        }
    })

    // Real employers in a screenshot read as endorsements, and a real domain would let the logo
    // lookup pull a real logo in.
    it('only names companies on the reserved .example domain', async () => {
        await seedIfEmpty(seedMarketingData)
        for (const company of await GetAllCompanies()) {
            expect(new URL(company.url!).hostname, company.name).toMatch(/\.example$/)
        }
    })

    it('stores profiles the app can read, so the company page skips the lookup', async () => {
        await seedIfEmpty(seedMarketingData)
        const withProfile = (await GetAllCompanies()).filter((c) => c.profile)
        expect(withProfile.map((c) => c.name).sort()).toEqual(['Kitepay', 'Larchmere Labs'])
        for (const company of withProfile) expect(company.profileFetchedAt).not.toBeNull()
    })
})
