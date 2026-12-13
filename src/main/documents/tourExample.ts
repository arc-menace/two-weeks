/**
 * The tour's example documents. While they show, an empty folder in temp is the only
 * resume folder, so the Documents page fills it with the starters as it does any empty
 * folder, and nothing the tour opens touches the user's own. Hiding deletes the folder
 * and its history; so does the next start, for a tour a crash cut short.
 */
import { mkdir, rm } from 'node:fs/promises'
import { documentStore } from './documentStoreState'
import { forgetHistory } from './history'
import { WatchResumeFolder } from './resumeFolders'

/** Show and hide take turns, so a hide sent while a show is still setting up runs after it. */
let turn: Promise<unknown> = Promise.resolve()
function inTurn(change: () => Promise<void>): Promise<void> {
    const run = turn.then(change, change)
    turn = run.catch(() => undefined)
    return run
}

export function ShowExampleDocuments() {
    return inTurn(async () => {
        const store = documentStore()
        if (store.example) return
        const folder = store.options.exampleFolder
        await DiscardExampleDocuments()
        await mkdir(folder, { recursive: true })
        store.example = folder
        await WatchResumeFolder()
    })
}

export function HideExampleDocuments() {
    return inTurn(async () => {
        const store = documentStore()
        if (!store.example) return
        store.example = null
        // Watching the user's folders again closes the example's watcher before it is deleted.
        await WatchResumeFolder()
        await DiscardExampleDocuments()
    })
}

/** Deletes the example folder and its history; nothing when it isn't there. */
export async function DiscardExampleDocuments() {
    const folder = documentStore().options.exampleFolder
    await forgetHistory(folder)
    await rm(folder, { recursive: true, force: true })
}
