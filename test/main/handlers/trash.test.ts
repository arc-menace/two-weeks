// What `trash:list` shows: deleted rows its restore can bring back now, and what each
// restore needs that the row alone can't say (sc-455).
import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { getDb } from '../../../src/db'
import * as schema from '../../../src/db/schema'
import {
    DeleteApplicationTracker,
    RestoreApplicationTracker,
} from '../../../src/main/handlers/applicationTrackerHandler'
import { DeleteApplicationTrackerStatus } from '../../../src/main/handlers/applicationTrackerStatusHandler'
import {
    DeleteCompany,
    GetCompany,
    RestoreCompany,
} from '../../../src/main/handlers/companyHandler'
import { DeleteCompensation } from '../../../src/main/handlers/compensationHandler'
import { DeleteContact } from '../../../src/main/handlers/contactHandler'
import { GetJobListing, SaveJobListingWithPay } from '../../../src/main/handlers/jobListingHandler'
import { RestoreCompensationInto } from '../../../src/main/handlers/payRestoreHandler'
import { ListTrash } from '../../../src/main/handlers/trashHandler'
import { TRASH_ENTITIES, type TrashEntity } from '../../../src/models'
import { jobListingUpdateOf } from '../../../src/shared/jobListing'
import { firstKeys } from '../../../src/shared/orderKey'
import { setupTestDb, writableDb } from '../helpers/db'
import {
    makeApplicationContact,
    makeApplicationDocument,
    makeApplicationProCon,
    makeApplicationQuestion,
    makeApplicationStatusOption,
    makeApplicationTracker,
    makeApplicationTrackerStatus,
    makeAward,
    makeCertification,
    makeCompany,
    makeCompanyLocation,
    makeCompensation,
    makeContact,
    makeEducation,
    makeJobListing,
    makeJobSearch,
    makeJournalEntry,
    makeProConRule,
    makeSkill,
    makeWorkExperience,
    makeWorkExperienceReference,
} from '../helpers/factories'

setupTestDb()

const DELETED = { objectDeleted: '2026-01-01T00:00:00.000Z' }

/** One deleted row of each table, each restorable on its own. */
const MAKERS: { [E in TrashEntity]: () => Promise<unknown> } = {
    applicationTracker: () => makeApplicationTracker(DELETED),
    applicationTrackerStatus: () => makeApplicationTrackerStatus(DELETED),
    jobSearch: () => makeJobSearch(DELETED),
    company: () => makeCompany(DELETED),
    companyLocation: () => makeCompanyLocation(DELETED),
    contact: () => makeContact(DELETED),
    applicationContact: () => makeApplicationContact(DELETED),
    applicationProCon: () => makeApplicationProCon(DELETED),
    applicationQuestion: () => makeApplicationQuestion(DELETED),
    applicationDocument: () => makeApplicationDocument(DELETED),
    workExperience: () => makeWorkExperience(DELETED),
    journalEntry: () => makeJournalEntry(DELETED),
    education: () => makeEducation(DELETED),
    certification: () => makeCertification(DELETED),
    award: () => makeAward(DELETED),
    skill: () => makeSkill(DELETED),
    workExperienceReference: () => makeWorkExperienceReference(DELETED),
    applicationStatusOption: () => makeApplicationStatusOption(DELETED),
    proConRule: () => makeProConRule(DELETED),
    compensation: async () => {
        const listing = await makeJobListing()
        await makeCompensation({
            ...DELETED,
            removedFrom: JSON.stringify({ listingId: listing.id }),
        })
    },
}

async function removePay(listingId: string) {
    const listing = (await GetJobListing(listingId))!
    return (await SaveJobListingWithPay(jobListingUpdateOf(listing), null)).removedCompensationId!
}

async function listingWithPay() {
    const pay = await makeCompensation()
    const listing = await makeJobListing({ compensationId: pay.id })
    const tracker = await makeApplicationTracker({ jobListingId: listing.id })
    return { pay, listing, tracker }
}

