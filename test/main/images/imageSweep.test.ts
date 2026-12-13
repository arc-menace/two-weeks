// The startup sweep of the image cache. It deletes files, so the failure that
// matters is a column that names a file but is not read here: its images are
// removed on the next launch.
import { randomUUID } from 'node:crypto'
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { getTableConfig, type SQLiteTable } from 'drizzle-orm/sqlite-core'
import { getTableName } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import * as schema from '../../../src/db/schema'
import { getImageDir, sweepOrphanImages } from '../../../src/main/images/imageStore'
import { SweepImages } from '../../../src/main/images/imageSweep'
import { ALL_TABLES, setupTestDb, writableDb } from '../helpers/db'
import { isoDaysFromNow, makeCompany, makeContact, PNG_BYTES } from '../helpers/factories'

setupTestDb()

beforeEach(async () => {
    await rm(getImageDir(), { recursive: true, force: true })
})

/** A file in the cache named the way the store names them. */
async function cached(ext = 'png') {
    const fileName = `${randomUUID()}-ab12cd34.${ext}`
    await mkdir(getImageDir(), { recursive: true })
    await writeFile(path.join(getImageDir(), fileName), PNG_BYTES)
    return fileName
}

const onDisk = async () => (await readdir(getImageDir())).sort()

describe('SweepImages', () => {
    it('keeps the logo of a live company and the photo of a live contact', async () => {
        const logo = await cached()
        const photo = await cached('jpg')
        await makeCompany({ logoFileName: logo })
        await makeContact({ photoFileName: photo })

        expect(await SweepImages()).toBe(0)
        expect(await onDisk()).toEqual([logo, photo].sort())
    })

    it('removes files no row points at and reports how many', async () => {
        const kept = await cached()
        await cached()
        await cached('svg')
        await makeCompany({ logoFileName: kept })

        expect(await SweepImages()).toBe(2)
        expect(await onDisk()).toEqual([kept])
    })

    it('keeps the image of a soft-deleted company, so a restore brings it back', async () => {
        const logo = await cached()
        await makeCompany({ logoFileName: logo, objectDeleted: isoDaysFromNow(-1) })

        expect(await SweepImages()).toBe(0)
        expect(await onDisk()).toEqual([logo])
    })

    it('keeps the photo of a soft-deleted contact', async () => {
        const photo = await cached()
        await makeContact({ photoFileName: photo, objectDeleted: isoDaysFromNow(-1) })

        expect(await SweepImages()).toBe(0)
        expect(await onDisk()).toEqual([photo])
    })

    it('removes the file once its row is gone for good', async () => {
        const logo = await cached()
        const photo = await cached()
        await makeCompany({ logoFileName: logo })
        await makeContact({ photoFileName: photo })
        await writableDb().delete(schema.companyTable)
        await writableDb().delete(schema.contactTable)

        expect(await SweepImages()).toBe(2)
        expect(await onDisk()).toEqual([])
    })

    it('does not mix up logo and photo columns, and tolerates rows with no image', async () => {
        const logo = await cached()
        const photo = await cached()
        await makeCompany({ logoFileName: logo })
        await makeCompany({ name: 'Imageless', logoFileName: null })
        await makeContact({ photoFileName: photo })
        await makeContact({ firstName: 'Bare', photoFileName: null })

        expect(await SweepImages()).toBe(0)
        expect(await onDisk()).toEqual([logo, photo].sort())
    })

    it('keeps a file that two rows point at while either remains', async () => {
        const shared = await cached()
        await makeCompany({ logoFileName: shared, objectDeleted: isoDaysFromNow(-1) })
        await makeContact({ photoFileName: shared })

        expect(await SweepImages()).toBe(0)
        expect(await onDisk()).toEqual([shared])
    })

    it('removes a file in the directory that the store did not name', async () => {
        await mkdir(getImageDir(), { recursive: true })
        await writeFile(path.join(getImageDir(), 'notes.txt'), 'stray')

        expect(await SweepImages()).toBe(1)
        expect(await onDisk()).toEqual([])
    })

    it('does not fail on a row naming a file that is not on disk', async () => {
        const kept = await cached()
        await makeCompany({ logoFileName: kept })
        await makeContact({ photoFileName: `${randomUUID()}-deadbeef.png` })

        expect(await SweepImages()).toBe(0)
        expect(await onDisk()).toEqual([kept])
    })

    it('does nothing before the image directory exists', async () => {
        await makeCompany({ logoFileName: `${randomUUID()}-deadbeef.png` })
        expect(await SweepImages()).toBe(0)
    })

    it('reads every column in the schema that names a file', () => {
        const fileColumns = ALL_TABLES.flatMap((table: SQLiteTable) =>
            getTableConfig(table)
                .columns.filter((column) => /filename/i.test(column.name))
                .map((column) => `${getTableName(table)}.${column.name}`)
                // An attached file's name, not an image; SweepAttachments keys its copies by link id (sc-335).
                .filter((column) => column !== 'applicationDocument_table.fileName'),
        )
        // Add a column here only after SweepImages reads it.
        expect(fileColumns.sort()).toEqual([
            'company_table.logoFileName',
            'contact_table.photoFileName',
        ])
    })
})

describe('sweepOrphanImages', () => {
    it('removes every file not in the live set', async () => {
        const live = await cached()
        await cached()
        expect(await sweepOrphanImages([live])).toBe(1)
        expect(await onDisk()).toEqual([live])
    })

    it('accepts any iterable of names', async () => {
        const live = await cached()
        expect(await sweepOrphanImages(new Set([live]))).toBe(0)
    })

    it('removes everything when nothing is live', async () => {
        await cached()
        await cached()
        expect(await sweepOrphanImages([])).toBe(2)
        expect(await onDisk()).toEqual([])
    })

    it('reports zero when the directory does not exist', async () => {
        expect(await sweepOrphanImages([])).toBe(0)
    })
})
