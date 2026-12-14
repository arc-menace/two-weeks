/**
 * Old versions of documents, from the folder's history (sc-156): a document's
 * timeline, reading and rendering a version, restoring one, and bringing back a
 * deleted document. Restores are plain writes between two commits, so the
 * version being replaced stays in the history too.
 *
 * Versions are read only through here (sc-409): it looks up the folder, commits
 * before reading and keeps one failure rule, in docs/documents.md.
 */
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
    DOCUMENT_FILE,
    DOCUMENT_FILES,
    parseFrontMatter,
    withDocumentId,
    withFrontMatterKey,
    type DeletedDocument,
    type DocumentVersion,
} from '../../shared/documents'
import type { RenderResult } from '../../shared/render'
import { DOCUMENT_LOCALE } from '../../i18n'
import { AppError } from '../handlers/shared'
import { track } from '../telemetry/telemetry'
import { RenderFolder } from '../render/renderDocument'
import { isDocumentFolder } from './documentFolder'
import { pathSegments, toRelative } from './documentPaths'
import { ReadDocument, writeDocumentFiles } from './documentFiles'
import { mountedPath } from './documentPaths'
import { DocumentRoot, ResumeRoots } from './documentRoots'
import {
    commitHistorySoon,
    DeletedDocuments,
    DocumentWalk,
    HistoryCommitDate,
    HistoryHead,
    noteHistory,
    ReadHistoryFile,
    ReadHistoryFolder,
    TrySnapshot,
} from './history'

function checkOid(oid: unknown): asserts oid is string {
    if (typeof oid !== 'string' || !/^[0-9a-f]{40}$/.test(oid))
        throw new AppError('errors.documents.documentVersions.unknownVersion')
}

/** Commits `folder` for a caller that needs the commit id; refuses rather than go on with nothing behind it. */
async function snapshot(folder: string) {
    const oid = await TrySnapshot(folder)
    if (!oid) throw new AppError('errors.documents.documentVersions.historySaveFailed')
    return oid
}

/** Commits the folder holding `relative` now and returns the commit, for marking sent or up to date. */
export async function SnapshotVersion(relative: string) {
    return snapshot((await DocumentRoot(relative)).folder)
}

/** "Nov 1, 2026, 3:04 PM" for a commit message: written once into the folder's history, so it follows the documents, not the UI. */
export function versionTime(date: Date) {
    return date.toLocaleString(DOCUMENT_LOCALE, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    })
}

/** The document's versions, newest first, through renames. Each version's path is as the renderer names it. */
export async function DocumentVersions(relative: string): Promise<DocumentVersion[]> {
    const { folder, mount, inside } = await DocumentRoot(relative)
    await commitHistorySoon(folder)
    const walk = await DocumentWalk(folder, inside)
    return (walk?.versions ?? []).map((v) => ({ ...v, path: mountedPath(mount, v.path) }))
}

/** The versions after `oid` and the path at `oid`, null when `oid` isn't there; commits nothing, so opening a copy leaves history alone (sc-157). */
export async function VersionsSince(relative: string, oid: string) {
    const { folder, mount, inside } = await DocumentRoot(relative)
    const walk = await DocumentWalk(folder, inside, oid)
    if (!walk) return null
    return {
        versions: walk.versions.map((v) => ({ ...v, path: mountedPath(mount, v.path) })),
        path: mountedPath(mount, walk.path),
    }
}

/** A version's files in `folder`: everything in the document's folder as of `oid`. */
async function filesAt(folder: string, oid: string, versionPath: string) {
    checkOid(oid)
    const document = toRelative(pathSegments(versionPath))
    const files = await ReadHistoryFolder(folder, oid, document).catch(() => null)
    if (!files?.has(DOCUMENT_FILE))
        throw new AppError('errors.documents.documentVersions.versionNotFound')
    return files
}

/** A version's files, by path inside the document. `versionPath` is the folder it had then. */
export async function VersionFiles(oid: string, versionPath: string) {
    const { folder, inside } = await DocumentRoot(versionPath)
    return filesAt(folder, oid, inside)
}

const text = (bytes: Uint8Array) => Buffer.from(bytes).toString('utf8')

/** A version's `document.md`. `versionPath` is the folder it had then. */
export async function ReadDocumentVersion(oid: string, versionPath: string) {
    return text((await VersionFiles(oid, versionPath)).get(DOCUMENT_FILE)!)
}

