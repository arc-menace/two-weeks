import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm'
import { getDb, writeTransaction } from '../../db'
import { notDeleted, NOT_DELETED } from '../../db/filters'
import * as schema from '../../db/schema'
import { mapWorkExperience } from '../../db/mappers'
import type {
    EntryChanges,
    EntryChangesSaved,
    NewOwnJournalEntry,
    NewWorkExperience,
    NewWorkExperienceWithEntries,
    StandaloneEntriesSaved,
    WorkExperienceSave,
    WorkExperienceSaved,
    WorkExperienceUpdate,
} from '../../models'
import { workExperienceWith } from './hydration'
import { linkedCompanyId } from './companyHandler'
import {
    GetStandaloneJournalEntries,
    insertJournalEntry,
    updateJournalEntry,
} from './journalEntryHandler'
import { requireTags, writeTags } from './journalTags'
import {
    AppError,
    assertLive,
    assertMonthRange,
    deleteOwned,
    deleteOwnedIn,
    notFound,
    restoreDeleted,
    optionalText,
    requireText,
    type Tx,
} from './shared'
import { nowIso } from '../../db/clock'
import { track } from '../telemetry/telemetry'

/** Validated and enumerated, never spread: see docs/data.md on untrusted payloads. */
async function experienceValues(tx: Tx, input: NewWorkExperience) {
    const startMonth = input.startMonth ?? null
    const endMonth = input.endMonth ?? null
    assertMonthRange(startMonth, endMonth)
    const companyId = await linkedCompanyId(tx, input.companyId, input.newCompany)
    if (companyId !== null) await assertLive(tx, schema.companyTable, companyId, 'company')
    return {
        companyId,
        title: requireText(input.title, 'title'),
        description: optionalText(input.description, 'description'),
        startMonth,
        endMonth,
    }
}

export async function GetAllWorkExperiences() {
    const rows = await getDb().query.workExperienceTable.findMany({
        where: NOT_DELETED,
        with: workExperienceWith,
    })
    return rows.map(mapWorkExperience)
}

export async function GetWorkExperience(id: string) {
    const row = await getDb().query.workExperienceTable.findFirst({
        where: { id, ...NOT_DELETED },
        with: workExperienceWith,
    })
    return row ? mapWorkExperience(row) : null
}

async function insertWorkExperience(tx: Tx, input: NewWorkExperience) {
    const values = await experienceValues(tx, input)
    const tags = requireTags(input.tags)
    const [row] = await tx.insert(schema.workExperienceTable).values(values).returning()
    if (!row) throw new Error('workExperience insert returned no row')
    await writeTags(tx, 'workExperienceId', row.id, tags)
    return row.id
}

async function updateWorkExperience(tx: Tx, input: WorkExperienceUpdate) {
    const values = await experienceValues(tx, input)
    const tags = requireTags(input.tags)
    const updated = await tx
        .update(schema.workExperienceTable)
        .set({ ...values, objectUpdated: nowIso() })
        .where(
            and(
                eq(schema.workExperienceTable.id, input.id),
                notDeleted(schema.workExperienceTable),
            ),
        )
        .returning({ id: schema.workExperienceTable.id })
    if (updated.length === 0) throw notFound('workExperience', input.id)
    await writeTags(tx, 'workExperienceId', input.id, tags)
}

async function hydratedWorkExperience(tx: Tx, id: string) {
    const row = await tx.query.workExperienceTable.findFirst({
        where: { id },
        with: workExperienceWith,
    })
    if (!row) throw new Error(`workExperience ${id} not found after write`)
    return mapWorkExperience(row)
}

function requireList<T>(value: T[], field: 'entries' | 'updated' | 'removed'): T[] {
    if (!Array.isArray(value))
        throw new AppError(`errors.data.workExperienceHandler.notAList.${field}`)
    return value
}

// Names the highlight, since the error shows beside the job's own fields.
async function forEntry<T>(entry: { title?: unknown }, write: () => Promise<T>): Promise<T> {
    try {
        return await write()
    } catch (err) {
        if (!(err instanceof AppError)) throw err
        const title = typeof entry.title === 'string' ? entry.title.trim() : ''
        // The inner message is already in main's language, which is the app's
        throw title
            ? new AppError('errors.data.workExperienceHandler.highlightError', {
                  title,
                  error: err.message,
              })
            : new AppError('errors.data.workExperienceHandler.untitledHighlightError', {
                  error: err.message,
              })
    }
}

