// The startup purge of rows deleted over 30 days ago (sc-195). What matters: nothing
// still in the undo window goes, nothing live goes unless a purged row owns it, and
// no row that stays is left pointing at one that went.
import { readFile } from 'node:fs/promises'
import { eq, getTableName, is } from 'drizzle-orm'
import { SQLiteTable } from 'drizzle-orm/sqlite-core'
import { describe, expect, it } from 'vitest'
import { getDb, vacuum, writeTransaction } from '../../../src/db'
import type { DeletableTable } from '../../../src/db/ownership'
import { PURGE_AFTER_DAYS, purgeDeleted } from '../../../src/db/purge'
import * as schema from '../../../src/db/schema'
import {
    DeleteApplicationTracker,
    RestoreApplicationTracker,
} from '../../../src/main/handlers/applicationTrackerHandler'
import { DeleteCompany } from '../../../src/main/handlers/companyHandler'
import { DeleteContact, RestoreContact } from '../../../src/main/handlers/contactHandler'
import { DeleteJobSearch } from '../../../src/main/handlers/jobSearchHandler'
import { setupTestDb, testDbFile, writableDb } from '../helpers/db'
import {
    isoDaysFromNow,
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
    makeCompensationItem,
    makeContact,
    makeEducation,
    makeJobListing,
    makeJobSearch,
    makeJournalEntry,
    makeJournalTag,
    makeNavigatorFolder,
    makeJobSearchActivity,
    makeProConRule,
    makeSkill,
    makeUser,
    makeWorkExperience,
    makeWorkExperienceReference,
} from '../helpers/factories'

setupTestDb()

const DAY_MS = 24 * 60 * 60 * 1000
const daysFromNow = (days: number) => new Date(Date.now() + days * DAY_MS)
const OLD = isoDaysFromNow(-(PURGE_AFTER_DAYS + 1))
const RECENT = isoDaysFromNow(-(PURGE_AFTER_DAYS - 1))

async function exists(table: DeletableTable, id: string) {
    const rows = await getDb().select({ id: table.id }).from(table).where(eq(table.id, id))
    return rows.length > 0
}

/** A row stamped `deleted` in each deletable table, built by its own factory. */
const MAKERS: [DeletableTable, (deleted: string) => Promise<{ id: string }>][] = [
    [schema.jobSearchTable, (d) => makeJobSearch({ objectDeleted: d })],
    [schema.applicationTrackerTable, (d) => makeApplicationTracker({ objectDeleted: d })],
    [schema.jobListingTable, (d) => makeJobListing({ objectDeleted: d })],
    [
        schema.applicationTrackerStatusTable,
        (d) => makeApplicationTrackerStatus({ objectDeleted: d }),
    ],
    [schema.applicationProConTable, (d) => makeApplicationProCon({ objectDeleted: d })],
    [schema.applicationQuestionTable, (d) => makeApplicationQuestion({ objectDeleted: d })],
    [schema.applicationDocumentTable, (d) => makeApplicationDocument({ objectDeleted: d })],
    [schema.applicationContactTable, (d) => makeApplicationContact({ objectDeleted: d })],
    [schema.applicationStatusOptionTable, (d) => makeApplicationStatusOption({ objectDeleted: d })],
    [schema.proConRuleTable, (d) => makeProConRule({ objectDeleted: d })],
    [schema.compensationTable, (d) => makeCompensation({ objectDeleted: d })],
    [schema.compensationItemTable, (d) => makeCompensationItem({ objectDeleted: d })],
    [schema.companyTable, (d) => makeCompany({ objectDeleted: d })],
    [schema.companyLocationTable, (d) => makeCompanyLocation({ objectDeleted: d })],
    [schema.contactTable, (d) => makeContact({ objectDeleted: d })],
    [schema.workExperienceTable, (d) => makeWorkExperience({ objectDeleted: d })],
    [schema.journalEntryTable, (d) => makeJournalEntry({ objectDeleted: d })],
    [schema.workExperienceReferenceTable, (d) => makeWorkExperienceReference({ objectDeleted: d })],
    [schema.educationTable, (d) => makeEducation({ objectDeleted: d })],
    [schema.certificationTable, (d) => makeCertification({ objectDeleted: d })],
    [schema.awardTable, (d) => makeAward({ objectDeleted: d })],
    // Named by its stamp, since a tag's id comes from its owner and name.
    [schema.journalTagTable, (d) => makeJournalTag({ name: `Tag ${d}`, objectDeleted: d })],
    // Named by its stamp, since a skill's id comes from its name (sc-332).
    [schema.skillTable, (d) => makeSkill({ name: `Skill ${d}`, objectDeleted: d })],
    [schema.navigatorFolderTable, (d) => makeNavigatorFolder({ objectDeleted: d })],
    [schema.jobSearchActivityTable, (d) => makeJobSearchActivity({ objectDeleted: d })],
]

