// What a committed write announces (db/changes.ts): every row it touched,
// named by the record the renderer holds that owns it.
import { afterEach, describe, expect, it } from 'vitest'
import { eq, inArray, sql } from 'drizzle-orm'
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core'
import { getDb, writeTransaction } from '../../../src/db'
import {
    unannouncedChangeTables,
    installChangeLog,
    onDataChanges,
    tablesWithoutChangeOwner,
} from '../../../src/db/changes'
import * as schema from '../../../src/db/schema'
import {
    DeleteApplicationTracker,
    RestoreApplicationTracker,
} from '../../../src/main/handlers/applicationTrackerHandler'
import { DeleteCompany, RestoreCompany } from '../../../src/main/handlers/companyHandler'
import {
    DeleteCompanyLocation,
    RestoreCompanyLocation,
} from '../../../src/main/handlers/companyLocationHandler'
import { DeleteContact, RestoreContact } from '../../../src/main/handlers/contactHandler'
import { DeleteJobSearch } from '../../../src/main/handlers/jobSearchHandler'
import type { DataChanges } from '../../../src/shared/dataChanges'
import { setupTestDb, writableDb } from '../helpers/db'
import {
    makeApplicationContact,
    makeApplicationDocument,
    makeApplicationProCon,
    makeApplicationQuestion,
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
    makeWorkExperience,
    makeWorkExperienceReference,
} from '../helpers/factories'

setupTestDb()

let stop: (() => void) | null = null
afterEach(() => stop?.())

/** What `run` announced. The factories write outside writeTransaction, so their
 *  rows are cleared from the log first. */
async function announced(run: () => Promise<unknown>) {
    await writableDb().run(sql`DELETE FROM change_log`)
    const changes: DataChanges[] = []
    stop?.()
    stop = onDataChanges((c) => changes.push(c))
    await run()
    return changes
}

/** An update to one row, through writeTransaction. */
function touch(table: SQLiteTable & { id: SQLiteColumn }, id: string) {
    return writeTransaction((tx) =>
        tx.update(table).set({ objectUpdated: new Date().toISOString() }).where(eq(table.id, id)),
    )
}

/** A tracker whose listing and first step each carry a package with an item. */
async function trackerWithPay() {
    const listingPay = await makeCompensation()
    const listingItem = await makeCompensationItem({ compensationId: listingPay.id })
    const listing = await makeJobListing({ compensationId: listingPay.id })
    const tracker = await makeApplicationTracker({ jobListingId: listing.id })
    const offer = await makeCompensation()
    const step = await makeApplicationTrackerStatus({
        applicationTrackerId: tracker.id,
        compensationId: offer.id,
    })
    return { tracker, listing, listingPay, listingItem, offer, step }
}

it('every table is a change table or owned by one', () => {
    expect(tablesWithoutChangeOwner()).toEqual([])
})

// A change table nothing maps to would leave its store waiting on pushes that never come.
it('every change table is announced for some table', () => {
    expect(unannouncedChangeTables()).toEqual([])
})

describe("a tracker's parts are announced under their own names", () => {
    it.each([
        ['its listing', 'listing', schema.jobListingTable, 'jobListing', 'listing'],
        ["the listing's package", 'listingPay', schema.compensationTable, 'jobListing', 'listing'],
        [
            "the listing's pay item",
            'listingItem',
            schema.compensationItemTable,
            'jobListing',
            'listing',
        ],
        [
            'a step',
            'step',
            schema.applicationTrackerStatusTable,
            'applicationTrackerStatus',
            'step',
        ],
        ["a step's offer", 'offer', schema.compensationTable, 'applicationTrackerStatus', 'step'],
    ] as const)('%s', async (_, key, table, name, owner) => {
        const rows = await trackerWithPay()

        expect(await announced(() => touch(table, rows[key].id))).toEqual([
            { [name]: [rows[owner].id] },
        ])
    })

    it.each([
        ['a pro or con', schema.applicationProConTable, 'applicationProCon', makeApplicationProCon],
        [
            'a question',
            schema.applicationQuestionTable,
            'applicationQuestion',
            makeApplicationQuestion,
        ],
        [
            'a document link',
            schema.applicationDocumentTable,
            'applicationDocument',
            makeApplicationDocument,
        ],
    ] as const)('%s', async (_, table, name, make) => {
        const tracker = await makeApplicationTracker()
        const part = await make({ applicationTrackerId: tracker.id })

        expect(await announced(() => touch(table, part.id))).toEqual([{ [name]: [part.id] }])
    })

    it('one written with its tracker is named by the tracker alone', async () => {
        const { tracker, step } = await trackerWithPay()

        const objectUpdated = new Date().toISOString()
        const [trackers, steps] = [
            schema.applicationTrackerTable,
            schema.applicationTrackerStatusTable,
        ]
        // One transaction, so both land in one announcement.
        const changes = await announced(() =>
            writeTransaction(async (tx) => {
                await tx.update(trackers).set({ objectUpdated }).where(eq(trackers.id, tracker.id))
                await tx.update(steps).set({ objectUpdated }).where(eq(steps.id, step.id))
            }),
        )

        expect(changes).toEqual([{ applicationTracker: [tracker.id] }])
    })
})

