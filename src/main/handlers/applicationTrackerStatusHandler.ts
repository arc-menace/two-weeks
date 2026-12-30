import { and, eq, inArray, isNotNull } from 'drizzle-orm'
import { getDb, writeTransaction } from '../../db'
import { notDeleted, NOT_DELETED } from '../../db/filters'
import * as schema from '../../db/schema'
import { mapApplicationTrackerStatus } from '../../db/mappers'
import type {
    ApplicationTrackerStatus,
    ApplicationTrackerStatusUpdate,
    NewApplicationTrackerStatus,
    PaySaved,
    PayWrite,
} from '../../models'
import {
    canCarryPay,
    compareStatuses,
    dateSlot,
    GHOSTED_STATUS,
    isValidStatusColor,
    isValidIconName,
    isValidEventDuration,
    MAX_EVENT_DURATION_MINUTES,
    isStatusKind,
    newStepSlot,
    PAY_KIND_ERROR,
    sameDay,
    slotKeepsDateOrder,
    statusUpdateOf,
} from '../../shared/applicationStatus'
import { ghostDate, ghostDismissed } from '../../shared/ghosting'
import { isContactMethod } from '../../shared/contactMethod'
import { compareKeys, keysInOrder } from '../../shared/orderKey'
import { applicationTrackerStatusWith } from './hydration'
import {
    AppError,
    assertLive,
    deleteOwnedIn,
    notFound,
    optionalText,
    problemError,
    restoreDeleted,
    type Tx,
} from './shared'
import {
    assertCompensationUnclaimed,
    assertSlotHoldsNoOtherPay,
    saveWithPay,
} from './compensationHandler'
import { GetUser } from './userHandler'
import { nowDate, nowIso } from '../../db/clock'
import { track } from '../telemetry/telemetry'

type Queryable = Tx | ReturnType<typeof getDb>

async function readStatus(db: Queryable, id: string) {
    const row = await db.query.applicationTrackerStatusTable.findFirst({
        where: { id, ...NOT_DELETED },
        with: applicationTrackerStatusWith,
    })
    return row ? mapApplicationTrackerStatus(row) : null
}

async function assertCompensationLinkable(
    tx: Tx,
    compensationId: string | null,
    selfId: string | null,
) {
    if (compensationId === null) return
    await assertCompensationUnclaimed(tx, compensationId, {
        column: schema.applicationTrackerStatusTable.compensationId,
        rowId: selfId,
    })
}

/** Same rule as the status options a step is built from — the icon becomes a
 *  file lookup and the color a style attribute in the renderer. */
function assertValid(input: {
    status: string
    icon: string | null
    color: string | null
    kind: string | null
    contactMethod: string | null
    compensationId: string | null
    eventDate: Date | null
    eventHasTime: boolean
    durationMinutes: number | null
}) {
    if (!input.status.trim()) throw new AppError('errors.data.shared.statusRequired')
    if (typeof input.eventHasTime !== 'boolean')
        throw new AppError('errors.data.applicationTrackerStatusHandler.hasTimeNotBoolean')
    if (input.eventHasTime && !input.eventDate)
        throw new AppError('errors.data.applicationTrackerStatusHandler.timeNeedsDate')
    if (input.durationMinutes !== null) {
        if (!input.eventHasTime)
            throw new AppError('errors.data.applicationTrackerStatusHandler.durationNeedsTime')
        if (!isValidEventDuration(input.durationMinutes))
            throw new AppError('errors.data.applicationTrackerStatusHandler.durationOutOfRange', {
                max: MAX_EVENT_DURATION_MINUTES,
            })
    }
    if (input.icon !== null && !isValidIconName(input.icon))
        throw new AppError('errors.data.shared.invalidIcon', { icon: input.icon })
    if (input.color !== null && !isValidStatusColor(input.color))
        throw new AppError('errors.data.shared.invalidColor', { color: input.color })
    if (input.kind !== null && !isStatusKind(input.kind))
        throw new AppError('errors.data.shared.notAStatusKind', { kind: input.kind })
    if (input.compensationId !== null && !canCarryPay(input.kind))
        throw problemError(PAY_KIND_ERROR)
    if (input.contactMethod !== null && !isContactMethod(input.contactMethod))
        throw new AppError('errors.data.shared.notAContactMethod', {
            method: input.contactMethod,
        })
}

