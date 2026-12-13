// What each delete handler stamps, and what it must leave alone. The policy is
// OWNERSHIP in src/db/ownership.ts; ownership.test.ts checks its shape.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import * as schema from '../../../src/db/schema'
import { DeleteApplicationTracker } from '../../../src/main/handlers/applicationTrackerHandler'
import { DeleteCompany, RestoreCompany } from '../../../src/main/handlers/companyHandler'
import { DeleteCompensation } from '../../../src/main/handlers/compensationHandler'
import { DeleteContact } from '../../../src/main/handlers/contactHandler'
import { GetJobListing } from '../../../src/main/handlers/jobListingHandler'
import { DeleteJobSearch } from '../../../src/main/handlers/jobSearchHandler'
import {
    DeleteWorkExperience,
    GetWorkExperience,
} from '../../../src/main/handlers/workExperienceHandler'
import { AppError } from '../../../src/main/handlers/shared'
import { setupTestDb, writableDb } from '../helpers/db'
import {
    isoDaysFromNow,
    makeApplicationContact,
    makeApplicationTracker,
    makeApplicationTrackerStatus,
    makeCompany,
    makeCompensation,
    makeCompensationItem,
    makeContact,
    makeJobListing,
    makeJobSearch,
    makeJournalEntry,
    makeWorkExperience,
    makeWorkExperienceReference,
    rawRow,
} from '../helpers/factories'

setupTestDb()

async function deletedAt(table: Parameters<typeof rawRow>[0], id: string) {
    const row = (await rawRow(table, id)) as { objectDeleted: string | null } | undefined
    if (!row) throw new Error(`no row ${id}`)
    return row.objectDeleted
}

describe('DeleteJobSearch', () => {
    // A spare search, since the last one can't be deleted (SET-27).
    beforeEach(() => makeJobSearch())

    it('stamps its trackers and their statuses with one shared timestamp', async () => {
        const search = await makeJobSearch()
        const tracker = await makeApplicationTracker({ jobSearchId: search.id })
        const status = await makeApplicationTrackerStatus({ applicationTrackerId: tracker.id })

        expect(await DeleteJobSearch(search.id)).toBe(true)

        const stamp = await deletedAt(schema.jobSearchTable, search.id)
        expect(stamp).not.toBeNull()
        expect(await deletedAt(schema.applicationTrackerTable, tracker.id)).toBe(stamp)
        expect(await deletedAt(schema.applicationTrackerStatusTable, status.id)).toBe(stamp)
    })

    it("leaves another search's trackers alone", async () => {
        const doomed = await makeJobSearch()
        const other = await makeApplicationTracker()
        await DeleteJobSearch(doomed.id)
        expect(await deletedAt(schema.applicationTrackerTable, other.id)).toBeNull()
    })

    it('keeps the original timestamp on a child that was already deleted', async () => {
        const search = await makeJobSearch()
        const earlier = isoDaysFromNow(-3)
        const tracker = await makeApplicationTracker({
            jobSearchId: search.id,
            objectDeleted: earlier,
        })
        await DeleteJobSearch(search.id)
        expect(await deletedAt(schema.applicationTrackerTable, tracker.id)).toBe(earlier)
    })
})

describe('DeleteApplicationTracker', () => {
    it("stamps its statuses, its listing and that listing's pay, but not its search", async () => {
        const company = await makeCompany()
        const pay = await makeCompensation()
        const listing = await makeJobListing({ companyId: company.id, compensationId: pay.id })
        const tracker = await makeApplicationTracker({ jobListingId: listing.id })
        const status = await makeApplicationTrackerStatus({ applicationTrackerId: tracker.id })

        await DeleteApplicationTracker(tracker.id)

        const stamp = await deletedAt(schema.applicationTrackerTable, tracker.id)
        expect(stamp).not.toBeNull()
        expect(await deletedAt(schema.applicationTrackerStatusTable, status.id)).toBe(stamp)
        expect(await deletedAt(schema.jobListingTable, listing.id)).toBe(stamp)
        expect(await deletedAt(schema.compensationTable, pay.id)).toBe(stamp)
        expect(await deletedAt(schema.jobSearchTable, tracker.jobSearchId)).toBeNull()
        expect(await deletedAt(schema.companyTable, company.id)).toBeNull()
    })

    it('stamps the listing pay, the packages on its events, and their items', async () => {
        const estimate = await makeCompensation()
        const estimateItem = await makeCompensationItem({ compensationId: estimate.id })
        const listing = await makeJobListing({ compensationId: estimate.id })
        const tracker = await makeApplicationTracker({ jobListingId: listing.id })
        const offer = await makeCompensation()
        const offerItem = await makeCompensationItem({ compensationId: offer.id })
        await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            compensationId: offer.id,
        })

        await DeleteApplicationTracker(tracker.id)

        const stamp = await deletedAt(schema.applicationTrackerTable, tracker.id)
        for (const [table, id] of [
            [schema.compensationTable, estimate.id],
            [schema.compensationItemTable, estimateItem.id],
            [schema.compensationTable, offer.id],
            [schema.compensationItemTable, offerItem.id],
        ] as const) {
            expect(await deletedAt(table, id)).toBe(stamp)
        }
    })
})

