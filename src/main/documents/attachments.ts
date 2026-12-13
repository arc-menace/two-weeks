// Copies of files attached to applications (sc-335), one folder per link, so a link names no path
// on one machine. Takes its folder from main.ts, like the image store, so it stays free of electron.
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { MAX_PDF_BYTES } from '../../shared/documents'
import { AppError } from '../handlers/shared'
import { formatNumber } from '../../i18n'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

let folder: string | null = null

export function initAttachments(dir: string) {
    folder = dir
}

function dir() {
    if (!folder) throw new Error('initAttachments() has not been called')
    return folder
}

const megabytes = (bytes: number) =>
    formatNumber(bytes / 1024 / 1024, { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** The source's bytes and sha256, refusing a missing or oversized file before reading it whole. */
export async function readAttachmentSource(sourcePath: string) {
    const info = await stat(sourcePath).catch(() => null)
    if (!info?.isFile()) throw new AppError('errors.documents.attachments.notFound')
    if (info.size > MAX_PDF_BYTES)
        throw new AppError('errors.documents.attachments.tooLarge', {
            size: megabytes(info.size),
            limit: megabytes(MAX_PDF_BYTES),
        })
    const bytes = await readFile(sourcePath)
    return { bytes, hash: createHash('sha256').update(bytes).digest('hex') }
}

/** Null for a name a row edited outside the app could use to reach another folder. */
export function attachmentPath(linkId: string, fileName: string) {
    if (!UUID.test(linkId)) return null
    if (!fileName || path.basename(fileName) !== fileName || fileName === '..') return null
    return path.join(dir(), linkId, fileName)
}

export async function writeAttachment(linkId: string, fileName: string, bytes: Uint8Array) {
    const target = attachmentPath(linkId, fileName)
    if (!target) throw new AppError('errors.documents.attachments.badName')
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, bytes)
    return target
}

export async function deleteAttachment(linkId: string) {
    if (!UUID.test(linkId)) return
    await rm(path.join(dir(), linkId), { recursive: true, force: true })
}

/** A copy is written before its row, so an attach racing the sweep must not lose its folder. */
const FRESH_MS = 60_000

/** Removes each link folder no row has; the caller counts deleted rows as live, for a restore. */
export async function sweepOrphanAttachments(liveLinkIds: Iterable<string>) {
    const live = new Set(liveLinkIds)
    let names: string[]
    try {
        names = await readdir(dir())
    } catch {
        return 0 // nothing attached yet
    }
    const cutoff = Date.now() - FRESH_MS
    let removed = 0
    for (const name of names) {
        if (live.has(name)) continue
        const info = await stat(path.join(dir(), name)).catch(() => null)
        if (info && info.mtimeMs > cutoff) continue
        await rm(path.join(dir(), name), { recursive: true, force: true }).catch(() => {})
        removed++
    }
    return removed
}
