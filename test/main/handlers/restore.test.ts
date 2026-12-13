// What each restore handler brings back, and what it refuses. Restore is the
// delete in reverse (see restoreDeleted in main/handlers/shared.ts); cascade.test.ts covers
// the delete side.
import { describe, expect, it } from 'vitest'
import * as schema from '../../../src/db/schema'
import {
    DeleteApplicationTracker,
    GetApplicationTracker,
    RestoreApplicationTracker,
} from '../../../src/main/handlers/applicationTrackerHandler'
import {
    DeleteApplicationTrackerStatus,
    GetApplicationTrackerStatus,
    GetApplicationTrackerStatusesForTracker,
    RestoreApplicationTrackerStatus,
} from '../../../src/main/handlers/applicationTrackerStatusHandler'
import {
    DeleteApplicationStatusOption,
    GetAllApplicationStatusOptions,
    RestoreApplicationStatusOption,
} from '../../../src/main/handlers/applicationStatusOptionHandler'
import { RestoreCompany } from '../../../src/main/handlers/companyHandler'
import { DeleteCompensation, GetCompensation } from '../../../src/main/handlers/compensationHandler'
import { GetJobListing } from '../../../src/main/handlers/jobListingHandler'
import { RestoreCompensationInto } from '../../../src/main/handlers/payRestoreHandler'
import {
    CreateProConRule,
    DeleteProConRule,
    GetAllProConRules,
    RestoreProConRule,
} from '../../../src/main/handlers/proConRuleHandler'
import { DeleteJobSearch, RestoreJobSearch } from '../../../src/main/handlers/jobSearchHandler'
import { DeleteContact, RestoreContact } from '../../../src/main/handlers/contactHandler'
import {
    DeleteWorkExperience,
    RestoreWorkExperience,
} from '../../../src/main/handlers/workExperienceHandler'
import { RestoreJournalEntry } from '../../../src/main/handlers/journalEntryHandler'
import {
    CreateWorkExperienceReference,
    RestoreWorkExperienceReference,
} from '../../../src/main/handlers/workExperienceReferenceHandler'
import { AppError } from '../../../src/main/handlers/shared'
import { compareStatuses } from '../../../src/shared/applicationStatus'
import { setupTestDb, writableDb } from '../helpers/db'
import {
    isoDaysFromNow,
    makeApplicationContact,
    makeApplicationStatusOption,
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

describe('restoring a cascade', () => {
    it('brings back an application with its listing, pay, steps and pros/cons', async () => {
        const pay = await makeCompensation()
        const item = await makeCompensationItem({ compensationId: pay.id })
        const listing = await makeJobListing({ compensationId: pay.id })
        const tracker = await makeApplicationTracker({ jobListingId: listing.id })
        const status = await makeApplicationTrackerStatus({ applicationTrackerId: tracker.id })
        const [proCon] = await writableDb()
            .insert(schema.applicationProConTable)
            .values({ applicationTrackerId: tracker.id, side: 'pro', title: 'Remote', weight: 3 })
            .returning()
        await DeleteApplicationTracker(tracker.id)

        expect(await RestoreApplicationTracker(tracker.id)).toBe(true)

        expect(await deletedAt(schema.applicationTrackerTable, tracker.id)).toBeNull()
        expect(await deletedAt(schema.jobListingTable, listing.id)).toBeNull()
        expect(await deletedAt(schema.compensationTable, pay.id)).toBeNull()
        expect(await deletedAt(schema.compensationItemTable, item.id)).toBeNull()
        expect(await deletedAt(schema.applicationTrackerStatusTable, status.id)).toBeNull()
        expect(await deletedAt(schema.applicationProConTable, proCon!.id)).toBeNull()
    })

    it('leaves a row deleted on its own before the cascade deleted', async () => {
        const tracker = await makeApplicationTracker()
        const earlier = isoDaysFromNow(-3)
        const gone = await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            objectDeleted: earlier,
        })
        await DeleteApplicationTracker(tracker.id)

        await RestoreApplicationTracker(tracker.id)

        expect(await deletedAt(schema.applicationTrackerStatusTable, gone.id)).toBe(earlier)
    })

    it('brings back its people, except a contact deleted since', async () => {
        const tracker = await makeApplicationTracker()
        const kept = await makeApplicationContact({ applicationTrackerId: tracker.id })
        const orphaned = await makeApplicationContact({ applicationTrackerId: tracker.id })
        await DeleteApplicationTracker(tracker.id)
        await DeleteContact(orphaned.contactId)

        await RestoreApplicationTracker(tracker.id)

        expect(await deletedAt(schema.applicationContactTable, kept.id)).toBeNull()
        expect(await deletedAt(schema.applicationContactTable, orphaned.id)).not.toBeNull()
        expect((await GetApplicationTracker(tracker.id))?.contacts.map((c) => c.id)).toEqual([
            kept.id,
        ])
    })

    it("brings back a search's applications, except one deleted before it and links to contacts deleted since", async () => {
        await makeJobSearch() // spare, since the last search can't be deleted
        const search = await makeJobSearch()
        const tracker = await makeApplicationTracker({ jobSearchId: search.id })
        const status = await makeApplicationTrackerStatus({ applicationTrackerId: tracker.id })
        const earlier = isoDaysFromNow(-3)
        const gone = await makeApplicationTracker({
            jobSearchId: search.id,
            objectDeleted: earlier,
        })
        const kept = await makeApplicationContact({ applicationTrackerId: tracker.id })
        const orphaned = await makeApplicationContact({ applicationTrackerId: tracker.id })
        await DeleteJobSearch(search.id)
        await DeleteContact(orphaned.contactId)

        expect(await RestoreJobSearch(search.id)).toBe(true)

        expect(await deletedAt(schema.jobSearchTable, search.id)).toBeNull()
        expect(await deletedAt(schema.applicationTrackerTable, tracker.id)).toBeNull()
        expect(await deletedAt(schema.applicationTrackerStatusTable, status.id)).toBeNull()
        expect(await deletedAt(schema.applicationTrackerTable, gone.id)).toBe(earlier)
        expect(await deletedAt(schema.applicationContactTable, kept.id)).toBeNull()
        expect(await deletedAt(schema.applicationContactTable, orphaned.id)).not.toBeNull()
    })

    it("brings back a work experience's entries and references", async () => {
        const experience = await makeWorkExperience()
        const entry = await makeJournalEntry({ workExperienceId: experience.id })
        const reference = await makeWorkExperienceReference({ workExperienceId: experience.id })
        await DeleteWorkExperience(experience.id)

        expect(await RestoreWorkExperience(experience.id)).toBe(true)

        expect(await deletedAt(schema.journalEntryTable, entry.id)).toBeNull()
        expect(await deletedAt(schema.workExperienceReferenceTable, reference.id)).toBeNull()
    })

    it('leaves out a reference to a contact deleted since', async () => {
        const experience = await makeWorkExperience()
        const reference = await makeWorkExperienceReference({ workExperienceId: experience.id })
        await DeleteWorkExperience(experience.id)
        await DeleteContact(reference.contactId)

        await RestoreWorkExperience(experience.id)

        expect(await deletedAt(schema.workExperienceReferenceTable, reference.id)).not.toBeNull()
    })
})

