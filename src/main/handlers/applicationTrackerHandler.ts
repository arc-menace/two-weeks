import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm'
import { getDb, writeTransaction } from '../../db'
import { notDeleted, NOT_DELETED } from '../../db/filters'
import * as schema from '../../db/schema'
import {
    mapApplicationTracker,
    mapApplicationTrackerStatus,
    mapTrackerParts,
    parseDate,
    stepsUpdatedOf,
} from '../../db/mappers'
import { applicationTrackerWith, trackerPartsWith } from './hydration'
import {
    assertLive,
    deleteOwnedIn,
    notFound,
    optionalText,
    restoreDeleted,
    AppError,
    type Tx,
} from './shared'
import { insertCompensation } from './compensationHandler'
import { insertJobListing } from './jobListingHandler'
import { linkedCompanyId } from './companyHandler'
import {
    APPLIED_STATUS,
    currentStatus,
    SAVED_STATUS,
    sameDay,
    type StatusKind,
} from '../../shared/applicationStatus'
import { DAY_MS, isAfterToday, startOfDay } from '../../shared/applicationStats'
import { firstKeys } from '../../shared/orderKey'
import type {
    ApplicationStatusOption,
    ApplicationTrackerUpdate,
    NewApplication,
    TrackerPartIds,
    TrackerPartKind,
    TrackerParts,
} from '../../models'
import { nowDate, nowIso } from '../../db/clock'
import { listingBoard, yesNo } from '../telemetry/events'
import { readForUsage, track } from '../telemetry/telemetry'

export async function GetAllApplicationTrackers() {
    const rows = await getDb().query.applicationTrackerTable.findMany({
        where: NOT_DELETED,
        with: applicationTrackerWith,
    })
    return rows.map(mapApplicationTracker)
}

export async function GetApplicationTracker(id: string) {
    const row = await getDb().query.applicationTrackerTable.findFirst({
        where: { id, ...NOT_DELETED },
        with: applicationTrackerWith,
    })
    return row ? mapApplicationTracker(row) : null
}

const PART_TABLES = {
    statuses: schema.applicationTrackerStatusTable,
    prosCons: schema.applicationProConTable,
    questions: schema.applicationQuestionTable,
    documents: schema.applicationDocumentTable,
    contacts: schema.applicationContactTable,
} as const satisfies Record<TrackerPartKind, unknown>

const PART_KINDS = Object.keys(PART_TABLES) as TrackerPartKind[]

/** The asked part rows and their trackers' lists, for a push that named parts
 *  (sc-451). Read through the tracker read's own clause, so order and filtering
 *  can't drift from a whole read. */
export async function GetApplicationTrackerParts(asked: TrackerPartIds): Promise<TrackerParts> {
    const db = getDb()
    const kinds = PART_KINDS.filter((kind) => asked[kind]?.length)
    const trackerIds = new Set<string>()
    for (const kind of kinds) {
        const table = PART_TABLES[kind]
        // Deleted rows too: the tracker that listed one has to drop it.
        const owners = await db
            .select({ id: table.applicationTrackerId })
            .from(table)
            .where(inArray(table.id, asked[kind] ?? []))
        for (const { id } of owners) trackerIds.add(id)
    }
    const parts: TrackerParts = { lists: {}, rows: {}, stepsUpdated: {} }
    if (!trackerIds.size) return parts
    const trackers = await db.query.applicationTrackerTable.findMany({
        where: { id: { in: [...trackerIds] }, ...NOT_DELETED },
        columns: { id: true },
        with: trackerPartsWith,
    })
    const rows: Partial<Record<TrackerPartKind, { id: string }[]>> = {}
    for (const tracker of trackers) {
        const mapped: Record<TrackerPartKind, { id: string }[]> = mapTrackerParts(tracker)
        const lists: TrackerPartIds = {}
        for (const kind of kinds) {
            const wanted = new Set(asked[kind])
            lists[kind] = mapped[kind].map((row) => row.id)
            rows[kind] = [...(rows[kind] ?? []), ...mapped[kind].filter((r) => wanted.has(r.id))]
        }
        parts.lists[tracker.id] = lists
        parts.stepsUpdated[tracker.id] = stepsUpdatedOf(tracker)
    }
    // Each kind's rows came from its own list; TS can't follow that through the loop.
    parts.rows = rows as TrackerParts['rows']
    return parts
}

/** The only create for either a tracker or a listing: the tracker owns its
 *  listing, so neither exists without the other. One transaction, so a refused
 *  tracker never leaves its listing, the listing's pay or a new company behind. */
export async function CreateApplication(input: NewApplication) {
    const id = await writeTransaction(async (tx) => (await insertApplication(tx, input)).id)
    track('listing added', {
        board: listingBoard(input.jobListing.jobListingUrl),
        start: input.applied ? 'applied' : 'saved',
        has_pay: yesNo(input.compensation ?? input.jobListing.compensationId),
        has_company: yesNo(input.jobListing.companyId ?? input.newCompany),
    })
    return id
}

