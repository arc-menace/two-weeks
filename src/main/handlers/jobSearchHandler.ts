import { and, eq } from 'drizzle-orm'
import { getDb, writeTransaction } from '../../db'
import { notDeleted } from '../../db/filters'
import * as schema from '../../db/schema'
import { mapJobSearch } from '../../db/mappers'
import type { NewJobSearch, JobSearch } from '../../models'
import { isValidIconName } from '../../shared/applicationStatus'
import { redeleteOrphanedContactLinks } from './applicationTrackerHandler'
import {
    LAST_JOB_SEARCH_ERROR,
    MAX_JOB_SEARCH_NAME_LENGTH,
    jobSearchDatesError,
} from '../../shared/jobSearch'
import {
    AppError,
    deleteOwnedIn,
    problemError,
    requireText,
    restoreDeleted,
    selectAllNotDeleted,
    selectByIdNotDeleted,
    updateNotDeletedOrThrow,
    type Tx,
} from './shared'
import { nowIso } from '../../db/clock'
import { DAY_MS } from '../../shared/applicationStats'
import { bucket, USAGE_EVENTS, yesNo, type UsageProps } from '../telemetry/events'
import { track } from '../telemetry/telemetry'

function columns(input: NewJobSearch) {
    const name = requireText(input.name, 'jobSearchName')
    if (name.length > MAX_JOB_SEARCH_NAME_LENGTH)
        throw new AppError('errors.data.jobSearchHandler.nameTooLong', {
            max: MAX_JOB_SEARCH_NAME_LENGTH,
        })
    if (input.icon !== null && !isValidIconName(input.icon))
        throw new AppError('errors.data.shared.invalidIcon', { icon: input.icon })
    const datesError = jobSearchDatesError(input.startDate, input.endDate)
    if (datesError) throw problemError(datesError)
    return {
        name,
        icon: input.icon,
        startDate: input.startDate?.toISOString() ?? null,
        endDate: input.endDate?.toISOString() ?? null,
    }
}

export async function GetAllJobSearches() {
    return selectAllNotDeleted(getDb(), schema.jobSearchTable, mapJobSearch)
}

export async function GetJobSearch(id: string) {
    return selectByIdNotDeleted(getDb(), schema.jobSearchTable, id, mapJobSearch)
}

export async function CreateJobSearch(input: NewJobSearch) {
    const [row] = await writeTransaction((tx) =>
        tx.insert(schema.jobSearchTable).values(columns(input)).returning(),
    )
    if (!row) throw new Error('jobSearch insert returned no row')
    return row.id
}

export async function UpdateJobSearch(input: JobSearch) {
    const { search, finished } = await writeTransaction(async (tx) => {
        const [before] = await tx
            .select({ endDate: schema.jobSearchTable.endDate })
            .from(schema.jobSearchTable)
            .where(eq(schema.jobSearchTable.id, input.id))
        const search = await updateNotDeletedOrThrow(
            tx,
            schema.jobSearchTable,
            input.id,
            { ...columns(input), objectUpdated: nowIso() },
            'jobSearch',
            mapJobSearch,
        )
        const ended = before?.endDate === null && search.endDate !== null
        return { search, finished: ended ? await finishedUsage(tx, search) : null }
    })
    if (finished) track('job search finished', finished)
    return search
}

/** Days from start (or creation, with no start date) to end, and whether any application was accepted. */
async function finishedUsage(
    tx: Tx,
    search: JobSearch,
): Promise<UsageProps<'job search finished'>> {
    const step = schema.applicationTrackerStatusTable
    const tracker = schema.applicationTrackerTable
    const [accepted] = await tx
        .select({ id: step.id })
        .from(step)
        .innerJoin(tracker, eq(tracker.id, step.applicationTrackerId))
        .where(
            and(
                eq(tracker.jobSearchId, search.id),
                eq(step.kind, 'accepted'),
                notDeleted(tracker),
                notDeleted(step),
            ),
        )
        .limit(1)
    const start = search.startDate ?? search.objectCreated
    const end = search.endDate ?? start
    // Rounded, so a daylight saving change between the two days doesn't lose one.
    const days = Math.max(0, Math.round((end.getTime() - start.getTime()) / DAY_MS))
    const range = USAGE_EVENTS['job search finished'].days
    return { days: bucket(days, range) ?? '0-30', accepted_offer: yesNo(accepted) }
}

// Owns its trackers, which in turn own their statuses. The walk itself lives in
// OWNERSHIP (db/ownership.ts), not here. The last-search rule lives here, not
// only in Settings, since the CLI calls this directly.
export async function DeleteJobSearch(id: string) {
    return writeTransaction(async (tx) => {
        const live = await tx
            .select({ id: schema.jobSearchTable.id })
            .from(schema.jobSearchTable)
            .where(notDeleted(schema.jobSearchTable))
        if (live.length === 1 && live[0]?.id === id) throw problemError(LAST_JOB_SEARCH_ERROR)
        return deleteOwnedIn(tx, schema.jobSearchTable, id)
    })
}

/** Brings back the applications the delete took, minus their links to contacts
 *  deleted since, as RestoreApplicationTracker does. */
export async function RestoreJobSearch(id: string) {
    return writeTransaction(async (tx) => {
        const deletedAt = await restoreDeleted(tx, schema.jobSearchTable, id, 'jobSearch')
        if (!deletedAt) return false
        const trackers = await tx
            .select({ id: schema.applicationTrackerTable.id })
            .from(schema.applicationTrackerTable)
            .where(
                and(
                    eq(schema.applicationTrackerTable.jobSearchId, id),
                    notDeleted(schema.applicationTrackerTable),
                ),
            )
        await redeleteOrphanedContactLinks(
            tx,
            trackers.map((t) => t.id),
            deletedAt,
        )
        return true
    })
}
