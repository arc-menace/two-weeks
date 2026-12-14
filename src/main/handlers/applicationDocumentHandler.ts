import { randomUUID } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { and, eq, isNotNull, isNull } from 'drizzle-orm'
import { getDb, writeTransaction, type Tx } from '../../db'
import * as schema from '../../db/schema'
import { mapApplicationDocument } from '../../db/mappers'
import type {
    ApplicationDocumentTarget,
    NewApplicationDocument,
    NewApplicationDocumentLink,
} from '../../models'
import {
    DEFAULT_COPY_FOLDER,
    applicationFolder,
    coverLetterDetails,
} from '../../shared/documentStarters'
import {
    DOCUMENT_KINDS,
    isPdfName,
    MAX_PDF_BYTES,
    withFrontMatterEntries,
    type DocumentKind,
} from '../../shared/documents'
import {
    DeleteDocument,
    EnsureDocumentId,
    ReadDocument,
    TrashFolderIfEmpty,
} from '../documents/documentFiles'
import { FindDocumentPaths } from '../documents/documentListing'
import { DocumentRoot } from '../documents/documentRoots'
import { CopyDocumentInto, DefaultTemplatePath } from '../documents/documentTemplates'
import {
    attachmentPath,
    deleteAttachment,
    readAttachmentSource,
    sweepOrphanAttachments,
    writeAttachment,
} from '../documents/attachments'
import { RenderHistoryVersion, SnapshotVersion } from '../documents/documentVersions'
import { track } from '../telemetry/telemetry'
import { GetApplicationTracker } from './applicationTrackerHandler'
import {
    AppError,
    assertLive,
    deleteOwned,
    restoreDeleted,
    notFound,
    updateNotDeletedOrThrow,
} from './shared'

import { nowDate, nowIso } from '../../db/clock'

const table = schema.applicationDocumentTable

function checkKind(kind: unknown): DocumentKind {
    const found = DOCUMENT_KINDS.find((k) => k === kind)
    if (!found)
        throw new AppError('errors.data.applicationDocumentHandler.unknownKind', {
            kind: String(kind),
        })
    return found
}

function checkFilePath(filePath: unknown) {
    if (typeof filePath !== 'string' || !path.isAbsolute(filePath))
        throw new AppError('errors.data.applicationDocumentHandler.pathNotAbsolute')
    return filePath
}

type Target = { fileName: string; fileHash: string } | { documentId: string }

async function assertNotLinked(tx: Tx, trackerId: string, target: Target) {
    const rows = await tx
        .select({ id: table.id })
        .from(table)
        .where(
            and(
                eq(table.applicationTrackerId, trackerId),
                'fileHash' in target
                    ? eq(table.fileHash, target.fileHash)
                    : eq(table.documentId, target.documentId),
                isNull(table.objectDeleted),
            ),
        )
    if (rows.length > 0)
        throw new AppError(
            'fileHash' in target
                ? 'errors.data.applicationDocumentHandler.fileAlreadyAttached'
                : 'errors.data.applicationDocumentHandler.fileAlreadyLinked',
        )
}

async function insert(trackerId: string, kind: DocumentKind, target: Target, id?: string) {
    return writeTransaction(async (tx) => {
        await assertLive(tx, schema.applicationTrackerTable, trackerId, 'applicationTracker')
        await assertNotLinked(tx, trackerId, target)
        const [row] = await tx
            .insert(table)
            .values({ id, applicationTrackerId: trackerId, kind, ...target })
            .returning()
        if (!row) throw new Error('applicationDocument insert returned no row')
        return row.id
    })
}

/** Links a document in the resume folder, giving it an id first if it has none. */
export async function LinkApplicationDocument(input: NewApplicationDocumentLink) {
    const kind = checkKind(input.kind)
    const doc = await EnsureDocumentId(input.path)
    const id = await insert(input.applicationTrackerId, kind, { documentId: doc.id! })
    track('document linked', { kind, how: 'pick' })
    return id
}

/**
 * Copies the default template of `kind`, or `sourcePath`, into the application's folder
 * under `jobs/` and links it. A cover letter takes the company, job title and
 * today's date into its front matter.
 */
