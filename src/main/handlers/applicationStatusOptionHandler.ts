import { and, asc, eq, isNull, max } from 'drizzle-orm'
import { getDb, writeTransaction } from '../../db'
import { notDeleted } from '../../db/filters'
import * as schema from '../../db/schema'
import { mapApplicationStatusOption } from '../../db/mappers'
import type {
    NewApplicationStatusOption,
    ApplicationStatusOption,
    StatusOptionReset,
} from '../../models'
import {
    DEFAULT_STATUS_OPTIONS,
    DEFAULT_STATUSES,
    isValidStatusColor,
    isValidIconName,
    isStatusKind,
} from '../../shared/applicationStatus'
import { compareKeys, firstKeys, isOrderKey, keyBetween } from '../../shared/orderKey'
import {
    AppError,
    deleteOwned,
    deleteOwnedIn,
    restoreDeleted,
    restoreOwned,
    selectByIdNotDeleted,
    updateNotDeletedOrThrow,
    type Tx,
} from './shared'
import { nowIso } from '../../db/clock'

/**
 * Rejects a payload before it reaches the database. Both fields end up in the
 * renderer as a file lookup and a style attribute, so a bad value is a caller
 * bug worth a message rather than something to quietly correct — see the
 * no-clamping rule in docs/db-model-changes.md.
 */
function assertValid(input: {
    status: string
    icon: string | null
    color: string | null
    kind: string | null
}) {
    if (!input.status.trim()) throw new AppError('errors.data.shared.statusRequired')
    if (input.icon !== null && !isValidIconName(input.icon))
        throw new AppError('errors.data.shared.invalidIcon', { icon: input.icon })
    if (input.color !== null && !isValidStatusColor(input.color))
        throw new AppError('errors.data.shared.invalidColor', { color: input.color })
    if (input.kind !== null && !isStatusKind(input.kind))
        throw new AppError('errors.data.shared.notAStatusKind', { kind: input.kind })
}

/** Ordered the way the picker shows them, so no call site has to re-sort. */
export async function GetAllApplicationStatusOptions() {
    const rows = await getDb()
        .select()
        .from(schema.applicationStatusOptionTable)
        .where(notDeleted(schema.applicationStatusOptionTable))
        .orderBy(
            asc(schema.applicationStatusOptionTable.sortOrder),
            // Two devices adding at the same spot write equal keys.
            asc(schema.applicationStatusOptionTable.id),
        )
    return rows.map(mapApplicationStatusOption)
}

export async function GetApplicationStatusOption(id: string) {
    return selectByIdNotDeleted(
        getDb(),
        schema.applicationStatusOptionTable,
        id,
        mapApplicationStatusOption,
    )
}

function assertSortOrder(sortOrder: unknown) {
    if (!isOrderKey(sortOrder))
        throw new AppError('errors.data.applicationStatusOptionHandler.notAnOrderKey', {
            key: String(sortOrder),
        })
}

/** After every option, deleted ones too, so a restore can't land on the same key. */
async function keyAfterLast(tx: Tx) {
    const t = schema.applicationStatusOptionTable
    const [last] = await tx.select({ sortOrder: max(t.sortOrder) }).from(t)
    return keyBetween(last?.sortOrder ?? null, null)
}

export async function CreateApplicationStatusOption(input: NewApplicationStatusOption) {
    assertValid(input)
    if (input.sortOrder !== undefined) assertSortOrder(input.sortOrder)

    const [row] = await writeTransaction(async (tx) =>
        tx
            .insert(schema.applicationStatusOptionTable)
            .values({
                status: input.status.trim(),
                icon: input.icon,
                color: input.color,
                kind: input.kind,
                sortOrder: input.sortOrder ?? (await keyAfterLast(tx)),
            })
            .returning(),
    )
    if (!row) throw new Error('applicationStatusOption insert returned no row')
    return row.id
}

/** A move sends the one option with a key between its new neighbours (`keyBetween`). */
export async function UpdateApplicationStatusOption(input: ApplicationStatusOption) {
    assertValid(input)
    assertSortOrder(input.sortOrder)

    return writeTransaction((tx) =>
        updateNotDeletedOrThrow(
            tx,
            schema.applicationStatusOptionTable,
            input.id,
            {
                status: input.status.trim(),
                icon: input.icon,
                color: input.color,
                kind: input.kind,
                sortOrder: input.sortOrder,
                objectUpdated: nowIso(),
            },
            'applicationStatusOption',
            mapApplicationStatusOption,
        ),
    )
}

// Owns nothing, and nothing points at it: the events that used an option copied
// its fields rather than referencing it, so deleting a preset leaves every
// timeline it helped write intact.
export async function DeleteApplicationStatusOption(id: string) {
    return deleteOwned(schema.applicationStatusOptionTable, id)
}