/** A live step's row, for its tracker id, with its dates parsed. */
async function readRow(tx: Tx, id: string) {
    const row = await tx.query.applicationTrackerStatusTable.findFirst({
        where: { id, ...NOT_DELETED },
    })
    if (!row) throw notFound('applicationTrackerStatus', id)
    return { applicationTrackerId: row.applicationTrackerId, ...mapApplicationTrackerStatus(row) }
}

/** The tracker's live steps in timeline order, leaving out `exceptId`. */
async function orderedSteps(tx: Tx, applicationTrackerId: string, exceptId: string) {
    const rows = await tx.query.applicationTrackerStatusTable.findMany({
        where: { applicationTrackerId, ...NOT_DELETED },
    })
    return rows
        .filter((r) => r.id !== exceptId)
        .map(mapApplicationTrackerStatus)
        .sort(compareStatuses)
}

/**
 * Puts `id` (holding key `own`, null for a new row) at `slot` among `others`. It keeps
 * its key when that already sorts there, else takes one between its neighbours, so
 * only this row is written unless it lands between two equal keys (see keysInOrder).
 */
async function placeAt(
    tx: Tx,
    id: string,
    own: string | null,
    others: { id: string; position: string }[],
    slot: number,
) {
    const t = schema.applicationTrackerStatusTable
    const lower = others[slot - 1]?.position
    const upper = others[slot]?.position
    const fits =
        own !== null &&
        (lower === undefined || compareKeys(lower, own) < 0) &&
        (upper === undefined || compareKeys(own, upper) < 0)
    const rows: { id: string; key: string | null }[] = others.map((o) => ({
        id: o.id,
        key: o.position,
    }))
    rows.splice(slot, 0, { id, key: fits ? own : null })
    const keys = keysInOrder(rows.map((r) => r.key))
    for (const [i, row] of rows.entries()) {
        const before = row.id === id ? own : row.key
        if (keys[i] === before) continue
        await tx.update(t).set({ position: keys[i] }).where(eq(t.id, row.id))
    }
}

/** Places a step by its date, or last when it has none. */
async function placeByDate(
    tx: Tx,
    applicationTrackerId: string,
    id: string,
    own: string | null,
    date: Date | null,
) {
    const others = await orderedSteps(tx, applicationTrackerId, id)
    await placeAt(tx, id, own, others, newStepSlot(others, date))
}

export async function GetApplicationTrackerStatusesForTracker(applicationTrackerId: string) {
    const rows = await getDb().query.applicationTrackerStatusTable.findMany({
        where: { applicationTrackerId, ...NOT_DELETED },
        with: applicationTrackerStatusWith,
    })
    return rows.map(mapApplicationTrackerStatus)
}

export async function GetApplicationTrackerStatus(id: string) {
    return readStatus(getDb(), id)
}

export async function CreateApplicationTrackerStatus(input: NewApplicationTrackerStatus) {
    const id = await writeTransaction((tx) => insertStatus(tx, input))
    track('step added', { kind: input.kind ?? 'other', source: 'user' })
    return id
}

async function insertStatus(tx: Tx, input: NewApplicationTrackerStatus) {
    assertValid(input)
    await assertLive(
        tx,
        schema.applicationTrackerTable,
        input.applicationTrackerId,
        'applicationTracker',
    )
    await assertCompensationLinkable(tx, input.compensationId, null)

    const [row] = await tx
        .insert(schema.applicationTrackerStatusTable)
        .values({
            status: input.status.trim(),
            title: optionalText(input.title, 'title'),
            eventDate: input.eventDate?.toISOString() ?? null,
            eventHasTime: input.eventHasTime,
            durationMinutes: input.durationMinutes,
            location: optionalText(input.location, 'location'),
            contactMethod: input.contactMethod,
            completed: input.completed,
            icon: input.icon,
            color: input.color,
            kind: input.kind,
            applicationTrackerId: input.applicationTrackerId,
            compensationId: input.compensationId,
            compensationFromCompany: input.compensationFromCompany ?? true,
        })
        .returning()
    if (!row) throw new Error('applicationTrackerStatus insert returned no row')
    await placeByDate(tx, input.applicationTrackerId, row.id, null, input.eventDate)
    return row.id
}

// Write and read-back share one transaction, so the returned row carries its package.
// A new date moves the step to its place by date; clearing one leaves it where it is.
// Only placement and MoveApplicationTrackerStatus set `position`.
export async function UpdateApplicationTrackerStatus(input: ApplicationTrackerStatusUpdate) {
    assertValid(input)
    const { step, before } = await writeTransaction((tx) => updateStatusWith(tx, input))
    // Null is no choice yet, so marking such a step done counts too.
    if (step.completed === true && before.completed !== true) {
        track('step completed', { kind: step.kind ?? 'other' })
    }
    return step
}