describe('ListTrash', () => {
    it('lists a deleted row of every table, each with a label', async () => {
        for (const make of Object.values(MAKERS)) await make()
        const entries = await ListTrash()
        expect(new Set(entries.map((e) => e.entity))).toEqual(new Set(TRASH_ENTITIES))
        for (const entry of entries) expect(entry.label, entry.entity).not.toBe('')
    })

    it('lists newest first and leaves live rows out', async () => {
        await makeCompany({ name: 'Live' })
        await makeCompany({ name: 'Old', objectDeleted: '2026-01-01T00:00:00.000Z' })
        await makeCompany({ name: 'New', objectDeleted: '2026-02-01T00:00:00.000Z' })
        expect((await ListTrash()).map((e) => e.label)).toEqual(['New', 'Old'])
    })

    it('names each contact and application by its own row, not the first one (sc-803)', async () => {
        await makeContact({ firstName: 'Live', lastName: 'One' })
        await makeContact({ firstName: 'Ann', lastName: 'Ash', ...DELETED })
        await makeContact({ firstName: 'Bo', lastName: 'Birch', ...DELETED })
        for (const [jobTitle, deleted] of [
            ['Live job', {}],
            ['First job', DELETED],
            ['Second job', DELETED],
        ] as const) {
            const listing = await makeJobListing({ jobTitle })
            await makeApplicationTracker({ jobListingId: listing.id, ...deleted })
        }
        expect((await ListTrash()).map((e) => e.label).sort()).toEqual([
            'Ann Ash',
            'Bo Birch',
            'First job',
            'Second job',
        ])
    })

    it('leaves out rows deleted with an owner, which come back with it', async () => {
        const tracker = await makeApplicationTracker()
        await makeApplicationTrackerStatus({ applicationTrackerId: tracker.id })
        await DeleteApplicationTracker(tracker.id)
        expect((await ListTrash()).map((e) => e.entity)).toEqual(['applicationTracker'])
    })

    it('shows a row deleted before its owner once the owner is back', async () => {
        const tracker = await makeApplicationTracker()
        const step = await makeApplicationTrackerStatus({ applicationTrackerId: tracker.id })
        await DeleteApplicationTrackerStatus(step.id)
        await DeleteApplicationTracker(tracker.id)
        expect((await ListTrash()).map((e) => e.entity)).toEqual(['applicationTracker'])
        await RestoreApplicationTracker(tracker.id)
        expect((await ListTrash()).map((e) => e.id)).toEqual([step.id])
    })

    it("leaves out a deleted contact's links, which its restore brings back", async () => {
        const contact = await makeContact()
        await makeApplicationContact({ contactId: contact.id })
        await makeWorkExperienceReference({ contactId: contact.id })
        await DeleteContact(contact.id)
        expect((await ListTrash()).map((e) => e.entity)).toEqual(['contact'])
    })

    it('gives the live step a deleted step goes back after, or null when it was first', async () => {
        const tracker = await makeApplicationTracker()
        const keys = firstKeys(3)
        const [a, b] = await Promise.all(
            keys.map((position) =>
                makeApplicationTrackerStatus({ applicationTrackerId: tracker.id, position }),
            ),
        )
        await DeleteApplicationTrackerStatus(b!.id)
        expect((await ListTrash())[0]).toMatchObject({ id: b!.id, afterStepId: a!.id })
        await DeleteApplicationTrackerStatus(a!.id)
        const after = Object.fromEntries((await ListTrash()).map((e) => [e.id, e.afterStepId]))
        expect(after).toEqual({ [a!.id]: null, [b!.id]: null })
    })
})

describe('pay removed by a save', () => {
    it('is listed with the slot it came out of, until its restore', async () => {
        const { listing } = await listingWithPay()
        const removed = await removePay(listing.id)
        expect(await ListTrash()).toMatchObject([
            { entity: 'compensation', id: removed, removedFrom: { listingId: listing.id } },
        ])
        await RestoreCompensationInto({ listingId: listing.id }, removed)
        const [row] = await getDb()
            .select({ removedFrom: schema.compensationTable.removedFrom })
            .from(schema.compensationTable)
            .where(eq(schema.compensationTable.id, removed))
        expect(row!.removedFrom).toBeNull()
    })

    it('is left out once its slot is deleted', async () => {
        const { listing, tracker } = await listingWithPay()
        await removePay(listing.id)
        await DeleteApplicationTracker(tracker.id)
        expect((await ListTrash()).map((e) => e.entity)).toEqual(['applicationTracker'])
    })

    it('is left out while its slot holds other pay', async () => {
        const { listing } = await listingWithPay()
        await removePay(listing.id)
        const other = await makeCompensation()
        await writableDb()
            .update(schema.jobListingTable)
            .set({ compensationId: other.id })
            .where(eq(schema.jobListingTable.id, listing.id))
        expect(await ListTrash()).toEqual([])
    })

    it('is the only deleted pay listed: a package deleted on its own has no slot', async () => {
        await DeleteCompensation((await makeCompensation()).id)
        expect(await ListTrash()).toEqual([])
    })
})

describe('a company deleted with a move-to', () => {
    it('restores from its id alone, moving its listings back', async () => {
        const [from, to] = [await makeCompany(), await makeCompany({ name: 'Other' })]
        const listing = await makeJobListing({ companyId: from.id })
        await DeleteCompany(from.id, to.id)
        expect(await RestoreCompany(from.id)).toBe(true)
        expect((await GetJobListing(listing.id))!.company?.id).toBe(from.id)
        expect(await GetCompany(from.id)).not.toHaveProperty('deletion')
    })
})
