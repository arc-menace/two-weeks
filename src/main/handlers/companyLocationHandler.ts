import { and, eq } from 'drizzle-orm'
import { getDb, writeTransaction } from '../../db'
import { logUntouched } from '../../db/changes'
import { notDeleted } from '../../db/filters'
import * as schema from '../../db/schema'
import { mapCompanyLocation } from '../../db/mappers'
import type { CompanyLocationUpdate, NewCompanyLocation } from '../../models'
import {
    hasCommute,
    isValidCommuteMiles,
    isValidCommuteMinutes,
    MAX_COMMUTE_MILES,
    MAX_COMMUTE_MINUTES,
} from '../../shared/commute'
import {
    AppError,
    assertLive,
    deleteOwned,
    optionalText,
    requireText,
    restoreDeleted,
    selectAllNotDeleted,
    selectByIdNotDeleted,
    updateNotDeletedOrThrow,
    type Tx,
} from './shared'
import { nowIso } from '../../db/clock'
import type { MessageKey } from '../../i18n'

const table = schema.companyLocationTable

/** A figure the form should never have sent is reported, not clamped. */
function figure(value: unknown, valid: (n: number) => boolean, error: MessageKey, max: number) {
    if (value === null || value === undefined) return null
    if (typeof value !== 'number' || !valid(value)) throw new AppError(error, { max })
    return value
}

/** Validated and enumerated, never spread: see docs/data.md on untrusted payloads. */
function locationValues(input: Omit<NewCompanyLocation, 'companyId'>) {
    return {
        label: optionalText(input.label, 'label'),
        address: requireText(input.address, 'address'),
        commuteMinutes: figure(
            input.commuteMinutes,
            isValidCommuteMinutes,
            'errors.data.companyLocationHandler.commuteMinutesOutOfRange',
            MAX_COMMUTE_MINUTES,
        ),
        commuteMiles: figure(
            input.commuteMiles,
            isValidCommuteMiles,
            'errors.data.companyLocationHandler.commuteMilesOutOfRange',
            MAX_COMMUTE_MILES,
        ),
    }
}

export async function GetAllCompanyLocations() {
    return selectAllNotDeleted(getDb(), table, mapCompanyLocation)
}

export async function GetCompanyLocation(id: string) {
    return selectByIdNotDeleted(getDb(), table, id, mapCompanyLocation)
}

export async function CreateCompanyLocation(input: NewCompanyLocation) {
    const values = locationValues(input)
    return writeTransaction(async (tx) => {
        await assertLive(tx, schema.companyTable, input.companyId, 'company')
        const [row] = await tx
            .insert(table)
            .values({ ...values, companyId: input.companyId })
            .returning()
        if (!row) throw new Error('companyLocation insert returned no row')
        return row.id
    })
}

export async function UpdateCompanyLocation(input: CompanyLocationUpdate) {
    const values = locationValues(input)
    return writeTransaction((tx) =>
        updateNotDeletedOrThrow(
            tx,
            table,
            input.id,
            { ...values, objectUpdated: nowIso() },
            'companyLocation',
            mapCompanyLocation,
        ),
    )
}

// Owns nothing. Listings at it keep the id and read it back as none, so undo restores them.
export async function DeleteCompanyLocation(id: string) {
    return deleteOwned(table, id)
}

/** Its listings read no office while it was deleted, so the renderer can't tell which of
 *  them to re-read, and saving one would write the none it holds (sc-832). */
export async function RestoreCompanyLocation(id: string) {
    return writeTransaction(async (tx) => {
        if ((await restoreDeleted(tx, table, id, 'companyLocation')) === false) return false
        const listings = schema.jobListingTable
        await logUntouched(
            tx,
            listings,
            and(eq(listings.companyLocationId, id), notDeleted(listings)),
        )
        return true
    })
}

/**
 * The office a listing write may keep: `locationId` when it is live, the
 * listing's company's and the job is onsite or hybrid, else null. Silent rather than an error, since changing a
 * listing's company is meant to drop an office that was the old company's.
 */
export async function listingLocationOf(
    tx: Tx,
    listing: { companyId: string | null; workplaceType: string | null },
    locationId: string | null | undefined,
): Promise<string | null> {
    const { companyId } = listing
    // A remote job has no office, whoever the caller is.
    if (!companyId || !locationId || !hasCommute(listing.workplaceType)) return null
    const rows = await tx
        .select({ id: table.id })
        .from(table)
        .where(and(eq(table.id, locationId), eq(table.companyId, companyId), notDeleted(table)))
        .limit(1)
    return rows.length ? locationId : null
}
