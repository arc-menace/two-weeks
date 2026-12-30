// A cover letter's signature image going into its folder (sc-792): named by the app, never
// over another file, and only a picture a render can read.
import { mkdir, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { initDocumentStore } from '../../../src/main/documents/documentStoreState'
import {
    AddSignatureFile,
    RemoveSavedSignature,
    SavedSignatures,
    SaveSignature,
} from '../../../src/main/documents/signature'
import { MAX_SIGNATURE_BYTES } from '../../../src/shared/signature'
import { setupTestDb, testDir } from '../helpers/db'
import { makeUser, PNG_BYTES } from '../helpers/factories'

setupTestDb()

const LETTER = 'jobs/Acme/Cover Letter'
let letter: string
let kept: string

beforeEach(async () => {
    const folder = path.join(testDir(), 'signature-resumes')
    letter = path.join(folder, LETTER)
    kept = path.join(folder, '.signatures')
    await rm(folder, { recursive: true, force: true })
    await mkdir(letter, { recursive: true })
    await writeFile(path.join(letter, 'document.md'), '---\nkind: cover-letter\n---\n')
    initDocumentStore({
        defaultFolder: folder,
        startersFolder: path.resolve('typst-templates/starters'),
        trash: (file) => rm(file),
    })
    await makeUser()
})

const other = () => new Uint8Array([...PNG_BYTES, 1])

describe('saving a signature', () => {
    it('numbers a new image rather than write over one, and reuses the same bytes', async () => {
        const first = await SaveSignature(LETTER, PNG_BYTES)
        const second = await SaveSignature(LETTER, other())

        expect([first, second]).toEqual(['signature.png', 'signature-2.png'])
        expect(await SaveSignature(LETTER, PNG_BYTES)).toBe(first)
        expect(new Uint8Array(await readFile(path.join(letter, first)))).toEqual(PNG_BYTES)
        expect(new Uint8Array(await readFile(path.join(letter, second)))).toEqual(other())
    })

    it("names a picked file by what it is, not by the pick's own name", async () => {
        const picked = path.join(testDir(), 'My Signature.JPEG')
        await writeFile(picked, PNG_BYTES)

        expect(await AddSignatureFile(LETTER, picked)).toBe('signature.png')
    })

    it.each([
        ['text', new TextEncoder().encode('hello'), 'Pick a PNG, JPEG or WebP image'],
        [
            'an SVG, which could name fonts a render lacks',
            new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'),
            'Pick a PNG, JPEG or WebP image',
        ],
        [
            'a huge file',
            new Uint8Array(MAX_SIGNATURE_BYTES + 1),
            'The signature image is over 5 MB',
        ],
    ])('refuses %s', async (_, bytes, message) => {
        await expect(SaveSignature(LETTER, bytes)).rejects.toThrow(message)
    })

    it("refuses a folder that isn't a document, or is outside the resume folder", async () => {
        await expect(SaveSignature('jobs/Acme', PNG_BYTES)).rejects.toThrow()
        await expect(SaveSignature('../elsewhere', PNG_BYTES)).rejects.toThrow()
    })
})

describe('saved signatures', () => {
    const names = async () => (await SavedSignatures(LETTER, '')).map((s) => s.name)

    it('keeps each new signature once, newest first', async () => {
        expect(await names()).toEqual([])
        await SaveSignature(LETTER, PNG_BYTES)
        await SaveSignature(LETTER, other())
        await utimes(path.join(kept, 'signature.png'), 1, 1)
        await SaveSignature(LETTER, PNG_BYTES)

        const saved = await SavedSignatures(LETTER, '')
        expect(saved.map((s) => s.name)).toEqual(['signature-2.png', 'signature.png'])
        expect(new Uint8Array(saved[1]!.bytes)).toEqual(PNG_BYTES)
    })

    it('marks the one the letter is signed with, whatever its copy is called', async () => {
        const used = async (image: string) =>
            (await SavedSignatures(LETTER, image)).filter((s) => s.used).map((s) => s.name)
        await SaveSignature(LETTER, PNG_BYTES)
        await SaveSignature(LETTER, other())
        await writeFile(path.join(letter, 'mine.png'), PNG_BYTES)

        expect(await used('signature-2.png')).toEqual(['signature-2.png'])
        expect(await used('mine.png')).toEqual(['signature.png'])
        for (const none of ['', 'gone.png', '../../../.signatures/signature.png'])
            expect(await used(none)).toEqual([])
    })

    it('removes one without touching the letters signed with it', async () => {
        const name = await SaveSignature(LETTER, PNG_BYTES)
        await SaveSignature(LETTER, other())
        await RemoveSavedSignature('signature.png')

        expect(await names()).toEqual(['signature-2.png'])
        expect(await readdir(letter)).toContain(name)
        // Again, as from a second panel that still lists it
        await RemoveSavedSignature('signature.png')
        // Its number is free now, but the other is still kept only once.
        await SaveSignature(LETTER, other())
        expect(await names()).toEqual(['signature-2.png'])
    })

    it('removes nothing outside its folder', async () => {
        await expect(RemoveSavedSignature('../jobs/Acme/Cover Letter/document.md')).rejects.toThrow(
            "That isn't a saved signature",
        )
        expect(await readdir(letter)).toContain('document.md')
    })

    it('signs the letter even when the signature cannot be kept', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        await writeFile(kept, 'a file where the folder goes')
        expect(await SaveSignature(LETTER, PNG_BYTES)).toBe('signature.png')
        expect(warn).toHaveBeenCalledOnce()
        warn.mockRestore()
    })

    it("leaves out files that aren't signatures", async () => {
        await mkdir(kept)
        await writeFile(path.join(kept, 'signature.png'), 'not a picture')
        await writeFile(path.join(kept, 'notes.txt'), 'hi')
        expect(await names()).toEqual([])
    })
})
