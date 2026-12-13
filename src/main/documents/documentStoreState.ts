/**
 * The document store's state: its options and the folder watchers. createServices
 * builds one and installs it; the store's parts reach it through `documentStore()`.
 * One holder rather than a `let` per piece, so installing a new store (another
 * profile, the next test) replaces all of it at once.
 *
 * The default folder and the trash come from main.ts, so the store stays free of electron.
 */
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DocumentChange } from '../../shared/documents'
import { resetIdRepair } from './documentIdRepair'
import { toRelative } from './documentPaths'
import {
    createFolderWatchers,
    type FolderWatchers,
    type FolderWatchersOptions,
} from './folderWatchers'

export type DocumentStoreOptions = FolderWatchersOptions & {
    defaultFolder: string
    /** The app's own data (history gitdirs among it), which no resume folder may hold (sc-372). */
    dataFolder?: string
    /**
     * typst-templates/starters: a folder per built-in look, with a `<kind>.typ`
     * style each. The glue templates are in its sibling `glue/`.
     */
    startersFolder: string
    /** Moves a file or folder to the OS trash. */
    trash: (absolutePath: string) => Promise<void>
    /** Changes other programs make in the folder. Without it nothing is watched. */
    onChanges?: (changes: DocumentChange[]) => void
    /** How many names a copy tries before giving up. Tests shorten it, since each try is a disk round trip. */
    maxNameTries?: number
    /** Where the tour's example documents go (tourExample.ts). A fixed path, so a crash's leftovers are found. */
    exampleFolder?: string
}

export type DocumentStore = {
    options: DocumentStoreOptions & { exampleFolder: string }
    watchers: FolderWatchers
    /** Set while the tour's example shows; it is then the only resume folder. */
    example: string | null
}

let current: DocumentStore | null = null

export function createDocumentStore(options: DocumentStoreOptions): DocumentStore {
    return {
        options: {
            ...options,
            exampleFolder: options.exampleFolder ?? path.join(tmpdir(), 'two weeks tour example'),
        },
        watchers: createFolderWatchers(options),
        example: null,
    }
}

/** Makes `store` the one the store's parts use, stopping the last one's watchers. */
export function installDocumentStore(store: DocumentStore) {
    current?.watchers.stop()
    current = store
    // Paths are per folder and per profile, so nothing seen under the last store carries over.
    resetIdRepair()
}

/** Builds and installs a store; for tests, which pass test-only options. */
export function initDocumentStore(options: DocumentStoreOptions) {
    installDocumentStore(createDocumentStore(options))
}

export function documentStore() {
    if (!current) throw new Error('no document store installed (createServices installs one)')
    return current
}

export function stopWatching() {
    current?.watchers.stop()
}

/** The installed store's `watchers.settled()`. */
export async function watchersSettled() {
    await current?.watchers.settled()
}

/** The installed store's `watchers.idle()`. */
export async function watchersIdle() {
    await current?.watchers.idle()
}

/** The installed store's `watchers.own()`, with the paths as segments. Never nest these. */
export function own<T>(folder: string, segments: string[][], change: () => Promise<T>) {
    return documentStore().watchers.own(folder, segments.map(toRelative), change)
}