/** In the order given: each insert takes the key after the one before. */
async function insertEntries(
    tx: Tx,
    workExperienceId: string | null,
    entries: NewOwnJournalEntry[],
) {
    const ids: string[] = []
    for (const entry of requireList(entries, 'entries')) {
        ids.push(
            await forEntry(entry, () => insertJournalEntry(tx, { ...entry, workExperienceId })),
        )
    }
    return ids
}

export async function CreateWorkExperience(input: NewWorkExperience, imported?: true) {
    const id = await writeTransaction((tx) => insertWorkExperience(tx, input))
    if (!imported) track('journal item added', { section: 'experience' })
    return id
}

/** The new-job Save: if any entry is refused, nothing is written. */
export async function CreateWorkExperienceWithEntries(input: NewWorkExperienceWithEntries) {
    const experience = await writeTransaction(async (tx) => {
        const id = await insertWorkExperience(tx, input)
        await insertEntries(tx, id, input.entries)
        return hydratedWorkExperience(tx, id)
    })
    track('journal item added', { section: 'experience' })
    for (const _ of experience.entries) track('journal item added', { section: 'highlight' })
    return experience
}

export async function UpdateWorkExperience(input: WorkExperienceUpdate) {
    return writeTransaction(async (tx) => {
        await updateWorkExperience(tx, input)
        return hydratedWorkExperience(tx, input.id)
    })
}

/**
 * Skips changes to entries not live under `owner` (a job, or null for none; JRN-AI-17), so a
 * stale id can't reach another owner's.
 */
async function writeEntryChanges(
    tx: Tx,
    owner: string | null,
    changes: EntryChanges,
): Promise<EntryChangesSaved> {
    const entryTable = schema.journalEntryTable
    const live = await tx
        .select({ id: entryTable.id })
        .from(entryTable)
        .where(
            and(
                owner === null
                    ? isNull(entryTable.workExperienceId)
                    : eq(entryTable.workExperienceId, owner),
                notDeleted(entryTable),
            ),
        )
    const liveEntryIds = new Set(live.map((r) => r.id))

    for (const update of requireList(changes.updated, 'updated')) {
        if (liveEntryIds.has(update.id))
            await forEntry(update, () =>
                updateJournalEntry(tx, { ...update, workExperienceId: owner }),
            )
    }
    const removedIds: string[] = []
    for (const entryId of requireList(changes.removed, 'removed')) {
        if (liveEntryIds.has(entryId) && (await deleteOwnedIn(tx, entryTable, entryId)))
            removedIds.push(entryId)
    }
    const createdIds = await insertEntries(tx, owner, changes.created)
    return { createdIds, removedIds }
}

export async function SaveWorkExperienceWithEntries(
    input: WorkExperienceSave,
): Promise<WorkExperienceSaved> {
    if (typeof input?.experience?.id !== 'string')
        throw new AppError('errors.data.workExperienceHandler.idRequired')

    return writeTransaction(async (tx) => {
        const id = input.experience.id
        await updateWorkExperience(tx, input.experience)
        const saved = await writeEntryChanges(tx, id, input)
        return { experience: await hydratedWorkExperience(tx, id), ...saved }
    })
}

/** The outside-work interview's Save: every change to highlights outside a job, or none. */
export async function SaveStandaloneEntries(input: EntryChanges): Promise<StandaloneEntriesSaved> {
    const saved = await writeTransaction((tx) => writeEntryChanges(tx, null, input))
    return { entries: await GetStandaloneJournalEntries(), ...saved }
}

// Owns its entries and reference links; not the company, not the contacts.
export async function DeleteWorkExperience(id: string) {
    return deleteOwned(schema.workExperienceTable, id)
}

/** Leaves out the reference links to contacts deleted since; DeleteContact skipped
 *  them, as they were already deleted. */
export async function RestoreWorkExperience(id: string) {
    return writeTransaction(async (tx) => {
        const deletedAt = await restoreDeleted(tx, schema.workExperienceTable, id, 'workExperience')
        if (!deletedAt) return false
        const ref = schema.workExperienceReferenceTable
        const contact = schema.contactTable
        await tx
            .update(ref)
            .set({ objectDeleted: deletedAt })
            .where(
                and(
                    eq(ref.workExperienceId, id),
                    notDeleted(ref),
                    inArray(
                        ref.contactId,
                        tx
                            .select({ id: contact.id })
                            .from(contact)
                            .where(isNotNull(contact.objectDeleted)),
                    ),
                ),
            )
        return true
    })
}
