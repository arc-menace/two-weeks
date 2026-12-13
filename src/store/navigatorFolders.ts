// The resume navigator's virtual folders (sc-375). Held whole: a user has few, and
// every write re-reads the list so local, undo and pushed changes all land the same way.
import { defineStore } from 'pinia'
import { noUndo, recordUndo, type RecordUndo } from '../composables/undo'
import type { NavigatorFolder, NewNavigatorFolder } from '../models'
import type { DataChanges } from '../shared/dataChanges'
import { documentKey, type DocumentKey, type FolderItem } from '../shared/navigatorFolders'
import { useApplicationStore } from './applications'
import { reconcile } from './reconcile'
import { useSaveStatusStore } from './saveStatus'
import { recordCreate, recordDelete } from './undoable'

export const useNavigatorFolderStore = defineStore('navigatorFolders', {
    state: () => ({
        folders: [] as NavigatorFolder[],
    }),
    actions: {
        async loadFolders() {
            const folders = await window.api.getAllNavigatorFolders()
            this.folders = reconcile(this.folders, folders)
        },

        async applyChanges(changes: DataChanges) {
            if (changes.navigatorFolder?.length) await this.loadFolders()
        },

        async createFolder(input: NewNavigatorFolder, record: RecordUndo = recordUndo) {
            const id = await useSaveStatusStore().track(window.api.createNavigatorFolder(input))
            await this.loadFolders()
            recordCreate(
                record,
                (r) => this.deleteFolder(id, r),
                async () => {
                    // The delete's contents were empty: a new folder holds nothing.
                    const ok = await window.api.restoreNavigatorFolder(id, {
                        folderIds: [],
                        trackerIds: [],
                        documents: [],
                    })
                    await this.loadFolders()
                    return ok
                },
            )
            return id
        },

        /** No undo, like a form's Save: a rename is typed and confirmed. */
        async updateFolder(input: Pick<NavigatorFolder, 'id' | 'name' | 'color'>) {
            await useSaveStatusStore().track(window.api.updateNavigatorFolder(input))
            await this.loadFolders()
        },

        /** Into `folderId` (null: the top folder); undo puts it back where it was. */
        async moveItem(item: FolderItem, folderId: string | null, record: RecordUndo = recordUndo) {
            const how = placement(this, item)
            const before = how.folder()
            if (before === folderId) return
            await useSaveStatusStore().track(how.write(folderId))
            await how.reload()
            record({
                undo: () => this.moveItem(item, before, noUndo).then(() => true),
                redo: () => this.moveItem(item, folderId, noUndo).then(() => true),
            })
        },

        /** The folder an item is in; null at the top. */
        folderOf(item: FolderItem): string | null {
            return placement(this, item).folder()
        },

        /** No undo: it follows a rename or "Make document", which have none. */
        async rekeyDocument(from: DocumentKey, to: DocumentKey) {
            if (from === to || this.folderOfDocument(from) === null) return
            await window.api.rekeyNavigatorDocument(from, to)
            await this.loadFolders()
        },

        /** After a delete, so a new file at the same path or id doesn't land in the old folder. */
        async forgetDocument(entry: { id: string | null; path: string }) {
            const keys = [documentKey(entry), documentKey({ id: null, path: entry.path })]
            const filed = [...new Set(keys)].filter((k) => this.folderOfDocument(k) !== null)
            if (!filed.length) return
            for (const key of filed) await window.api.moveDocumentToFolder(key, null)
            await this.loadFolders()
        },

        /** Its contents move up a level; undo puts them back. */
        async deleteFolder(id: string, record: RecordUndo = recordUndo): Promise<boolean> {
            const trackerIds = useApplicationStore()
                .applicationTrackers.filter((t) => t.folderId === id)
                .map((t) => t.id)
            const contents = await useSaveStatusStore().track(window.api.deleteNavigatorFolder(id))
            await this.loadFolders()
            await useApplicationStore().refreshApplicationTrackers(trackerIds)
            recordDelete(
                record,
                contents !== null,
                async () => {
                    const ok = await window.api.restoreNavigatorFolder(id, contents!)
                    await this.loadFolders()
                    await useApplicationStore().refreshApplicationTrackers(contents!.trackerIds)
                    return ok
                },
                (r) => this.deleteFolder(id, r),
            )
            return contents !== null
        },

        folderOfDocument(key: DocumentKey): string | null {
            return this.folders.find((f) => f.documents.includes(key))?.id ?? null
        },

        /** The key a file is filed under, id first then path, so a move takes it from where it shows. */
        filedKey(entry: { id: string | null; path: string }): DocumentKey {
            const own = documentKey(entry)
            const byPath = documentKey({ id: null, path: entry.path })
            return this.folderOfDocument(own) === null && this.folderOfDocument(byPath) !== null
                ? byPath
                : own
        },
    },
})

type FolderStore = {
    folders: NavigatorFolder[]
    folderOfDocument: (key: DocumentKey) => string | null
    loadFolders: () => Promise<void>
}

/** Per kind of item: the folder it is in, the write that moves it and the read that shows the move. */
function placement(
    store: FolderStore,
    item: FolderItem,
): {
    folder: () => string | null
    write: (folderId: string | null) => Promise<unknown>
    reload: () => Promise<unknown>
} {
    switch (item.type) {
        case 'folder':
            return {
                folder: () => store.folders.find((f) => f.id === item.id)?.parentId ?? null,
                write: (to: string | null) => window.api.moveNavigatorFolder(item.id, to),
                reload: () => store.loadFolders(),
            }
        case 'application': {
            const applications = useApplicationStore()
            return {
                folder: () =>
                    applications.applicationTrackers.find((t) => t.id === item.id)?.folderId ??
                    null,
                write: (to: string | null) => window.api.moveApplicationToFolder(item.id, to),
                reload: () => applications.refreshApplicationTracker(item.id),
            }
        }
        case 'document':
            return {
                folder: () => store.folderOfDocument(item.key),
                write: (to: string | null) => window.api.moveDocumentToFolder(item.key, to),
                reload: () => store.loadFolders(),
            }
    }
}