describe('what a restore refuses', () => {
    it('returns false for a live row and a missing id', async () => {
        const company = await makeCompany()
        expect(await RestoreCompany(company.id)).toBe(false)
        expect(await RestoreCompany(crypto.randomUUID())).toBe(false)
    })

    it('throws for a step whose application was deleted after it', async () => {
        const status = await makeApplicationTrackerStatus()
        await DeleteApplicationTrackerStatus(status.id)
        await DeleteApplicationTracker(status.applicationTrackerId)

        await expect(RestoreApplicationTrackerStatus(status.id)).rejects.toThrow(AppError)
        expect(await deletedAt(schema.applicationTrackerStatusTable, status.id)).not.toBeNull()
    })

    it('throws for an entry whose experience is deleted, but not for one with none', async () => {
        const experience = await makeWorkExperience({ objectDeleted: isoDaysFromNow(-1) })
        const owned = await makeJournalEntry({
            workExperienceId: experience.id,
            objectDeleted: isoDaysFromNow(-2),
        })
        const loose = await makeJournalEntry({ objectDeleted: isoDaysFromNow(-2) })

        await expect(RestoreJournalEntry(owned.id)).rejects.toThrow(AppError)
        expect(await RestoreJournalEntry(loose.id)).toBe(true)
    })
})