/** The payload's `compensationId` is ignored: see saveWithPay. */
export async function SaveApplicationTrackerStatusWithPay(
    input: ApplicationTrackerStatusUpdate,
    pay: PayWrite,
): Promise<PaySaved<ApplicationTrackerStatus>> {
    const { saved, hadPay } = await writeTransaction(async (tx) => {
        const hadPay = !!(await readStatus(tx, input.id))?.compensation
        const saved = await saveWithPay(
            tx,
            { table: schema.applicationTrackerStatusTable, id: input.id },
            pay,
            (compensationId) => {
                const next = { ...input, compensationId }
                // After the package write, which rolls back with it when the kind can't carry pay.
                assertValid(next)
                return updateStatusIn(tx, next)
            },
        )
        return { saved, hadPay }
    })
    const { kind } = saved.owner
    // Only onto a step that had none, so editing an offer's pay isn't another attach.
    if (pay && !hadPay && (kind === 'offer' || kind === 'counter' || kind === 'accepted')) {
        track('step pay attached', { kind })
    }
    return saved
}

/** Points a step at a live package through its own update, refusing one that holds other pay
 *  (see RestoreCompensationInto). `fromCompany` left out keeps the offer-or-counter flag. */
export async function relinkStepPayIn(
    tx: Tx,
    stepId: string,
    compensationId: string,
    fromCompany?: boolean,
) {
    const step = await readStatus(tx, stepId)
    if (!step) throw notFound('applicationTrackerStatus', stepId)
    assertSlotHoldsNoOtherPay(
        step.compensation?.id,
        compensationId,
        'errors.data.applicationTrackerStatusHandler.hasOtherPay',
    )
    const next = {
        ...statusUpdateOf(step),
        compensationId,
        compensationFromCompany: fromCompany ?? step.compensationFromCompany,
    }
    assertValid(next)
    return updateStatusIn(tx, next)
}

async function updateStatusIn(tx: Tx, input: ApplicationTrackerStatusUpdate) {
    return (await updateStatusWith(tx, input)).step
}

/** The written step, and the row as it was, for what the write changed. */
async function updateStatusWith(tx: Tx, input: ApplicationTrackerStatusUpdate) {
    const { compensationId } = input
    const stored = await readRow(tx, input.id)
    await assertCompensationLinkable(tx, compensationId, input.id)
    const dayMoved =
        input.eventDate !== null &&
        (stored.eventDate === null || !sameDay(input.eventDate, stored.eventDate))
    await markUpdated(tx, input.id, {
        ...(dayMoved && { eventDateSetAt: nowIso() }),
        status: input.status.trim(),
        title: optionalText(input.title, 'title'),
        eventDate: input.eventDate?.toISOString() ?? null,
        eventHasTime: input.eventHasTime,
        durationMinutes: input.durationMinutes,
        location: optionalText(input.location, 'location'),
        contactMethod: input.contactMethod,
        completed: input.completed,
        icon: input.icon,
        color: input.color,
        kind: input.kind,
        compensationId,
        compensationFromCompany: input.compensationFromCompany,
    })
    if (input.eventDate && input.eventDate.getTime() !== stored.eventDate?.getTime()) {
        await placeByDate(
            tx,
            stored.applicationTrackerId,
            input.id,
            stored.position,
            input.eventDate,
        )
    }
    return { step: await readBack(tx, input.id), before: stored }
}

/**
 * Drags a step to just before `beforeId`, or to the end when it is null. A dated
 * step dropped out of date order is refused unless `clearDate`, which clears its
 * date (the renderer asks first).
 */
export async function MoveApplicationTrackerStatus(
    id: string,
    beforeId: string | null,
    clearDate: boolean,
) {
    return writeTransaction(async (tx) => {
        const moving = await readRow(tx, id)
        const others = await orderedSteps(tx, moving.applicationTrackerId, id)
        const slot = beforeId === null ? others.length : others.findIndex((s) => s.id === beforeId)
        if (slot === -1)
            throw new AppError('errors.data.applicationTrackerStatusHandler.notOnTimeline', {
                id: String(beforeId),
            })
        if (!slotKeepsDateOrder(others, moving, slot)) {
            if (!clearDate)
                throw new AppError('errors.data.applicationTrackerStatusHandler.moveClearsDate')
            await markUpdated(tx, id, {
                eventDate: null,
                eventHasTime: false,
                durationMinutes: null,
            })
        }
        await placeAt(tx, id, moving.position, others, slot)
        return readBack(tx, id)
    })
}

