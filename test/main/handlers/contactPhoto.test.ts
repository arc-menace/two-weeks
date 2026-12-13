// Setting and clearing a contact's photo: the row and the file in the image
// cache have to move together, and a refused or failed pick must not cost the
// contact the photo it already had.
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import * as schema from '../../../src/db/schema'
import {
    ClearContactPhoto,
    SetContactPhotoFromFile,
} from '../../../src/main/handlers/contactHandler'
import { getImageDir, writeImage } from '../../../src/main/images/imageStore'
import { AppError } from '../../../src/main/handlers/shared'
import { MAX_PICKED_IMAGE_BYTES } from '../../../src/shared/imageAsset'
import { setupTestDb, testDir, writableDb } from '../helpers/db'
import { isoDaysFromNow, makeContact, PNG_BYTES, rawRow } from '../helpers/factories'

setupTestDb()

beforeEach(async () => {
    await rm(getImageDir(), { recursive: true, force: true })
})

const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10])

async function pickable(name: string, data: Uint8Array | string = PNG_BYTES) {
    const file = path.join(testDir(), name)
    await writeFile(file, data)
    return file
}

/** Gives a contact a photo the way the app would have, without the handler under test. */
async function contactWithPhoto() {
    const contact = await makeContact()
    const written = await writeImage(contact.id, PNG_BYTES)
    if (!written.ok) throw new Error('fixture write failed')
    await writableDb()
        .update(schema.contactTable)
        .set({ photoFileName: written.fileName })
        .where(eq(schema.contactTable.id, contact.id))
    return { contact, photoFileName: written.fileName }
}

const filesOnDisk = async () =>
    existsSync(getImageDir()) ? (await readdir(getImageDir())).sort() : []

describe('SetContactPhotoFromFile', () => {
    it('stores the file and writes its name on the row', async () => {
        const contact = await makeContact()
        const result = await SetContactPhotoFromFile(contact.id, await pickable('me.png'))

        const row = await rawRow(schema.contactTable, contact.id)
        expect(row?.photoFileName).toMatch(new RegExp(`^${contact.id}-[0-9a-f]{8}\\.png$`))
        expect(result.photoFileName).toBe(row?.photoFileName)
        expect(await filesOnDisk()).toEqual([row?.photoFileName])
    })

    it('returns the hydrated contact', async () => {
        const contact = await makeContact({ firstName: 'Ada' })
        const result = await SetContactPhotoFromFile(contact.id, await pickable('me.png'))
        expect(result).toMatchObject({ id: contact.id, firstName: 'Ada' })
    })

    it('names the stored file after the real type, not the picked file name', async () => {
        const contact = await makeContact()
        const result = await SetContactPhotoFromFile(
            contact.id,
            await pickable('headshot.png', JPEG_BYTES),
        )
        expect(result.photoFileName?.endsWith('.jpg')).toBe(true)
    })

    it('accepts a photo past the 2MB scrape cap', async () => {
        const contact = await makeContact()
        const big = new Uint8Array(3 * 1024 * 1024)
        big.set(PNG_BYTES)
        const result = await SetContactPhotoFromFile(contact.id, await pickable('big.png', big))
        expect(result.photoFileName).not.toBeNull()
    })

    it('replaces an existing photo and removes the old file', async () => {
        const { contact, photoFileName: old } = await contactWithPhoto()
        const result = await SetContactPhotoFromFile(
            contact.id,
            await pickable('new.jpg', JPEG_BYTES),
        )

        expect(result.photoFileName).not.toBe(old)
        expect(await filesOnDisk()).toEqual([result.photoFileName])
    })

    it("leaves other contacts' photos alone", async () => {
        const other = await contactWithPhoto()
        const contact = await makeContact()
        const result = await SetContactPhotoFromFile(contact.id, await pickable('me.png'))

        expect(await filesOnDisk()).toEqual([other.photoFileName, result.photoFileName].sort())
        expect((await rawRow(schema.contactTable, other.contact.id))?.photoFileName).toBe(
            other.photoFileName,
        )
    })

    it('stamps objectUpdated on the contact', async () => {
        const contact = await makeContact({ objectUpdated: isoDaysFromNow(-5) })
        await SetContactPhotoFromFile(contact.id, await pickable('me.png'))
        const row = await rawRow(schema.contactTable, contact.id)
        expect(row?.objectUpdated).toBeTruthy()
        expect(new Date(row?.objectUpdated ?? 0).getTime()).toBeGreaterThan(Date.now() - 60_000)
    })

    describe('refuses', () => {
        it('an unknown contact, and writes nothing', async () => {
            const missing = randomUUID()
            const pending = SetContactPhotoFromFile(missing, await pickable('me.png'))
            await expect(pending).rejects.toBeInstanceOf(AppError)
            await expect(pending).rejects.toThrow(`contact ${missing} not found`)
            expect(await filesOnDisk()).toEqual([])
        })

        it('a soft-deleted contact, and writes nothing', async () => {
            const gone = await makeContact({ objectDeleted: isoDaysFromNow(-1) })
            const pending = SetContactPhotoFromFile(gone.id, await pickable('me.png'))
            await expect(pending).rejects.toBeInstanceOf(AppError)
            await expect(pending).rejects.toThrow(`contact ${gone.id} not found`)
            expect(await filesOnDisk()).toEqual([])
            expect((await rawRow(schema.contactTable, gone.id))?.photoFileName).toBeNull()
        })

        it('bytes that are not an image', async () => {
            const contact = await makeContact()
            const pending = SetContactPhotoFromFile(
                contact.id,
                await pickable('me.png', 'definitely not a png'),
            )
            await expect(pending).rejects.toBeInstanceOf(AppError)
            await expect(pending).rejects.toThrow(/not an image/)
            expect(await filesOnDisk()).toEqual([])
            expect((await rawRow(schema.contactTable, contact.id))?.photoFileName).toBeNull()
        })

        it('an empty file', async () => {
            const contact = await makeContact()
            const pending = SetContactPhotoFromFile(contact.id, await pickable('empty.png', ''))
            await expect(pending).rejects.toBeInstanceOf(AppError)
            await expect(pending).rejects.toThrow('That file is empty.')
        })

        it('a file past the picked cap, with the sizes in the message', async () => {
            const contact = await makeContact()
            const huge = new Uint8Array(MAX_PICKED_IMAGE_BYTES + 1024 * 1024)
            huge.set(PNG_BYTES)
            const pending = SetContactPhotoFromFile(contact.id, await pickable('huge.png', huge))
            await expect(pending).rejects.toBeInstanceOf(AppError)
            await expect(pending).rejects.toThrow(/9\.0MB.*8\.0MB/)
            expect(await filesOnDisk()).toEqual([])
        })

        it('and keeps the photo the contact already had', async () => {
            const { contact, photoFileName } = await contactWithPhoto()
            await expect(
                SetContactPhotoFromFile(contact.id, await pickable('bad.png', 'nope')),
            ).rejects.toBeInstanceOf(AppError)

            expect(await filesOnDisk()).toEqual([photoFileName])
            expect((await rawRow(schema.contactTable, contact.id))?.photoFileName).toBe(
                photoFileName,
            )
        })

        it('a source file that does not exist', async () => {
            const contact = await makeContact()
            await expect(
                SetContactPhotoFromFile(contact.id, path.join(testDir(), 'missing.png')),
            ).rejects.toThrow()
            expect((await rawRow(schema.contactTable, contact.id))?.photoFileName).toBeNull()
        })
    })
})

