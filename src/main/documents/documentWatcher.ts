/**
 * Notices files in the resume folder changed by other programs (sc-146).
 *
 * fs.watch's events are too coarse to trust on their own (a rename is any
 * create/delete, editors save by swapping files, macOS coalesces), so each burst
 * rereads the paths it named, a whole document at a time, and diffs the result
 * against the last snapshot (sc-523). An event naming no path rewalks the
 * whole folder; how renames split across bursts pair is in docs/documents.md.
 *
 * A document folder is one entry (sc-316): its identity is the inode of its
 * `document.md`, so a folder rename is one rename, and a change to any file in
 * it is a change to the document.
 *
 * The app's own changes run through `ownChange`, which holds off scans and
 * updates the snapshot itself, so they never come back as events.
 */
import { watch, type FSWatcher } from 'node:fs'
import { lstat, readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import type { DocumentChange } from '../../shared/documents'
import { documentFile, isDocumentFolder } from './documentFolder'

/** Quiet time after the last fs event before rescanning. */
export const WATCH_DEBOUNCE_MS = 200
/** Before restarting a watcher that failed, e.g. on an unplugged drive. */
const RETRY_MS = 5000
/** Most full walks a start makes waiting for two to agree. */
const MAX_SETTLE_WALKS = 5

type FileStamp = {
    mtimeMs: number
    size: number
    ino: number
    dev: number
    /** A document's files under it, as `name:mtime:size`; '' for a file. */
    inner: string
}
type Snapshot = Map<string, FileStamp>

const toRelative = (absolute: string, folder: string) =>
    path.relative(folder, absolute).split(path.sep).join('/')

/**
 * Documents and files, by `/`-separated relative path. Dot entries and
 * symlinks are skipped like the list.
 */
async function walk(folder: string, from = folder, into: Snapshot = new Map()): Promise<Snapshot> {
    if (from !== folder && (await isDocumentFolder(from))) {
        const stamp = await documentStamp(from)
        if (stamp) into.set(toRelative(from, folder), stamp)
        return into
    }
    let entries
    try {
        entries = await readdir(from, { withFileTypes: true })
    } catch {
        return into
    }
    for (const entry of entries) {
        if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue
        const absolute = path.join(from, entry.name)
        if (entry.isDirectory()) await walk(folder, absolute, into)
        else if (entry.isFile()) {
            const info = await stat(absolute).catch(() => null)
            if (info) into.set(toRelative(absolute, folder), stampOf(info))
        }
    }
    return into
}

/** `document.md`'s stamp, with every other file in the folder in `inner`. */
async function documentStamp(absolute: string): Promise<FileStamp | null> {
    const info = await stat(documentFile(absolute)).catch(() => null)
    if (!info) return null
    const inner: string[] = []
    /** False when `dir` can't be read. */
    const visit = async (dir: string): Promise<boolean> => {
        const entries = await readdir(dir, { withFileTypes: true }).catch(() => null)
        if (!entries) return false
        for (const entry of entries) {
            if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue
            const child = path.join(dir, entry.name)
            if (entry.isDirectory()) await visit(child)
            else if (entry.isFile()) {
                const file = await stat(child).catch(() => null)
                if (file) inner.push(`${toRelative(child, absolute)}:${file.mtimeMs}:${file.size}`)
            }
        }
        return true
    }
    // The folder moved or went away mid-read: an empty `inner` would read as an edit.
    if (!(await visit(absolute))) return null
    return { ...stampOf(info), inner: inner.sort().join('\n') }
}

export const stampOf = (info: { mtimeMs: number; size: number; ino: number; dev: number }) => ({
    mtimeMs: info.mtimeMs,
    size: info.size,
    ino: info.ino,
    dev: info.dev,
    inner: '',
})

/** Drops what `snapshot` holds at or under `relative`, then reads it again: a file, a document or a plain folder. */
async function reread(folder: string, snapshot: Snapshot, relative: string) {
    for (const key of [...snapshot.keys()])
        if (key === relative || key.startsWith(`${relative}/`)) snapshot.delete(key)
    const absolute = path.join(folder, ...relative.split('/'))
    // lstat, so a symlink named by an event is skipped like the walk skips it.
    const info = await lstat(absolute).catch(() => null)
    if (info?.isFile()) snapshot.set(relative, stampOf(info))
    else if (info?.isDirectory()) await walk(folder, absolute, snapshot)
}

/**
 * What to reread for an event naming `relative`: the document above it, as it is now or
 * as the snapshot has it, since a document is one entry; otherwise the path itself.
 */
async function rereadRoot(folder: string, snapshot: Snapshot, relative: string) {
    const parts = relative.split('/')
    for (let i = 1; i < parts.length; i++) {
        const above = parts.slice(0, i)
        // A snapshot key above the path was a document, or a file a folder has since replaced.
        if (snapshot.has(above.join('/')) || (await isDocumentFolder(path.join(folder, ...above))))
            return above.join('/')
    }
    return relative
}

/** `snapshot` with the subtrees under `paths` read again, leaving `snapshot` itself as it was. */
async function rescanPaths(folder: string, snapshot: Snapshot, paths: Iterable<string>) {
    const roots = new Set<string>()
    for (const p of paths) roots.add(await rereadRoot(folder, snapshot, p))
    const sorted = [...roots].sort()
    const next = new Map(snapshot)
    for (const [i, root] of sorted.entries())
        // A root under another is read with it.
        if (!sorted.slice(0, i).some((above) => root.startsWith(`${above}/`)))
            await reread(folder, next, root)
    // A rename's old name can come in a later burst than its new one, so an added inode's old path is read now.
    for (const [key, now] of [...next])
        if (!snapshot.has(key) && now.ino !== 0)
            for (const [old, was] of snapshot)
                if (next.get(old) === was && was.ino === now.ino && was.dev === now.dev)
                    await reread(folder, next, old)
    return next
}

const sameStamp = (a: FileStamp, b: FileStamp) =>
    a.mtimeMs === b.mtimeMs &&
    a.size === b.size &&
    a.ino === b.ino &&
    a.dev === b.dev &&
    a.inner === b.inner

/**
 * What changed between two scans. A file or document gone from one path and
 * found at another with the same inode (a document's `document.md`) was renamed.
 */
export function diffSnapshots(before: Snapshot, after: Snapshot): DocumentChange[] {
    const removed = [...before.keys()].filter((p) => !after.has(p))
    const added = [...after.keys()].filter((p) => !before.has(p))
    const changes: DocumentChange[] = []
    for (const from of removed) {
        const was = before.get(from)!
        const i = added.findIndex((to) => {
            const now = after.get(to)!
            return now.ino === was.ino && now.dev === was.dev && now.ino !== 0
        })
        if (i === -1) changes.push({ type: 'removed', path: from })
        else changes.push({ type: 'renamed', from, to: added.splice(i, 1)[0]! })
    }
    for (const to of added) changes.push({ type: 'added', path: to })
    for (const [p, now] of after) {
        const was = before.get(p)
        if (was && !sameStamp(was, now)) changes.push({ type: 'changed', path: p })
    }
    return changes
}

export type DocumentWatcher = {
    folder: string
    /** Runs one of the app's own changes to `paths` (files, documents or folders) so it raises no event. */
    ownChange<T>(paths: string[], change: () => Promise<T>): Promise<T>
    /** Resolves when the first start's walks agree, or on close; tests wait on it rather than a guessed sleep. */
    settled: Promise<void>
    /** Resolves once no scan is waiting out the debounce or running, so tests can tell a burst has been reported. */
    idle(): Promise<void>
    close(): void
}

/** `onHidden` gets each dot entry fs.watch names (`.fonts/` files), which the walk and so `onChanges` skip. */
export async function watchFolder(
    folder: string,
    onChanges: (changes: DocumentChange[]) => void,
    debounceMs = WATCH_DEBOUNCE_MS,
    onHidden?: (relative: string) => void,
): Promise<DocumentWatcher> {
    let snapshot: Snapshot = new Map()
    /** Paths events named since the last scan; null once one named none, so the next scan walks everything. */
    let named: Set<string> | null = new Set()
    // fs.watch can return before it is live (sc-425), so after each start full walks repeat until two agree.
    let settling = true
    let settleWalks = 0
    let settled!: () => void
    const firstSettled = new Promise<void>((resolve) => (settled = resolve))
    const endSettling = () => {
        settling = false
        settled()
    }
    /** Removals the last scan held back to see whether the next one pairs them into a rename. */
    let held = new Set<string>()
    let fsWatcher: FSWatcher | null = null
    let timer: NodeJS.Timeout | null = null
    /** Resolved once the scan `timer` holds has run or been dropped, for `idle`. */
    let pending: { done: Promise<void>; resolve: () => void } | null = null
    const dropPending = () => {
        if (timer) clearTimeout(timer)
        timer = null
        pending?.resolve()
        pending = null
    }
    let retry: NodeJS.Timeout | null = null
    let closed = false
    // Scans and own changes take turns, so a scan never sees half of an own change.
    let turn: Promise<unknown> = Promise.resolve()
    const exclusive = <T>(fn: () => Promise<T>): Promise<T> => {
        const run = turn.then(fn, fn)
        turn = run.catch(() => undefined)
        return run
    }

    const scan = () =>
        exclusive(async () => {
            if (closed) return
            const paths = named
            named = new Set()
            const full = settling || !paths
            const next = full ? await walk(folder) : await rescanPaths(folder, snapshot, paths)
            const changes = diffSnapshots(snapshot, next)
            // A path gone without a pair may be a rename whose new name a later burst (or a walk that raced it) will find.
            const holding = new Set<string>()
            const reported = changes.filter((c) => {
                if (c.type !== 'removed' || held.has(c.path)) return true
                next.set(c.path, snapshot.get(c.path)!)
                holding.add(c.path)
                return false
            })
            held = holding
            for (const p of holding) named?.add(p)
            snapshot = next
            if (holding.size) schedule()
            if (full && settling) {
                settleWalks++
                // A folder that never holds still (a sync client mid-download) is left to events after a few walks.
                if (changes.length && settleWalks < MAX_SETTLE_WALKS) schedule()
                else endSettling()
            }
            if (reported.length && !closed) onChanges(reported)
        })

    /** Through the debounce like any event, so a burst in flight pushes the scan past it. */
    function schedule() {
        // Walking a folder that just went away would report every document as removed; the restart rescans.
        if (closed || !fsWatcher) return
        if (timer) clearTimeout(timer)
        if (!pending) {
            let resolve!: () => void
            pending = { done: new Promise<void>((r) => (resolve = r)), resolve }
        }
        const ran = pending
        timer = setTimeout(() => {
            timer = null
            pending = null
            void scan().finally(ran.resolve)
        }, debounceMs)
    }

    const restartLater = () => {
        retry = setTimeout(() => {
            retry = null
            if (start()) schedule()
        }, RETRY_MS)
    }

    /** False when the folder can't be watched yet; a retry is scheduled. */
    const start = () => {
        if (closed) return false
        try {
            fsWatcher = watch(folder, { recursive: true }, (_, filename) => {
                const relative = filename?.toString().split(path.sep).join('/')
                if (!relative || relative === '.') named = null
                else if (relative.split('/').some((p) => p.startsWith('.'))) {
                    // The walk skips dot entries, so there is nothing to rescan.
                    onHidden?.(relative)
                    return
                } else named?.add(relative)
                schedule()
            })
            fsWatcher.on('error', (err) => {
                console.warn('[documents] watching a folder stopped:', err, folder)
                fsWatcher?.close()
                fsWatcher = null
                dropPending()
                restartLater()
            })
            // Every start that takes, the first or a retry, can come up late, so each settles again.
            settling = true
            settleWalks = 0
            return true
        } catch (err) {
            console.warn("[documents] can't watch a folder:", err, folder)
            restartLater()
            return false
        }
    }
    // Armed before the first walk, so a write during or after the walk raises an event once the watch is live.
    start()
    await exclusive(async () => {
        snapshot = await walk(folder)
    })
    schedule()

    return {
        folder,
        settled: firstSettled,
        ownChange: (paths, change) =>
            exclusive(async () => {
                try {
                    return await change()
                } finally {
                    for (const p of paths) await reread(folder, snapshot, p)
                }
            }),
        async idle() {
            // A scan can schedule another (a held removal, a settling walk), so this waits until none is left.
            for (;;) {
                if (pending) await pending.done
                else {
                    await turn
                    if (!pending) return
                }
            }
        },
        close() {
            closed = true
            settled()
            dropPending()
            if (retry) clearTimeout(retry)
            fsWatcher?.close()
        },
    }
}
