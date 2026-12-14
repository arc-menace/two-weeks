// Owned by its job search (sc-499), so a deleted search takes its activities and a restore brings them back.
import { asc } from 'drizzle-orm'
import { getDb, writeTransaction } from '../../db'
import { nowIso } from '../../db/clock'
import { notDeleted } from '../../db/filters'
import { mapJobSearchActivity } from '../../db/mappers'
import * as schema from '../../db/schema'
import type { JobSearchActivityUpdate, NewJobSearchActivity } from '../../models'
import { isContactMethod } from '../../shared/contactMethod'
import { isJobSearchActivityKind } from '../../shared/jobSearchActivity'
import {
    AppError,
    assertLive,
    deleteOwned,
    optionalText,
    requireText,
    restoreOwned,
    updateNotDeletedOrThrow,
} from './shared'
import { track } from '../telemetry/telemetry'

const table = schema.jobSearchActivityTable

function columns(input: Omit<NewJobSearchActivity, 'jobSearchId'>) {
    if (!isJobSearchActivityKind(input.kind))
        throw new AppError('errors.data.jobSearchActivityHandler.notAKind', {
            kind: String(input.kind),
        })
    if (!(input.eventDate instanceof Date) || Number.isNaN(input.eventDate.getTime()))
        throw new AppError('errors.data.jobSearchActivityHandler.dateRequired')
    if (input.contactMethod !== null && !isContactMethod(input.contactMethod))
        throw new AppError('errors.data.shared.notAContactMethod', {
            method: String(input.contactMethod),
        })
    return {
        kind: input.kind,
        name: requireText(input.name, 'activityName'),

        eventDate: input.eventDate.toISOString(),
        location: optionalText(input.location, 'location'),
        contact: optionalText(input.contact, 'contact'),
        contactMethod: input.contactMethod,
        notes: optionalText(input.notes, 'notes'),
    }
}

/** Every live activity across searches, oldest first; the renderer picks the active search's. */
export async function GetAllJobSearchActivities() {
    const rows = await getDb()
        .select()
        .from(table)
        .where(notDeleted(table))
        .orderBy(asc(table.eventDate), asc(table.objectCreated))
    return rows.map(mapJobSearchActivity)
}

export async function CreateJobSearchActivity(input: NewJobSearchActivity) {
    const values = columns(input)
    const id = await writeTransaction(async (tx) => {
        await assertLive(tx, schema.jobSearchTable, input.jobSearchId, 'jobSearch')
        const [row] = await tx
            .insert(table)
            .values({ ...values, jobSearchId: input.jobSearchId })
            .returning()
        if (!row) throw new Error('jobSearchActivity insert returned no row')
        return row.id
    })
    track('activity logged', { type: values.kind })
    return id
}

/** The search is not an update field: an activity stays in the search it was logged in. */
export async function UpdateJobSearchActivity(input: JobSearchActivityUpdate) {
    const values = columns(input)
    return writeTransaction((tx) =>
        updateNotDeletedOrThrow(
            tx,
            table,
            input.id,
            { ...values, objectUpdated: nowIso() },
            'jobSearchActivity',
            mapJobSearchActivity,
        ),
    )
}

export async function DeleteJobSearchActivity(id: string) {
    return deleteOwned(table, id)
}

export async function RestoreJobSearchActivity(id: string) {
    return restoreOwned(table, id, 'jobSearchActivity')
}