describe('which rows go', () => {
    it('lists a factory for every soft-deletable table', () => {
        const deletable = Object.values(schema)
            .filter((v) => is(v, SQLiteTable))
            .filter((t) => 'objectDeleted' in t)
            .map((t) => getTableName(t))
        expect(MAKERS.map(([t]) => getTableName(t)).sort()).toEqual(deletable.sort())
    })

    it.each(MAKERS.map(([t, make]) => [getTableName(t), t, make] as const))(
        '%s: purges a row deleted over 30 days ago and keeps a recent one',
        async (_name, table, make) => {
            const old = await make(OLD)
            const recent = await make(RECENT)

            await purgeDeleted()

            expect(await exists(table, old.id)).toBe(false)
            expect(await exists(table, recent.id)).toBe(true)
        },
    )

    it('cuts off at exactly PURGE_AFTER_DAYS', async () => {
        const deleted = new Date('2026-01-01T00:00:00.000Z')
        const row = await makeEducation({ objectDeleted: deleted.toISOString() })
        const at = (ms: number) => new Date(deleted.getTime() + PURGE_AFTER_DAYS * DAY_MS + ms)

        await purgeDeleted(at(0))
        expect(await exists(schema.educationTable, row.id)).toBe(true)
        await purgeDeleted(at(1))
        expect(await exists(schema.educationTable, row.id)).toBe(false)
    })

    it('never touches live rows, and reports nothing to do', async () => {
        const job = await makeWorkExperience()
        await makeJournalEntry({ workExperienceId: job.id })

        expect((await purgeDeleted(daysFromNow(365))).count).toBe(0)
        expect(await exists(schema.workExperienceTable, job.id)).toBe(true)
    })
})