describe('DeleteCompany', () => {
    it('leaves listings, experiences and contacts, which then read a null company', async () => {
        const company = await makeCompany()
        const listing = await makeJobListing({ companyId: company.id, hirerId: company.id })
        const experience = await makeWorkExperience({ companyId: company.id })
        const contact = await makeContact({ companyId: company.id })

        await DeleteCompany(company.id)

        expect(await deletedAt(schema.jobListingTable, listing.id)).toBeNull()
        expect(await deletedAt(schema.workExperienceTable, experience.id)).toBeNull()
        expect(await deletedAt(schema.contactTable, contact.id)).toBeNull()
        expect((await GetJobListing(listing.id))?.company).toBeNull()
        expect((await GetWorkExperience(experience.id))?.company).toBeNull()
    })

    it('moves listings to another company, as company and as agency', async () => {
        const [from, to, other] = [await makeCompany(), await makeCompany(), await makeCompany()]
        const atCompany = await makeJobListing({ companyId: from.id, hirerId: other.id })
        const viaAgency = await makeJobListing({ companyId: other.id, hirerId: from.id })
        // The agency would be the company itself, so it is cleared.
        const sameAsCompany = await makeJobListing({ companyId: to.id, hirerId: from.id })
        const contact = await makeContact({ companyId: from.id })

        const deletion = await DeleteCompany(from.id, to.id)

        expect(deletion?.companyListingIds).toEqual([atCompany.id])
        expect(deletion?.hirerListingIds.sort()).toEqual([viaAgency.id, sameAsCompany.id].sort())
        const read = async (id: string) => {
            const l = await GetJobListing(id)
            return [l?.company?.id ?? null, l?.hirer?.id ?? null]
        }
        expect(await read(atCompany.id)).toEqual([to.id, other.id])
        expect(await read(viaAgency.id)).toEqual([other.id, to.id])
        expect(await read(sameAsCompany.id)).toEqual([to.id, null])
        expect((await rawRow(schema.contactTable, contact.id))?.companyId).toBe(from.id)
    })

    it('moves them back on restore', async () => {
        const [from, to] = [await makeCompany(), await makeCompany()]
        const atCompany = await makeJobListing({ companyId: from.id })
        const sameAsCompany = await makeJobListing({ companyId: to.id, hirerId: from.id })

        const deletion = await DeleteCompany(from.id, to.id)
        expect(await RestoreCompany(from.id, deletion)).toBe(true)

        expect((await rawRow(schema.jobListingTable, atCompany.id))?.companyId).toBe(from.id)
        expect((await rawRow(schema.jobListingTable, sameAsCompany.id))?.hirerId).toBe(from.id)
    })

    it('leaves a listing moved again since in place on restore', async () => {
        const [from, to, later] = [await makeCompany(), await makeCompany(), await makeCompany()]
        const listing = await makeJobListing({ companyId: from.id })
        const deletion = await DeleteCompany(from.id, to.id)
        await writableDb()
            .update(schema.jobListingTable)
            .set({ companyId: later.id })
            .where(eq(schema.jobListingTable.id, listing.id))

        await RestoreCompany(from.id, deletion)

        expect((await rawRow(schema.jobListingTable, listing.id))?.companyId).toBe(later.id)
    })

    it('refuses to move to itself or a deleted company, changing nothing', async () => {
        const [from, gone] = [await makeCompany(), await makeCompany()]
        const listing = await makeJobListing({ companyId: from.id })
        await DeleteCompany(gone.id)

        await expect(DeleteCompany(from.id, from.id)).rejects.toThrow(AppError)
        await expect(DeleteCompany(from.id, gone.id)).rejects.toThrow(AppError)

        expect(await deletedAt(schema.companyTable, from.id)).toBeNull()
        expect((await rawRow(schema.jobListingTable, listing.id))?.companyId).toBe(from.id)
    })

    it('returns null for a missing or deleted company', async () => {
        const company = await makeCompany()
        await DeleteCompany(company.id)
        expect(await DeleteCompany(company.id)).toBeNull()
        expect(await DeleteCompany(crypto.randomUUID())).toBeNull()
    })
})

