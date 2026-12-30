/**
 * The file operations on one document or file in a resume folder: read, save,
 * create, rename, move, delete, and its style. Each document is a folder
 * (sc-316, documentFolder.ts) and every path here names that folder.
 */
import { randomUUID } from 'node:crypto'
import { lstat, mkdir, readdir, readFile, rename, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import {
    DOCUMENT_FILE,
    DOCUMENT_FILES,
    MAX_PDF_BYTES,
    isPdfName,
    newDocumentContent,
    withFrontMatterKey,
    withMarkdownExtension,
    withoutMarkdownExtension,
    type DocumentKind,
    type DocumentStyle,
    type EditSource,
} from '../../shared/documents'
import { writeAtomic } from '../atomicWrite'
import { AppError } from '../handlers/shared'
import { noteDocumentEdits, readForUsage, trackOnce } from '../telemetry/telemetry'
import { documentLook, MAX_TEMPLATE_BYTES, TemplateError } from '../render/documentTemplate'
import { documentFile, entryAt, isDocumentFolder } from './documentFolder'
import { checkName, pathSegments, toRelative } from './documentPaths'
import { keepRepairedId, moveKnownIds } from './documentIdRepair'
import { commitHistorySoon, noteHistory } from './history'
import {
    assertMarkdown,
    assertNotInDocument,
    checkContent,
    checkKind,
    createDocument,
    freeName,
    occupied,
    readDocument,
    readLoose,
    withCheckedId,
    withDefaultLook,
} from './documentDisk'
import { fsError, templateError } from './documentErrors'
import { ResumeRoots, resolveRelative } from './documentRoots'
import { documentStore, own } from './documentStoreState'

export async function ReadDocument(relative: string) {
    const { full, absolute, label } = await resolveRelative(relative)
    try {
        return await readDocument(full, absolute)
    } catch (err) {
        throw fsError(err, 'open', label)
    }
}

/** The absolute path of a document's folder, for the render. */
export async function DocumentFolderPath(relative: string) {
    const { label, absolute } = await resolveRelative(relative)
    if (!(await isDocumentFolder(absolute)))
        throw new AppError('errors.documents.documentStore.notDocument', { path: label })
    return absolute
}

/** A PDF in the folder, for the read-only preview. */
export async function ReadPdf(relative: string): Promise<Uint8Array> {
    const { segments, label, absolute } = await resolveRelative(relative)
    if (!isPdfName(segments.at(-1) ?? ''))
        throw new AppError('errors.documents.documentStore.onlyPdf')
    try {
        const info = await stat(absolute)
        if (!info.isFile())
            throw new AppError('errors.documents.documentStore.notFile', { path: label })
        if (info.size > MAX_PDF_BYTES)
            throw new AppError('errors.documents.documentStore.tooLargeToPreview', { path: label })
        return await readFile(absolute)
    } catch (err) {
        throw fsError(err, 'open', label)
    }
}

/**
 * Saves `document.md`, or recreates the document if it was removed: a folder
 * that is gone comes back with the default look. A file with no id gets one.
 */
export async function WriteDocument(relative: string, content: string, edits: EditSource[] = []) {
    checkContent(content)
    const { folder, mount, segments, full, label, absolute } = await resolveRelative(relative)
    try {
        const there = await entryAt(absolute)
        if (there && !there.isDirectory())
            throw new AppError('errors.documents.documentStore.notDocument', { path: label })
        if (!there) await assertNotInDocument(folder, segments.slice(0, -1), mount)
        const kept = there ? await keepRepairedId(absolute, content) : content
        const text = withCheckedId(kept, randomUUID())
        await own(folder, [segments], async () => {
            await mkdir(absolute, { recursive: true })
            await writeAtomic(documentFile(absolute), text)
            if (!there) await withDefaultLook(absolute, text)
        })
        const file = await readDocument(full, absolute)
        // By id, so a rename or move stays one document.
        noteDocumentEdits(file.id ?? label, edits)
        if (edits.includes('style-form'))
            trackOnce('style editor used|form', 'style editor used', {
                mode: 'form',
                kind: file.kind,
            })
        return file
    } catch (err) {
        throw fsError(err, 'save', label)
    }
}

/** A new document with the default look; refuses an existing one. */
export async function CreateDocument(relative: string, kind: DocumentKind) {
    checkKind(kind)
    return createDocument(relative, {
        markdown: (id) => newDocumentContent(id, kind),
        fill: withDefaultLook,
    })
}

/** The content as a new document with the default look, keeping its id. For one deleted while open. */
export async function SaveDocumentAs(relative: string, content: string) {
    checkContent(content)
    return createDocument(relative, {
        markdown: (id) => withCheckedId(content, id),
        fill: withDefaultLook,
    })
}

/** Resolves to the new folder's path. Missing parents are created. */
export async function CreateDocumentFolder(relative: string) {
    const { folder, mount, segments, label, absolute } = await resolveRelative(relative, {
        names: true,
    })
    try {
        await assertNotInDocument(folder, segments.slice(0, -1), mount)
        if (await occupied(absolute)) throw Object.assign(new Error(), { code: 'EEXIST' })
        await mkdir(absolute, { recursive: true })
        return label
    } catch (err) {
        throw fsError(err, 'create', label)
    }
}

/**
 * A folder (for a document, one rename) or a loose markdown file. `toFolder` is
 * a renderer path. Only within one resume folder (sc-372): each has its own
 * history, and a rename can't cross drives.
 */
async function moveEntry(from: string, toFolder: string[], name: string) {
    const source = await resolveRelative(from)
    const label = source.label
    const info = await lstat(source.absolute).catch((err: unknown) => {
        throw fsError(err, 'move', label)
    })
    if (!info.isDirectory()) {
        assertMarkdown(source.segments)
        name = withMarkdownExtension(name)
    }
    const target = await resolveRelative(toRelative([...toFolder, name]))
    if (target.folder !== source.folder)
        throw new AppError('errors.documents.documentStore.moveToOtherFolder', { path: label })
    if (info.isDirectory() && target.label.startsWith(`${label}/`))
        throw new AppError('errors.documents.documentStore.moveInsideItself', { path: label })
    try {
        await assertNotInDocument(target.folder, target.segments.slice(0, -1), target.mount)
        if (await occupied(target.absolute, source.absolute))
            throw Object.assign(new Error(), { code: 'EEXIST' })
        await own(target.folder, [source.segments, target.segments], () =>
            rename(source.absolute, target.absolute),
        )
        // sc-155: git sees a delete and an add, so the message says what happened, in the folder's own paths.
        const before = toRelative(source.segments)
        const after = toRelative(target.segments)
        noteHistory(target.folder, [before, after], { moved: { from: before, to: after } })
        moveKnownIds(target.folder, before, after) // sc-521
        return target.label
    } catch (err) {
        throw fsError(err, 'move', label)
    }
}

/** Renames in place; resolves to the new path. A loose markdown file keeps a markdown extension. */
export async function RenameDocument(relative: string, name: string) {
    const segments = pathSegments(relative)
    return moveEntry(relative, segments.slice(0, -1), checkName(name))
}

/** Moves into `toFolder` ('' is the primary folder itself, a mount another's); resolves to the new path. */
export async function MoveDocument(relative: string, toFolder: string) {
    const segments = pathSegments(relative)
    const folder = await resolveRelative(toFolder, { allowRoot: true })
    const info = await stat(folder.absolute).catch(() => null)
    if (!info?.isDirectory())
        throw new AppError('errors.documents.documentStore.notFolder', { path: folder.label })
    return moveEntry(relative, folder.full, segments.at(-1) ?? '')
}

/** To the OS trash, so it can be recovered. A document goes with its whole folder. */
export async function DeleteDocument(relative: string) {
    const { folder, segments, label, absolute } = await resolveRelative(relative)
    try {
        const info = await lstat(absolute)
        if (!info.isDirectory()) assertMarkdown(segments)
        // Or a restore would miss edits and renames from the last quiet spell.
        await commitHistorySoon(folder)
        await own(folder, [segments], () => documentStore().options.trash(absolute))
    } catch (err) {
        throw fsError(err, 'delete', label)
    }
    // Or a new document at this path would land in the same commit and read as an edit of this one.
    await commitHistorySoon(folder)
}

/** The absolute path of a document or file in the folder, for showing it in the OS file manager. */
export async function DocumentAbsolutePath(relative: string) {
    const { label, absolute } = await resolveRelative(relative)
    try {
        await stat(absolute)
        return absolute
    } catch (err) {
        throw fsError(err, 'find', label)
    }
}

/** The document's id, saving one into its front matter when it has none. */
export async function EnsureDocumentId(relative: string) {
    const doc = await ReadDocument(relative)
    if (doc.id) return doc
    const saved = await WriteDocument(doc.path, doc.content)
    if (!saved.id)
        throw new AppError('errors.documents.documentStore.settingsBlockLocked', { path: doc.path })
    return saved
}

/** Sets (or, with null, removes) one-line front matter keys in a single write. */
export async function editFrontMatter(
    relative: string,
    edits: [key: string, value: string | null][],
) {
    const { folder, segments, full, label, absolute } = await resolveRelative(relative)
    try {
        const doc = await readDocument(full, absolute)
        let content: string | null = doc.content
        for (const [key, value] of edits)
            if (content !== null) content = withFrontMatterKey(content, key, value)
        if (content === null)
            throw new AppError('errors.documents.documentStore.settingsBlockLocked', {
                path: doc.path,
            })
        if (content !== doc.content)
            await own(folder, [segments], () => writeAtomic(documentFile(absolute), content))
    } catch (err) {
        throw fsError(err, 'change', label)
    }
}

/**
 * Writes `files` (path inside the document → bytes) into the document at
 * `relative`, each atomically, as one of the app's own writes. `create` makes
 * the folder and refuses an existing one; otherwise the document must be there.
 * `remove` names app files (`DOCUMENT_FILES`) to delete in the same write.
 * For restoring from history (sc-156).
 */
export async function writeDocumentFiles(
    relative: string,
    files: ReadonlyMap<string, Uint8Array>,
    create: boolean,
    remove: readonly string[] = [],
) {
    const { folder, mount, segments, full, label, absolute } = await resolveRelative(relative)
    try {
        if (create) {
            await assertNotInDocument(folder, segments.slice(0, -1), mount)
            if (await occupied(absolute)) throw Object.assign(new Error(), { code: 'EEXIST' })
        } else if (!(await isDocumentFolder(absolute))) {
            throw new AppError('errors.documents.documentStore.notDocument', { path: label })
        }
        const targets = [...files].map(([inside, bytes]) => {
            const parts = inside.split('/')
            if (parts.some((p) => !p || p === '.' || p === '..'))
                throw new AppError('errors.documents.documentStore.notDocumentFile', {
                    path: inside,
                })
            return { file: path.join(absolute, ...parts), bytes }
        })
        const removals = remove.map((name) => {
            // Only the app's own files go, and never the markdown that makes it a document.
            if (name === DOCUMENT_FILE || !(DOCUMENT_FILES as readonly string[]).includes(name))
                throw new AppError('errors.documents.documentStore.notDocumentFile', {
                    path: name,
                })
            return path.join(absolute, name)
        })
        await own(folder, [segments], async () => {
            for (const { file, bytes } of targets) {
                await mkdir(path.dirname(file), { recursive: true })
                await writeAtomic(file, bytes)
            }
            for (const file of removals) await rm(file, { force: true })
        })
        return await readDocument(full, absolute)
    } catch (err) {
        throw fsError(err, 'restore', label)
    }
}

/** Trashes `relativeFolder` when it holds nothing but hidden files. */
export async function TrashFolderIfEmpty(relativeFolder: string) {
    const { folder, segments, label, absolute } = await resolveRelative(relativeFolder)
    try {
        const entries = await readdir(absolute)
        if (entries.some((e) => !e.startsWith('.'))) return false
        await own(folder, [segments], () => documentStore().options.trash(absolute))
        return true
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') return false
        throw fsError(err, 'delete', label)
    }
}

/**
 * Wraps a loose markdown file in a document folder of its name with the
 * default look; the file becomes its `document.md`. Resolves to the document.
 */
export async function MakeDocument(relative: string) {
    const { folder, mount, segments, full, label, absolute } = await resolveRelative(relative)
    try {
        assertMarkdown(segments)
        if (!(await lstat(absolute)).isFile())
            throw new AppError('errors.documents.documentStore.notFile', { path: label })
        await assertNotInDocument(folder, segments.slice(0, -1), mount)
        const content = await readLoose(absolute)
        const parent = path.dirname(absolute)
        const name = await freeName(parent, checkName(withoutMarkdownExtension(segments.at(-1)!)))
        const target = [...segments.slice(0, -1), name]
        const into = path.join(parent, name)
        await own(folder, [segments, target], async () => {
            await mkdir(into)
            try {
                await withDefaultLook(into, content)
                await rename(absolute, documentFile(into))
            } catch (err) {
                await rm(into, { recursive: true, force: true })
                throw err
            }
        })
        return await readDocument([...full.slice(0, -1), name], into)
    } catch (err) {
        throw fsError(err, 'makeDocument', label)
    }
}

/** The document's look file, for the Style tab (sc-318). Refuses neither or both. */
export async function lookOf(relative: string) {
    const { folder, segments, absolute, label } = await resolveRelative(relative)
    if (!(await isDocumentFolder(absolute)))
        throw new AppError('errors.documents.documentStore.notDocument', { path: label })
    try {
        return { folder, segments, absolute, label, look: await documentLook(absolute) }
    } catch (err) {
        if (err instanceof TemplateError) throw templateError(err)
        throw err
    }
}

async function readStyle(label: string, look: { name: DocumentStyle['name']; file: string }) {
    const content = await readFile(look.file, 'utf8')
    return { path: label, name: look.name, content }
}

export async function ReadDocumentStyle(relative: string): Promise<DocumentStyle> {
    const { label, look } = await lookOf(relative)
    try {
        return await readStyle(label, look)
    } catch (err) {
        throw fsError(err, 'open', `${label}/${look.name}`)
    }
}

/** Saves over whichever look file the document has, so a save never changes its kind. */
export async function WriteDocumentStyle(relative: string, content: string) {
    if (typeof content !== 'string')
        throw new AppError('errors.documents.documentStore.contentNotText')
    if (Buffer.byteLength(content, 'utf8') > MAX_TEMPLATE_BYTES)
        throw new AppError('errors.documents.documentStore.styleTooLarge')
    const { folder, segments, label, look } = await lookOf(relative)
    let saved: DocumentStyle
    try {
        await own(folder, [segments], () => writeAtomic(look.file, content))
        saved = await readStyle(label, look)
    } catch (err) {
        throw fsError(err, 'save', `${label}/${look.name}`)
    }
    // Only the file editor saves here; the Style form's edits are front matter, saved by WriteDocument.
    const doc = await readForUsage(() => ReadDocument(relative))
    if (doc)
        trackOnce('style editor used|file', 'style editor used', { mode: 'file', kind: doc.kind })
    return saved
}

/** A document closed: its changes go into history now rather than after the quiet spell (sc-155). */
export async function DocumentClosed() {
    for (const { folder } of await ResumeRoots()) void commitHistorySoon(folder)
}