describe('ownership', () => {
    it('purges an old deleted child and leaves its live parent', async () => {
        const job = await makeWorkExperience()
        const entry = await makeJournalEntry({ workExperienceId: job.id, objectDeleted: OLD })
        const tracker = await makeApplicationTracker()
        const step = await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            objectDeleted: OLD,
        })

        await purgeDeleted()

        expect(await exists(schema.journalEntryTable, entry.id)).toBe(false)
        expect(await exists(schema.applicationTrackerStatusTable, step.id)).toBe(false)
        expect(await exists(schema.workExperienceTable, job.id)).toBe(true)
        expect(await exists(schema.applicationTrackerTable, tracker.id)).toBe(true)
    })

    it('takes everything a deleted application owned, through every level', async () => {
        const pay = await makeCompensation()
        const item = await makeCompensationItem({ compensationId: pay.id })
        const listing = await makeJobListing({ compensationId: pay.id })
        const tracker = await makeApplicationTracker({ jobListingId: listing.id })
        const offer = await makeCompensation()
        const step = await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            compensationId: offer.id,
        })
        const parts = [
            [
                schema.applicationProConTable,
                await makeApplicationProCon({ applicationTrackerId: tracker.id }),
            ],
            [
                schema.applicationQuestionTable,
                await makeApplicationQuestion({ applicationTrackerId: tracker.id }),
            ],
            [
                schema.applicationDocumentTable,
                await makeApplicationDocument({ applicationTrackerId: tracker.id }),
            ],
            [
                schema.applicationContactTable,
                await makeApplicationContact({ applicationTrackerId: tracker.id }),
            ],
        ] as const
        await DeleteApplicationTracker(tracker.id)

        await purgeDeleted(daysFromNow(PURGE_AFTER_DAYS + 1))

        for (const [table, row] of [
            [schema.applicationTrackerTable, tracker],
            [schema.jobListingTable, listing],
            [schema.compensationTable, pay],
            [schema.compensationItemTable, item],
            [schema.applicationTrackerStatusTable, step],
            [schema.compensationTable, offer],
            ...parts,
        ] as const) {
            expect(await exists(table, row.id), getTableName(table)).toBe(false)
        }
    })

    it('takes a child deleted on its own earlier along with its owner', async () => {
        const tracker = await makeApplicationTracker()
        const step = await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            objectDeleted: isoDaysFromNow(-5),
        })
        await DeleteApplicationTracker(tracker.id)

        await purgeDeleted(daysFromNow(PURGE_AFTER_DAYS + 1))

        expect(await exists(schema.applicationTrackerStatusTable, step.id)).toBe(false)
    })

    it('takes a search with its applications and folders', async () => {
        await makeJobSearch()
        const search = await makeJobSearch()
        const tracker = await makeApplicationTracker({ jobSearchId: search.id })
        const folder = await makeNavigatorFolder({
            section: 'applications',
            jobSearchId: search.id,
        })
        await DeleteJobSearch(search.id)

        await purgeDeleted(daysFromNow(PURGE_AFTER_DAYS + 1))

        expect(await exists(schema.applicationTrackerTable, tracker.id)).toBe(false)
        expect(await exists(schema.navigatorFolderTable, folder.id)).toBe(false)
    })

    it('keeps a listing whose live application still needs it', async () => {
        const listing = await makeJobListing({ objectDeleted: OLD })
        const pay = await makeCompensation({ objectDeleted: OLD })
        await writableDb()
            .update(schema.jobListingTable)
            .set({ compensationId: pay.id })
            .where(eq(schema.jobListingTable.id, listing.id))
        const tracker = await makeApplicationTracker({ jobListingId: listing.id })

        await purgeDeleted()

        expect(await exists(schema.applicationTrackerTable, tracker.id)).toBe(true)
        expect(await exists(schema.jobListingTable, listing.id)).toBe(true)
        // The package was deleted on its own, so it still goes and the listing lets go of it.
        expect(await exists(schema.compensationTable, pay.id)).toBe(false)
    })
})

