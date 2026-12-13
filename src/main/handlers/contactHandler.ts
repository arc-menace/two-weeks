import { and, eq, inArray } from 'drizzle-orm'
import { getDb, writeTransaction } from '../../db'
import { notDeleted, NOT_DELETED } from '../../db/filters'
import * as schema from '../../db/schema'
import { mapContact } from '../../db/mappers'
import type { Contact, ContactUpdate, NewContact } from '../../models'
import { contactWith } from './hydration'
import { deleteImageFile, importImageFile, pickFailureMessage } from '../images/imageStore'
import {
    AppError,
    assertLive,
    deleteOwnedAt,
    optionalText,
    requireText,
    restoreDeleted,
    notFound,
    problemError,
    type Tx,
} from './shared'

import { nowIso } from '../../db/clock'

async function contactValues(tx: Tx, input: NewContact) {
    if (input.companyId !== null) {
        await assertLive(tx, schema.companyTable, input.companyId, 'company')
    }
    if (typeof input.agreedToBeReference !== 'boolean') {
        throw new AppError('errors.data.contactHandler.referenceNotBoolean')
    }
    return {
        firstName: requireText(input.firstName, 'firstName'),
        lastName: optionalText(input.lastName, 'lastName'),
        email: optionalText(input.email, 'email'),
        phone: optionalText(input.phone, 'phone'),
        profileUrl: optionalText(input.profileUrl, 'profileUrl'),
        notes: optionalText(input.notes, 'notes'),
        jobTitle: optionalText(input.jobTitle, 'jobTitle'),
        companyId: input.companyId,
        preferredContactMethod: optionalText(input.preferredContactMethod, 'contactMethod'),
        agreedToBeReference: input.agreedToBeReference,
    }
}

async function readContact(db: Tx | ReturnType<typeof getDb>, id: string) {
    const row = await db.query.contactTable.findFirst({
        where: { id, ...NOT_DELETED },
        with: contactWith,
    })
    return row ? mapContact(row) : null
}

async function getContactOrThrow(id: string) {
    const contact = await readContact(getDb(), id)
    if (!contact) throw notFound('contact', id)
    return contact
}

export async function GetAllContacts() {
    const rows = await getDb().query.contactTable.findMany({
        where: NOT_DELETED,
        with: contactWith,
    })
    return rows.map(mapContact)
}

export async function GetContact(id: string) {
    return readContact(getDb(), id)
}

export async function CreateContact(input: NewContact) {
    return writeTransaction(async (tx) => {
        const [row] = await tx
            .insert(schema.contactTable)
            .values(await contactValues(tx, input))
            .returning()
        if (!row) throw new Error('contact insert returned no row')
        return row.id
    })
}

/** Writes `values` to a live contact and reads it back hydrated, in one transaction. */
async function updateContactRow(
    id: string,
    values: (tx: Tx) => Promise<Partial<typeof schema.contactTable.$inferInsert>>,
): Promise<Contact> {
    return writeTransaction(async (tx) => {
        const updated = await tx
            .update(schema.contactTable)
            .set({ ...(await values(tx)), objectUpdated: nowIso() })
            .where(and(eq(schema.contactTable.id, id), notDeleted(schema.contactTable)))
            .returning({ id: schema.contactTable.id })
        if (updated.length === 0) throw notFound('contact', id)

        const contact = await readContact(tx, id)
        if (!contact) throw new Error(`contact ${id} not found after update`)
        return contact
    })
}

// photoFileName is absent on purpose: writePhotoColumn owns it.
export async function UpdateContact(input: ContactUpdate) {
    return updateContactRow(input.id, (tx) => contactValues(tx, input))
}

/**
 * Stamps the contact and every reference and application link to it, as one
 * moment in one transaction. The links are owned by their experience or
 * application in OWNERSHIP, which has to stay a forest, so this is the one
 * place a contact's delete reaches them — without it an experience would read
 * back a reference to nobody.
 */
export async function DeleteContact(id: string) {
    return writeTransaction(async (tx) => {
        const deletedAt = await deleteOwnedAt(tx, schema.contactTable, id)
        if (!deletedAt) return false
        for (const link of [schema.workExperienceReferenceTable, schema.applicationContactTable]) {
            await tx
                .update(link)
                .set({ objectDeleted: deletedAt })
                .where(and(eq(link.contactId, id), notDeleted(link)))
        }
        return true
    })
}

/** Brings back the links its delete stamped, on experiences and applications still live. */
export async function RestoreContact(id: string) {
    return writeTransaction(async (tx) => {
        const deletedAt = await restoreDeleted(tx, schema.contactTable, id, 'contact')
        if (!deletedAt) return false
        const ref = schema.workExperienceReferenceTable
        const experience = schema.workExperienceTable
        await tx
            .update(ref)
            .set({ objectDeleted: null })
            .where(
                and(
                    eq(ref.contactId, id),
                    eq(ref.objectDeleted, deletedAt),
                    inArray(
                        ref.workExperienceId,
                        tx
                            .select({ id: experience.id })
                            .from(experience)
                            .where(notDeleted(experience)),
                    ),
                ),
            )
        const link = schema.applicationContactTable
        const tracker = schema.applicationTrackerTable
        await tx
            .update(link)
            .set({ objectDeleted: null })
            .where(
                and(
                    eq(link.contactId, id),
                    eq(link.objectDeleted, deletedAt),
                    inArray(
                        link.applicationTrackerId,
                        tx.select({ id: tracker.id }).from(tracker).where(notDeleted(tracker)),
                    ),
                ),
            )
        return true
    })
}

/** The only place photoFileName is written, so a renderer payload can never
 *  point a contact at an arbitrary file. Files go the same way as logos (see
 *  writeLogoColumns): the old one after the commit, the new one if it fails. */
async function writePhotoColumn(id: string, photoFileName: string | null) {
    const previous = { fileName: null as string | null }
    let contact: Contact
    try {
        contact = await updateContactRow(id, async (tx) => {
            const [row] = await tx
                .select({ photoFileName: schema.contactTable.photoFileName })
                .from(schema.contactTable)
                .where(eq(schema.contactTable.id, id))
            previous.fileName = row?.photoFileName ?? null
            return { photoFileName }
        })
    } catch (err) {
        await deleteImageFile(photoFileName)
        throw err
    }
    if (previous.fileName !== photoFileName) await deleteImageFile(previous.fileName)
    return contact
}

/** `sourcePath` comes from the app's own file dialog in ipc.ts, never the renderer. */
export async function SetContactPhotoFromFile(id: string, sourcePath: string) {
    await getContactOrThrow(id)
    const written = await importImageFile(id, sourcePath)
    if (!written.ok) throw problemError(pickFailureMessage(written, 'photo'))
    return writePhotoColumn(id, written.fileName)
}

export async function ClearContactPhoto(id: string) {
    return writePhotoColumn(id, null)
}
