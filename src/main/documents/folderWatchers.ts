/**
 * One watcher per resume folder, and the gate the app's own writes pass so the
 * watchers don't report them (sc-146, sc-442). Its state lives in the object
 * `createFolderWatchers` returns, which the store holds (documentStoreState.ts).
 */
import { AsyncLocalStorage } from 'node:async_hooks'
import type { DocumentChange } from '../../shared/documents'
import { watchFolder, type DocumentWatcher } from './documentWatcher'
import { mountedPath } from './documentPaths'
import { closeHistory, noteHistory, noteOutsideEdits, openHistory } from './history'

/** Longest an app write waits for a folder's watcher to start; past it a slow first walk can't stall saves (sc-655). */
export const WRITE_HOLD_MS = 5000

export type FolderWatchersOptions = {
    /** Quiet time before a burst of outside changes is reported. Tests shorten it. */
    watchDebounceMs?: number
    /** Called when an app write waits for a watcher to start, so tests can release it without timing. */
    onWriteHeld?: () => void
    /** Longest an app write waits for a watcher to start (WRITE_HOLD_MS). Tests shorten it. */
    writeHoldMs?: number
}

type WatchedFolder = { folder: string; mount: string | null }

export type WatchHooks = {
    /** Outside changes in `folder`, with paths as the renderer names them (`mount` as the list has it now). */
    onChanges: (folder: string, changes: DocumentChange[], mounted: DocumentChange[]) => void
    /** Every listed folder is watched. */
    onWatching: () => void
}

export type FolderWatchers = ReturnType<typeof createFolderWatchers>

const outsideWrite = new AsyncLocalStorage<true>()

/** How long after a CLI write the watcher's report of it is still taken for that write. */
const CLI_WRITE_MS = 5000

/** A path as typed and as the disk has it can differ in case and Unicode form (Windows, macOS). */
export const samePath = (p: string) => p.normalize('NFC').toLowerCase()

/** Runs `fn` with its folder writes reported to the window by the watcher, as another
 *  program's are; history still notes them as the app's own. For the CLI. */
export function asOutsideWriter<T>(fn: () => Promise<T>) {
    return outsideWrite.run(true, fn)
}

/** The change with its paths as the renderer names them. */
function mountChange(mount: string | null, change: DocumentChange): DocumentChange {
    if (!mount) return change
    return change.type === 'renamed'
        ? {
              type: 'renamed',
              from: mountedPath(mount, change.from),
              to: mountedPath(mount, change.to),
          }
        : { type: change.type, path: mountedPath(mount, change.path) }
}

/** Whether `gate` opened within `ms`. */
async function opensWithin(gate: Promise<void>, ms: number) {
    let timer: NodeJS.Timeout | undefined
    const late = new Promise<false>((resolve) => (timer = setTimeout(() => resolve(false), ms)))
    try {
        return await Promise.race([gate.then(() => true), late])
    } finally {
        clearTimeout(timer)
    }
}