type StepLook = Pick<ApplicationStatusOption, 'status' | 'icon' | 'color'>
/** Used in place of the user's first option of that kind, as an import's status mapping is. */
export type StartingStepLooks = Partial<Record<'saved' | 'applied', StepLook>>

/** Returns `nextPosition`, the key after its last step, so a caller adding steps doesn't hard-code how many this wrote. */
export async function insertApplication(
    tx: Tx,
    input: NewApplication,
    looks: StartingStepLooks = {},
): Promise<{ id: string; nextPosition: string }> {
    const appliedAt = input.applied?.eventDate ?? null
    const now = nowDate()
    const savedAt = input.savedAt ?? appliedAt ?? now
    // IPC input isn't checked by the types, and an invalid Date would store as null.
    if (Number.isNaN(savedAt.getTime()) || Number.isNaN(appliedAt?.getTime() ?? 0)) {
        throw new AppError('errors.data.applicationTrackerHandler.invalidDate')
    }
    if (isAfterToday(savedAt, now) || (appliedAt && isAfterToday(appliedAt, now))) {
        throw new AppError('errors.data.applicationTrackerHandler.dateInFuture')
    }
    // By day, as both are picked as days; the timeline lists Saved above Applied.
    if (appliedAt && startOfDay(savedAt) > startOfDay(appliedAt)) {
        throw new AppError('errors.data.applicationTrackerHandler.savedAfterApplied')
    }
    await assertLive(tx, schema.jobSearchTable, input.jobSearchId, 'jobSearch')
    let listing = input.jobListing
    listing = {
        ...listing,
        companyId: await linkedCompanyId(tx, listing.companyId, input.newCompany),
    }
    if (input.compensation) {
        if (listing.compensationId !== null) {
            throw new AppError('errors.data.applicationTrackerHandler.compensationTwice')
        }
        listing = {
            ...listing,
            compensationId: await insertCompensation(tx, input.compensation),
        }
    }
    const jobListingId = await insertJobListing(tx, listing)

    const [row] = await tx
        .insert(schema.applicationTrackerTable)
        .values({
            jobSearchId: input.jobSearchId,
            jobListingId,
            notes: input.notes ?? null,
            origin: optionalText(input.origin, 'origin'),
        })
        .returning()
    if (!row) throw new Error('applicationTracker insert returned no row')

    const [saved, applied, after] = firstKeys(3) as [string, string, string]
    await insertStartingStep(tx, row.id, SAVED_STATUS, looks.saved, savedAt, saved)
    if (input.applied) {
        await insertStartingStep(tx, row.id, APPLIED_STATUS, looks.applied, appliedAt, applied)
    }
    return { id: row.id, nextPosition: input.applied ? after : applied }
}

// Looks like the user's own option of its kind while they still have one.
async function insertStartingStep(
    tx: Tx,
    applicationTrackerId: string,
    fallback: typeof SAVED_STATUS | typeof APPLIED_STATUS,
    look: StepLook | undefined,
    eventDate: Date | null,
    position: string,
) {
    const option =
        look ??
        (await tx.query.applicationStatusOptionTable.findFirst({
            where: { kind: fallback.kind, ...NOT_DELETED },
            orderBy: { sortOrder: 'asc', id: 'asc' },
        })) ??
        fallback
    await tx.insert(schema.applicationTrackerStatusTable).values({
        status: option.status,
        kind: fallback.kind,
        eventDate: eventDate?.toISOString() ?? null,
        completed: true,
        icon: option.icon,
        color: option.color,
        position,
        applicationTrackerId,
    })
}

export async function UpdateApplicationTracker(input: ApplicationTrackerUpdate) {
    return writeTransaction(async (tx) => {
        await assertLive(tx, schema.jobSearchTable, input.jobSearchId, 'jobSearch')

        const updated = await tx
            .update(schema.applicationTrackerTable)
            // Not jobListingId: the listing is owned, and re-pointing it would
            // strand the old one or give the new one two owners.
            .set({
                jobSearchId: input.jobSearchId,
                // A folder belongs to one search, so moving to another leaves it at the top.
                folderId: sql`case when ${schema.applicationTrackerTable.jobSearchId} = ${input.jobSearchId} then ${schema.applicationTrackerTable.folderId} else null end`,
                notes: input.notes,
                origin: optionalText(input.origin, 'origin'),
                objectUpdated: nowIso(),
            })
            .where(
                and(
                    eq(schema.applicationTrackerTable.id, input.id),
                    notDeleted(schema.applicationTrackerTable),
                ),
            )
            .returning({ id: schema.applicationTrackerTable.id })
        if (updated.length === 0) throw notFound('applicationTracker', input.id)

        const row = await tx.query.applicationTrackerTable.findFirst({
            where: { id: input.id },
            with: applicationTrackerWith,
        })
        if (!row) throw new Error(`applicationTracker ${input.id} not found after update`)
        return mapApplicationTracker(row)
    })
}