async function markUpdated(
    tx: Tx,
    id: string,
    values: Partial<typeof schema.applicationTrackerStatusTable.$inferInsert>,
) {
    const t = schema.applicationTrackerStatusTable
    const updated = await tx
        .update(t)
        .set({ ...values, objectUpdated: nowIso() })
        .where(and(eq(t.id, id), notDeleted(t)))
        .returning({ id: t.id })
    if (updated.length === 0) throw notFound('applicationTrackerStatus', id)
}

async function readBack(tx: Tx, id: string) {
    const read = await readStatus(tx, id)
    if (!read) throw new Error(`applicationTrackerStatus ${id} not found after update`)
    return read
}

/** Marks several statuses happened, or not happened, all or none: one missing id rolls back the rest. */
export async function SetApplicationTrackerStatusesCompleted(ids: string[], completed: boolean) {
    return writeTransaction(async (tx) => {
        const updated: ApplicationTrackerStatus[] = []
        for (const id of ids) {
            await markUpdated(tx, id, { completed })
            updated.push(await readBack(tx, id))
        }
        return updated
    })
}

// Takes the package it carries with it.
/** Removing a tracker's last accepted step clears its celebratedAt, so accepting
 *  again celebrates again. A restore leaves it cleared and doesn't celebrate. */
export async function DeleteApplicationTrackerStatus(id: string) {
    return writeTransaction((tx) => deleteStepIn(tx, id))
}

async function deleteStepIn(tx: Tx, id: string) {
    const t = schema.applicationTrackerStatusTable
    const [step] = await tx
        .select({ trackerId: t.applicationTrackerId, kind: t.kind })
        .from(t)
        .where(and(eq(t.id, id), notDeleted(t)))
    if (!(await deleteOwnedIn(tx, t, id))) return false
    if (step?.kind !== 'accepted') return true
    const [stillAccepted] = await tx
        .select({ id: t.id })
        .from(t)
        .where(
            and(eq(t.applicationTrackerId, step.trackerId), eq(t.kind, 'accepted'), notDeleted(t)),
        )
        .limit(1)
    if (!stillAccepted) {
        await tx
            .update(schema.applicationTrackerTable)
            .set({ celebratedAt: null })
            .where(eq(schema.applicationTrackerTable.id, step.trackerId))
    }
    return true
}

/**
 * Takes a timeline back to `id` by deleting every step after it, all or none. `laterIds` are the
 * steps the user agreed to lose: refused when those after `id` are no longer exactly these, so a
 * step added since is never deleted unseen. Resolves to the deleted ids in timeline order.
 */
export async function DeleteApplicationTrackerStatusesAfter(id: string, laterIds: string[]) {
    return writeTransaction(async (tx) => {
        const changed = () =>
            new AppError('errors.data.applicationTrackerStatusHandler.laterStepsChanged')
        const step = await tx.query.applicationTrackerStatusTable.findFirst({
            where: { id, ...NOT_DELETED },
        })
        if (!step) throw changed()
        const later = (await orderedSteps(tx, step.applicationTrackerId, id))
            .filter((o) => compareStatuses(o, step) > 0)
            .map((o) => o.id)
        const agreed = new Set(laterIds)
        if (later.length !== agreed.size || !later.every((l) => agreed.has(l))) throw changed()
        for (const laterId of later) await deleteStepIn(tx, laterId)
        return later
    })
}

/** Back in its old slot, unless other steps' dates now say otherwise; then by its date.
 *  The old slot is right after `afterId` (null: first) while that step is live, since
 *  that step may have moved since. Otherwise it is where its kept key sorts. */
export async function RestoreApplicationTrackerStatus(id: string, afterId?: string | null) {
    return writeTransaction((tx) => restoreStepIn(tx, id, afterId))
}

async function restoreStepIn(tx: Tx, id: string, afterId?: string | null) {
    const t = schema.applicationTrackerStatusTable
    if (!(await restoreDeleted(tx, t, id, 'applicationTrackerStatus'))) return false
    const step = await readRow(tx, id)
    const others = await orderedSteps(tx, step.applicationTrackerId, id)
    const after = afterId ? others.findIndex((o) => o.id === afterId) : -1
    const old =
        afterId === null
            ? 0
            : after !== -1
              ? after + 1
              : others.filter((o) => compareStatuses(o, step) < 0).length
    const slot = slotKeepsDateOrder(others, step, old)
        ? old
        : dateSlot(others, step.eventDate ?? nowDate())
    await placeAt(tx, id, step.position, others, slot)
    return true
}

