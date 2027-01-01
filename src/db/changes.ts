// Which rows each write touched, for the `data:changed` push (sc-351). Triggers
// log every insert and update into change_log, so no handler has to report its
// own writes; writeTransaction drains the log before it commits and names each
// row by the record the renderer holds (`CHANGE_TABLES`).
import { getTableName, inArray, is, sql, type SQL } from 'drizzle-orm'
import { SQLiteTable, type SQLiteColumn } from 'drizzle-orm/sqlite-core'
import type { Client } from '@libsql/client'
import { CHANGE_TABLES, type ChangeTable, type DataChanges } from '../shared/dataChanges'
import { OWNERSHIP } from './ownership'
import * as schema from './schema'
import type { Tx } from './index'

export const ALL_TABLES: SQLiteTable[] = Object.values(schema).filter((value) =>
    is(value, SQLiteTable),
)

const CHANGE_TABLE_OF = new Map<SQLiteTable, ChangeTable>([
    [schema.userTable, 'user'],
    [schema.deviceSettingsTable, 'deviceSettings'],
    [schema.jobSearchTable, 'jobSearch'],
    [schema.companyTable, 'company'],
    [schema.companyLocationTable, 'companyLocation'],
    [schema.applicationTrackerTable, 'applicationTracker'],
    [schema.jobListingTable, 'jobListing'],
    [schema.applicationTrackerStatusTable, 'applicationTrackerStatus'],
    [schema.applicationProConTable, 'applicationProCon'],
    [schema.applicationQuestionTable, 'applicationQuestion'],
    [schema.applicationDocumentTable, 'applicationDocument'],
    [schema.applicationContactTable, 'applicationContact'],
    [schema.applicationStatusOptionTable, 'applicationStatusOption'],
    [schema.proConRuleTable, 'proConRule'],
    [schema.workExperienceTable, 'workExperience'],
    [schema.contactTable, 'contact'],
    [schema.skillTable, 'skill'],
    [schema.educationTable, 'education'],
    [schema.certificationTable, 'certification'],
    [schema.awardTable, 'award'],
    [schema.navigatorFolderTable, 'navigatorFolder'],
    [schema.jobSearchActivityTable, 'jobSearchActivity'],
] satisfies [SQLiteTable, ChangeTable][])

// Owned rows with no owner still need announcing: the renderer keeps them in a list of their own.
const UNOWNED_CHANGE_TABLE_OF = new Map<SQLiteTable, ChangeTable>([
    [schema.journalEntryTable, 'journalEntry'],
] satisfies [SQLiteTable, ChangeTable][])

type IdTable = SQLiteTable & { id: SQLiteColumn }

const TABLE_BY_NAME = new Map(ALL_TABLES.map((table) => [getTableName(table), table]))

/**
 * Creates the log and its triggers, replacing older ones. Run on every start
 * after the migrations rather than in one: a migration that rebuilds a table
 * drops its triggers. Deletes are soft, so updates cover them.
 */
export async function installChangeLog(client: Client) {
    const statements = [
        'CREATE TABLE IF NOT EXISTS change_log (tableName TEXT NOT NULL, rowId TEXT NOT NULL)',
        'DELETE FROM change_log',
    ]
    for (const name of TABLE_BY_NAME.keys()) {
        for (const op of ['insert', 'update']) {
            const trigger = `change_log_${name}_${op}`
            statements.push(
                `DROP TRIGGER IF EXISTS "${trigger}"`,
                `CREATE TRIGGER "${trigger}" AFTER ${op.toUpperCase()} ON "${name}" BEGIN ` +
                    `INSERT INTO change_log (tableName, rowId) VALUES ('${name}', NEW.id); END`,
            )
        }
    }
    await client.batch(statements, 'write')
}

/** Logs rows that a write makes read differently without touching them, which no trigger sees. */
export async function logUntouched(tx: Tx, table: IdTable, where: SQL | undefined) {
    const rows = tx
        .select({ name: sql`${getTableName(table)}`.as('name'), id: table.id })
        .from(table)
        .where(where)
    await tx.run(sql`INSERT INTO change_log (tableName, rowId) ${rows.getSQL()}`)
}

/** Empties the log into the records its rows belong to. In the writing transaction,
 *  so a rollback takes its rows with it. */
export async function drainChanges(tx: Tx): Promise<DataChanges> {
    const rows = await tx.all<{ tableName: string; rowId: string }>(
        sql`DELETE FROM change_log RETURNING tableName, rowId`,
    )
    const written = new Map<SQLiteTable, string[]>()
    for (const { tableName, rowId } of rows) {
        const table = TABLE_BY_NAME.get(tableName)
        if (table) written.set(table, [...(written.get(table) ?? []), rowId])
    }
    return resolveOwners(tx, written)
}

