import { and, eq } from 'drizzle-orm'
import { writeTransaction } from '../../db'
import { notDeleted } from '../../db/filters'
import * as schema from '../../db/schema'
import { mapWorkExperienceReference } from '../../db/mappers'
import { workExperienceReferenceId } from '../../db/naturalIds'
import type { NewWorkExperienceReference, WorkExperienceReferenceUpdate } from '../../models'
import { workExperienceReferenceWith } from './hydration'
import {
    assertLive,
    deleteOwned,
    insertOrRevive,
    notFound,
    optionalText,
    restoreDeleted,
} from './shared'
import { nowIso } from '../../db/clock'
import { track } from '../telemetry/telemetry'

/** Re-adding a removed reference revives its old link, since the pair names the id. */
export async function CreateWorkExperienceReference(input: NewWorkExperienceReference) {
    const table = schema.workExperienceReferenceTable
    const id = await writeTransaction(async (tx) => {
        await assertLive(tx, schema.workExperienceTable, input.workExperienceId, 'workExperience')
        await assertLive(tx, schema.contactTable, input.contactId, 'contact')

        const row = await insertOrRevive(
            tx,
            table,
            workExperienceReferenceId(input.workExperienceId, input.contactId),
            {
                workExperienceId: input.workExperienceId,
                contactId: input.contactId,
                relationship: optionalText(input.relationship, 'relationship'),
            },
            { key: 'errors.data.workExperienceReferenceHandler.alreadyAReference' },
        )
        return row.id
    })
    track('journal item added', { section: 'reference' })
    return id
}

export async function UpdateWorkExperienceReference(input: WorkExperienceReferenceUpdate) {
    const table = schema.workExperienceReferenceTable
    return writeTransaction(async (tx) => {
        const updated = await tx
            .update(table)
            .set({
                relationship: optionalText(input.relationship, 'relationship'),
                objectUpdated: nowIso(),
            })
            .where(and(eq(table.id, input.id), notDeleted(table)))
            .returning({ id: table.id })
        if (updated.length === 0) {
            throw notFound('workExperienceReference', input.id)
        }

        const row = await tx.query.workExperienceReferenceTable.findFirst({
            where: { id: input.id },
            with: workExperienceReferenceWith,
        })
        if (!row) throw new Error(`workExperienceReference ${input.id} not found after update`)
        return mapWorkExperienceReference(row)
    })
}

// Removes the link only; the contact survives.
export async function DeleteWorkExperienceReference(id: string) {
    return deleteOwned(schema.workExperienceReferenceTable, id)
}

// A live link for the same pair would be this row, so a restore has nothing to collide with.
export async function RestoreWorkExperienceReference(id: string) {
    const table = schema.workExperienceReferenceTable
    return writeTransaction(async (tx) => {
        const [row] = await tx.select().from(table).where(eq(table.id, id))
        if (!row?.objectDeleted) return false
        await assertLive(tx, schema.contactTable, row.contactId, 'contact')
        return (await restoreDeleted(tx, table, id, 'workExperienceReference')) !== false
    })
}