export function createFolderWatchers(options: FolderWatchersOptions = {}) {
    /** One per resume folder, by its absolute path. */
    let watchers = new Map<string, DocumentWatcher>()
    /** Each watched folder's mount now, so a watcher's events name paths as the renderer does after the list changes. */
    let watchedMounts = new Map<string, string | null>()
    /** Bumped by each watch or stop, so a slower earlier call can't install a stale watcher. */
    let watchCalls = 0
    /** Set while a watch call reads the folder list, since until then no write knows if its folder is about to be watched (sc-442). */
    let listing: Promise<void> | null = null
    /** Folders whose watcher is being installed. A write there waits, or the first walk's snapshot would diff it as another program's (sc-442). */
    const installing = new Map<string, { done: Promise<void>; release: () => void }>()
    /** Recent CLI writes, so history doesn't label the watcher's reports of them outside edits. */
    let cliWrites: { folder: string; paths: string[]; until: number }[] = []

    function isCliWrite(folder: string, change: DocumentChange) {
        const changed = change.type === 'renamed' ? [change.from, change.to] : [change.path]
        const now = Date.now()
        cliWrites = cliWrites.filter((w) => w.until > now)
        const written = cliWrites
            .filter((w) => w.folder === folder)
            .flatMap((w) => w.paths.map(samePath))
        return changed
            .map(samePath)
            .every((c) => written.some((p) => c === p || c.startsWith(`${p}/`)))
    }

    function releaseInstalling(keep: (folder: string) => boolean = () => false) {
        for (const [folder, gate] of installing)
            if (!keep(folder)) {
                gate.release()
                installing.delete(folder)
            }
    }

    async function install(
        list: () => Promise<WatchedFolder[]>,
        hooks: WatchHooks,
        onListed: () => void,
    ) {
        const call = ++watchCalls
        const all = await list()
        if (call !== watchCalls) return
        const listed = new Set(all.map((r) => r.folder))
        // A superseded call's gates for folders dropped from the list would never open.
        releaseInstalling((folder) => listed.has(folder))
        // Gate each new folder before writes stop waiting on the list, so none slips in between.
        for (const folder of listed)
            if (!watchers.has(folder) && !installing.has(folder)) {
                let release!: () => void
                const done = new Promise<void>((resolve) => (release = resolve))
                installing.set(folder, { done, release })
            }
        onListed()
        watchedMounts = new Map(all.map((r) => [r.folder, r.mount]))
        for (const [folder, watcher] of watchers)
            if (!watchedMounts.has(folder)) {
                watcher.close()
                watchers.delete(folder)
                closeHistory(folder) // sc-155
            }
        for (const { folder } of all) {
            openHistory(folder) // sc-155
            if (watchers.has(folder)) continue
            const next = await watchFolder(
                folder,
                (changes) => {
                    noteOutsideEdits(
                        folder,
                        changes.filter((c) => !isCliWrite(folder, c)),
                    ) // sc-155
                    const mount = watchedMounts.get(folder) ?? null
                    hooks.onChanges(
                        folder,
                        changes,
                        changes.map((c) => mountChange(mount, c)),
                    )
                },
                options.watchDebounceMs,
                // Unlabeled, since the app's own font copies land here too (sc-525).
                (relative) => noteHistory(folder, [relative]),
            )
            // A later call or a stop came in meanwhile; it owns the watchers now.
            if (call !== watchCalls) {
                next.close()
                return
            }
            watchers.set(folder, next)
            releaseInstalling((f) => f !== folder)
        }
        hooks.onWatching()
    }

    return {
        /** Watches every folder `list` names, closing the watchers of folders no longer in it. */
        async watch(list: () => Promise<WatchedFolder[]>, hooks: WatchHooks) {
            const call = watchCalls + 1
            let listed!: () => void
            const gate = new Promise<void>((resolve) => (listed = resolve))
            listing = gate
            const endListing = () => {
                if (listing === gate) listing = null
                listed()
            }
            try {
                return await install(list, hooks, endListing)
            } finally {
                endListing()
                // A failed install would otherwise hold that folder's writes forever.
                if (call === watchCalls) releaseInstalling((folder) => watchers.has(folder))
            }
        },

        /** Resolves once every watcher's startup walks agree, so a test's outside write isn't caught by one mid-walk. */
        async settled() {
            await Promise.all([...watchers.values()].map((w) => w.settled))
        },

        /** Resolves once no watcher has a scan pending or running, so a test knows its events have been reported. */
        async idle() {
            await Promise.all([...watchers.values()].map((w) => w.idle()))
        },

        stop() {
            watchCalls++
            // Writes waiting on a watcher that will now never come go ahead unguarded, as with no watcher.
            releaseInstalling()
            for (const watcher of watchers.values()) watcher.close()
            watchers = new Map()
            watchedMounts = new Map()
        },

        /**
         * Runs one of the app's own writes to `paths` (inside `folder`) so the
         * watcher doesn't report it, and notes it for history. Never nest these.
         */
        async own<T>(folder: string, paths: string[], change: () => Promise<T>) {
            if (outsideWrite.getStore()) {
                // Listed before the change too, since the watcher can report a slow one before it ends.
                const write = { folder, paths, until: Infinity }
                cliWrites.push(write)
                try {
                    const result = await change()
                    noteHistory(folder, paths)
                    return result
                } finally {
                    write.until = Date.now() + CLI_WRITE_MS
                }
            }
            const deadline = Date.now() + (options.writeHoldMs ?? WRITE_HOLD_MS)
            // Loops since a later watch call can start while this one waits.
            for (
                let gate = listing ?? installing.get(folder)?.done;
                gate;
                gate = listing ?? installing.get(folder)?.done
            ) {
                options.onWriteHeld?.()
                if (!(await opensWithin(gate, deadline - Date.now()))) {
                    // Unguarded, the watcher may report this write as an outside edit; better than a save that never ends.
                    console.warn('[documents] a watcher is slow to start; writing anyway:', folder)
                    break
                }
            }
            const watcher = watchers.get(folder)
            const result = watcher ? await watcher.ownChange(paths, change) : await change()
            noteHistory(folder, paths) // sc-155
            return result
        },
    }
}