/** Comes back at its old sortOrder, so it lands where it was unless the list was reordered since. */
export async function RestoreApplicationStatusOption(id: string) {
    return restoreOwned(schema.applicationStatusOptionTable, id, 'statusOption')
}

/** A reset's undo and redo, all or nothing so a failure can't mix the old list with the defaults. */
export async function SwapApplicationStatusOptions(restore: string[], remove: string[]) {
    const table = schema.applicationStatusOptionTable
    await writeTransaction(async (tx) => {
        for (const id of restore) await restoreDeleted(tx, table, id, 'statusOption')

        for (const id of remove) await deleteOwnedIn(tx, table, id)
    })
    return GetAllApplicationStatusOptions()
}

/** Writes DEFAULT_STATUS_OPTIONS in the caller's transaction. */
export async function insertDefaultStatusOptions(tx: Tx) {
    const keys = firstKeys(DEFAULT_STATUS_OPTIONS.length)
    await tx.insert(schema.applicationStatusOptionTable).values(
        DEFAULT_STATUS_OPTIONS.map((option, index) => ({
            status: option.status,
            icon: option.icon,
            color: option.color,
            kind: option.kind,
            sortOrder: keys[index]!,
        })),
    )
}

/** Defaults added after the first release, each with the kind it follows in the list. */
const LATER_DEFAULTS = [
    { option: DEFAULT_STATUSES.counteroffer, after: 'offer' },
    { option: DEFAULT_STATUSES.withdrawn, after: 'rejected' },
] as const

/**
 * Adds the later defaults to a list written before them, once per user. Skips one whose kind the
 * list has or had (a deleted one isn't wanted back) or whose name is taken, and leaves an emptied
 * list empty. Not a migration: the names need the user's language and the places an order key.
 */
export async function AddLaterDefaultStatuses() {
    const table = schema.applicationStatusOptionTable
    const user = schema.userTable
    await writeTransaction(async (tx) => {
        const [due] = await tx
            .update(user)
            .set({ laterStatusesAddedAt: nowIso() })
            .where(and(eq(user.id, schema.USER_ID), isNull(user.laterStatusesAddedAt)))
            .returning({ id: user.id })
        if (!due) return
        // Deleted rows too, so a restored one can't share a key.
        const rows = await tx
            .select({
                status: table.status,
                kind: table.kind,
                sortOrder: table.sortOrder,
                objectDeleted: table.objectDeleted,
            })
            .from(table)
        rows.sort((a, b) => compareKeys(a.sortOrder, b.sortOrder))
        const live = rows.filter((r) => r.objectDeleted === null)
        if (!live.length) return
        for (const { option, after } of LATER_DEFAULTS) {
            const { status, icon, color, kind } = option
            const named = live.some((r) => r.status.toLowerCase() === status.toLowerCase())
            if (named || rows.some((r) => r.kind === kind)) continue
            const lower = (live.findLast((r) => r.kind === after) ?? rows.at(-1)!).sortOrder
            const upper = rows.find((r) => compareKeys(r.sortOrder, lower) > 0)?.sortOrder ?? null
            const sortOrder = keyBetween(lower, upper)
            await tx.insert(table).values({ status, icon, color, kind, sortOrder })
            // Kept in the list, so the next one sees its key taken.
            rows.push({ status, kind, sortOrder, objectDeleted: null })
            rows.sort((a, b) => compareKeys(a.sortOrder, b.sortOrder))
        }
    })
}

/** Rewords the options still named as the defaults were (`before`, in their order) in the current language. */
export async function rewordDefaultStatusOptions(before: string[]) {
    const table = schema.applicationStatusOptionTable
    await writeTransaction(async (tx) => {
        const rows = await tx
            .select({ id: table.id, status: table.status })
            .from(table)
            .where(notDeleted(table))
        for (const row of rows) {
            const status = DEFAULT_STATUS_OPTIONS[before.indexOf(row.status)]?.status
            if (!status || status === row.status) continue
            await tx
                .update(table)
                .set({ status, objectUpdated: nowIso() })
                .where(eq(table.id, row.id))
        }
    })
}

/** Soft-deletes the current list and writes the defaults in its place. Safe for
 *  the same reason a single delete is: events copied their preset. */
export async function ResetApplicationStatusOptions(): Promise<StatusOptionReset> {
    // Read in the same transaction, so the undo restores exactly the rows this reset replaced.
    const replaced = await writeTransaction(async (tx) => {
        const now = nowIso()
        const rows = await tx
            .update(schema.applicationStatusOptionTable)
            .set({ objectDeleted: now, objectUpdated: now })
            .where(notDeleted(schema.applicationStatusOptionTable))
            .returning({ id: schema.applicationStatusOptionTable.id })
        await insertDefaultStatusOptions(tx)
        return rows.map((r) => r.id)
    })
    return { options: await GetAllApplicationStatusOptions(), replaced }
}
