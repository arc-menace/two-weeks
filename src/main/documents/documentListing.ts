/**
 * The resume folders' tree and index, and the front matter ids in them: the
 * repair of ids that copies made outside the app share (sc-521) runs on every
 * index and lookup by id.
 */
import type { Dirent } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import {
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
import { mountedSegments, pathSegments, resolveInside, toRelative } from './documentPaths'
import { repairSharedIds, type IdHolder, type IdRepairStore } from './documentIdRepair'
import { writeAtomic } from '../atomicWrite'
import { readDocument, readLoose } from './documentDisk'
import { ResumeRoots, type ResumeRoot } from './documentRoots'
import { documentStore, own } from './documentStoreState'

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
    const all = await ResumeRoots()
    return Promise.all(
        all.map(async (root) => ({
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
    const entries: DocumentEntry[] = []
    const holders: IdHolder[] = []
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
                const full = pathSegments(node.path)
                const absolute = await resolveInside(folder, mount ? full.slice(1) : full)
                const isDocument = node.type === 'document'
                const content = isDocument
                    ? (await readDocument(full, absolute)).content
                    : await readLoose(absolute)
                const front = parseFrontMatter(content)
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
    for (const { root, nodes } of await listRoots()) await walk(root, nodes)
    const idByPath = await repairDuplicateIds(holders)
    return idByPath.size
        ? entries.map((e) => (idByPath.has(e.path) ? { ...e, id: idByPath.get(e.path)! } : e))
        : entries
}

/** Every document with an id, in list order. */
async function documentIds(): Promise<IdHolder[]> {
    const holders: IdHolder[] = []
    for (const { root, nodes } of await listRoots())
        for (const relative of documentPaths(nodes)) {
            try {
                const { full, inside } = mountedSegments(relative, root.mount)
                const doc = await readDocument(full, await resolveInside(root.folder, inside))
                if (doc.id) holders.push({ root, path: relative, id: doc.id })
            } catch {
                // Gone, locked or too large.
            }
        }
    return holders
}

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
