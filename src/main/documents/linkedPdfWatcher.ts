// Watches the attached copy behind each open linked-PDF tab, which the folder watcher never sees (sc-323, docs/documents.md).
import { watch, type FSWatcher } from 'node:fs'
import { stat } from 'node:fs/promises'
import path from 'node:path'

/** Quiet time after the last fs event before comparing, like the folder watcher's. */
export const LINKED_PDF_DEBOUNCE_MS = 200

type Watch = { watcher: FSWatcher; timer: NodeJS.Timeout | null; stamp: string }

const watches = new Map<string, Watch>()
let notify: (linkId: string) => void = () => {}

/** Who hears that a watched link's file changed; ipc.ts pushes it to the window. */
export function onLinkedPdfChange(listener: (linkId: string) => void) {
    notify = listener
}

// '' for a missing file, so a delete counts as a change and the tab shows the error.
const stampOf = (file: string) =>
    stat(file).then(
        (s) => `${s.mtimeMs}:${s.size}`,
        () => '',
    )

/** Starts watching `file` for the link's tab; a second call for the same link is a no-op. */
export async function watchLinkedPdf(linkId: string, file: string) {
    if (watches.has(linkId)) return
    const stamp = await stampOf(file)
    if (watches.has(linkId)) return
    let watcher: FSWatcher
    try {
        // The folder, not the file: an app that saves by swapping files would end a file watch.
        watcher = watch(path.dirname(file), () => schedule(linkId, file))
    } catch {
        return // The copy's folder is gone; reading the tab already says so.
    }
    const entry: Watch = { watcher, timer: null, stamp }
    watcher.on('error', () => {
        releaseLinkedPdf(linkId)
        notify(linkId)
    })
    watches.set(linkId, entry)
}

function schedule(linkId: string, file: string) {
    const entry = watches.get(linkId)
    if (!entry) return
    if (entry.timer) clearTimeout(entry.timer)
    entry.timer = setTimeout(() => {
        entry.timer = null
        void stampOf(file).then((next) => {
            // Released, or released and watched again, while the stat ran.
            if (watches.get(linkId) !== entry || next === entry.stamp) return
            entry.stamp = next
            notify(linkId)
        })
    }, LINKED_PDF_DEBOUNCE_MS)
}

/** Stops watching the link's file, when its tab closes. */
export function releaseLinkedPdf(linkId: string) {
    const entry = watches.get(linkId)
    if (!entry) return
    if (entry.timer) clearTimeout(entry.timer)
    entry.watcher.close()
    watches.delete(linkId)
}

/** The links being watched, for tests. */
export function watchedLinkedPdfs() {
    return [...watches.keys()]
}