describe('RestoreApplicationTrackerStatus', () => {
    async function order(trackerId: string) {
        const steps = await GetApplicationTrackerStatusesForTracker(trackerId)
        return steps.sort(compareStatuses).map((s) => s.status)
    }

    it('puts a step back in its old slot', async () => {
        const tracker = await makeApplicationTracker()
        const applicationTrackerId = tracker.id
        await makeApplicationTrackerStatus({ applicationTrackerId, status: 'A', position: 'a0' })
        const b = await makeApplicationTrackerStatus({
            applicationTrackerId,
            status: 'B',
            position: 'a1',
            objectDeleted: isoDaysFromNow(-1),
        })
        await makeApplicationTrackerStatus({ applicationTrackerId, status: 'C', position: 'a2' })

        expect(await RestoreApplicationTrackerStatus(b.id)).toBe(true)

        expect(await order(applicationTrackerId)).toEqual(['A', 'B', 'C'])
    })

    it('puts it after the step it followed, though a move renumbered the rest', async () => {
        const tracker = await makeApplicationTracker()
        const applicationTrackerId = tracker.id
        // A B C D, then B deleted and D moved first.
        await makeApplicationTrackerStatus({ applicationTrackerId, status: 'D', position: 'a0' })
        const a = await makeApplicationTrackerStatus({
            applicationTrackerId,
            status: 'A',
            position: 'a1',
        })
        await makeApplicationTrackerStatus({ applicationTrackerId, status: 'C', position: 'a2' })
        const b = await makeApplicationTrackerStatus({
            applicationTrackerId,
            status: 'B',
            position: 'a1',
            objectDeleted: isoDaysFromNow(-1),
        })

        await RestoreApplicationTrackerStatus(b.id, a.id)

        expect(await order(applicationTrackerId)).toEqual(['D', 'A', 'B', 'C'])
    })

    it('puts it first when it was first', async () => {
        const tracker = await makeApplicationTracker()
        const applicationTrackerId = tracker.id
        await makeApplicationTrackerStatus({ applicationTrackerId, status: 'A', position: 'a0' })
        const b = await makeApplicationTrackerStatus({
            applicationTrackerId,
            status: 'B',
            position: 'a3',
            objectDeleted: isoDaysFromNow(-1),
        })

        await RestoreApplicationTrackerStatus(b.id, null)

        expect(await order(applicationTrackerId)).toEqual(['B', 'A'])
    })

    it('places it by date when its old slot would put dates out of order', async () => {
        const tracker = await makeApplicationTracker()
        const applicationTrackerId = tracker.id
        const day = (n: number) => isoDaysFromNow(n - 10)
        await makeApplicationTrackerStatus({
            applicationTrackerId,
            status: 'A',
            eventDate: day(1),
            position: 'a0',
        })
        // Added on day 1 after B was deleted, so it took B's number.
        await makeApplicationTrackerStatus({
            applicationTrackerId,
            status: 'N',
            eventDate: day(1),
            position: 'a1',
        })
        await makeApplicationTrackerStatus({
            applicationTrackerId,
            status: 'C',
            eventDate: day(3),
            position: 'a2',
        })
        const b = await makeApplicationTrackerStatus({
            applicationTrackerId,
            status: 'B',
            eventDate: day(2),
            position: 'a1',
            objectDeleted: isoDaysFromNow(-1),
        })

        await RestoreApplicationTrackerStatus(b.id)

        expect(await order(applicationTrackerId)).toEqual(['A', 'N', 'B', 'C'])
    })
})

