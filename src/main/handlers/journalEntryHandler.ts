import { asc, eq, isNull, max } from 'drizzle-orm'
import { getDb, writeTransaction } from '../../db'
import { notDeleted, NOT_DELETED } from '../../db/filters'
import * as schema from '../../db/schema'
import { mapJournalEntry } from '../../db/mappers'
import type { JournalEntryUpdate, NewJournalEntry } from '../../models'
import { journalTagsWith } from './hydration'
import { afterWrite, requireTags, writeTags } from './journalTags'
import {
    assertLive,
    assertMonthRange,
    deleteOwned,
    restoreOwned,
    keyMetricsJson,
    optionalText,
    requireText,
    updateNotDeletedOrThrow,
    type Queryable,
    type Tx,
} from './shared'
import { nowIso } from '../../db/clock'
import { track } from '../telemetry/telemetry'
import { keyBetween } from '../../shared/orderKey'

async function entryValues(tx: Tx, input: NewJournalEntry) {
    const startMonth = input.startMonth ?? null
    const endMonth = input.endMonth ?? null
    assertMonthRange(startMonth, endMonth)
    if (input.workExperienceId !== null) {
        await assertLive(tx, schema.workExperienceTable, input.workExperienceId, 'workExperience')
    }
    return {
        workExperienceId: input.workExperienceId,
        type: requireText(input.type, 'type'),
        title: requireText(input.title, 'title'),
        description: optionalText(input.description, 'description'),
        startMonth,
        endMonth,
        keyMetrics: keyMetricsJson(input.keyMetrics),
    }
}

async function readJournalEntry(db: Queryable, id: string) {
    const row = await db.query.journalEntryTable.findFirst({
        where: { id, ...NOT_DELETED },
        with: journalTagsWith,
    })
    return row ? mapJournalEntry(row) : null
}

export async function GetJournalEntry(id: string) {
    return readJournalEntry(getDb(), id)
}

/** Live entries that belong to no job, by position like a job's own. */
export async function GetStandaloneJournalEntries() {
    const rows = await getDb().query.journalEntryTable.findMany({
        where: { ...NOT_DELETED, workExperienceId: { isNull: true } },
        orderBy: { position: 'asc', id: 'asc' },
        with: journalTagsWith,
    })
    return rows.map(mapJournalEntry)
}

/** Every type the user has saved, for the type field's suggestions. */
export async function GetJournalEntryTypes() {
    const rows = await getDb()
        .selectDistinct({ type: schema.journalEntryTable.type })
        .from(schema.journalEntryTable)
        .where(notDeleted(schema.journalEntryTable))
        .orderBy(asc(schema.journalEntryTable.type))
    return rows.map((row) => row.type)
}

/** After the owner's every entry, deleted ones too, so a restore can't land on the same key. */
async function keyAfterLast(tx: Tx, workExperienceId: string | null) {
    const t = schema.journalEntryTable
    const [last] = await tx
        .select({ position: max(t.position) })
        .from(t)
        .where(
            workExperienceId === null
                ? isNull(t.workExperienceId)
                : eq(t.workExperienceId, workExperienceId),
        )
    return keyBetween(last?.position ?? null, null)
}

export async function insertJournalEntry(tx: Tx, input: NewJournalEntry) {
    const values = await entryValues(tx, input)
    const tags = requireTags(input.tags)
    const position = await keyAfterLast(tx, values.workExperienceId)
    const [row] = await tx
        .insert(schema.journalEntryTable)
        .values({ ...values, position })
        .returning()
    if (!row) throw new Error('journalEntry insert returned no row')
    await writeTags(tx, 'journalEntryId', row.id, tags)
    return row.id
}

export async function updateJournalEntry(tx: Tx, input: JournalEntryUpdate) {
    const values = await entryValues(tx, input)
    const tags = requireTags(input.tags)
    const current = await tx.query.journalEntryTable.findFirst({
        where: { id: input.id, ...NOT_DELETED },
        columns: { workExperienceId: true },
    })
    // Moved to another job (or out of one): it goes last there.
    const moved = current && current.workExperienceId !== values.workExperienceId
    const position = moved ? { position: await keyAfterLast(tx, values.workExperienceId) } : {}
    const id = await updateNotDeletedOrThrow(
        tx,
        schema.journalEntryTable,
        input.id,
        { ...values, ...position, objectUpdated: nowIso() },
        'journalEntry',
        (row) => row.id,
    )
    await writeTags(tx, 'journalEntryId', id, tags)
    return afterWrite(await readJournalEntry(tx, id), 'journalEntry', id)
}

export async function CreateJournalEntry(input: NewJournalEntry, imported?: true) {
    const id = await writeTransaction((tx) => insertJournalEntry(tx, input))
    // An entry under no job is the journal's outside-work section.
    const section = input.workExperienceId === null ? 'outside_work' : 'highlight'
    if (!imported) track('journal item added', { section })
    return id
}

export async function UpdateJournalEntry(input: JournalEntryUpdate) {
    return writeTransaction((tx) => updateJournalEntry(tx, input))
}

// Leaf of the ownership graph.
export async function DeleteJournalEntry(id: string) {
    return deleteOwned(schema.journalEntryTable, id)
}

export async function RestoreJournalEntry(id: string) {
    return restoreOwned(schema.journalEntryTable, id, 'journalEntry')
}
