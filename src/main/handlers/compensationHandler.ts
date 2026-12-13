import { and, eq, getTableName, inArray, ne } from 'drizzle-orm'
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core'
import { getDb, writeTransaction } from '../../db'
import { notDeleted, NOT_DELETED } from '../../db/filters'
import { OWNERSHIP } from '../../db/ownership'
import * as schema from '../../db/schema'
import { mapCompensation } from '../../db/mappers'
import type {
    Compensation,
    CompensationUpdate,
    NewCompensation,
    NewCompensationItem,
    PaySaved,
    PaySlot,
    PayWrite,
} from '../../models'
import {
    annualOverrideError,
    compensationItemError,
    expectedAnnual,
    isValidCurrency,
    isValidHoursPerWeek,
    normalizeItemDetails,
} from '../../shared/compensation'
import { firstKeys, keysInOrder } from '../../shared/orderKey'
import { shortId } from '../../shared/shortId'
import type { MessageKey } from '../../i18n'
import { compensationWith } from './hydration'
import {
    AppError,
    assertLive,
    deleteOwned,
    deleteOwnedIn,
    notFound,
    optionalText,
    problemError,
    type Tx,
} from './shared'
import { nowIso } from '../../db/clock'

// A package is written whole: its items ride along in the payload and the
// handler reconciles them. The yearly figure (the override, else the estimate)
// is cached on every write.

type Queryable = Tx | ReturnType<typeof getDb>

function assertValid(input: NewCompensation) {
    if (input.currency !== null && !isValidCurrency(input.currency)) {
        throw new AppError('errors.data.compensationHandler.notACurrency', {
            currency: input.currency,
        })
    }
    if (input.hoursPerWeek !== null && !isValidHoursPerWeek(input.hoursPerWeek)) {
        throw new AppError('errors.data.compensationHandler.hoursOutOfRange', {
            hours: input.hoursPerWeek,
        })
    }
    const override = annualOverrideError(input.annualOverrideMin, input.annualOverrideMax)
    if (override) throw problemError(override)
    if (!Array.isArray(input.items))
        throw new AppError('errors.data.compensationHandler.itemsNotAList')
    for (const item of input.items) {
        const error = compensationItemError(item)
        if (error) throw problemError(error)
    }
}

/** Enumerated, not spread: an IPC payload can carry id/objectCreated. */
function packageValues(input: NewCompensation) {
    const expected = expectedAnnual(input)
    return {
        currency: input.currency,
        hoursPerWeek: input.hoursPerWeek,
        notes: optionalText(input.notes, 'notes'),
        annualOverrideMin: input.annualOverrideMin,
        annualOverrideMax: input.annualOverrideMax,
        estimatedAnnualMin: expected?.min ?? null,
        estimatedAnnualMax: expected?.max ?? null,
    }
}

function itemValues(item: NewCompensationItem, sortOrder: string) {
    const details = normalizeItemDetails(item.details)
    return {
        category: item.category,
        kind: item.kind.trim(),
        label: optionalText(item.label, 'label'),
        amountMin: item.amountMin,
        amountMax: item.amountMax,
        period: item.period,
        percentMin: item.percentMin,
        percentMax: item.percentMax,
        percentOf: item.percentOf,
        quantity: item.quantity,
        quantityUnit: optionalText(item.quantityUnit, 'quantityUnit'),
        isGuaranteed: item.isGuaranteed,
        details: details ? JSON.stringify(details) : null,
        notes: optionalText(item.notes, 'notes'),
        sortOrder,
    }
}

async function readCompensation(db: Queryable, id: string) {
    const row = await db.query.compensationTable.findFirst({
        where: { id, ...NOT_DELETED },
        with: compensationWith,
    })
    return row ? mapCompensation(row) : null
}

async function userCurrency(tx: Tx): Promise<string | null> {
    const [user] = await tx
        .select({ currency: schema.userTable.currency })
        .from(schema.userTable)
        .where(eq(schema.userTable.id, schema.USER_ID))
    return user?.currency ?? null
}

/** The package and its items, inside the caller's transaction. */
export async function insertCompensation(tx: Tx, input: NewCompensation) {
    assertValid(input)
    // A new package without a currency takes the user's, so pay can be compared with theirs.
    const currency = input.currency ?? (await userCurrency(tx))
    const [row] = await tx
        .insert(schema.compensationTable)
        .values({ ...packageValues(input), currency })
        .returning()
    if (!row) throw new Error('compensation insert returned no row')
    if (input.items.length) {
        const keys = firstKeys(input.items.length)
        await tx.insert(schema.compensationItemTable).values(
            input.items.map((item, i) => ({
                ...itemValues(item, keys[i]!),
                compensationId: row.id,
            })),
        )
    }
    return row.id
}

/**
 * Throws unless `id` is a live package that no other row points at. A package
 * can hang off a listing (stated or estimated) or a timeline event, and each
 * must have one owner or the cascade would delete it out from under another.
 * The slots are read off OWNERSHIP so a new one can't be missed here.
 *
 * `self` is the row and column doing the write, exempted so an edit can send
 * back the id it already holds.
 */
export async function assertCompensationUnclaimed(
    tx: Tx,
    id: string,
    self: { column: SQLiteColumn; rowId: string | null },
) {
    await assertLive(tx, schema.compensationTable, id, 'compensation')
    for (const edge of OWNERSHIP) {
        if (edge.child !== schema.compensationTable || !edge.parentFk) continue
        const exempt = edge.parentFk === self.column && self.rowId !== null
        const [claimant] = await tx
            .select({ id: edge.parent.id })
            .from(edge.parent)
            .where(
                and(
                    eq(edge.parentFk, id),
                    notDeleted(edge.parent),
                    exempt ? ne(edge.parent.id, self.rowId!) : undefined,
                ),
            )
            .limit(1)
        if (claimant) {
            const owner = getTableName(edge.parent).replace(/_table$/, '')
            throw new AppError('errors.data.compensationHandler.alreadyClaimed', {
                id,
                owner,
                ownerId: claimant.id,
            })
        }
    }
}

