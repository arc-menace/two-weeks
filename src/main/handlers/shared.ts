// Helpers shared across the per-entity handler files.
import { and, eq, inArray } from 'drizzle-orm'
import type { InferInsertModel, InferSelectModel } from 'drizzle-orm'
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core'
import { getDb, writeTransaction, type Tx } from '../../db'
import { notDeleted } from '../../db/filters'
import { OWNERSHIP, type DeletableTable } from '../../db/ownership'
import type { KeyMetric } from '../../models'
import { isValidMonth, normalizeKeyMetrics } from '../../shared/journal'
import { normalizeShortcutOverrides } from '../../shared/shortcuts'
import { normalizeHiddenNetworks } from '../../shared/companyProfile'
import { isValidEmail, normalizeProfileLinks } from '../../shared/profile'
import { toSiteUrl } from '../../shared/externalLink'
import {
    MAX_CUSTOM_PROMPT,
    MAX_PROMPT_NOTES,
    normalizeAiPromptSettings,
} from '../../shared/aiPrompts'
import {
    MAX_FILE_SIZE_LIMIT_KB,
    MAX_PAGE_LIMIT,
    normalizeValidationSettings,
} from '../../shared/resumeValidation'
import { nowIso, nowIsoUnique } from '../../db/clock'
import { formatNumber, t, type Message, type MessageKey, type MessageParams } from '../../i18n'

// The one error a user may read: IPC carries its key for the renderer to word, anything else is masked (ipc.ts, docs/i18n.md)
export class AppError extends Error {
    constructor(
        readonly key: MessageKey,
        readonly params?: MessageParams,
    ) {
        super(t(key, params))
        this.name = 'AppError'
    }

    /** What crosses IPC in place of the translated text. */
    toMessage(): Message {
        return { key: this.key, params: this.params }
    }
}

export type { Tx }

// The last segment of every key under `Prefix`, so a helper can take a literal and build the key
type KeysUnder<Prefix extends string, K = MessageKey> = K extends `${Prefix}.${infer Name}`
    ? Name
    : never

/** A row a "not found" message can name; a key each, since a translation inflects the noun. */
export type EntityName = KeysUnder<'errors.data.shared.notFound'>
/** A row a restore can refuse for having a deleted owner. */
export type RestorableName = KeysUnder<'errors.data.shared.ownerDeleted'>
/** A field `requireText` checks. */
export type RequiredField = KeysUnder<'errors.data.shared.required'>
/** A field `optionalText` checks. */
export type TextField = KeysUnder<'errors.data.shared.notText'>

/** `<entity> <id> not found`, for a write that found no live row. */
export function notFound(entity: EntityName, id: string) {
    return new AppError(`errors.data.shared.notFound.${entity}`, { id })
}

/** What a shared validator reports, as an AppError. */
export const problemError = (problem: Message) => new AppError(problem.key, problem.params)

/**
 * Throws unless `id` names a row of `table` that exists and is not soft-deleted.
 * Written FKs are only checked by SQLite for existence, not for `objectDeleted`,
 * so a create/update that writes a foreign id has to call this itself before
 * pointing a live row at a deleted one. Run inside the same transaction as the
 * write it's guarding, so the check and the write see the same snapshot.
 */
export async function assertLive(
    tx: Tx,
    table: SQLiteTable & { id: SQLiteColumn; objectDeleted: SQLiteColumn },
    id: string,
    entity: EntityName,
) {
    const rows = await tx
        .select({ id: table.id })
        .from(table)
        .where(and(eq(table.id, id), notDeleted(table)))
        .limit(1)
    if (rows.length === 0) throw notFound(entity, id)
}

// The read helpers take either; the write helpers take only `tx`, since every
// write runs inside `writeTransaction`.
export type Queryable = Tx | ReturnType<typeof getDb>

/** `select().from(table).where(notDeleted(table))`, mapped. For a plain "list everything live" handler. */
export async function selectAllNotDeleted<
    Table extends SQLiteTable & { objectDeleted: SQLiteColumn },
    T,
>(db: Queryable, table: Table, mapper: (row: InferSelectModel<Table>) => T): Promise<T[]> {
    const rows = await db.select().from(table).where(notDeleted(table))
    return (rows as InferSelectModel<Table>[]).map(mapper)
}

/** Same shape by id instead of all rows; `null` when the id is missing or soft-deleted. */
export async function selectByIdNotDeleted<
    Table extends SQLiteTable & { id: SQLiteColumn; objectDeleted: SQLiteColumn },
    T,
