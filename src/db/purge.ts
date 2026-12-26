// Hard-deletes rows soft-deleted long enough ago that no undo can reach them (sc-195); why a fixed age is in data.md.
import { and, inArray, is, isNotNull, lt, sql, type SQL } from 'drizzle-orm'
import { getTableConfig, SQLiteTable, type SQLiteColumn } from 'drizzle-orm/sqlite-core'
import { withDbFile, writeTransaction, type Tx } from './index'
import { OWNERSHIP, type DeletableTable, type IdColumn } from './ownership'
import * as schema from './schema'

/** How long a deleted row can still be restored. */
export const PURGE_AFTER_DAYS = 30

const DAY_MS = 24 * 60 * 60 * 1000

// SQLite's default limit on bound parameters is far above this; it only keeps statements small.
const CHUNK = 500

const ALL_TABLES: SQLiteTable[] = Object.values(schema).filter((value) => is(value, SQLiteTable))

const DELETABLE = ALL_TABLES.filter((t): t is DeletableTable => 'objectDeleted' in t)

type ForeignKey = {
    holder: SQLiteTable & { id: IdColumn }
    column: SQLiteColumn
    target: DeletableTable
}

const FOREIGN_KEYS: ForeignKey[] = ALL_TABLES.flatMap((holder) =>
    getTableConfig(holder).foreignKeys.map((fk) => {
        const ref = fk.reference()
        return {
            holder: holder as ForeignKey['holder'],
            column: ref.columns[0]!,
            target: ref.foreignTable as DeletableTable,
        }
    }),
)

const isOwnershipKey = (column: SQLiteColumn) =>
    OWNERSHIP.some((e) => e.childFk === column || e.parentFk === column)

// A NOT NULL key that owns nothing (a link's contact) can't be cleared, so the link goes with its target.
const DEPENDENT_KEYS = FOREIGN_KEYS.filter((fk) => fk.column.notNull && !isOwnershipKey(fk.column))

// The rest are cleared on rows that stay, as a deleted row's nullable relations already read null.
const CLEARABLE_KEYS = FOREIGN_KEYS.filter((fk) => !fk.column.notNull)

// A NOT NULL key on the owner (a tracker's listing) means the child can't go while its owner stays.
const PINNING_EDGES = OWNERSHIP.filter((e) => e.parentFk?.notNull)

/** Owned tables before their owners, the cascade's own order. */
const DELETE_ORDER = [...DELETABLE].sort((a, b) => depth(b) - depth(a))

function depth(table: DeletableTable): number {
    const owners = OWNERSHIP.filter((e) => e.child === table)
    return owners.length ? 1 + Math.max(...owners.map((e) => depth(e.parent))) : 0
}

type IdSets = Map<DeletableTable, Set<string>>

const EMPTY: IdSets = new Map(DELETABLE.map((t) => [t, new Set<string>()]))

function chunks(ids: Iterable<string>) {
    const all = [...ids]
    const out: string[][] = []
    for (let i = 0; i < all.length; i += CHUNK) out.push(all.slice(i, i + CHUNK))
    return out
}

function add(sets: IdSets, table: DeletableTable, ids: Iterable<string>, pinned: IdSets) {
    const set = sets.get(table)!
    let grew = false
    for (const id of ids) {
        if (set.has(id) || pinned.get(table)!.has(id)) continue
        set.add(id)
        grew = true
    }
    return grew
}

/** The seeds plus everything they own, and links that can't outlive them, minus `pinned`. */
async function closure(tx: Tx, seeds: IdSets, pinned: IdSets): Promise<IdSets> {
    const sets: IdSets = new Map(DELETABLE.map((t) => [t, new Set<string>()]))
    for (const [table, ids] of seeds) add(sets, table, ids, pinned)
    let grew = true
    while (grew) {
        grew = false
        for (const edge of OWNERSHIP) {
            for (const ids of chunks(sets.get(edge.parent)!)) {
                // Owned rows go whatever their own stamp: nothing could restore them without their owner.
                const owned = edge.childFk
                    ? (
                          await tx
                              .select({ id: edge.child.id })
                              .from(edge.child)
                              .where(inArray(edge.childFk, ids))
                      ).map((r) => r.id)
                    : (
                          await tx
                              .select({ id: edge.parentFk })
                              .from(edge.parent)
                              .where(and(inArray(edge.parent.id, ids), isNotNull(edge.parentFk)))
                      ).map((r) => r.id as string)
                if (add(sets, edge.child, owned, pinned)) grew = true
            }
        }
        for (const fk of DEPENDENT_KEYS) {
            const holder = fk.holder as DeletableTable
            for (const ids of chunks(sets.get(fk.target)!)) {
                const rows = await tx
                    .select({ id: holder.id })
                    .from(holder)
                    .where(inArray(fk.column, ids))
                if (
                    add(
                        sets,
                        holder,
                        rows.map((r) => r.id),
                        pinned,
                    )
                )
                    grew = true
            }
        }
    }
    return sets
}