describe('RestoreContact', () => {
    it('brings back its links, except on an experience deleted since', async () => {
        const contact = await makeContact()
        const kept = await makeWorkExperienceReference({ contactId: contact.id })
        const orphaned = await makeWorkExperienceReference({ contactId: contact.id })
        await DeleteContact(contact.id)
        await DeleteWorkExperience(orphaned.workExperienceId)

        expect(await RestoreContact(contact.id)).toBe(true)

        expect(await deletedAt(schema.workExperienceReferenceTable, kept.id)).toBeNull()
        expect(await deletedAt(schema.workExperienceReferenceTable, orphaned.id)).not.toBeNull()
    })

    it('brings back its application links, except on an application deleted since', async () => {
        const contact = await makeContact()
        const kept = await makeApplicationContact({ contactId: contact.id })
        const orphaned = await makeApplicationContact({ contactId: contact.id })
        await DeleteContact(contact.id)
        await DeleteApplicationTracker(orphaned.applicationTrackerId)

        await RestoreContact(contact.id)

        expect(await deletedAt(schema.applicationContactTable, kept.id)).toBeNull()
        expect(await deletedAt(schema.applicationContactTable, orphaned.id)).not.toBeNull()
    })

    it('leaves a link removed before the contact was deleted', async () => {
        const contact = await makeContact()
        const earlier = isoDaysFromNow(-3)
        const removed = await makeWorkExperienceReference({
            contactId: contact.id,
            objectDeleted: earlier,
        })
        await DeleteContact(contact.id)

        await RestoreContact(contact.id)

        expect(await deletedAt(schema.workExperienceReferenceTable, removed.id)).toBe(earlier)
    })
})

describe('RestoreWorkExperienceReference', () => {
    it('throws when its contact is deleted', async () => {
        const contact = await makeContact({ objectDeleted: isoDaysFromNow(-1) })
        const reference = await makeWorkExperienceReference({
            contactId: contact.id,
            objectDeleted: isoDaysFromNow(-2),
        })
        await expect(RestoreWorkExperienceReference(reference.id)).rejects.toThrow(AppError)
    })

    it('is false once the same person was added again, which revived the link (sc-332)', async () => {
        const removed = await makeWorkExperienceReference({ objectDeleted: isoDaysFromNow(-1) })
        await CreateWorkExperienceReference({
            workExperienceId: removed.workExperienceId,
            contactId: removed.contactId,
            relationship: null,
        })
        expect(await RestoreWorkExperienceReference(removed.id)).toBe(false)
    })
})