describe("a work experience's own rows are announced as the experience", () => {
    it('a journal entry', async () => {
        const experience = await makeWorkExperience()
        const entry = await makeJournalEntry({ workExperienceId: experience.id })

        expect(await announced(() => touch(schema.journalEntryTable, entry.id))).toEqual([
            { workExperience: [experience.id] },
        ])
    })

    it('a reference', async () => {
        const experience = await makeWorkExperience()
        const reference = await makeWorkExperienceReference({ workExperienceId: experience.id })

        expect(
            await announced(() => touch(schema.workExperienceReferenceTable, reference.id)),
        ).toEqual([{ workExperience: [experience.id] }])
    })

    it('a tag on the job, or on one of its entries (sc-334)', async () => {
        const experience = await makeWorkExperience()
        const entry = await makeJournalEntry({ workExperienceId: experience.id })
        const own = await makeJournalTag({ workExperienceId: experience.id })
        const entryTag = await makeJournalTag({ journalEntryId: entry.id })

        for (const tag of [own, entryTag]) {
            expect(await announced(() => touch(schema.journalTagTable, tag.id))).toEqual([
                { workExperience: [experience.id] },
            ])
        }
    })
})

describe("a journal row's tags are announced as the row (sc-334)", () => {
    it.each([
        ['a standalone entry', 'journalEntryId', makeJournalEntry, 'journalEntry'],
        ['an education', 'educationId', makeEducation, 'education'],
        ['a certification', 'certificationId', makeCertification, 'certification'],
        ['an award', 'awardId', makeAward, 'award'],
    ] as const)('%s', async (_, column, make, name) => {
        const owner = await make()
        const tag = await makeJournalTag({ [column]: owner.id })

        expect(await announced(() => touch(schema.journalTagTable, tag.id))).toEqual([
            { [name]: [owner.id] },
        ])
    })
})

describe('a journal entry with no work experience', () => {
    it('is announced as itself', async () => {
        const entry = await makeJournalEntry()

        expect(await announced(() => touch(schema.journalEntryTable, entry.id))).toEqual([
            { journalEntry: [entry.id] },
        ])
    })

    it('is announced beside a job entry written with it, each under its own name', async () => {
        const experience = await makeWorkExperience()
        const owned = await makeJournalEntry({ workExperienceId: experience.id })
        const standalone = await makeJournalEntry()

        const t = schema.journalEntryTable
        // One transaction, so both land in one announcement.
        const changes = await announced(() =>
            writeTransaction((tx) =>
                tx
                    .update(t)
                    .set({ objectUpdated: new Date().toISOString() })
                    .where(inArray(t.id, [owned.id, standalone.id])),
            ),
        )

        expect(changes).toEqual([
            { workExperience: [experience.id], journalEntry: [standalone.id] },
        ])
    })
})

describe('a contact', () => {
    async function linkedContact() {
        const contact = await makeContact()
        const experience = await makeWorkExperience()
        const tracker = await makeApplicationTracker()
        await makeWorkExperienceReference({
            workExperienceId: experience.id,
            contactId: contact.id,
        })
        const link = await makeApplicationContact({
            applicationTrackerId: tracker.id,
            contactId: contact.id,
        })
        return { contact, experience, link }
    }

    it('names the jobs and application links its delete stamps', async () => {
        const { contact, experience, link } = await linkedContact()

        expect(await announced(() => DeleteContact(contact.id))).toEqual([
            {
                contact: [contact.id],
                workExperience: [experience.id],
                applicationContact: [link.id],
            },
        ])
    })

    it('names them again when its restore brings the links back', async () => {
        const { contact, experience, link } = await linkedContact()
        await DeleteContact(contact.id)

        expect(await announced(() => RestoreContact(contact.id))).toEqual([
            {
                contact: [contact.id],
                workExperience: [experience.id],
                applicationContact: [link.id],
            },
        ])
    })
})