/** Refuses relinking package `compensationId` into a slot that holds other pay since it was
 *  removed (see RestoreCompensationInto). The CLI prints the refusal, so it names the short id. */
export function assertSlotHoldsNoOtherPay(
    held: string | undefined,
    compensationId: string,
    refusal: MessageKey,
) {
    if (held && held !== compensationId) throw new AppError(refusal, { id: shortId(held) })
}

export async function GetCompensation(id: string) {
    return readCompensation(getDb(), id)
}

/** Reads through the listing, which is the side holding the key. */
export async function GetCompensationForListing(jobListingId: string) {
    const listing = await getDb().query.jobListingTable.findFirst({
        where: { id: jobListingId, ...NOT_DELETED },
        with: { compensation: { where: NOT_DELETED, with: compensationWith } },
    })
    return listing?.compensation ? mapCompensation(listing.compensation) : null
}

/** Created free-standing, then linked by whatever names its id. */
export async function CreateCompensation(input: NewCompensation) {
    return writeTransaction((tx) => insertCompensation(tx, input))
}

/** Items with an id are updated, new ones inserted, and live ones left out soft-deleted. */
export async function UpdateCompensation(input: CompensationUpdate): Promise<Compensation> {
    return writeTransaction(async (tx) => {
        await updateCompensationIn(tx, input)
        const read = await readCompensation(tx, input.id)
        if (!read) throw new Error(`compensation ${input.id} not found after update`)
        return read
    })
}

async function updateCompensationIn(tx: Tx, input: CompensationUpdate) {
    assertValid(input)
    const now = nowIso()
    const updated = await tx
        .update(schema.compensationTable)
        .set({ ...packageValues(input), objectUpdated: now })
        .where(and(eq(schema.compensationTable.id, input.id), notDeleted(schema.compensationTable)))
        .returning({ id: schema.compensationTable.id })
    if (updated.length === 0) throw notFound('compensation', input.id)

    const items = schema.compensationItemTable
    const live = await tx
        .select({ id: items.id, sortOrder: items.sortOrder })
        .from(items)
        .where(and(eq(items.compensationId, input.id), notDeleted(items)))
    const liveKeys = new Map(live.map((r) => [r.id, r.sortOrder]))
    const kept = new Set<string>()
    for (const item of input.items) {
        if (!item.id) continue
        // Only this package's live items: an id from another package can't be pulled across.
        if (!liveKeys.has(item.id) || kept.has(item.id)) {
            throw notFound('compensationItem', item.id)
        }
        kept.add(item.id)
    }
    // Items still in order keep their keys, so a drag rewrites only the moved one's.
    const keys = keysInOrder(input.items.map((item) => (item.id && liveKeys.get(item.id)) || null))

    for (const [i, item] of input.items.entries()) {
        if (!item.id) {
            await tx
                .insert(items)
                .values({ ...itemValues(item, keys[i]!), compensationId: input.id })
            continue
        }
        await tx
            .update(items)
            .set({ ...itemValues(item, keys[i]!), objectUpdated: now })
            .where(eq(items.id, item.id))
    }

    const removed = [...liveKeys.keys()].filter((id) => !kept.has(id))
    if (removed.length) {
        await tx.update(items).set({ objectDeleted: now }).where(inArray(items.id, removed))
    }
}

/** A table whose rows each own one package through `compensationId`. */
type PayOwnerTable = typeof schema.jobListingTable | typeof schema.applicationTrackerStatusTable

/** One transaction, so a refused owner write (`link`) leaves its pay as it was (sc-192). */
export async function saveWithPay<T>(
    tx: Tx,
    owner: { table: PayOwnerTable; id: string },
    pay: PayWrite,
    link: (compensationId: string | null) => Promise<T>,
): Promise<PaySaved<T>> {
    const { table, id } = owner
    // Read here, not taken from the payload, so a stale form can't write over another owner's package.
    const [row] = await tx
        .select({ held: schema.compensationTable.id })
        .from(table)
        .innerJoin(
            schema.compensationTable,
            and(
                eq(schema.compensationTable.id, table.compensationId),
                notDeleted(schema.compensationTable),
            ),
        )
        .where(and(eq(table.id, id), notDeleted(table)))
    const held = row?.held ?? null

    let compensationId: string | null = null
    if (pay && held) {
        await updateCompensationIn(tx, { ...pay, id: held })
        compensationId = held
    } else if (pay) {
        compensationId = await insertCompensation(tx, pay)
    }
    const written = await link(compensationId)
    // Only once the owner lets go, so the cascade never reaches a held package.
    const removed =
        !pay && held && (await deleteOwnedIn(tx, schema.compensationTable, held)) ? held : null
    if (removed) {
        // The owner no longer names it, so this is the only record of where it was.
        const slot: PaySlot = table === schema.jobListingTable ? { listingId: id } : { stepId: id }
        await tx
            .update(schema.compensationTable)
            .set({ removedFrom: JSON.stringify(slot) })
            .where(eq(schema.compensationTable.id, removed))
    }
    return { owner: written, removedCompensationId: removed }
}

// Takes its items with it. Whatever pointed at it keeps a dangling id, which
// reads back null through the NOT_DELETED filter on the relation.
export async function DeleteCompensation(id: string): Promise<boolean> {
    return deleteOwned(schema.compensationTable, id)
}

export type { Compensation }
