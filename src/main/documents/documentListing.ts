/**
 * The resume folders' tree and index, and the front matter ids in them: the
 * repair of ids that copies made outside the app share (sc-521) runs on every
 * index and lookup by id.
 */
import type { Dirent } from 'node:fs'
import { lstat, readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import {
    MAX_DOCUMENT_BYTES,
    isMarkdownName,
    isPdfName,
    parseFrontMatter,
    documentsById,
    withFrontMatterKey,
    type DocumentEntry,
    type DocumentNode,
} from '../../shared/documents'
import { compareText } from '../../i18n'
import { documentFile, entryAt, isDocumentFolder, styleFile } from './documentFolder'
import { mountedSegments, resolveInside, toRelative } from './documentPaths'
import { repairSharedIds, type IdHolder, type IdRepairStore } from './documentIdRepair'
import { writeAtomic } from '../atomicWrite'
import { readDocument, readLoose } from './documentDisk'
import { ResumeRoots, type ResumeRoot } from './documentRoots'
import {
    documentStore,
    frontMatterKey,
    own,
    type DocumentScan,
    type DocumentStore,
    type FrontMatterFacts,
} from './documentStoreState'

function compareNodes(a: DocumentNode, b: DocumentNode) {
    if ((a.type === 'folder') !== (b.type === 'folder')) return a.type === 'folder' ? -1 : 1
    return compareText({ numeric: true, sensitivity: 'base' })(a.name, b.name)
}

/**
 * Hidden entries (temp files, `.fonts`, a history repo) and symlinks are left
 * out. A document folder is one node; its insides aren't listed.
 */
async function listFolder(absolute: string, segments: string[]): Promise<DocumentNode[]> {
    let entries: Dirent[]
    try {
        entries = await readdir(absolute, { withFileTypes: true })
    } catch (err) {
        // A folder deleted or locked mid-walk shouldn't fail the whole tree.
        if (segments.length) return []
        throw err
    }
    const nodes: DocumentNode[] = []
    for (const entry of entries) {
        if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue
        const childSegments = [...segments, entry.name]
        const childPath = path.join(absolute, entry.name)
        const base = { name: entry.name, path: toRelative(childSegments) }
        try {
            if (entry.isDirectory() && (await isDocumentFolder(childPath))) {
                const info = await stat(documentFile(childPath))
                nodes.push({ type: 'document', ...base, modified: info.mtime })
            } else if (entry.isDirectory()) {
                const info = await stat(childPath)
                nodes.push({
                    type: 'folder',
                    ...base,
                    modified: info.mtime,
                    children: await listFolder(childPath, childSegments),
                })
            } else if (entry.isFile()) {
                const info = await stat(childPath)
                nodes.push({
                    type: isMarkdownName(entry.name) ? 'markdown' : 'other',
                    ...base,
                    modified: info.mtime,
                    size: info.size,
                })
            }
        } catch {
            // Gone between readdir and stat.
        }
    }
    return nodes.sort(compareNodes)
}

/** Each resume folder's tree, with paths as the renderer names them. */
export async function listRoots() {
    return treesOf(await ResumeRoots())
}

function treesOf(roots: ResumeRoot[]) {
    return Promise.all(
        roots.map(async (root) => ({
            root,
            nodes: await listFolder(root.folder, root.mount ? [root.mount] : []),
        })),
    )
}

/**
 * The primary folder's tree, then each other folder as a folder node at its
 * mount, named by the folder. One that can't be read (an unplugged drive) is empty.
 */
export async function ListDocuments(): Promise<DocumentNode[]> {
    const [primary, ...others] = await listRoots()
    const mounted = await Promise.all(
        others.map(async ({ root, nodes }) => ({
            type: 'folder' as const,
            name: path.basename(root.folder) || root.folder,
            path: root.mount!,
            modified: (await stat(root.folder).catch(() => null))?.mtime ?? new Date(0),
            children: nodes,
        })),
    )
    return [...primary!.nodes, ...mounted]
}

function documentPaths(nodes: DocumentNode[]): string[] {
    return nodes.flatMap((n) =>
        n.type === 'folder' ? documentPaths(n.children) : n.type === 'document' ? [n.path] : [],
    )
}

/** Every document's folder path. */
export async function ListDocumentPaths() {
    return documentPaths(await ListDocuments())
}

/**
 * Every document, and every loose markdown and PDF file, with what its front
 * matter says. Unreadable markdown is left out. Only a document can be a template.
 */
export async function IndexDocuments(): Promise<DocumentEntry[]> {
    const { entries, holders } = await scanDocuments()
    const idByPath = await repairDuplicateIds(holders)
    return idByPath.size
        ? entries.map((e) => (idByPath.has(e.path) ? { ...e, id: idByPath.get(e.path)! } : e))
        : entries
}

/**
 * The file's front matter, read again only when its stamp has moved: every save
 * and window focus walks the folders, and most documents haven't changed.
 */
async function frontMatterOf(
    store: DocumentStore,
    key: string,
    info: { mtimeMs: number; size: number; ino: number },
    read: () => Promise<string>,
): Promise<FrontMatterFacts> {
    const stamp = `${info.mtimeMs}:${info.size}:${info.ino}`
    const kept = store.frontMatter.get(key)
    if (kept?.stamp === stamp) return kept.front
    const { writes } = store
    const { id, kind, template, templateName } = parseFrontMatter(await read())
    const front = { id, kind, template, templateName }
    // Text read before one of the app's writes landed could otherwise be kept under the stamp that write left.
    if (store.writes === writes) store.frontMatter.set(key, { stamp, front })
    return front
}

/** A document's front matter, after the checks `readDocument` makes. */
async function documentFrontMatter(store: DocumentStore, key: string, absolute: string) {
    const file = documentFile(absolute)
    const info = await lstat(file)
    if (!info.isFile() || !(await lstat(absolute)).isDirectory()) throw new Error('not a document')
    if (info.size > MAX_DOCUMENT_BYTES) throw new Error('too large')
    return frontMatterOf(store, key, info, () => readFile(file, 'utf8'))
}

/**
 * One walk for every caller that asks before it reads the folders. A caller
 * after that may have just written, so it starts a walk of its own.
 */
function scanDocuments(): Promise<DocumentScan> {
    const store = documentStore()
    if (store.scan) return store.scan
    const roots = ResumeRoots()
    const scan = roots.then(async (all) => walkRoots(store, await treesOf(all)))
    store.scan = scan
    const close = () => {
        if (store.scan === scan) store.scan = null
    }
    void roots.then(close, close)
    return scan
}

async function walkRoots(
    store: DocumentStore,
    trees: Awaited<ReturnType<typeof treesOf>>,
): Promise<DocumentScan> {
    const entries: DocumentEntry[] = []
    const holders: IdHolder[] = []
    const seen = new Set<string>()
    const walk = async ({ folder, mount }: ResumeRoot, nodes: DocumentNode[]) => {
        for (const node of nodes) {
            if (node.type === 'folder') {
                await walk({ folder, mount }, node.children)
                continue
            }
            const base = { path: node.path, name: node.name, modified: node.modified }
            if (node.type === 'other') {
                if (isPdfName(node.name))
                    entries.push({
                        ...base,
                        type: 'pdf',
                        id: null,
                        kind: null,
                        template: null,
                        templateName: null,
                    })
                continue
            }
            try {
                const { inside } = mountedSegments(node.path, mount)
                const absolute = await resolveInside(folder, inside)
                const isDocument = node.type === 'document'
                const key = frontMatterKey(folder, toRelative(inside))
                seen.add(key)
                const front = isDocument
                    ? await documentFrontMatter(store, key, absolute)
                    : await frontMatterOf(store, key, await stat(absolute), () =>
                          readLoose(absolute),
                      )
                if (isDocument && front.id)
                    holders.push({ root: { folder, mount }, path: node.path, id: front.id })
                entries.push({
                    ...base,
                    type: node.type,
                    id: front.id,
                    kind: front.kind,
                    template: isDocument ? front.template : null,
                    templateName: isDocument ? front.templateName : null,
                    ...(isDocument && {
                        hasStyle: !!(await entryAt(styleFile(absolute)))?.isFile(),
                    }),
                })
            } catch {
                // Gone, locked or too large.
            }
        }
    }
    for (const { root, nodes } of trees) await walk(root, nodes)
    // Files that are gone, so the map doesn't grow with every rename and delete.
    for (const key of store.frontMatter.keys()) if (!seen.has(key)) store.frontMatter.delete(key)
    return { entries, holders }
}

/** Every document with an id, in list order. */
const documentIds = async () => (await scanDocuments()).holders

// The repair's writes go through `own`, so the watcher doesn't report them back as outside edits (sc-521).
const idRepairStore: IdRepairStore = {
    setId: (copy, from, to) =>
        own(copy.root.folder, [copy.inside], async () => {
            // Read inside the turn: a save or another scan may have changed it since the list.
            const doc = await readDocument(copy.full, copy.absolute)
            if (doc.id !== from) return doc.id
            const content = withFrontMatterKey(doc.content, 'id', to)
            if (content === null) return null
            await writeAtomic(documentFile(copy.absolute), content)
            return to
        }),
    changed: (path) => documentStore().options.onChanges?.([{ type: 'changed', path }]),
}

const repairDuplicateIds = (holders: IdHolder[]) => repairSharedIds(holders, idRepairStore)

// Not awaited: the watcher's callback and its start mustn't wait on a scan of every document.
export function checkSharedIds() {
    void documentIds()
        .then(repairDuplicateIds)
        .catch((err: unknown) => console.warn('[documents] checking for shared ids failed:', err))
}

/**
 * The path of each id's document. Copies made outside the app that share an id
 * get their own first (sc-521); one that can't be rewritten loses to the first
 * path in list order, the primary folder's first.
 */
export async function FindDocumentPaths(ids: string[]) {
    const wanted = new Set(ids)
    const found = new Map<string, string>()
    if (!wanted.size) return found
    const holders = await documentIds()
    const idByPath = await repairDuplicateIds(holders)
    const byId = documentsById(
        holders.map((h) => ({ id: idByPath.get(h.path) ?? h.id, type: 'document', path: h.path })),
    )
    for (const id of wanted) {
        const doc = byId.get(id)
        if (doc) found.set(id, doc.path)
    }
    return found
}
