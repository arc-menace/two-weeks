// An open linked-PDF tab's watch on its attached copy (sc-323): a change, a swap or a
// delete is one debounced notice, a touch that changes nothing is quiet, and a released
// watch says nothing more.
import { writeFileSync } from 'node:fs'
import { mkdir, rename, rm, utimes, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    LINKED_PDF_DEBOUNCE_MS,
    onLinkedPdfChange,
    releaseLinkedPdf,
    watchedLinkedPdfs,
    watchLinkedPdf,
} from '../../../src/main/documents/linkedPdfWatcher'
import { setupTestDb, testDir } from '../helpers/db'

setupTestDb()

const LINK = '11111111-1111-4111-8111-111111111111'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** Long enough for fs events to land and the debounce to run out. */
const settle = () => sleep(LINKED_PDF_DEBOUNCE_MS + 600)

let folder: string
let file: string
let heard: string[]

beforeEach(async () => {
    folder = path.join(testDir(), 'attachments', LINK)
    file = path.join(folder, 'Resume.pdf')
    await rm(path.dirname(folder), { recursive: true, force: true })
    await mkdir(folder, { recursive: true })
    await writeFile(file, '%PDF-1 first')
    heard = []
    onLinkedPdfChange((id) => heard.push(id))
})

afterEach(() => {
    for (const linkId of watchedLinkedPdfs()) releaseLinkedPdf(linkId)
    onLinkedPdfChange(() => {})
})

describe('watching a linked PDF', () => {
    it('says once when the file is written over', async () => {
        await watchLinkedPdf(LINK, file)
        // Sync, so a slow machine can't fit the debounce between the two writes.
        writeFileSync(file, '%PDF-1 second, longer')
        writeFileSync(file, '%PDF-1 third, longer still')

        await vi.waitFor(() => expect(heard).toEqual([LINK]), { timeout: 3000 })
        await settle()
        expect(heard).toEqual([LINK])
    })

    it('hears an app that saves by swapping in a new file', async () => {
        await watchLinkedPdf(LINK, file)
        await writeFile(path.join(folder, 'Resume.tmp'), '%PDF-1 swapped in')
        await rename(path.join(folder, 'Resume.tmp'), file)

        await vi.waitFor(() => expect(heard).toEqual([LINK]), { timeout: 3000 })
    })

    it('says so when the file is deleted', async () => {
        await watchLinkedPdf(LINK, file)
        await rm(file)

        await vi.waitFor(() => expect(heard).toEqual([LINK]), { timeout: 3000 })
    })

    it('stays quiet for another file in the folder', async () => {
        await watchLinkedPdf(LINK, file)
        await writeFile(path.join(folder, 'notes.txt'), 'hello')

        await settle()
        expect(heard).toEqual([])
    })

    it('says nothing after the tab let go', async () => {
        await watchLinkedPdf(LINK, file)
        releaseLinkedPdf(LINK)
        await writeFile(file, '%PDF-1 after the close')

        await settle()
        expect(heard).toEqual([])
        expect(watchedLinkedPdfs()).toEqual([])
    })

    it('keeps one watch per link however often it is asked', async () => {
        await Promise.all([watchLinkedPdf(LINK, file), watchLinkedPdf(LINK, file)])
        await watchLinkedPdf(LINK, file)
        expect(watchedLinkedPdfs()).toEqual([LINK])

        const later = new Date(Date.now() + 60_000)
        await utimes(file, later, later)
        await vi.waitFor(() => expect(heard).toEqual([LINK]), { timeout: 3000 })
    })

    it('does nothing for a copy whose folder is gone', async () => {
        await rm(folder, { recursive: true })
        await watchLinkedPdf(LINK, file)
        expect(watchedLinkedPdfs()).toEqual([])
    })
})
