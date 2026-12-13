import { and, eq } from 'drizzle-orm'
import { getDb, writeTransaction } from '../../db'
import { notDeleted, NOT_DELETED } from '../../db/filters'
import * as schema from '../../db/schema'
import { mapJobListing } from '../../db/mappers'
import type { JobListing, JobListingUpdate, NewJobListing, PaySaved, PayWrite } from '../../models'
import { jobListingColumns, jobListingWith } from './hydration'
import { assertLive, AppError, notFound, requireText, type Tx } from './shared'
import {
    assertCompensationUnclaimed,
    assertSlotHoldsNoOtherPay,
    saveWithPay,
} from './compensationHandler'
import { listingLocationOf } from './companyLocationHandler'
import { linkedCompanyId } from './companyHandler'
import {
    isValidContractLength,
    isValidOnsiteDays,
    isValidTravelPercent,
    jobListingUpdateOf,
} from '../../shared/jobListing'
import { normalizeListingSkills } from '../../shared/skills'
import { nowIso } from '../../db/clock'

function listingValues(input: NewJobListing | JobListingUpdate, companyLocationId: string | null) {
    // Enumerated, not spread: an IPC payload can carry id/objectCreated, which
    // drizzle would write verbatim.
    return {
        jobTitle: requireText(input.jobTitle, 'jobTitle'),
        companyId: input.companyId,
        hirerId: input.hirerId,
        // Left out of an update, the column stays as it is: see JobListingUpdate.
        ...(input.description !== undefined && { description: input.description }),
        jobListingUrl: input.jobListingUrl,
        datePosted: input.datePosted?.toISOString() ?? null,
        employmentType: input.employmentType,
        engagementType: input.engagementType,
        contractLengthMonths: input.contractLengthMonths,
        workplaceType: input.workplaceType,
        onsiteDaysPerWeek: input.onsiteDaysPerWeek,
        location: input.location,
        companyLocationId,
        travelPercent: input.travelPercent,
        seniority: input.seniority,
        skills: skillsJson(input.skills),
        compensationId: input.compensationId,
    }
}

function skillsJson(value: unknown): string {
    const skills = normalizeListingSkills(value)
    if (!skills) throw new AppError('errors.data.jobListingHandler.skillsInvalid')
    return JSON.stringify(skills)
}

/** The foreign ids a listing write can carry, checked as one step. */
async function assertLinkable(
    tx: Tx,
    input: Pick<NewJobListing, 'companyId' | 'hirerId' | 'compensationId'>,
    selfId: string | null,
) {
    if (input.companyId !== null) {
        await assertLive(tx, schema.companyTable, input.companyId, 'company')
    }
    if (input.hirerId !== null) {
        await assertLive(tx, schema.companyTable, input.hirerId, 'hirer')
    }
    if (input.compensationId !== null) {
        await assertCompensationUnclaimed(tx, input.compensationId, {
            column: schema.jobListingTable.compensationId,
            rowId: selfId,
        })
    }
}

/** The numeric columns' ranges. The type columns are open text and take any
 *  value; see docs/data.md. A failure here is a caller bug, reported rather than
 *  clamped. */
function assertValidFields(input: NewJobListing | JobListingUpdate) {
    if (input.onsiteDaysPerWeek !== null && !isValidOnsiteDays(input.onsiteDaysPerWeek)) {
        throw new AppError('errors.data.jobListingHandler.onsiteDaysOutOfRange', {
            days: input.onsiteDaysPerWeek,
        })
    }
    if (input.contractLengthMonths !== null && !isValidContractLength(input.contractLengthMonths)) {
        throw new AppError('errors.data.jobListingHandler.contractLengthOutOfRange', {
            months: input.contractLengthMonths,
        })
    }
    if (input.travelPercent !== null && !isValidTravelPercent(input.travelPercent)) {
        throw new AppError('errors.data.jobListingHandler.travelOutOfRange', {
            percent: input.travelPercent,
        })
    }
}

/** The checks and the insert, inside the caller's transaction. Only
 *  CreateApplication calls it: a listing is created with its tracker. */
export async function insertJobListing(tx: Tx, input: NewJobListing) {
    assertValidFields(input)
    await assertLinkable(tx, input, null)

    const location = await listingLocationOf(tx, input, input.companyLocationId)
    const [row] = await tx
        .insert(schema.jobListingTable)
        .values(listingValues(input, location))
        .returning()
    if (!row) throw new Error('jobListing insert returned no row')

    return row.id
}

export async function GetJobListing(id: string) {
    const row = await getDb().query.jobListingTable.findFirst({
        where: { id, ...NOT_DELETED },
        columns: jobListingColumns,
        with: jobListingWith,
    })
    return row ? mapJobListing(row) : null
}

/** Null for a listing with none and for one that isn't there: a view asking
 *  after its listing was deleted just shows nothing. */
export async function GetJobListingDescription(id: string): Promise<string | null> {
    const row = await getDb().query.jobListingTable.findFirst({
        where: { id, ...NOT_DELETED },
        columns: { description: true },
    })
    return row?.description ?? null
}

// Write and read-back share one transaction so the returned object always
// reflects this update rather than a concurrent one.
export async function UpdateJobListing(input: JobListingUpdate) {
    return writeTransaction((tx) => updateListingIn(tx, input))
}

/** The payload's `compensationId` is ignored: see saveWithPay. */
export async function SaveJobListingWithPay(
    input: JobListingUpdate,
    pay: PayWrite,
): Promise<PaySaved<JobListing>> {
    return writeTransaction((tx) =>
        saveWithPay(tx, { table: schema.jobListingTable, id: input.id }, pay, (compensationId) =>
            updateListingIn(tx, { ...input, compensationId }),
        ),
    )
}

/** Points a listing at a live package through its own update, refusing one that holds other
 *  pay (see RestoreCompensationInto). */
export async function relinkListingPayIn(tx: Tx, listingId: string, compensationId: string) {
    const row = await tx.query.jobListingTable.findFirst({
        where: { id: listingId, ...NOT_DELETED },
        columns: jobListingColumns,
        with: jobListingWith,
    })
    if (!row) throw notFound('jobListing', listingId)
    const listing = mapJobListing(row)
    assertSlotHoldsNoOtherPay(
        listing.compensation?.id,
        compensationId,
        'errors.data.jobListingHandler.hasOtherPay',
    )
    return updateListingIn(tx, { ...jobListingUpdateOf(listing), compensationId })
}

async function updateListingIn(tx: Tx, given: JobListingUpdate) {
    assertValidFields(given)
    const input = {
        ...given,
        companyId: await linkedCompanyId(tx, given.companyId, given.newCompany),
        hirerId: await linkedCompanyId(tx, given.hirerId, given.newHirer),
    }
    await assertLinkable(tx, input, input.id)
    const location = await listingLocationOf(tx, input, input.companyLocationId)

    const updated = await tx
        .update(schema.jobListingTable)
        .set({
            ...listingValues(input, location),
            objectUpdated: nowIso(),
        })
        .where(and(eq(schema.jobListingTable.id, input.id), notDeleted(schema.jobListingTable)))
        .returning({ id: schema.jobListingTable.id })
    if (updated.length === 0) throw notFound('jobListing', input.id)

    const row = await tx.query.jobListingTable.findFirst({
        where: { id: input.id },
        columns: jobListingColumns,
        with: jobListingWith,
    })
    if (!row) throw new Error(`jobListing ${input.id} not found after update`)
    return mapJobListing(row)
}