export async function CreateApplicationDocument(input: NewApplicationDocument) {
    const file = await copyIntoApplication(input)
    track('document created', { kind: file.kind, source: 'application' })
    track('document linked', { kind: file.kind, how: input.via === 'tailor' ? 'tailor_ai' : 'new' })
    return file
}

/**
 * CreateApplicationDocument without its usage events, for a feature that sends its own.
 * `edit` changes the copy's text after the prefill, as `CopyDocumentInto`'s does.
 */
export async function copyIntoApplication(
    input: NewApplicationDocument,
    edit?: (content: string) => string | null,
) {
    const kind = checkKind(input.kind)
    const tracker = await GetApplicationTracker(input.applicationTrackerId)
    if (!tracker) throw notFound('applicationTracker', input.applicationTrackerId)
    const { jobTitle, company } = tracker.jobListing
    const source = input.sourcePath ?? (await DefaultTemplatePath(kind))
    const prefill = (content: string) => {
        const filled =
            kind === 'cover-letter'
                ? (withFrontMatterEntries(
                      content,
                      coverLetterDetails(company?.name, jobTitle, nowDate()),
                  ) ?? content)
                : content
        return edit?.(filled) ?? filled
    }
    const file = await CopyDocumentInto(
        source,
        kind,
        applicationFolder(company?.name, jobTitle),
        input.name,
        prefill,
    )
    await insert(tracker.id, kind, { documentId: file.id! })
    return file
}

/**
 * Attaches a copy of `filePath` (sc-335); the row keeps its name and hash, never the path,
 * so the user can move or delete the original. `filePath` comes from main's open dialog.
 */
export async function LinkApplicationFile(trackerId: string, kind: DocumentKind, filePath: string) {
    const checked = checkKind(kind)
    const source = checkFilePath(filePath)
    const { bytes, hash } = await readAttachmentSource(source)
    const fileName = path.basename(source)
    // The copy goes first so a row never points at nothing; a failed insert takes it back.
    const id = randomUUID()
    await writeAttachment(id, fileName, bytes)
    try {
        await insert(trackerId, checked, { fileName, fileHash: hash }, id)
    } catch (err) {
        await deleteAttachment(id).catch(() => {})
        throw err
    }
    track('document created', { kind: checked, source: 'attached' })
    track('document linked', { kind: checked, how: 'attach' })
    return id
}

/** Unlinks; the user's file stays where it is, and an attached copy stays for a restore. */
export async function DeleteApplicationDocument(id: string) {
    return deleteOwned(table, id)
}

/**
 * Sends a resume folder document (or a loose markdown file, which nothing can
 * link) to the OS trash and drops every link to it. A copy sharing its id isn't
 * what the links point at, so deleting it keeps them (sc-406). An application's
 * folder under `jobs/` left empty goes too.
 */
export async function DeleteLinkedDocument(relative: string) {
    const document = await ReadDocument(relative).catch(() => null)
    const { id, path: docPath } = document ?? { id: null, path: relative }
    // Checked before the delete: after it, the id would resolve to the copy that's left.
    const linked = !!id && (await FindDocumentPaths([id])).get(id) === docPath
    await DeleteDocument(docPath)
    const folder = docPath.split('/').slice(0, -1)
    if (folder.length === 2 && folder[0] === DEFAULT_COPY_FOLDER)
        await TrashFolderIfEmpty(folder.join('/'))
    if (!id || !linked) return
    await writeTransaction((tx) =>
        tx
            .update(table)
            .set({ objectDeleted: nowIso() })
            .where(and(eq(table.documentId, id), isNull(table.objectDeleted))),
    )
}

export async function RestoreApplicationDocument(id: string) {
    return writeTransaction(async (tx) => {
        const [row] = await tx.select().from(table).where(eq(table.id, id))
        if (row?.objectDeleted) {
            await assertNotLinked(
                tx,
                row.applicationTrackerId,
                row.fileName && row.fileHash
                    ? { fileName: row.fileName, fileHash: row.fileHash }
                    : { documentId: row.documentId! },
            )
        }
        return (await restoreDeleted(tx, table, id, 'applicationDocument')) !== false
    })
}

async function isFile(filePath: string) {
    try {
        return (await stat(filePath)).isFile()
    } catch {
        return false
    }
}

/** An attached file's copy on disk, or null when it is gone or the row names no copy. */
async function attachedCopy(row: { id: string; fileName: string | null }) {
    const copy = row.fileName ? attachmentPath(row.id, row.fileName) : null
    return copy && (await isFile(copy)) ? copy : null
}

