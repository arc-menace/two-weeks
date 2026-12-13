// The resume folder as the renderer sees it: its index of documents (templates
// included) and loose files, and the writes that change it. The folder lives on
// disk, so nothing here is loaded at startup; each view reads what it shows when it opens.
import { defineStore } from 'pinia'
import type {
    DocumentEntry,
    DocumentFile,
    DocumentKind,
    DocumentNode,
    TemplateRole,
} from '../shared/documents'
import { useApplicationStore } from './applications'
import { documentLinks, type DocumentLinks } from '../composables/documentLinks'

function documentPaths(nodes: DocumentNode[]): string[] {
    return nodes.flatMap((n) =>
        n.type === 'folder' ? documentPaths(n.children) : n.type === 'document' ? [n.path] : [],
    )
}

/** The newest index read; every save starts one, and an older reply must not land over it. */
let latestRead: Promise<DocumentEntry[]> = Promise.resolve([])

export const useDocumentStore = defineStore('documents', {
    state: () => ({
        /** Everything in the folder, once something has read it. */
        entries: null as DocumentEntry[] | null,
        /** Counts the tour's folder swaps; the layout keys its page on it, so an open page reads the new folder. */
        folderSwaps: 0,
    }),
    getters: {
        /** What every search's application links point at, and back (sc-407). */
        links: (state): DocumentLinks =>
            documentLinks(state.entries ?? [], useApplicationStore().applicationTrackers),
    },
    actions: {
        /** Resolves once a read started at or after this call has landed; the latest read wins. */
        async loadIndex() {
            latestRead = window.api.indexDocuments()
            for (;;) {
                const read: Promise<DocumentEntry[]> = latestRead
                try {
                    const entries: DocumentEntry[] = await read
                    if (read === latestRead) return void (this.entries = entries)
                } catch (err) {
                    // A stale read's failure says nothing about the folder now.
                    if (read === latestRead) throw err
                }
            }
        },

        /** False when the save dialog was cancelled. */
        exportDocument(path: string, includeLicensedFonts = false) {
            return window.api.exportDocument(path, includeLicensedFonts)
        },

        /** An opened package, installed as a new template. */
        async installPackage(token: string): Promise<DocumentFile> {
            const file = await window.api.installDocumentPackage(token)
            await this.reload()
            return file
        },

        /** Swaps the tour's example folder in for the user's, or back (`tourExample.ts` in main). */
        async showExample(show: boolean) {
            await (show ? window.api.showExampleDocuments() : window.api.hideExampleDocuments())
            this.entries = null
            this.folderSwaps++
        },

        /** Re-reads the index, if something has read it, after a write. */
        async reload() {
            if (this.entries) await this.loadIndex()
        },

        /** Every document's path, for the application link picker. */
        async documentPaths() {
            return documentPaths(await window.api.listDocuments())
        },

        /** The starter templates, written only into an empty folder. The defaults' paths. */
        async createStarters() {
            const created = await window.api.createStarterDocuments()
            if (created.length) await this.reload()
            return created
        },

        async createStarter(kind: DocumentKind): Promise<DocumentFile> {
            const file = await window.api.createStarterDocument(kind)
            await this.reload()
            return file
        },

        async setTemplate(path: string, role: TemplateRole) {
            await window.api.setDocumentTemplate(path, role)
            await this.reload()
        },

        async newFromTemplate(source: string, folder: string, name: string) {
            const file = await window.api.newDocumentFromTemplate(source, folder, name)
            await this.reload()
            return file
        },

        /** A loose markdown file wrapped in a document folder. */
        async makeDocument(path: string) {
            const file = await window.api.makeDocument(path)
            await this.reload()
            return file
        },

        /** The path it ends up at. */
        async rename(path: string, name: string) {
            const to = await window.api.renameDocument(path, name)
            await this.reload()
            return to
        },

        /** To the trash, and off every application it was linked to (those catch up from the push). */
        async delete(entry: DocumentEntry) {
            await window.api.deleteLinkedDocument(entry.path)
            await this.reload()
        },
    },
})
