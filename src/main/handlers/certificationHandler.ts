import { getDb, writeTransaction } from '../../db'
import { NOT_DELETED } from '../../db/filters'
import * as schema from '../../db/schema'
import { mapCertification } from '../../db/mappers'
import type { CertificationUpdate, NewCertification } from '../../models'
import { journalTagsWith } from './hydration'
import { afterWrite, requireTags, writeTags } from './journalTags'
import {
    assertMonthRange,
    deleteOwned,
    optionalText,
    requireText,
    restoreOwned,
    updateNotDeletedOrThrow,
    type Queryable,
} from './shared'
import { nowIso } from '../../db/clock'
import { track } from '../telemetry/telemetry'

const table = schema.certificationTable

/** Validated and enumerated, never spread: see docs/data.md on untrusted payloads. */
function certificationValues(input: NewCertification) {
    const issuedMonth = input.issuedMonth ?? null
    const expiresMonth = input.expiresMonth ?? null
    assertMonthRange(
        issuedMonth,
        expiresMonth,
        'errors.data.certificationHandler.expiryBeforeIssue',
    )
    return {
        name: requireText(input.name, 'name'),
        issuer: optionalText(input.issuer, 'issuer'),
        credentialId: optionalText(input.credentialId, 'credentialId'),

        url: optionalText(input.url, 'url'),
        description: optionalText(input.description, 'description'),
        issuedMonth,
        expiresMonth,
    }
}

async function readCertification(db: Queryable, id: string) {
    const row = await db.query.certificationTable.findFirst({
        where: { id, ...NOT_DELETED },
        with: journalTagsWith,
    })
    return row ? mapCertification(row) : null
}

export async function GetAllCertifications() {
    const rows = await getDb().query.certificationTable.findMany({
        where: NOT_DELETED,
        with: journalTagsWith,
    })
    return rows.map(mapCertification)
}

export async function GetCertification(id: string) {
    return readCertification(getDb(), id)
}

export async function CreateCertification(input: NewCertification, imported?: true) {
    const values = certificationValues(input)
    const tags = requireTags(input.tags)
    const id = await writeTransaction(async (tx) => {
        const [row] = await tx.insert(table).values(values).returning()
        if (!row) throw new Error('certification insert returned no row')
        await writeTags(tx, 'certificationId', row.id, tags)
        return row.id
    })
    if (!imported) track('journal item added', { section: 'certification' })
    return id
}

export async function UpdateCertification(input: CertificationUpdate) {
    const values = certificationValues(input)
    const tags = requireTags(input.tags)
    return writeTransaction(async (tx) => {
        const id = await updateNotDeletedOrThrow(
            tx,
            table,
            input.id,
            { ...values, objectUpdated: nowIso() },
            'certification',
            (row) => row.id,
        )
        await writeTags(tx, 'certificationId', id, tags)
        return afterWrite(await readCertification(tx, id), 'certification', id)
    })
}

// Owns its tags.
export async function DeleteCertification(id: string) {
    return deleteOwned(table, id)
}

export async function RestoreCertification(id: string) {
    return restoreOwned(table, id, 'certification')
}