/** Where each of the tracker's links points now; a missing target has a null name. */
export async function ResolveApplicationDocuments(
    trackerId: string,
): Promise<ApplicationDocumentTarget[]> {
    const rows = await getDb()
        .select()
        .from(table)
        .where(and(eq(table.applicationTrackerId, trackerId), isNull(table.objectDeleted)))
    const ids = rows.flatMap((r) => (r.documentId ? [r.documentId] : []))
    const paths = await FindDocumentPaths(ids)
    return Promise.all(
        rows.map(async (row) => {
            const found = row.fileName
                ? await attachedCopy(row)
                : (paths.get(row.documentId!) ?? null)
            return {
                id: row.id,
                name: found ? path.basename(found) : null,
                path: found,
            }
        }),
    )
}

/** An attached file's copy, for opening it; errors when it is gone. */
export async function ApplicationFilePath(id: string) {
    const [row] = await getDb()
        .select()
        .from(table)
        .where(and(eq(table.id, id), isNull(table.objectDeleted)))
    if (!row?.fileName) throw new AppError('errors.data.applicationDocumentHandler.notALinkedFile')
    const copy = await attachedCopy(row)
    if (!copy) throw new AppError('errors.data.applicationDocumentHandler.fileNotFound')
    return copy
}

/** A linked PDF's bytes, for a read-only tab (sc-300). The path is the link's, never the renderer's. */
export async function ReadApplicationPdf(id: string): Promise<Uint8Array> {
    const filePath = await ApplicationFilePath(id)
    if (!isPdfName(path.basename(filePath)))
        throw new AppError('errors.data.applicationDocumentHandler.onlyPdfPreview')
    const info = await stat(filePath)
    if (info.size > MAX_PDF_BYTES)
        throw new AppError('errors.data.applicationDocumentHandler.pdfTooLarge')
    return readFile(filePath)
}

async function liveRow(id: string) {
    const [row] = await getDb()
        .select()
        .from(table)
        .where(and(eq(table.id, id), isNull(table.objectDeleted)))
    if (!row) throw new AppError('errors.data.applicationDocumentHandler.notFound')
    return row
}

/**
 * Marks a link sent now (sc-259), or clears it. A document link also commits
 * the folder's history and keeps that commit, so what was sent can be opened
 * after later edits. A file link only gets the date.
 */
export async function SetApplicationDocumentSent(id: string, sent: boolean, from?: 'applied_step') {
    if (typeof sent !== 'boolean')
        throw new AppError('errors.data.applicationDocumentHandler.sentNotBoolean')
    const row = await liveRow(id)
    let version = {
        sentCommit: null as string | null,
        sentPath: null as string | null,
        sentFolder: null as string | null,
    }
    if (sent && row.documentId) {
        const found = (await FindDocumentPaths([row.documentId])).get(row.documentId)
        if (!found) throw new AppError('errors.data.applicationDocumentHandler.notInResumeFolders')
        const { folder, inside } = await DocumentRoot(found)
        const oid = await SnapshotVersion(found)
        version = { sentCommit: oid, sentPath: inside, sentFolder: folder }
    }
    const now = nowIso()
    const updated = await writeTransaction((tx) =>
        updateNotDeletedOrThrow(
            tx,
            table,
            id,
            { sentAt: sent ? now : null, ...version, objectUpdated: now },
            'applicationDocument',
            mapApplicationDocument,
        ),
    )
    if (sent) track('document marked sent', { kind: updated.kind, source: from ?? 'link' })
    return updated
}

/** Renders the version a document link was sent as, read from the history. */
export async function RenderSentDocument(id: string) {
    const row = await liveRow(id)
    if (!row.sentCommit || !row.sentPath || !row.sentFolder)
        throw new AppError('errors.data.applicationDocumentHandler.noSentVersion')
    return RenderHistoryVersion(row.sentFolder, row.sentCommit, row.sentPath)
}

/** Runs after the startup purge, so a deleted link's copy lasts until its row is purged. */
export async function SweepAttachments() {
    const rows = await getDb().select({ id: table.id }).from(table).where(isNotNull(table.fileName))
    return sweepOrphanAttachments(rows.map((row) => row.id))
}