/** Leaves objectUpdated alone, so starring doesn't reorder the Last Update sort; `version` still moves. */
export async function SetApplicationTrackerFavorite(id: string, favorite: boolean) {
    const updated = await writeTransaction((tx) =>
        tx
            .update(schema.applicationTrackerTable)
            .set({ favorite })
            .where(
                and(
                    eq(schema.applicationTrackerTable.id, id),
                    notDeleted(schema.applicationTrackerTable),
                ),
            )
            .returning({ id: schema.applicationTrackerTable.id }),
    )
    if (updated.length === 0) throw notFound('applicationTracker', id)
    if (favorite) {
        const kind = await readForUsage(async () =>
            currentStepKind(getDb(), id, await autoCompleteSetting()),
        )
        if (kind) track('application favorited', { kind })
    }
}

/** Only the first call writes, so the stamp is when it first showed. */
export async function MarkApplicationTrackerCelebrated(id: string) {
    await writeTransaction(async (tx) => {
        const [row] = await tx
            .select({ celebratedAt: schema.applicationTrackerTable.celebratedAt })
            .from(schema.applicationTrackerTable)
            .where(
                and(
                    eq(schema.applicationTrackerTable.id, id),
                    notDeleted(schema.applicationTrackerTable),
                ),
            )
        if (!row) throw notFound('applicationTracker', id)

        if (row.celebratedAt) return
        await tx
            .update(schema.applicationTrackerTable)
            .set({ celebratedAt: nowIso() })
            .where(eq(schema.applicationTrackerTable.id, id))
    })
}

// Owns its statuses, its listing and its contact links; not the contacts.
export async function DeleteApplicationTracker(id: string, replay?: true) {
    const autoComplete = (await readForUsage(autoCompleteSetting)) ?? true
    const deleted = await writeTransaction(async (tx) => {
        // Read first: the cascade takes the steps the stage comes from.
        const [tracker] = await tx
            .select({ objectCreated: schema.applicationTrackerTable.objectCreated })
            .from(schema.applicationTrackerTable)
            .where(eq(schema.applicationTrackerTable.id, id))
        const stage = await currentStepKind(tx, id, autoComplete)
        if (!(await deleteOwnedIn(tx, schema.applicationTrackerTable, id))) return null
        return { created: tracker ? parseDate(tracker.objectCreated) : nowDate(), stage }
    })
    if (!deleted) return false
    if (replay) return true
    const age = trackerAge(deleted.created, nowDate())
    track('application deleted', { age, stage: deleted.stage })
    return true
}

/** How long an application lived: by calendar day, then by days. */
function trackerAge(created: Date, now: Date) {
    if (sameDay(created, now)) return 'same_day'
    const days = (now.getTime() - created.getTime()) / DAY_MS
    if (days <= 7) return 'week'
    return days <= 31 ? 'month' : 'older'
}

/** The column's default when the row is missing, so a usage read never fails the write it follows. */
async function autoCompleteSetting() {
    const [row] = await getDb()
        .select({ autoComplete: schema.userTable.autoCompleteStatuses })
        .from(schema.userTable)
        .where(eq(schema.userTable.id, schema.USER_ID))
    return row?.autoComplete ?? true
}

/** The current step's kind for usage events: `other` for a step of no kind, or none done yet. */
async function currentStepKind(
    db: Tx | ReturnType<typeof getDb>,
    applicationTrackerId: string,
    autoComplete: boolean,
): Promise<StatusKind | 'other'> {
    const rows = await db.query.applicationTrackerStatusTable.findMany({
        where: { applicationTrackerId, ...NOT_DELETED },
    })
    const current = currentStatus(rows.map(mapApplicationTrackerStatus), autoComplete, nowDate())
    return current?.kind ?? 'other'
}

/** Leaves out the links to contacts deleted since, as RestoreWorkExperience does. */
export async function RestoreApplicationTracker(id: string) {
    return writeTransaction(async (tx) => {
        const deletedAt = await restoreDeleted(
            tx,
            schema.applicationTrackerTable,
            id,
            'applicationTracker',
        )
        if (!deletedAt) return false
        await redeleteOrphanedContactLinks(tx, [id], deletedAt)
        return true
    })
}

/** After a restore stamped `deletedAt`: puts back the stamp on the given trackers'
 *  links to contacts deleted since. */
export async function redeleteOrphanedContactLinks(
    tx: Tx,
    trackerIds: string[],
    deletedAt: string,
) {
    if (trackerIds.length === 0) return
    const link = schema.applicationContactTable
    const contact = schema.contactTable
    await tx
        .update(link)
        .set({ objectDeleted: deletedAt })
        .where(
            and(
                inArray(link.applicationTrackerId, trackerIds),
                notDeleted(link),
                inArray(
                    link.contactId,
                    tx
                        .select({ id: contact.id })
                        .from(contact)
                        .where(isNotNull(contact.objectDeleted)),
                ),
            ),
        )
}