describe('DeleteWorkExperience', () => {
    it('stamps its entries and reference links, not the contacts or company', async () => {
        const company = await makeCompany()
        const experience = await makeWorkExperience({ companyId: company.id })
        const entry = await makeJournalEntry({ workExperienceId: experience.id })
        const reference = await makeWorkExperienceReference({ workExperienceId: experience.id })

        await DeleteWorkExperience(experience.id)

        const stamp = await deletedAt(schema.workExperienceTable, experience.id)
        expect(await deletedAt(schema.journalEntryTable, entry.id)).toBe(stamp)
        expect(await deletedAt(schema.workExperienceReferenceTable, reference.id)).toBe(stamp)
        expect(await deletedAt(schema.contactTable, reference.contactId)).toBeNull()
        expect(await deletedAt(schema.companyTable, company.id)).toBeNull()
    })

    it('leaves standalone entries alone', async () => {
        const experience = await makeWorkExperience()
        const standalone = await makeJournalEntry({ workExperienceId: null })
        await DeleteWorkExperience(experience.id)
        expect(await deletedAt(schema.journalEntryTable, standalone.id)).toBeNull()
    })
})

describe('DeleteContact', () => {
    it('stamps its reference links with its own timestamp, leaving the experiences', async () => {
        const contact = await makeContact()
        const first = await makeWorkExperienceReference({ contactId: contact.id })
        const second = await makeWorkExperienceReference({ contactId: contact.id })

        expect(await DeleteContact(contact.id)).toBe(true)

        const stamp = await deletedAt(schema.contactTable, contact.id)
        expect(await deletedAt(schema.workExperienceReferenceTable, first.id)).toBe(stamp)
        expect(await deletedAt(schema.workExperienceReferenceTable, second.id)).toBe(stamp)
        expect(await deletedAt(schema.workExperienceTable, first.workExperienceId)).toBeNull()
        expect((await GetWorkExperience(first.workExperienceId))?.references).toEqual([])
    })

    it('stamps its application links with its own timestamp, leaving the applications', async () => {
        const contact = await makeContact()
        const link = await makeApplicationContact({ contactId: contact.id })

        await DeleteContact(contact.id)

        const stamp = await deletedAt(schema.contactTable, contact.id)
        expect(await deletedAt(schema.applicationContactTable, link.id)).toBe(stamp)
        expect(
            await deletedAt(schema.applicationTrackerTable, link.applicationTrackerId),
        ).toBeNull()
    })

    it('returns false for a contact that is already gone', async () => {
        const contact = await makeContact({ objectDeleted: isoDaysFromNow(-1) })
        expect(await DeleteContact(contact.id)).toBe(false)
    })
})

describe('DeleteCompensation', () => {
    it('leaves the listing, which then reads a null compensation', async () => {
        const pay = await makeCompensation()
        const listing = await makeJobListing({ compensationId: pay.id })
        await DeleteCompensation(pay.id)
        expect(await deletedAt(schema.jobListingTable, listing.id)).toBeNull()
        expect((await GetJobListing(listing.id))?.compensation).toBeNull()
    })
})

describe('a second delete', () => {
    it('returns false and does not restamp the row or walk again', async () => {
        await makeJobSearch() // spare, since the last search can't be deleted
        const search = await makeJobSearch()
        const tracker = await makeApplicationTracker({ jobSearchId: search.id })
        await DeleteJobSearch(search.id)
        const stamp = await deletedAt(schema.jobSearchTable, search.id)

        expect(await DeleteJobSearch(search.id)).toBe(false)
        expect(await deletedAt(schema.jobSearchTable, search.id)).toBe(stamp)
        expect(await deletedAt(schema.applicationTrackerTable, tracker.id)).toBe(stamp)
    })
})
