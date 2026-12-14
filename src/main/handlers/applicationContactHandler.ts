import { and, eq } from 'drizzle-orm'
import { writeTransaction } from '../../db'
import { notDeleted } from '../../db/filters'
import * as schema from '../../db/schema'
import { mapApplicationContact } from '../../db/mappers'
import { applicationContactId } from '../../db/naturalIds'
import type { ApplicationContactUpdate, NewApplicationContact } from '../../models'
import {
    assertLive,
    deleteOwned,
    insertOrRevive,
    notFound,
    optionalText,
    restoreDeleted,
} from './shared'
import { nowIso } from '../../db/clock'
import { t, type MessageKey } from '../../i18n'
import { yesNo, type UsageProps } from '../telemetry/events'
import { track } from '../telemetry/telemetry'

type Role = UsageProps<'person linked'>['role']

// The suggestions the role field offers, which save as their translated text: a role saved
// under another UI language reads as `other`.
const ROLE_SUGGESTIONS: [Role, MessageKey][] = [
    ['recruiter', 'application.contactsSection.roles.recruiter'],
    ['hiring-manager', 'application.contactsSection.roles.hiringManager'],
    ['interviewer', 'application.contactsSection.roles.interviewer'],
    ['referrer', 'application.contactsSection.roles.referrer'],
]

/** A picked suggestion by name; anything typed is only `other`, so no free text leaves. */
function roleUsage(role: string | null): Role {
    const text = role?.trim().toLowerCase()
    if (!text) return 'none'
    const match = ROLE_SUGGESTIONS.find(([, key]) => t(key).trim().toLowerCase() === text)
    return match?.[0] ?? 'other'
}

/** Re-adding a removed person revives their old link, since the pair names the id. */
export async function CreateApplicationContact(input: NewApplicationContact) {
    const table = schema.applicationContactTable
    const id = await writeTransaction(async (tx) => {
        await assertLive(
            tx,
            schema.applicationTrackerTable,
            input.applicationTrackerId,
            'applicationTracker',
        )
        await assertLive(tx, schema.contactTable, input.contactId, 'contact')

        const row = await insertOrRevive(
            tx,
            table,
            applicationContactId(input.applicationTrackerId, input.contactId),
            {
                applicationTrackerId: input.applicationTrackerId,
                contactId: input.contactId,
                role: optionalText(input.role, 'role'),
            },
            { key: 'errors.data.applicationContactHandler.alreadyOnApplication' },
        )
        return row.id
    })
    track('person linked', {
        created_contact: yesNo(input.createdContact),
        role: roleUsage(input.role),
    })
    return id
}

export async function UpdateApplicationContact(input: ApplicationContactUpdate) {
    const table = schema.applicationContactTable
    return writeTransaction(async (tx) => {
        const [row] = await tx
            .update(table)
            .set({
                role: optionalText(input.role, 'role'),
                objectUpdated: nowIso(),
            })
            .where(and(eq(table.id, input.id), notDeleted(table)))
            .returning()
        if (!row) throw notFound('applicationContact', input.id)

        return mapApplicationContact(row)
    })
}

// Removes the link only; the contact survives.
export async function DeleteApplicationContact(id: string) {
    return deleteOwned(schema.applicationContactTable, id)
}

// A live link for the same pair would be this row, so a restore has nothing to collide with.
export async function RestoreApplicationContact(id: string) {
    const table = schema.applicationContactTable
    return writeTransaction(async (tx) => {
        const [row] = await tx.select().from(table).where(eq(table.id, id))
        if (!row?.objectDeleted) return false
        await assertLive(tx, schema.contactTable, row.contactId, 'contact')
        return (await restoreDeleted(tx, table, id, 'applicationContact')) !== false
    })
}
