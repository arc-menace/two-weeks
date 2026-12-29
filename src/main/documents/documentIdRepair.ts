/**
 * Copies made outside the app that share a front matter id get their own
 * (sc-521), so links and history name one document. The store finds the ids and
 * does the writes; this decides which document is the original and remembers
 * enough to decide again. Kept apart from the store so it can't import it back.
 */
import { randomUUID } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { parseFrontMatter, withFrontMatterKey } from '../../shared/documents'
import { documentFile } from './documentFolder'
import { mountedSegments, resolveInside, toRelative } from './documentPaths'
import { noteHistory, OldestInHistory } from './history'

/** A document's front matter id as a scan read it; `path` as the renderer names it. */
export type IdHolder = { root: { folder: string; mount: string | null }; path: string; id: string }

/** A document by its resume folder and the path inside it, which outlive mount renumbering. */
type DocumentKey = { folder: string; inside: string }

/** What the repair needs from the store, which owns the writes and the window. */
export type IdRepairStore = {
    /** Sets the document's id to `to` if it still has `from`, as one of the app's own writes; resolves to its id after, null when its front matter can't be edited. */
    setId(holder: FoundHolder, from: string, to: string): Promise<string | null>
    /** Tells the window about a document the app changed. */
    changed(path: string): void
}

// A Finder duplicate keeps its source's birthtime, so where an id was last seen alone is the best signal.
let knownIds = new Map<string, DocumentKey>()
// Lets a save from a buffer read before the repair keep the new id rather than share the old one again.
let repairedIds = new Map<string, { from: string; to: string }>()
// So two scans of the same copy can't give it two ids.
let repairing: Promise<unknown> = Promise.resolve()

/** Forgets everything, since paths are per folder and per profile. */
export function resetIdRepair() {
    knownIds = new Map()
    repairedIds = new Map()
}

function groupBy<T>(items: readonly T[], key: (item: T) => string) {
    const groups = new Map<string, T[]>()
    for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item])
    return groups
}

function keyOf(holder: IdHolder): DocumentKey {
    return {
        folder: holder.root.folder,
        inside: toRelative(mountedSegments(holder.path, holder.root.mount).inside),
    }
}

const sameKey = (a: DocumentKey | undefined, b: DocumentKey) =>
    !!a && a.folder === b.folder && a.inside === b.inside

/** Keeps known ids with their document when the app or another program moves `from` (an inside path). */
export function moveKnownIds(folder: string, from: string, to: string) {
    for (const [id, key] of knownIds)
        if (key.folder === folder && (key.inside === from || key.inside.startsWith(`${from}/`)))
            knownIds.set(id, { folder, inside: to + key.inside.slice(from.length) })
}

// Only ids held once: a shared one says nothing about which is the original.
function rememberIds(holders: IdHolder[], idByPath: Map<string, string>) {
    const byId = groupBy(holders, (h) => idByPath.get(h.path) ?? h.id)
    for (const [id, held] of byId) if (held.length === 1) knownIds.set(id, keyOf(held[0]!))
}

/** Gives each copy sharing an id a fresh one; resolves to the id now on disk of each document it rewrote or found changed, by path. */
export function repairSharedIds(
    holders: IdHolder[],
    store: IdRepairStore,
): Promise<Map<string, string>> {
    const shared = [...groupBy(holders, (h) => h.id).values()].filter((g) => g.length > 1)
    const run = shared.length
        ? repairing.then(() => repairGroups(shared, store))
        : Promise.resolve(new Map<string, string>())
    if (shared.length) repairing = run.catch(() => undefined)
    return run.then((idByPath) => {
        rememberIds(holders, idByPath)
        return idByPath
    })
}

// Null when it is gone, since the scan that listed it.
async function holderAt(holder: IdHolder) {
    try {
        const { full, inside } = mountedSegments(holder.path, holder.root.mount)
        const absolute = await resolveInside(holder.root.folder, inside)
        const info = await stat(absolute)
        return { ...holder, full, inside, absolute, info, key: keyOf(holder) }
    } catch {
        return null
    }
}

export type FoundHolder = NonNullable<Awaited<ReturnType<typeof holderAt>>>

/** Inside paths the folder's history held before the rest; empty when it can't tell. */
async function oldestInHistory(found: FoundHolder[]) {
    const folder = found[0]!.root.folder
    // Each folder has its own history, so only copies in one folder can be compared.
    if (found.some((h) => h.root.folder !== folder)) return new Set<string>()
    try {
        const oldest = await OldestInHistory(
            folder,
            found.map((h) => h.key.inside),
        )
        return new Set(oldest.length < found.length ? oldest : [])
    } catch (err) {
        console.warn('[documents] history could not tell copies apart:', err)
        return new Set<string>()
    }
}

/** The likely original first; the order of signals is in docs/documents.md (sc-521). */
async function originalFirst(id: string, found: FoundHolder[]) {
    const known = knownIds.get(id)
    const inHistory = await oldestInHistory(found)
    // The folder, not document.md: the app's atomic save gives document.md a new birthtime on every save.
    const born = found.every((h) => h.info.birthtimeMs > 0)
    const rank = (h: FoundHolder) => [
        sameKey(known, h.key) ? 0 : 1,
        inHistory.has(h.key.inside) ? 0 : 1,
        born ? h.info.birthtimeMs : 0,
        h.info.ctimeMs,
    ]
    // A stable sort, so a full tie keeps list order and every scan picks the same original.
    return [...found].sort((a, b) => {
        const [x, y] = [rank(a), rank(b)]
        const i = x.findIndex((v, n) => v !== y[n])
        return i === -1 ? 0 : x[i]! - y[i]!
    })
}

async function repairGroups(groups: IdHolder[][], store: IdRepairStore) {
    const idByPath = new Map<string, string>()
    for (const group of groups) {
        const found = (await Promise.all(group.map(holderAt))).filter((h) => h !== null)
        if (found.length < 2) continue
        const [original, ...copies] = await originalFirst(group[0]!.id, found)
        for (const copy of copies) {
            try {
                const id = await giveFreshId(copy, original!, store)
                if (id) idByPath.set(copy.path, id)
            } catch (err) {
                console.warn("[documents] couldn't give a copy its own id:", err, copy.path)
            }
        }
    }
    return idByPath
}

async function giveFreshId(copy: FoundHolder, original: FoundHolder, store: IdRepairStore) {
    const fresh = randomUUID()
    const id = await store.setId(copy, copy.id, fresh)
    if (id !== fresh) return id
    repairedIds.set(copy.absolute, { from: copy.id, to: fresh })
    const { inside } = copy.key
    const source = original.root.folder === copy.root.folder ? original.key.inside : original.path
    noteHistory(copy.root.folder, [inside], {
        text: `Gave ${inside} its own id: it shared ${source}'s`,
    })
    // The store's own writes raise no watcher event, so an open copy wouldn't reread otherwise.
    store.changed(copy.path)
    return fresh
}

/** The content with the id a repair gave the document at `absolute`, while the file still has it. */
export async function keepRepairedId(absolute: string, content: string) {
    const repaired = repairedIds.get(absolute)
    if (!repaired || parseFrontMatter(content).id !== repaired.from) return content
    const onDisk = await readFile(documentFile(absolute), 'utf8').catch(() => null)
    if (onDisk === null || parseFrontMatter(onDisk).id !== repaired.to) {
        repairedIds.delete(absolute)
        return content
    }
    return withFrontMatterKey(content, 'id', repaired.to) ?? content
}