/** Undoes `DeleteApplicationTrackerStatusesAfter`: `laterIds` go back after `id`, in the order given.
 *  All or none: false, with nothing written, when any of them is live or missing. */
export async function RestoreApplicationTrackerStatusesAfter(id: string, laterIds: string[]) {
    return writeTransaction(async (tx) => {
        const t = schema.applicationTrackerStatusTable
        const deleted = await tx
            .select({ id: t.id })
            .from(t)
            .where(and(inArray(t.id, laterIds), isNotNull(t.objectDeleted)))
        if (deleted.length !== laterIds.length) return false
        let after = id
        for (const laterId of laterIds) {
            await restoreStepIn(tx, laterId, after)
            after = laterId
        }
        return true
    })
}

// Every step, deleted ones too: a deleted ghosted step is a dismissal.
const GHOST_READ = { jobSearch: true, statuses: true } as const

type GhostSettings = { ghostedAfterDays: number; autoCompleteStatuses: boolean }

/** The day `tracker` went quiet, or null when it shouldn't be ghosted. */
function ghostDayOf(
    tracker: {
        jobSearch: { endDate: string | null }
        statuses: Parameters<typeof mapApplicationTrackerStatus>[0][]
    },
    user: GhostSettings,
    now: Date,
) {
    // ISO text sorts as time, so the stored end date compares without a parse.
    const { endDate } = tracker.jobSearch
    if (endDate && endDate <= now.toISOString()) return null
    // Split on the rows: a mapped step carries no `objectDeleted`.
    const live = tracker.statuses.filter((s) => s.objectDeleted === null)
    const deleted = tracker.statuses.filter((s) => s.objectDeleted !== null)
    const date = ghostDate(
        live.map(mapApplicationTrackerStatus),
        user.ghostedAfterDays,
        user.autoCompleteStatuses,
        now,
    )
    if (!date) return null
    return ghostDismissed(deleted.map(mapApplicationTrackerStatus), date) ? null : date
}

/**
 * Writes a happened "ghosted" step on every application that has gone quiet for
 * `user.ghostedAfterDays` (see shared/ghosting.ts), dated the day it did. Skips
 * finished job searches and ghostings the user dismissed. Returns the trackers
 * it wrote to. Run by main at startup and on a timer.
 *
 * The first read only finds candidates. Each is re-read and written in its own
 * transaction, so a step added or a tracker deleted since is seen, and one
 * failure is logged without losing the rest.
 */
export async function GhostQuietApplications(now: Date = nowDate()) {
    const user = await GetUser()
    if (user.ghostedAfterDays === null) return []
    const settings = {
        ghostedAfterDays: user.ghostedAfterDays,
        autoCompleteStatuses: user.autoCompleteStatuses,
    }

    const db = getDb()
    const option =
        (await db.query.applicationStatusOptionTable.findFirst({
            where: { kind: GHOSTED_STATUS.kind, ...NOT_DELETED },
            orderBy: { sortOrder: 'asc', id: 'asc' },
        })) ?? GHOSTED_STATUS
    const trackers = await db.query.applicationTrackerTable.findMany({
        where: NOT_DELETED,
        with: GHOST_READ,
    })

    const ghosted: string[] = []
    for (const candidate of trackers) {
        if (!ghostDayOf(candidate, settings, now)) continue
        try {
            const wrote = await writeTransaction(async (tx) => {
                const tracker = await tx.query.applicationTrackerTable.findFirst({
                    where: { id: candidate.id, ...NOT_DELETED },
                    with: GHOST_READ,
                })
                const date = tracker && ghostDayOf(tracker, settings, now)
                if (!date) return false
                await insertStatus(tx, {
                    status: option.status,
                    title: null,
                    eventDate: date,
                    eventHasTime: false,
                    durationMinutes: null,
                    location: null,
                    contactMethod: null,
                    completed: true,
                    icon: option.icon,
                    color: option.color,
                    kind: GHOSTED_STATUS.kind,
                    applicationTrackerId: candidate.id,
                    compensationId: null,
                })
                return true
            })
            if (!wrote) continue
            ghosted.push(candidate.id)
            track('step added', { kind: GHOSTED_STATUS.kind, source: 'auto' })
        } catch (err) {
            console.error(`[ghosting] could not ghost ${candidate.id}:`, err)
        }
    }
    return ghosted
}