>(
    db: Queryable,
    table: Table,
    id: string,
    mapper: (row: InferSelectModel<Table>) => T,
): Promise<T | null> {
    const rows = await db
        .select()
        .from(table)
        .where(and(eq(table.id, id), notDeleted(table)))
        .limit(1)
    const row = rows[0] as InferSelectModel<Table> | undefined
    return row ? mapper(row) : null
}

/**
 * Updates a live row by id, throwing `AppError` (not a raw not-found string)
 * if the id is missing or already soft-deleted. `values` is whatever the
 * caller wants to `.set()` — this only wraps the where-clause and the
 * empty-result check that every entity's update repeats identically.
 */
export async function updateNotDeletedOrThrow<
    Table extends SQLiteTable & { id: SQLiteColumn; objectDeleted: SQLiteColumn },
    T,
>(
    tx: Tx,
    table: Table,
    id: string,
    values: Partial<InferInsertModel<Table>>,
    entity: EntityName,
    mapper: (row: InferSelectModel<Table>) => T,
): Promise<T> {
    const returned = await tx
        .update(table)
        .set(values as never)
        .where(and(eq(table.id, id), notDeleted(table)))
        .returning()
    const row = (returned as InferSelectModel<Table>[])[0]
    if (!row) throw notFound(entity, id)
    return mapper(row)
}

/**
 * Stamps `objectDeleted` on a live row; `false` if the id was already missing
 * or deleted. For rows that own nothing; a cascade goes through `deleteOwnedAt`,
 * which mints its own stamp.
 */
export async function softDelete(
    tx: Tx,
    table: SQLiteTable & { id: SQLiteColumn; objectDeleted: SQLiteColumn },
    id: string,
): Promise<boolean> {
    return stampDeleted(tx, table, id, nowIso())
}

async function stampDeleted(
    tx: Tx,
    table: SQLiteTable & { id: SQLiteColumn; objectDeleted: SQLiteColumn },
    id: string,
    deletedAt: string,
): Promise<boolean> {
    const rows = await tx
        .update(table)
        .set({ objectDeleted: deletedAt })
        .where(and(eq(table.id, id), notDeleted(table)))
        .returning()
    return rows.length > 0
}

/**
 * Stamps everything the given rows own, and everything those rows own, to any
 * depth. The policy itself is `OWNERSHIP` in db/ownership.ts — `restampOwned`
 * knows only how to walk a graph, so adding an owned level is a row there
 * rather than another hand-written cascade here.
 *
 * Only live children are stamped, so a child that was already deleted on its
 * own keeps its original timestamp, matching what a standalone `softDelete`
 * does. The whole walk shares one `deletedAt` so a cascade reads as a single
 * moment.
 *
 * Runs in the caller's transaction; a partial cascade can never commit.
 */
async function cascadeSoftDelete(tx: Tx, table: DeletableTable, ids: string[], deletedAt: string) {
    await restampOwned(tx, table, ids, null, deletedAt)
}

/** The reverse of `cascadeSoftDelete`: only rows carrying `deletedAt`, so a row
 *  deleted on its own before the cascade stays deleted. That holds only because
 *  a cascade's stamp comes from `nowIsoUnique`, later than any earlier delete's. */
async function cascadeRestore(tx: Tx, table: DeletableTable, ids: string[], deletedAt: string) {
    await restampOwned(tx, table, ids, deletedAt, null)
}

/** Moves every row the given rows own, to any depth, from stamp `from` to `to`
 *  (null is live). Walking on from only the rows it changed is what leaves a row
 *  with another stamp, and everything under it, alone. */
async function restampOwned(
    tx: Tx,
    table: DeletableTable,
    ids: string[],
    from: string | null,
    to: string | null,
) {
    if (ids.length === 0) return
    for (const edge of OWNERSHIP.filter((e) => e.parent === table)) {
        // A parentFk edge needs one extra read: the key naming the child sits on
        // the parent, so there is nothing on the child to match `ids` against.
        // The parent rows were restamped a moment ago and are still present —
        // deletes are soft — so they are fetched by id with no stamp filter.
        const childIds = edge.childFk
            ? ids
            : (
                  await tx
                      .select({ id: edge.parentFk })
                      .from(edge.parent)
                      .where(inArray(edge.parent.id, ids))
              )
                  .map((r) => r.id)
                  .filter((id): id is string => id !== null)
        if (childIds.length === 0) continue

        const rows = await tx
            .update(edge.child)
            .set({ objectDeleted: to })
            .where(
                and(
                    inArray(edge.childFk ?? edge.child.id, childIds),
                    from === null ? notDeleted(edge.child) : eq(edge.child.objectDeleted, from),
                ),
            )
            .returning({ id: edge.child.id })
        await restampOwned(
            tx,
            edge.child,
            rows.map((r) => r.id),
            from,
            to,
        )
    }
}