// The undo of a company delete: these read no company while it was gone (sc-832).
describe('a company coming back', () => {
    it('names the people, jobs and listings that show it, and no others', async () => {
        const company = await makeCompany()
        const other = await makeCompany()
        const contact = await makeContact({ companyId: company.id })
        const job = await makeWorkExperience({ companyId: company.id })
        const listing = await makeJobListing({ companyId: company.id })
        const viaAgency = await makeJobListing({ companyId: other.id, hirerId: company.id })
        await makeContact({ companyId: other.id })
        await makeContact({ companyId: company.id, objectDeleted: new Date().toISOString() })
        await makeWorkExperience()
        await makeJobListing({ companyId: other.id })
        await DeleteCompany(company.id)

        const [changes, ...more] = await announced(() => RestoreCompany(company.id))

        expect(more).toEqual([])
        expect({ ...changes, jobListing: changes?.jobListing?.toSorted() }).toEqual({
            company: [company.id],
            contact: [contact.id],
            workExperience: [job.id],
            jobListing: [listing.id, viaAgency.id].toSorted(),
        })
    })

    it('names nothing when there was no delete to undo', async () => {
        const company = await makeCompany()
        await makeContact({ companyId: company.id })

        expect(await announced(() => RestoreCompany(company.id))).toEqual([])
    })
})

// Its listings read no office while it was gone (sc-832).
describe('an office coming back', () => {
    it('names the listings at it, and no others, on every undo', async () => {
        const office = await makeCompanyLocation()
        const other = await makeCompanyLocation({ companyId: office.companyId })
        const at = { companyId: office.companyId, companyLocationId: office.id }
        const listing = await makeJobListing(at)
        await makeJobListing({ ...at, companyLocationId: other.id })
        await makeJobListing({ ...at, objectDeleted: new Date().toISOString() })
        const named = { companyLocation: [office.id], jobListing: [listing.id] }

        await DeleteCompanyLocation(office.id)
        expect(await announced(() => RestoreCompanyLocation(office.id))).toEqual([named])
        await DeleteCompanyLocation(office.id)
        expect(await announced(() => RestoreCompanyLocation(office.id))).toEqual([named])
    })

    it('names nothing when there was no delete to undo', async () => {
        const office = await makeCompanyLocation()
        await makeJobListing({ companyId: office.companyId, companyLocationId: office.id })

        expect(await announced(() => RestoreCompanyLocation(office.id))).toEqual([])
    })
})

describe('cascades', () => {
    it('a tracker delete and restore name only the tracker', async () => {
        const { tracker } = await trackerWithPay()

        expect(await announced(() => DeleteApplicationTracker(tracker.id))).toEqual([
            { applicationTracker: [tracker.id] },
        ])
        expect(await announced(() => RestoreApplicationTracker(tracker.id))).toEqual([
            { applicationTracker: [tracker.id] },
        ])
    })

    it('a search delete names the search and every tracker it takes', async () => {
        const search = await makeJobSearch()
        const [a, b] = [
            await makeApplicationTracker({ jobSearchId: search.id }),
            await makeApplicationTracker({ jobSearchId: search.id }),
        ]
        await makeApplicationTracker()

        const [changes] = await announced(() => DeleteJobSearch(search.id))

        expect(changes?.jobSearch).toEqual([search.id])
        expect(changes?.applicationTracker?.toSorted()).toEqual([a.id, b.id].toSorted())
    })
})

describe('nothing to announce', () => {
    it('a package nothing points at yet', async () => {
        const pay = await makeCompensation()

        expect(await announced(() => touch(schema.compensationTable, pay.id))).toEqual([])
    })

    it('a write that rolled back, which also leaves nothing for the next one', async () => {
        const experience = await makeWorkExperience()
        const tracker = await makeApplicationTracker()

        const changes = await announced(async () => {
            await writeTransaction(async (tx) => {
                await tx
                    .update(schema.applicationTrackerTable)
                    .set({ favorite: true })
                    .where(eq(schema.applicationTrackerTable.id, tracker.id))
                throw new Error('refused')
            }).catch(() => undefined)
            await touch(schema.workExperienceTable, experience.id)
        })

        expect(changes).toEqual([{ workExperience: [experience.id] }])
    })

    it('a read', async () => {
        const changes = await announced(() => getDb().select().from(schema.applicationTrackerTable))
        expect(changes).toEqual([])
    })
})

describe('installing the change log again', () => {
    it('keeps logging and clears what was left in the log', async () => {
        const left = await makeWorkExperience()
        const experience = await makeWorkExperience()

        await installChangeLog(getDb().$client)
        const changes = await (async () => {
            const seen: DataChanges[] = []
            stop = onDataChanges((c) => seen.push(c))
            await touch(schema.workExperienceTable, experience.id)
            return seen
        })()

        expect(changes).toEqual([{ workExperience: [experience.id] }])
        expect(changes[0]?.workExperience).not.toContain(left.id)
    })
})
