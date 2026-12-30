/**
 * Puts a cover letter's signature image in its folder (sc-792), where the render
 * reads it and copies of the letter take it along. The front matter key naming it
 * is the renderer's to write, so signing undoes like typing. Each is also kept in
 * the resume folder's `.signatures/`, to sign the next letter with.
 */
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { formatNumber } from '../../i18n'
import { SIGNATURES_FOLDER } from '../../shared/documents'
import { isSignatureFile, MAX_SIGNATURE_BYTES, type SavedSignature } from '../../shared/signature'
import { AppError } from '../handlers/shared'
import { sniffImageExtension } from '../images/imageStore'
import { isDocumentFolder } from './documentFolder'
import { fsError } from './documentErrors'
import { pathSegments, resolveInside } from './documentPaths'
import { GetResumeFolder, resolveRelative } from './documentRoots'
import { documentStore, own } from './documentStoreState'

function checkSize(size: number) {
    if (size > MAX_SIGNATURE_BYTES)
        throw new AppError('errors.documents.signature.tooLarge', {
            limit: formatNumber(MAX_SIGNATURE_BYTES / 1024 / 1024),
        })
}

/** Copies the picture at `file` (from the open dialog) into the letter's folder; returns its name there. */
export async function AddSignatureFile(relative: string, file: string) {
    checkSize((await stat(file)).size)
    return SaveSignature(relative, await readFile(file))
}

/** Writes a drawn, picked or saved signature into the letter's folder; returns its name there. */
export async function SaveSignature(relative: string, bytes: Uint8Array): Promise<string> {
    checkSize(bytes.byteLength)
    // By its bytes, since typst goes by the extension and a renamed file would fail the render.
    const ext = sniffImageExtension(bytes)
    if (ext !== 'png' && ext !== 'jpg' && ext !== 'webp')
        throw new AppError('errors.documents.signature.notImage')
    const { folder, segments, absolute, label } = await resolveRelative(relative)
    if (!(await isDocumentFolder(absolute)))
        throw new AppError('errors.documents.documentStore.notDocument', { path: label })
    try {
        const name = await own(folder, [segments], () => place(absolute, ext, bytes))
        // The letter is signed either way.
        await keep(ext, bytes).catch((err: unknown) =>
            console.warn('[signature] not kept for other letters:', err),
        )
        return name
    } catch (err) {
        throw fsError(err, 'save', label)
    }
}

const signaturesFolder = async () => path.join(await GetResumeFolder(), SIGNATURES_FOLDER)

/** Keeps the signature for other letters, unless it is kept already. */
async function keep(ext: string, bytes: Uint8Array) {
    if ((await keptSignatures()).some((s) => Buffer.from(s.bytes).equals(bytes))) return
    const folder = await signaturesFolder()
    await mkdir(folder, { recursive: true })
    await place(folder, ext, bytes)
}

/** The kept signatures, newest first, marking the one the letter's `image` is a copy of. */
export async function SavedSignatures(relative: string, image: string): Promise<SavedSignature[]> {
    const [kept, signed] = await Promise.all([keptSignatures(), letterImage(relative, image)])
    // By bytes, since the letter's copy is numbered on its own.
    return kept.map((s) => ({ ...s, used: !!signed?.equals(s.bytes) }))
}

/** The image a letter is signed with, or null with none the app could have kept. */
async function letterImage(relative: string, image: string) {
    if (!image) return null
    try {
        const { absolute } = await resolveRelative(relative)
        const file = await resolveInside(absolute, pathSegments(image))
        return (await stat(file)).size > MAX_SIGNATURE_BYTES ? null : await readFile(file)
    } catch {
        // Mistyped or gone, which the render reports.
        return null
    }
}

/** Newest first. One the app couldn't sign with is left out. */
async function keptSignatures() {
    const folder = await signaturesFolder()
    const entries = await readdir(folder, { withFileTypes: true }).catch((err: unknown) => {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') return []
        throw fsError(err, 'openFolder', folder)
    })
    const found: { name: string; bytes: Buffer; modified: number }[] = []
    for (const { name } of entries.filter((e) => e.isFile() && isSignatureFile(e.name))) {
        try {
            const { size, mtimeMs } = await stat(path.join(folder, name))
            if (size > MAX_SIGNATURE_BYTES) continue
            const bytes = await readFile(path.join(folder, name))
            if (sniffImageExtension(bytes)) found.push({ name, bytes, modified: mtimeMs })
        } catch (err) {
            // Gone, or held by a sync client: the others still work.
            console.warn('[signature] left out a saved signature:', err)
        }
    }
    return found
        .sort((a, b) => b.modified - a.modified || a.name.localeCompare(b.name))
        .map(({ name, bytes }) => ({ name, bytes }))
}

/** Moves a kept signature to the trash. Letters signed with it have their own copy. */
export async function RemoveSavedSignature(name: string) {
    if (!isSignatureFile(name)) throw new AppError('errors.documents.signature.notSaved')
    const file = path.join(await signaturesFolder(), name)
    try {
        await stat(file)
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') return
        throw err
    }
    await documentStore().options.trash(file)
}

/** Never over another file, so undo finds the last signature and a picture of the user's own stays. */
async function place(folder: string, ext: string, bytes: Uint8Array) {
    for (let n = 1; ; n++) {
        const name = n === 1 ? `signature.${ext}` : `signature-${n}.${ext}`
        const file = path.join(folder, name)
        try {
            await writeFile(file, bytes, { flag: 'wx' })
            return name
        } catch (err) {
            if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err
        }
        const there = await readFile(file).catch(() => null)
        if (there?.equals(bytes)) return name
    }
}