/**
 * The whole of every `delete*` handler: stamp the row, then stamp what it owns.
 * Returns false if the id was already missing or deleted, without walking.
 *
 * Entities that own nothing use this too — they simply match no edge — so no
 * handler has to know whether it is a cascade root.
 */
export async function deleteOwned(table: DeletableTable, id: string) {
    return writeTransaction((tx) => deleteOwnedIn(tx, table, id))
}

/** `deleteOwned` in the caller's transaction, for a write that deletes among others. */
export async function deleteOwnedIn(tx: Tx, table: DeletableTable, id: string) {
    return (await deleteOwnedAt(tx, table, id)) !== false
}

/**
 * `deleteOwnedIn` returning the stamp it used, or false, for a delete that stamps
 * more rows itself. The only way to start a cascade, so its stamp always comes
 * from `nowIsoUnique` and restore can't take an earlier delete for part of it (sc-554).
 */
export async function deleteOwnedAt(
    tx: Tx,
    table: DeletableTable,
    id: string,
): Promise<string | false> {
    const deletedAt = nowIsoUnique()
    if (!(await stampDeleted(tx, table, id, deletedAt))) return false
    await cascadeSoftDelete(tx, table, [id], deletedAt)
    return deletedAt
}

/**
 * Writes a natural-key row (`db/naturalIds.ts`), reviving a tombstone at its id as just added,
 * since the primary key would refuse a second row. Throws `taken` when a live row holds the id.
 */
export async function insertOrRevive<
    Table extends SQLiteTable & {
        id: SQLiteColumn
        objectCreated: SQLiteColumn
        objectUpdated: SQLiteColumn
        objectDeleted: SQLiteColumn
    },
>(
    tx: Tx,
    table: Table,
    id: string,
    values: Omit<InferInsertModel<Table>, 'id'>,
    taken: Message,
): Promise<InferSelectModel<Table>> {
    const [existing] = await tx
        .select({ deletedAt: table.objectDeleted })
        .from(table)
        .where(eq(table.id, id))
    if (existing && existing.deletedAt === null) throw new AppError(taken.key, taken.params)
    const now = nowIso()
    const returned = existing
        ? await tx
              .update(table)
              .set({
                  ...values,
                  objectCreated: now,
                  objectUpdated: now,
                  objectDeleted: null,
              })
              .where(eq(table.id, id))
              .returning()
        : await tx
              .insert(table)
              // Drizzle can't narrow a generic table's insert shape; `values` is typed above.
              .values({ ...values, id } as never)
              .returning()
    const row = (returned as InferSelectModel<Table>[])[0]
    if (!row) throw new Error(`insert of ${id} returned no row`)
    return row
}

/**
 * Undoes `deleteOwned`: clears the row's stamp and, through `cascadeRestore`,
 * every owned row stamped at the same moment. Refuses when an owner is deleted,
 * since the row would come back under nothing. Returns the moment it cleared, or
 * false if the row is missing or live. Runs in the caller's transaction.
 */
export async function restoreDeleted(
    tx: Tx,
    table: DeletableTable,
    id: string,
    entity: RestorableName,
): Promise<string | false> {
    const [row] = await tx
        .select({ deletedAt: table.objectDeleted })
        .from(table)
        .where(eq(table.id, id))
    const deletedAt = row?.deletedAt
    if (typeof deletedAt !== 'string') return false
    await assertOwnersLive(tx, table, id, entity)
    await tx.update(table).set({ objectDeleted: null }).where(eq(table.id, id))
    await cascadeRestore(tx, table, [id], deletedAt)
    return deletedAt
}

