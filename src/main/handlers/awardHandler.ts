import { getDb, writeTransaction } from '../../db'
import { NOT_DELETED } from '../../db/filters'
import * as schema from '../../db/schema'
import { mapAward } from '../../db/mappers'
import type { AwardUpdate, NewAward } from '../../models'
import { journalTagsWith } from './hydration'
import { afterWrite, requireTags, writeTags } from './journalTags'
import {
    assertLive,
    assertMonthRange,
    deleteOwned,
    optionalText,
    requireText,
    restoreOwned,
    updateNotDeletedOrThrow,
    type Queryable,
    type Tx,
} from './shared'
import { nowIso } from '../../db/clock'
import { track } from '../telemetry/telemetry'

const table = schema.awardTable

/** Validated and enumerated, never spread: see docs/data.md on untrusted payloads. */
async function awardValues(tx: Tx, input: NewAward) {
    const workExperienceId = input.workExperienceId ?? null
    const receivedMonth = input.receivedMonth ?? null
    assertMonthRange(receivedMonth, null)
    if (workExperienceId !== null) {
        await assertLive(tx, schema.workExperienceTable, workExperienceId, 'workExperience')
    }
    return {
        workExperienceId,
        name: requireText(input.name, 'name'),
        issuer: optionalText(input.issuer, 'issuer'),
        description: optionalText(input.description, 'description'),
        receivedMonth,
    }
}

async function readAward(db: Queryable, id: string) {
    const row = await db.query.awardTable.findFirst({
        where: { id, ...NOT_DELETED },
        with: journalTagsWith,
    })
    return row ? mapAward(row) : null
}

export async function GetAllAwards() {
    const rows = await getDb().query.awardTable.findMany({
        where: NOT_DELETED,
        with: journalTagsWith,
    })
    return rows.map(mapAward)
}

export async function GetAward(id: string) {
    return readAward(getDb(), id)
}

export async function CreateAward(input: NewAward, imported?: true) {
    const id = await writeTransaction(async (tx) => {
        const values = await awardValues(tx, input)
        const tags = requireTags(input.tags)
        const [row] = await tx.insert(table).values(values).returning()
        if (!row) throw new Error('award insert returned no row')
        await writeTags(tx, 'awardId', row.id, tags)
        return row.id
    })
    if (!imported) track('journal item added', { section: 'award' })
    return id
}

export async function UpdateAward(input: AwardUpdate) {
    return writeTransaction(async (tx) => {
        const values = await awardValues(tx, input)
        const tags = requireTags(input.tags)
        const id = await updateNotDeletedOrThrow(
            tx,
            table,
            input.id,
            { ...values, objectUpdated: nowIso() },
            'award',
            (row) => row.id,
        )
        await writeTags(tx, 'awardId', id, tags)
        return afterWrite(await readAward(tx, id), 'award', id)
    })
}

// Owns its tags, not its job.
export async function DeleteAward(id: string) {
    return deleteOwned(table, id)
}

export async function RestoreAward(id: string) {
    return restoreOwned(table, id, 'award')
}
