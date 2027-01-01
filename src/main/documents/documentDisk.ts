/**
 * The disk steps the file operations and templates share: reading a document,
 * the checks before a create, and making a new document folder.
 */
import { randomUUID } from 'node:crypto'
import { lstat, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
    DOCUMENT_KINDS,
    MAX_DOCUMENT_BYTES,
    STYLE_FILE,
    isMarkdownName,
    parseFrontMatter,
    withDocumentId,
    type DocumentFile,
    type DocumentKind,
} from '../../shared/documents'
import { DEFAULT_LOOK, type StarterLook } from '../../shared/documentStarters'
import { AppError } from '../handlers/shared'
import { documentFile, isDocumentFolder } from './documentFolder'
import { mountedPath, toRelative } from './documentPaths'
import { fsError } from './documentErrors'
import { resolveRelative, type Resolved } from './documentRoots'
import { documentStore, own } from './documentStoreState'

export function assertMarkdown(segments: string[]) {
    if (!isMarkdownName(segments.at(-1) ?? ''))
        throw new AppError('errors.documents.documentStore.onlyMarkdown')
}

/** Refuses a path inside a document's folder: a document holds no other documents or files of the app's. */
export async function assertNotInDocument(
    folder: string,
    segments: string[],
    mount: string | null,
) {
    for (let i = 1; i <= segments.length; i++)
        if (await isDocumentFolder(path.join(folder, ...segments.slice(0, i))))
            throw new AppError('errors.documents.documentStore.documentNotFolder', {
                path: mountedPath(mount, toRelative(segments.slice(0, i))),
            })
}

/** Whether anything is at `absolute`, ignoring `self` (a case-only rename on a case-insensitive disk). */
export async function occupied(absolute: string, self?: string) {
    try {
        const there = await lstat(absolute)
        if (!self) return true
        const mine = await lstat(self)
        return there.ino !== mine.ino || there.dev !== mine.dev
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') return false
        throw err
    }
}

/** `document.md`'s lstat in the folder at `absolute`, once it is a real document small enough to open. */
export async function documentInfo(relative: string, absolute: string) {
    const info = await lstat(documentFile(absolute))
    if (!info.isFile() || !(await lstat(absolute)).isDirectory())
        throw new AppError('errors.documents.documentStore.notDocument', { path: relative })
    if (info.size > MAX_DOCUMENT_BYTES)
        throw new AppError('errors.documents.documentStore.tooLargeToOpen', { path: relative })
    return info
}

/** The document in the folder at `absolute`. */
export async function readDocument(segments: string[], absolute: string): Promise<DocumentFile> {
    const relative = toRelative(segments)
    const info = await documentInfo(relative, absolute)
    const content = await readFile(documentFile(absolute), 'utf8')
    const front = parseFrontMatter(content)
    return { path: relative, content, id: front.id, kind: front.kind, modified: info.mtime }
}

export function checkContent(content: unknown): asserts content is string {
    if (typeof content !== 'string')
        throw new AppError('errors.documents.documentStore.contentNotText')
    if (Buffer.byteLength(content, 'utf8') > MAX_DOCUMENT_BYTES)
        throw new AppError('errors.documents.documentStore.documentTooLarge')
}

/** The content with an id, checked again: the id can take it over the limit, and then it would save but never open. */
export function withCheckedId(content: string, id: string) {
    const text = withDocumentId(content, id)
    checkContent(text)
    return text
}

/** A built-in look's `style.typ` for `kind`. */
export function starterTemplate(look: StarterLook, kind: DocumentKind) {
    return readFile(path.join(documentStore().options.startersFolder, look, `${kind}.typ`))
}

/** Writes the default look's style for the document's kind. */
export async function withDefaultLook(into: string, markdown: string) {
    const template = await starterTemplate(DEFAULT_LOOK, parseFrontMatter(markdown).kind)
    await writeFile(path.join(into, STYLE_FILE), template, { flag: 'wx' })
}

export type NewFolder = {
    markdown: (id: string) => string
    /** Writes the rest of the document's files into its new folder. */
    fill: (into: string, markdown: string) => Promise<void>
}

/**
 * A new document folder at `segments`; refuses an existing one. Its parents
 * are created. A failure removes what was written, so no half document stays.
 */
export async function createDocumentAt(
    { folder, mount, segments, absolute }: Resolved,
    how: NewFolder,
) {
    await assertNotInDocument(folder, segments.slice(0, -1), mount)
    await own(folder, [segments], async () => {
        await mkdir(path.dirname(absolute), { recursive: true })
        await mkdir(absolute)
        try {
            const markdown = how.markdown(randomUUID())
            await how.fill(absolute, markdown)
            await writeFile(documentFile(absolute), markdown, { encoding: 'utf8', flag: 'wx' })
        } catch (err) {
            await rm(absolute, { recursive: true, force: true })
            throw err
        }
    })
}

export async function createDocument(relative: string, how: NewFolder) {
    const at = await resolveRelative(relative, { names: true })
    try {
        await createDocumentAt(at, how)
        return await readDocument(at.full, at.absolute)
    } catch (err) {
        throw fsError(err, 'create', at.label)
    }
}

/** A loose markdown file's text, for the index. */
export async function readLoose(absolute: string) {
    const info = await stat(absolute)
    if (info.size > MAX_DOCUMENT_BYTES)
        throw new AppError('errors.documents.documentStore.fileTooLarge')
    return readFile(absolute, 'utf8')
}

export function checkKind(kind: DocumentKind) {
    if (!DOCUMENT_KINDS.includes(kind))
        throw new AppError('errors.documents.documentStore.unknownKind', { kind: String(kind) })
}

/** `name`, else `name 2` and so on: the first that nothing in `parent` has. */
export async function freeName(parent: string, name: string) {
    for (let n = 1; ; n++) {
        const candidate = n === 1 ? name : `${name} ${n}`
        if (!(await occupied(path.join(parent, candidate)))) return candidate
    }
}
