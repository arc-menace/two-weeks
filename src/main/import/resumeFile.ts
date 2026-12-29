// A resume picked for the journal import (sc-327), read to plain text for the AI.
// Layout and styling are dropped: the model only needs the words, in reading order.
import { readFile, stat } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import { formatNumber, type MessageKey } from '../../i18n'
import { AppError } from '../handlers/shared'
import { readPdf } from '../../shared/openResume'
import { groupTextItemsIntoLines } from '../../shared/openResume/group-text-items-into-lines'
import {
    MAX_RESUME_BYTES,
    MAX_RESUME_CHARS,
    RESUME_IMPORT_EXTENSIONS,
    type ResumeFile,
} from '../../shared/resumeImport'

async function pdfText(bytes: Uint8Array) {
    // Loaded on first use: pdf.js is large and only this and the checks need it.
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
    const task = getDocument({ data: bytes, fontExtraProperties: true, verbosity: 0 })
    try {
        const { textItems } = await readPdf(await task.promise, [])
        return groupTextItemsIntoLines(textItems)
            .map((line) => line.map((item) => item.text.trim()).join(' '))
            .join('\n')
    } finally {
        void task.destroy()
    }
}

async function docxText(path: string) {
    const mammoth = await import('mammoth')
    return (await mammoth.extractRawText({ path })).value
}

async function textOf(path: string, extension: string) {
    if (extension === 'pdf') return pdfText(new Uint8Array(await readFile(path)))
    if (extension === 'docx') return docxText(path)
    return readFile(path, 'utf8')
}

/** Blank runs squeezed, so the model gets more resume per token. */
function tidy(text: string) {
    return text
        .replace(/\r\n?/g, '\n')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
}

const UNREADABLE: Record<string, MessageKey> = {
    pdf: 'errors.import.resumeFile.unreadablePdf',
    docx: 'errors.import.resumeFile.unreadableWord',
}

export async function ReadResumeFile(path: string): Promise<ResumeFile> {
    const extension = extname(path).slice(1).toLowerCase()
    if (!(RESUME_IMPORT_EXTENSIONS as readonly string[]).includes(extension)) {
        throw new AppError('errors.import.resumeFile.wrongExtension')
    }
    if ((await stat(path)).size > MAX_RESUME_BYTES)
        throw new AppError('errors.import.resumeFile.tooLarge')
    let text: string
    try {
        text = tidy(await textOf(path, extension))
    } catch (err) {
        console.error('[resume import] could not read a file:', err, path)
        throw new AppError(UNREADABLE[extension] ?? 'errors.import.resumeFile.unreadableText')
    }
    if (!text) {
        throw new AppError(
            extension === 'pdf'
                ? 'errors.import.resumeFile.noPdfText'
                : 'errors.import.resumeFile.empty',
        )
    }
    if (text.length > MAX_RESUME_CHARS) {
        throw new AppError('errors.import.resumeFile.tooLong', {
            max: formatNumber(MAX_RESUME_CHARS),
        })
    }
    return { fileName: basename(path), text }
}
