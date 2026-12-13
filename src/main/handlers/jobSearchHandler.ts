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
} from './shared'
import { nowIso } from '../../db/clock'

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
    return writeTransaction((tx) =>
        updateNotDeletedOrThrow(
            tx,
            schema.jobSearchTable,
            input.id,
            { ...columns(input), objectUpdated: nowIso() },
            'jobSearch',
            mapJobSearch,
        ),
    )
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