/** The document's `document.md` as of its folder's head commit, without committing; null when it isn't there. */
export async function HeadText(relative: string) {
    const { folder, inside } = await DocumentRoot(relative)
    const head = await HistoryHead(folder).catch(() => null)
    if (!head) return null
    return ReadHistoryFile(folder, head, `${inside}/${DOCUMENT_FILE}`)
        .then(text)
        .catch(() => null)
}

/**
 * Writes a version's app files over the document's, removing the ones it
 * didn't have, then commits "Restored <document> to <time>". Other files in its folder stay as they are.
 */
export async function RestoreDocumentVersion(relative: string, oid: string, versionPath: string) {
    const { folder } = await DocumentRoot(relative)
    const version = await DocumentRoot(versionPath)
    if (version.folder !== folder)
        throw new AppError('errors.documents.documentVersions.versionNotFound')
    const files = await filesAt(folder, oid, version.inside)
    const current = await ReadDocument(relative)
    const restored = new Map<string, Uint8Array>()
    // A file today's look has but the version's didn't (a later template-settings.json, sc-655) would render it with settings it never declared.
    const removed: string[] = []
    for (const name of DOCUMENT_FILES) {
        const bytes = files.get(name)
        if (bytes) restored.set(name, bytes)
        else removed.push(name)
    }
    // Links follow the id, so a version from before it had one, or from before a repair gave a copy its own (sc-521), gets today's.
    const old = text(restored.get(DOCUMENT_FILE)!)
    const versionId = parseFrontMatter(old).id
    const markdown =
        current.id && versionId && versionId !== current.id
            ? (withFrontMatterKey(old, 'id', current.id) ?? old)
            : withDocumentId(old, current.id ?? randomUUID())
    restored.set(DOCUMENT_FILE, Buffer.from(markdown, 'utf8'))
    const when = versionTime(await HistoryCommitDate(folder, oid))
    // Keeping the text it replaces is the point of a restore, so no commit means no restore.
    await snapshot(folder)
    const doc = await writeDocumentFiles(current.path, restored, false, removed)
    const { inside } = await DocumentRoot(doc.path)
    noteHistory(folder, [inside], { text: `Restored ${inside} to ${when}` })
    track('document restored', { from: 'version' })
    // The write happened; a failed commit keeps the note for the next try.
    await commitHistorySoon(folder)
    return doc
}

/** Documents deleted in recent history that nothing has taken the place of, from every resume folder, newest first. */
export async function ListDeletedDocuments(): Promise<DeletedDocument[]> {
    const gone: DeletedDocument[] = []
    for (const { folder, mount } of await ResumeRoots()) {
        await commitHistorySoon(folder)
        for (const doc of await DeletedDocuments(folder))
            if (!(await isDocumentFolder(path.join(folder, ...doc.path.split('/')))))
                gone.push({ ...doc, path: mountedPath(mount, doc.path) })
    }
    // Git dates are whole seconds; the sort is stable, so a tie keeps its folder's log order, newest first.
    return gone.sort((a, b) => b.deleted.getTime() - a.deleted.getTime())
}

/** Recreates a deleted document's whole folder at its old path, as of `oid`. */
export async function RestoreDeletedDocument(relative: string, oid: string) {
    const { folder, inside } = await DocumentRoot(relative)
    const files = await filesAt(folder, oid, inside)
    const doc = await writeDocumentFiles(relative, files, true)
    noteHistory(folder, [inside], { text: `Restored ${inside}` })
    track('document restored', { from: 'deleted' })
    await commitHistorySoon(folder)
    return doc
}

/** Renders a version with its own template, from a scratch copy of its folder. */
export async function RenderDocumentVersion(oid: string, versionPath: string) {
    const { folder, inside } = await DocumentRoot(versionPath)
    return RenderHistoryVersion(folder, oid, inside)
}

/**
 * Renders the version of the document at `inside` in `folder`'s history. By
 * folder rather than a renderer path, so a sent version stays readable after
 * its folder leaves the list (sc-372).
 */
export async function RenderHistoryVersion(
    folder: string,
    oid: string,
    inside: string,
): Promise<RenderResult> {
    const files = await filesAt(folder, oid, inside)
    const scratch = await mkdtemp(path.join(tmpdir(), 'two-weeks-version-'))
    try {
        for (const [inside, bytes] of files) {
            const target = path.join(scratch, ...inside.split('/'))
            await mkdir(path.dirname(target), { recursive: true })
            await writeFile(target, bytes)
        }
        const key = `version-${createHash('sha256').update(`${folder}\0${inside}@${oid}`).digest('hex').slice(0, 32)}`
        return await RenderFolder(text(files.get(DOCUMENT_FILE)!), scratch, key)
    } finally {
        await rm(scratch, { recursive: true, force: true })
    }
}