describe('rows that point at a purged row', () => {
    it('clear their link to a purged company or search and stay', async () => {
        const company = await makeCompany({ objectDeleted: OLD })
        const listing = await makeJobListing({ companyId: company.id, hirerId: company.id })
        const job = await makeWorkExperience({ companyId: company.id })
        const person = await makeContact({ companyId: company.id })
        const search = await makeJobSearch({ objectDeleted: OLD })
        await makeUser({ activeJobSearchId: search.id })

        await purgeDeleted()

        const [readListing] = await getDb()
            .select()
            .from(schema.jobListingTable)
            .where(eq(schema.jobListingTable.id, listing.id))
        expect(readListing).toMatchObject({ companyId: null, hirerId: null })
        const [readJob] = await getDb()
            .select()
            .from(schema.workExperienceTable)
            .where(eq(schema.workExperienceTable.id, job.id))
        expect(readJob!.companyId).toBeNull()
        const [readPerson] = await getDb()
            .select()
            .from(schema.contactTable)
            .where(eq(schema.contactTable.id, person.id))
        expect(readPerson!.companyId).toBeNull()
        const [device] = await getDb().select().from(schema.deviceSettingsTable)
        expect(device!.activeJobSearchId).toBeNull()
    })

    it('clear a link on a recently deleted row too, which can still be restored', async () => {
        const company = await makeCompany()
        const listing = await makeJobListing({ companyId: company.id })
        const tracker = await makeApplicationTracker({ jobListingId: listing.id })
        await DeleteCompany(company.id)
        await writableDb()
            .update(schema.companyTable)
            .set({ objectDeleted: OLD })
            .where(eq(schema.companyTable.id, company.id))
        await DeleteApplicationTracker(tracker.id)

        await purgeDeleted()

        expect(await RestoreApplicationTracker(tracker.id)).toBe(true)
        const [readListing] = await getDb()
            .select()
            .from(schema.jobListingTable)
            .where(eq(schema.jobListingTable.id, listing.id))
        expect(readListing!.companyId).toBeNull()
    })

    it("go when they are a purged contact's links", async () => {
        const contact = await makeContact()
        const job = await makeWorkExperience()
        const reference = await makeWorkExperienceReference({
            workExperienceId: job.id,
            contactId: contact.id,
        })
        const tracker = await makeApplicationTracker()
        const link = await makeApplicationContact({
            applicationTrackerId: tracker.id,
            contactId: contact.id,
        })
        await DeleteContact(contact.id)

        await purgeDeleted(daysFromNow(PURGE_AFTER_DAYS + 1))

        expect(await exists(schema.contactTable, contact.id)).toBe(false)
        expect(await exists(schema.workExperienceReferenceTable, reference.id)).toBe(false)
        expect(await exists(schema.applicationContactTable, link.id)).toBe(false)
        expect(await exists(schema.workExperienceTable, job.id)).toBe(true)
        expect(await exists(schema.applicationTrackerTable, tracker.id)).toBe(true)
    })

    it('move a purged folder’s subfolders and applications to the top', async () => {
        const folder = await makeNavigatorFolder({ objectDeleted: OLD })
        const child = await makeNavigatorFolder({ parentId: folder.id })
        const tracker = await makeApplicationTracker({ folderId: folder.id })

        await purgeDeleted()

        const [readChild] = await getDb()
            .select()
            .from(schema.navigatorFolderTable)
            .where(eq(schema.navigatorFolderTable.id, child.id))
        expect(readChild!.parentId).toBeNull()
        const [readTracker] = await getDb()
            .select()
            .from(schema.applicationTrackerTable)
            .where(eq(schema.applicationTrackerTable.id, tracker.id))
        expect(readTracker!.folderId).toBeNull()
    })
})

describe('undo', () => {
    it('still restores a delete inside the window, with what it took', async () => {
        const contact = await makeContact()
        const reference = await makeWorkExperienceReference({ contactId: contact.id })
        await DeleteContact(contact.id)

        await purgeDeleted(daysFromNow(PURGE_AFTER_DAYS - 1))

        expect(await RestoreContact(contact.id)).toBe(true)
        const [link] = await getDb()
            .select()
            .from(schema.workExperienceReferenceTable)
            .where(eq(schema.workExperienceReferenceTable.id, reference.id))
        expect(link!.objectDeleted).toBeNull()
    })

    it('finds nothing to restore once the row is purged', async () => {
        const contact = await makeContact()
        await DeleteContact(contact.id)

        await purgeDeleted(daysFromNow(PURGE_AFTER_DAYS + 1))

        expect(await RestoreContact(contact.id)).toBe(false)
    })
})

describe('vacuum', () => {
    it('refuses to run inside a write, which it would wait on forever', async () => {
        await expect(writeTransaction(() => vacuum())).rejects.toThrow('vacuum inside')
    })

    it("leaves none of a purged row's text in the database file", async () => {
        const marker = `Zzyzx${Date.now()}`
        const contact = await makeContact({ firstName: marker, notes: marker.repeat(50) })
        await DeleteContact(contact.id)

        await purgeDeleted(daysFromNow(PURGE_AFTER_DAYS + 1))
        await vacuum()

        const bytes = await Promise.all(
            ['', '-wal'].map((s) => readFile(testDbFile() + s).catch(() => Buffer.alloc(0))),
        )
        for (const b of bytes) expect(b.includes(marker)).toBe(false)
    })
})
