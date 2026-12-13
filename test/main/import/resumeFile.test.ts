// Reading a picked resume to text for the journal import (sc-327): each format
// it takes, the tidying, and the errors the dialog shows.
import { open, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { ReadResumeFile } from '../../../src/main/import/resumeFile'
import { MAX_RESUME_BYTES, MAX_RESUME_CHARS } from '../../../src/shared/resumeImport'
import { setupTestDb, testDir } from '../helpers/db'

setupTestDb()

const PDF = fileURLToPath(new URL('../render/fixtures/three-pages.pdf', import.meta.url))

async function file(name: string, content: string | Uint8Array) {
    const target = path.join(testDir(), name)
    await writeFile(target, content)
    return target
}

/** The smallest .docx Word and mammoth read: one paragraph per line. */
function docx(lines: string[]) {
    const paragraphs = lines
        .map((t) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`)
        .join('')
    return zipSync({
        '[Content_Types].xml': strToU8(
            '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
                '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
                '<Default Extension="xml" ContentType="application/xml"/>' +
                '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
        ),
        '_rels/.rels': strToU8(
            '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
                '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
        ),
        'word/document.xml': strToU8(
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
                `<w:body>${paragraphs}</w:body></w:document>`,
        ),
    })
}

/** A one-page PDF that draws nothing, like a scan with no text layer. */
const EMPTY_PDF = [
    '%PDF-1.4',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >> endobj',
    'trailer << /Root 1 0 R >>',
    '%%EOF',
].join('\n')

describe('ReadResumeFile', () => {
    it('reads a PDF line by line', async () => {
        expect(await ReadResumeFile(PDF)).toEqual({
            fileName: 'three-pages.pdf',
            text: 'One\nTwo\nThree',
        })
    })

    it('reads a Word document', async () => {
        const target = await file('Resume.docx', docx(['Jane Doe', 'Engineer at Acme']))
        expect(await ReadResumeFile(target)).toEqual({
            fileName: 'Resume.docx',
            text: 'Jane Doe\n\nEngineer at Acme',
        })
    })

    it('reads markdown as written, front matter included', async () => {
        const target = await file('resume.md', '---\nname: Jane\n---\n\n## Experience\n')
        expect((await ReadResumeFile(target)).text).toBe('---\nname: Jane\n---\n\n## Experience')
    })

    it('tidies line endings, trailing spaces and blank runs', async () => {
        const target = await file('resume.txt', '  \r\nJane  \r\n\r\n\r\n\r\nDoe\t\n\n')
        expect((await ReadResumeFile(target)).text).toBe('Jane\n\nDoe')
    })

    it('takes an upper-case extension', async () => {
        const target = await file('RESUME.TXT', 'Jane')
        expect((await ReadResumeFile(target)).text).toBe('Jane')
    })
})

describe('what it refuses', () => {
    it.each(['resume.pages', 'resume.doc', 'resume'])('a %s file', async (name) => {
        const target = await file(name, 'Jane')
        await expect(ReadResumeFile(target)).rejects.toThrow(
            'Choose a .pdf, .docx, .txt or .md file.',
        )
    })

    it('a file over 10 MB', async () => {
        const target = await file('big.txt', '')
        const handle = await open(target, 'r+')
        await handle.truncate(MAX_RESUME_BYTES + 1)
        await handle.close()
        await expect(ReadResumeFile(target)).rejects.toThrow('The file is over 10 MB.')
    })

    it('an empty file', async () => {
        const target = await file('empty.md', ' \n\n ')
        await expect(ReadResumeFile(target)).rejects.toThrow('That file is empty.')
    })

    it('a PDF with no text', async () => {
        const target = await file('scan.pdf', EMPTY_PDF)
        await expect(ReadResumeFile(target)).rejects.toThrow('No text could be read from that PDF.')
    })

    it('a text longer than a resume', async () => {
        const target = await file('long.txt', 'x'.repeat(MAX_RESUME_CHARS + 1))
        await expect(ReadResumeFile(target)).rejects.toThrow(
            'That file is too long to be a resume (over 60,000 characters).',
        )
    })

    it.each([
        ['broken.pdf', "The file couldn't be read as a PDF."],
        ['broken.docx', "The file couldn't be read as a Word document."],
    ])('a %s that is not what it says', async (name, message) => {
        const target = await file(name, 'not really')
        await expect(ReadResumeFile(target)).rejects.toThrow(message)
    })
})