async function assertOwnersLive(tx: Tx, table: DeletableTable, id: string, entity: RestorableName) {
    for (const edge of OWNERSHIP.filter((e) => e.child === table)) {
        const owners = edge.childFk
            ? await tx
                  .select({ id: edge.parent.id, deletedAt: edge.parent.objectDeleted })
                  .from(edge.parent)
                  .where(
                      inArray(
                          edge.parent.id,
                          tx
                              .select({ id: edge.childFk })
                              .from(edge.child)
                              .where(eq(edge.child.id, id)),
                      ),
                  )
            : await tx
                  .select({ id: edge.parent.id, deletedAt: edge.parent.objectDeleted })
                  .from(edge.parent)
                  .where(eq(edge.parentFk, id))
        if (owners.length && owners.every((o) => o.deletedAt !== null))
            throw new AppError(`errors.data.shared.ownerDeleted.${entity}`, { id })
    }
}

/** The whole of most `restore*` handlers. */
export async function restoreOwned(table: DeletableTable, id: string, entity: RestorableName) {
    return writeTransaction(async (tx) => (await restoreDeleted(tx, table, id, entity)) !== false)
}

/** A required text field, trimmed. */
export function requireText(value: unknown, field: RequiredField): string {
    if (typeof value !== 'string' || !value.trim())
        throw new AppError(`errors.data.shared.required.${field}`)
    return value.trim()
}

/** An optional text field: trimmed, with blank written as null. */
export function optionalText(value: unknown, field: TextField): string | null {
    if (value === null || value === undefined) return null
    if (typeof value !== 'string') throw new AppError(`errors.data.shared.notText.${field}`)
    return value.trim() || null
}

/** Months are written as given — 'yyyy-mm' text, never a Date. `endBeforeStart` is for months
 *  that aren't a start and an end (a certification's issue and expiry). */
export function assertMonthRange(
    start: string | null,
    end: string | null,
    endBeforeStart: MessageKey = 'errors.data.shared.endMonthBeforeStart',
) {
    for (const month of [start, end]) {
        if (month !== null && !isValidMonth(month))
            throw new AppError('errors.data.shared.notAMonth', { month })
    }
    if (start !== null && end !== null && end < start) throw new AppError(endBeforeStart)
}

/** The JSON value columns, normalized and serialized for the write. */
export function shortcutsJson(value: unknown): string {
    const overrides = normalizeShortcutOverrides(value)
    if (!overrides) throw new AppError('errors.data.shared.shortcutsInvalid')
    return JSON.stringify(overrides)
}

export function hiddenNetworksJson(value: unknown): string {
    const networks = normalizeHiddenNetworks(value)
    if (!networks) throw new AppError('errors.data.shared.hiddenNetworksInvalid')
    return JSON.stringify(networks)
}

export function validationSettingsJson(value: unknown): string {
    const settings = normalizeValidationSettings(value)
    if (!settings) {
        // The KB limit is unseparated, as the setting's own field shows it
        throw new AppError('errors.data.shared.validationSettingsInvalid', {
            maxPages: MAX_PAGE_LIMIT,
            maxKb: MAX_FILE_SIZE_LIMIT_KB,
        })
    }
    return JSON.stringify(settings)
}

export function aiPromptSettingsJson(value: unknown): string {
    const settings = normalizeAiPromptSettings(value)
    if (!settings) {
        throw new AppError('errors.data.shared.aiPromptSettingsInvalid', {
            maxNotes: formatNumber(MAX_PROMPT_NOTES),
            maxCustom: formatNumber(MAX_CUSTOM_PROMPT),
        })
    }
    return JSON.stringify(settings)
}

export function profileLinksJson(value: unknown): string {
    const links = normalizeProfileLinks(value)
    if (!links) throw new AppError('errors.data.shared.profileLinksInvalid')
    const bad = links.find((l) => !toSiteUrl(l.url))
    if (bad) throw new AppError('errors.data.shared.notAWebAddress', { url: bad.url })
    return JSON.stringify(links)
}

export function emailOrNull(value: unknown): string | null {
    const email = optionalText(value, 'email')
    if (email !== null && !isValidEmail(email))
        throw new AppError('errors.data.shared.notAnEmail', { email })
    return email
}

export function keyMetricsJson(value: unknown): string {
    const metrics: KeyMetric[] | null = normalizeKeyMetrics(value)
    if (!metrics) throw new AppError('errors.data.shared.keyMetricsInvalid')

    return JSON.stringify(metrics)
}

/** A save dialog starting at `defaultPath`; null when cancelled. ipc.ts supplies it with the dialog's title and filters. */
export type PickSavePath = (defaultPath: string) => Promise<string | null>
