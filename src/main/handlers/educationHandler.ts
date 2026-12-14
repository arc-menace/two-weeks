import { getDb, writeTransaction } from '../../db'
import { NOT_DELETED } from '../../db/filters'
import * as schema from '../../db/schema'
import { mapEducation } from '../../db/mappers'
import type { EducationUpdate, NewEducation } from '../../models'
import { journalTagsWith } from './hydration'
import { afterWrite, requireTags, writeTags } from './journalTags'
import {
    AppError,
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

const table = schema.educationTable

/** Validated and enumerated, never spread: see docs/data.md on untrusted payloads. */
function educationValues(input: NewEducation) {
    const startMonth = input.startMonth ?? null
    const endMonth = input.endMonth ?? null
    assertMonthRange(startMonth, endMonth)
    if (typeof input.graduated !== 'boolean')
        throw new AppError('errors.data.educationHandler.graduatedNotBoolean')
    return {
        school: requireText(input.school, 'school'),
        degree: optionalText(input.degree, 'degree'),
        fieldOfStudy: optionalText(input.fieldOfStudy, 'fieldOfStudy'),
        gpa: optionalText(input.gpa, 'gpa'),

        description: optionalText(input.description, 'description'),
        startMonth,
        endMonth,
        graduated: input.graduated,
    }
}

async function readEducation(db: Queryable, id: string) {
    const row = await db.query.educationTable.findFirst({
        where: { id, ...NOT_DELETED },
        with: journalTagsWith,
    })
    return row ? mapEducation(row) : null
}

export async function GetAllEducation() {
    const rows = await getDb().query.educationTable.findMany({
        where: NOT_DELETED,
        with: journalTagsWith,
    })
    return rows.map(mapEducation)
}

export async function GetEducation(id: string) {
    return readEducation(getDb(), id)
}

export async function CreateEducation(input: NewEducation, imported?: true) {
    const values = educationValues(input)
    const tags = requireTags(input.tags)
    const id = await writeTransaction(async (tx) => {
        const [row] = await tx.insert(table).values(values).returning()
        if (!row) throw new Error('education insert returned no row')
        await writeTags(tx, 'educationId', row.id, tags)
        return row.id
    })
    if (!imported) track('journal item added', { section: 'education' })
    return id
}

export async function UpdateEducation(input: EducationUpdate) {
    const values = educationValues(input)
    const tags = requireTags(input.tags)
    return writeTransaction(async (tx) => {
        const id = await updateNotDeletedOrThrow(
            tx,
            table,
            input.id,
            { ...values, objectUpdated: nowIso() },
            'education',
            (row) => row.id,
        )
        await writeTags(tx, 'educationId', id, tags)
        return afterWrite(await readEducation(tx, id), 'education', id)
    })
}

// Owns its tags.
export async function DeleteEducation(id: string) {
    return deleteOwned(table, id)
}

export async function RestoreEducation(id: string) {
    return restoreOwned(table, id, 'education')
}