/** Walks each row up `OWNERSHIP` to the change table that owns it. A row with no
 *  owner yet (a package not linked to anything) is dropped: the link is a write too. */
async function resolveOwners(tx: Tx, written: Map<SQLiteTable, string[]>) {
    const changes: DataChanges = {}
    const seen = new Map<SQLiteTable, Set<string>>()
    const queue = [...written]
    while (queue.length) {
        const [table, all] = queue.pop()!
        const done = seen.get(table) ?? new Set()
        seen.set(table, done)
        const ids = [...new Set(all)].filter((id) => !done.has(id))
        if (!ids.length) continue
        ids.forEach((id) => done.add(id))

        const changeTable = CHANGE_TABLE_OF.get(table)
        if (changeTable) {
            changes[changeTable] = [...(changes[changeTable] ?? []), ...ids]
            continue
        }
        const unowned = new Set(ids)
        for (const edge of OWNERSHIP.filter((e) => e.child === table)) {
            const owners = await ownersOf(tx, edge, ids)
            for (const child of owners.keys()) unowned.delete(child)
            if (owners.size) queue.push([edge.parent, [...owners.values()]])
        }
        const standalone = UNOWNED_CHANGE_TABLE_OF.get(table)
        if (standalone && unowned.size) {
            changes[standalone] = [...(changes[standalone] ?? []), ...unowned]
        }
    }
    return foldIntoTrackers(tx, changes)
}

/** Child id to owner id; a child with no owner yet is left out, since linking it is a write too. */
async function ownersOf(tx: Tx, edge: (typeof OWNERSHIP)[number], ids: string[]) {
    const parent = edge.parent as IdTable
    const child = edge.child as IdTable
    const rows = edge.childFk
        ? await tx
              .select({ child: child.id, id: edge.childFk })
              .from(child)
              .where(inArray(child.id, ids))
        : await tx
              .select({ child: edge.parentFk, id: parent.id })
              .from(parent)
              .where(inArray(edge.parentFk, ids))
    const owners = new Map<string, string>()
    for (const r of rows)
        if (typeof r.child === 'string' && typeof r.id === 'string') owners.set(r.child, r.id)
    return owners
}

/** A part whose tracker is also announced is dropped, since the tracker's re-read brings it (sc-451). */
async function foldIntoTrackers(tx: Tx, changes: DataChanges) {
    const trackers = new Set(changes.applicationTracker)
    if (!trackers.size) return changes
    for (const edge of OWNERSHIP.filter((e) => e.parent === schema.applicationTrackerTable)) {
        const part = CHANGE_TABLE_OF.get(edge.child)
        const ids = part ? changes[part] : undefined
        if (!part || !ids?.length) continue
        const owners = await ownersOf(tx, edge, ids)
        const kept = ids.filter((id) => !trackers.has(owners.get(id) ?? ''))
        if (kept.length) changes[part] = kept
        else delete changes[part]
    }
    return changes
}

/** Every table either is a change table or is owned, at some depth, by one;
 *  for the test that keeps the two lists honest. */
export function tablesWithoutChangeOwner(): string[] {
    const reaches = (table: SQLiteTable, depth = 0): boolean =>
        CHANGE_TABLE_OF.has(table) ||
        (depth < 10 && OWNERSHIP.some((e) => e.child === table && reaches(e.parent, depth + 1)))
    return ALL_TABLES.filter((t) => !reaches(t)).map((t) => getTableName(t))
}

/** Change tables no write would name; for the test that keeps the lists honest. */
export function unannouncedChangeTables(): ChangeTable[] {
    const named = new Set([...CHANGE_TABLE_OF.values(), ...UNOWNED_CHANGE_TABLE_OF.values()])
    return CHANGE_TABLES.filter((t) => !named.has(t))
}

const listeners = new Set<(changes: DataChanges) => void>()

/** Called after each write commits, with what it changed. Returns the unsubscribe. */
export function onDataChanges(listener: (changes: DataChanges) => void) {
    listeners.add(listener)
    return () => void listeners.delete(listener)
}

export function announceChanges(changes: DataChanges) {
    if (!CHANGE_TABLES.some((t) => changes[t]?.length)) return
    for (const listener of listeners) {
        try {
            listener(changes)
        } catch (err) {
            console.error('[db] change listener failed:', err)
        }
    }
}