describe('ClearContactPhoto', () => {
    it('removes the file and nulls the column', async () => {
        const { contact } = await contactWithPhoto()
        const result = await ClearContactPhoto(contact.id)

        expect(result.photoFileName).toBeNull()
        expect((await rawRow(schema.contactTable, contact.id))?.photoFileName).toBeNull()
        expect(await filesOnDisk()).toEqual([])
    })

    it('throws for a deleted contact and keeps its file for undo', async () => {
        const { contact, photoFileName } = await contactWithPhoto()
        await writableDb()
            .update(schema.contactTable)
            .set({ objectDeleted: isoDaysFromNow(0) })
            .where(eq(schema.contactTable.id, contact.id))

        await expect(ClearContactPhoto(contact.id)).rejects.toBeInstanceOf(AppError)
        expect(await filesOnDisk()).toEqual([photoFileName])
    })

    it("removes only that contact's files", async () => {
        const other = await contactWithPhoto()
        const { contact } = await contactWithPhoto()
        await ClearContactPhoto(contact.id)

        expect(await filesOnDisk()).toEqual([other.photoFileName])
    })

    it('succeeds for a contact that has no photo', async () => {
        const contact = await makeContact()
        const result = await ClearContactPhoto(contact.id)
        expect(result).toMatchObject({ id: contact.id, photoFileName: null })
    })

    it('throws an AppError for an unknown contact', async () => {
        const missing = randomUUID()
        const pending = ClearContactPhoto(missing)
        await expect(pending).rejects.toBeInstanceOf(AppError)
        await expect(pending).rejects.toThrow(`contact ${missing} not found`)
    })

    it('throws an AppError for a soft-deleted contact and keeps its file', async () => {
        const { contact, photoFileName } = await contactWithPhoto()
        await writableDb()
            .update(schema.contactTable)
            .set({ objectDeleted: isoDaysFromNow(-1) })
            .where(eq(schema.contactTable.id, contact.id))

        await expect(ClearContactPhoto(contact.id)).rejects.toBeInstanceOf(AppError)
        expect(await filesOnDisk()).toEqual([photoFileName])
        expect((await rawRow(schema.contactTable, contact.id))?.photoFileName).toBe(photoFileName)
    })
})