/** Rows the purge would take whose owner stays and can't let go of them. */
async function newlyPinned(tx: Tx, sets: IdSets, pinned: IdSets) {
    let grew = false
    for (const edge of PINNING_EDGES) {
        for (const ids of chunks(sets.get(edge.child)!)) {
            const owners = await tx
                .select({ ownerId: edge.parent.id, childId: edge.parentFk! })
                .from(edge.parent)
                .where(inArray(edge.parentFk!, ids))
            const kept = owners
                .filter((o) => !sets.get(edge.parent)!.has(o.ownerId))
                .map((o) => o.childId as string)
            if (add(pinned, edge.child, kept, EMPTY)) grew = true
        }
    }
    return grew
}

export type PurgeResult = {
    /** Hard-deleted ids per table, for callers that clean up files named by them. */
    purged: Map<DeletableTable, string[]>
    count: number
}

/** One transaction, so a failure leaves every row as it was and the next launch retries. */
export function purgeDeleted(now: Date = new Date()): Promise<PurgeResult> {
    const cutoff = new Date(now.getTime() - PURGE_AFTER_DAYS * DAY_MS).toISOString()
    return writeTransaction((tx) => purgeRows(tx, (table) => lt(table.objectDeleted, cutoff)))
}

/** Purges every deleted row, however recent, from a copy of the database, and its freed pages with them. */
export function purgeCopy(file: string): Promise<PurgeResult> {
    return withDbFile(file, async (db) => {
        const result = await db.transaction((tx) =>
            purgeRows(tx, (table) => isNotNull(table.objectDeleted)),
        )
        if (result.count > 0) await db.$client.execute('VACUUM')
        return result
    })
}

async function purgeRows(tx: Tx, isGoing: (table: DeletableTable) => SQL): Promise<PurgeResult> {
    const seeds: IdSets = new Map()
    for (const table of DELETABLE) {
        const rows = await tx.select({ id: table.id }).from(table).where(isGoing(table))
        seeds.set(table, new Set(rows.map((r) => r.id)))
    }
    const pinned: IdSets = new Map(DELETABLE.map((t) => [t, new Set<string>()]))
    let sets = await closure(tx, seeds, pinned)
    while (await newlyPinned(tx, sets, pinned)) sets = await closure(tx, seeds, pinned)

    const count = [...sets.values()].reduce((sum, ids) => sum + ids.size, 0)
    const purged = new Map<DeletableTable, string[]>()
    if (count === 0) return { purged, count }

    // Checked at commit instead, so a parentFk owner and its child can go in either order.
    await tx.run(sql`PRAGMA defer_foreign_keys = ON`)
    for (const fk of CLEARABLE_KEYS) {
        const going = sets.get(fk.target)!
        const holderGoing = sets.get(fk.holder as DeletableTable)
        for (const ids of chunks(going)) {
            const rows = await tx
                .select({ id: fk.holder.id })
                .from(fk.holder)
                .where(inArray(fk.column, ids))
            const staying = rows.map((r) => r.id).filter((id) => !holderGoing?.has(id))
            for (const stay of chunks(staying)) {
                await tx
                    .update(fk.holder)
                    .set({ [fk.column.name]: null })
                    .where(inArray(fk.holder.id, stay))
            }
        }
    }
    for (const table of DELETE_ORDER) {
        const ids = sets.get(table)!
        if (ids.size === 0) continue
        for (const chunk of chunks(ids)) await tx.delete(table).where(inArray(table.id, chunk))
        purged.set(table, [...ids])
    }
    return { purged, count }
}