// Removing pay unlinks the package first, so the restore links it back in the same write.
describe('RestoreCompensationInto', () => {
    it('brings a package back onto its listing with its items, except one removed before', async () => {
        const pay = await makeCompensation()
        const item = await makeCompensationItem({ compensationId: pay.id })
        const removed = await makeCompensationItem({
            compensationId: pay.id,
            objectDeleted: isoDaysFromNow(-1),
        })
        const listing = await makeJobListing()
        await DeleteCompensation(pay.id)

        expect(await RestoreCompensationInto({ listingId: listing.id }, pay.id)).toBe(true)

        expect((await GetJobListing(listing.id))?.compensation?.id).toBe(pay.id)
        expect((await GetCompensation(pay.id))?.items.map((i) => i.id)).toEqual([item.id])
        expect(await deletedAt(schema.compensationItemTable, removed.id)).not.toBeNull()
    })

    it("links a step's offer back, setting its offer-or-counter flag only when given", async () => {
        const pay = await makeCompensation()
        const step = await makeApplicationTrackerStatus({
            status: 'Offer',
            kind: 'offer',
            compensationFromCompany: true,
        })
        await DeleteCompensation(pay.id)

        await RestoreCompensationInto({ stepId: step.id, fromCompany: false }, pay.id)
        const restored = await GetApplicationTrackerStatus(step.id)
        expect(restored?.compensation?.id).toBe(pay.id)
        expect(restored?.compensationFromCompany).toBe(false)

        const kept = await makeCompensation()
        const other = await makeApplicationTrackerStatus({
            status: 'Counter',
            kind: 'counter',
            compensationFromCompany: false,
        })
        await DeleteCompensation(kept.id)
        await RestoreCompensationInto({ stepId: other.id }, kept.id)
        expect((await GetApplicationTrackerStatus(other.id))?.compensationFromCompany).toBe(false)
    })

    it('leaves the package deleted when its listing has other pay now', async () => {
        const pay = await makeCompensation()
        const newer = await makeCompensation()
        const listing = await makeJobListing({ compensationId: newer.id })
        await DeleteCompensation(pay.id)

        await expect(RestoreCompensationInto({ listingId: listing.id }, pay.id)).rejects.toThrow(
            `That listing has other pay now (${newer.id.slice(0, 8)}). Remove it first to restore this one.`,
        )
        expect(await deletedAt(schema.compensationTable, pay.id)).not.toBeNull()
        expect((await GetJobListing(listing.id))?.compensation?.id).toBe(newer.id)
    })

    it('leaves the package deleted when the step is gone or cannot carry pay', async () => {
        const pay = await makeCompensation()
        const gone = await makeApplicationTrackerStatus({
            kind: 'offer',
            objectDeleted: isoDaysFromNow(-1),
        })
        const applied = await makeApplicationTrackerStatus({ kind: 'applied' })
        await DeleteCompensation(pay.id)

        await expect(RestoreCompensationInto({ stepId: gone.id }, pay.id)).rejects.toThrow(AppError)
        await expect(RestoreCompensationInto({ stepId: applied.id }, pay.id)).rejects.toThrow(
            AppError,
        )
        expect(await deletedAt(schema.compensationTable, pay.id)).not.toBeNull()
    })

    it('throws for a package whose listing was deleted with its application', async () => {
        const pay = await makeCompensation()
        const listing = await makeJobListing({ compensationId: pay.id })
        const tracker = await makeApplicationTracker({ jobListingId: listing.id })
        await DeleteApplicationTracker(tracker.id)

        await expect(RestoreCompensationInto({ listingId: listing.id }, pay.id)).rejects.toThrow(
            AppError,
        )
    })

    it('returns false for a live package, linking nothing', async () => {
        const pay = await makeCompensation()
        const listing = await makeJobListing()
        expect(await RestoreCompensationInto({ listingId: listing.id }, pay.id)).toBe(false)
        expect((await GetJobListing(listing.id))?.compensation).toBeNull()
    })
})

describe('RestoreApplicationStatusOption', () => {
    it('puts a status back at its old place in the list', async () => {
        const first = await makeApplicationStatusOption({ status: 'Applied', sortOrder: 'a0' })
        const second = await makeApplicationStatusOption({ status: 'Screen', sortOrder: 'a1' })
        const third = await makeApplicationStatusOption({ status: 'Offer', sortOrder: 'a2' })
        await DeleteApplicationStatusOption(second.id)

        expect(await RestoreApplicationStatusOption(second.id)).toBe(true)

        const ids = (await GetAllApplicationStatusOptions()).map((o) => o.id)
        expect(ids).toEqual([first.id, second.id, third.id])
    })

    it('returns false for a live status and a missing id', async () => {
        expect(await RestoreApplicationStatusOption((await makeApplicationStatusOption()).id)).toBe(
            false,
        )
        expect(await RestoreApplicationStatusOption(crypto.randomUUID())).toBe(false)
    })
})

describe('RestoreProConRule', () => {
    it('brings a deleted rule back into the list', async () => {
        const id = await CreateProConRule({
            side: 'con',
            title: null,
            weight: 2,
            condition: { type: 'noBenefits' },
        })
        await DeleteProConRule(id)

        expect(await RestoreProConRule(id)).toBe(true)

        expect((await GetAllProConRules()).map((r) => r.id)).toEqual([id])
        expect(await RestoreProConRule(id)).toBe(false)
    })
})
