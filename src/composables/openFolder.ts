// The resume page's rules that span its open documents, their styles, the tabs and
// the folder index (sc-402). It builds the three collaborators and hands them out
// rather than absorbing them: a rule that touches only one of them belongs in that
// one. Dialogs are ports that return answers, so wording stays in components.
import { computed, reactive, ref } from 'vue'
import { ipcErrorMessage } from './ipcError'
import {
    documentTabId,
    useDocumentTabs,
    type UnsavedAnswers,
    type UnsavedChoice,
    type UnsavedItem,
} from './documentTabs'
import { useOpenDocuments, type DocumentsApi } from './openDocuments'
import { useOpenStyles, type StylesApi } from './openStyles'
import { withSavedDocument } from './pdfExport'
import { t } from '../i18n'
import {
    TEMPLATE_FILE,
    isPdfName,
    templateName,
    templatesOf,
    type DocumentChange,
    type DocumentEntry,
    type DocumentFile,
    type DocumentKind,
    type TemplateRole,
} from '../shared/documents'
import { documentKey } from '../shared/navigatorFolders'
import { styleSettingKeys, withoutSettings } from '../shared/frontMatterWarnings'
import type { StyleSchema } from '../shared/styleSettings'
import type { ApplicationDocument } from '../models'
import { useApplicationStore } from '../store/applications'
import { useCompanyStore } from '../store/companies'
import { useDocumentStore } from '../store/documents'
import { useNavigatorFolderStore } from '../store/navigatorFolders'

export type OpenFolderApi = DocumentsApi &
    StylesApi &
    Pick<Window['api'], 'styleSchema' | 'replaceDocumentStyle'>

export type OpenFolderPorts = {
    autoRender: () => boolean
    ask: (message: string) => Promise<UnsavedChoice>
    askMany?: (items: UnsavedItem[]) => Promise<UnsavedAnswers | null>
    /** Only asked when `entry` is its kind's default and others remain. Null cancels.
     *  `linked` and `unsaved` are as `confirmRemove`'s, for a delete's message. */
    pickSuccessor: (q: {
        entry: DocumentEntry
        others: DocumentEntry[]
        action: 'untemplate' | 'delete'
        linked: number
        unsaved: boolean
    }) => Promise<string | null>
    /** Delete of a non-default (or a default with no others). */
    confirmRemove: (q: {
        entry: DocumentEntry
        linked: number
        unsaved: boolean
    }) => Promise<boolean>
    /** Exports and Mark as sent use the saved file (sc-259). */
    confirmSave: (name: string) => Promise<boolean>
}

/** Tabs `startUp` opens from an application's link to the page. */
export type OpenQuery = {
    open?: string
    openLinked?: string
    openSent?: string
    openQuestion?: string
}

const isLinkedPdf = (link: ApplicationDocument) => !!link.fileName && isPdfName(link.fileName)

/** Open documents or styles, with the paths an outside change couldn't reread and why. */
type Unreadable = {
    files: { reload: (path: string) => Promise<void>; find: (path: string) => object | undefined }
    failed: Map<string, string>
}

function moveKey<T>(map: Map<string, T>, from: string, to: string) {
    const value = map.get(from)
    if (value === undefined) return
    map.delete(from)
    map.set(to, value)
}

export function useOpenFolder(api: OpenFolderApi, ports: OpenFolderPorts) {
    const documentStore = useDocumentStore()
    const applicationStore = useApplicationStore()
    const folderStore = useNavigatorFolderStore()
    const companyStore = useCompanyStore()

    const entries = computed(() => documentStore.entries)
    const indexError = ref<string | null>(null)

    /** False when the folder couldn't be read; the error is in `indexError`. */
    async function reread(): Promise<boolean> {
        try {
            await documentStore.loadIndex()
            indexError.value = null
            return true
        } catch (err) {
            indexError.value = ipcErrorMessage(err)
            return false
        }
    }

    // The app's own writes raise no folder event, so every save rereads the index itself (sc-401).
    const documents = useOpenDocuments(api, {
        autoRender: ports.autoRender,
        onSaved: () => void reread(),
        readSchema: async (path) => {
            // Every front matter key is a pandoc variable to an advanced style, so none reads as unused.
            const look = await api.readDocumentStyle(path)
            return look.name === TEMPLATE_FILE ? null : api.styleSchema(path)
        },
    })
    // A saved style changes the look, so the PDF re-renders whatever auto-render says.
    const styles = useOpenStyles(api, {
        onSaved: (path) => {
            documents.rerender(path)
            void documents.refreshSchema(path)
            void reread()
        },
    })
    const tabs = useDocumentTabs(documents, {
        styles,
        ask: ports.ask,
        askMany: ports.askMany,
        companyOf: (path) =>
            companyStore.nameOf(documentStore.links.trackerOf(path)?.jobListing.company),
    })

    const dirtyPaths = computed(() => new Set(documents.dirty.value.map((d) => d.path)))

    /** Bumped per folder PDF another program changed, so its open tab rereads it. */
    const fileVersions = reactive(new Map<string, number>())
    const touchFile = (path: string) => fileVersions.set(path, (fileVersions.get(path) ?? 0) + 1)

    /** Last session's tabs come back; an empty folder gets the starters, the resume in front. */
    async function startUp(query: OpenQuery = {}) {
        let created: string[] = []
        try {
            created = await documentStore.createStarters()
        } catch (err) {
            indexError.value = ipcErrorMessage(err)
        }
        if (await reread()) await restore()
        else tabs.skipRestore()
        // The resume comes first; it opens last, so it is in front.
        const [resume] = created
        for (const path of created.reverse()) await tabs.open('markdown', path)
        // Its PDF beside it, so the header shows and editing the details visibly does something (sc-412).
        if (resume && (await tabs.openPdf(resume))) tabs.focus(documentTabId('markdown', resume))
        if (query.open) await tabs.open('markdown', query.open)
        if (query.openLinked) await tabs.open('linked', query.openLinked)
        if (query.openSent) await tabs.open('sent', query.openSent)
        if (query.openQuestion) await tabs.open('question', query.openQuestion)
    }

    function restore() {
        const listed = entries.value ?? []
        const paths = (type: DocumentEntry['type']) =>
            new Set(listed.filter((f) => f.type === type).map((f) => f.path))
        const trackers = applicationStore.applicationTrackers
        const links = trackers.flatMap((t) => t.documents)
        return tabs.restore({
            markdown: paths('document'),
            pdf: paths('pdf'),
            listings: new Set(trackers.map((t) => t.id)),
            links: new Set(links.filter(isLinkedPdf).map((d) => d.id)),
            sent: new Set(links.filter((d) => d.sentCommit).map((d) => d.id)),
            questions: new Set(trackers.flatMap((t) => t.questions).map((q) => q.id)),
        })
    }

    const unreadableDocuments: Unreadable = { files: documents, failed: reactive(new Map()) }
    const unreadableStyles: Unreadable = { files: styles, failed: reactive(new Map()) }
    const unreadable = [unreadableDocuments, unreadableStyles]

    /** The newest error of a file still unreadable and open, for the page's open-error alert (sc-698). */
    const newestUnreadable = ({ files, failed }: Unreadable) =>
        [...failed].filter(([path]) => files.find(path)).at(-1)?.[1] ?? null
    const readErrors = computed(() => ({
        document: newestUnreadable(unreadableDocuments),
        style: newestUnreadable(unreadableStyles),
    }))

    /** Rereads one open file an outside change touched; one that can't be read keeps its buffer and an error. */
    async function reloadChanged({ files, failed }: Unreadable, path: string) {
        try {
            await files.reload(path)
            failed.delete(path)
        } catch (err) {
            // Deleted first, so it is the newest.
            failed.delete(path)
            failed.set(path, ipcErrorMessage(err))
        }
    }

    /** Another program, or the CLI, changed the folder (sc-146). Open buffers keep their unsaved edits. */
    function folderChanged(changes: DocumentChange[]) {
        void reread()
        // A closed tab will never reread, so its error goes with it.
        for (const { files, failed } of unreadable)
            for (const path of failed.keys()) if (!files.find(path)) failed.delete(path)
        for (const change of changes) {
            if (change.type === 'renamed') {
                if (tabs.renamePath(change.from, change.to)) {
                    for (const { failed } of unreadable) moveKey(failed, change.from, change.to)
                    continue
                }
                // `to` has a tab already, so that one rereads and `from` goes missing.
                documents.markMissing(change.from)
                for (const { failed } of unreadable) failed.delete(change.from)
                void reloadChanged(unreadableDocuments, change.to)
                void reloadChanged(unreadableStyles, change.to)
                touchFile(change.to)
            } else if (change.type === 'removed') {
                documents.markMissing(change.path)
                for (const { failed } of unreadable) failed.delete(change.path)
                touchFile(change.path)
            } else {
                void reloadChanged(unreadableStyles, change.path)
                // It may be the style, whose settings decide which keys warn (sc-416).
                void documents.refreshSchema(change.path)
                // A document's change may be its template alone, which only a render shows.
                void reloadChanged(unreadableDocuments, change.path).then(() => {
                    if (ports.autoRender()) documents.rerender(change.path)
                })
                touchFile(change.path)
            }
        }
    }

    /** A replaced look file: the buffer takes the new file, the PDF and the index follow. */
    async function lookChanged(path: string, change: () => Promise<unknown>) {
        await change()
        await styles.revert(path)
        documents.rerender(path)
        void documents.refreshSchema(path)
        await reread()
    }

    async function schemaOf(path: string): Promise<StyleSchema | null> {
        try {
            return (await api.styleSchema(path)) ?? null
        } catch {
            return null
        }
    }

    /**
     * "Copy style from…" (sc-413): the template's look over the document's. With `clear`,
     * the settings of the old style, the new one and the built-in list come out of the
     * document's buffer, opened for it, so the new style arrives as designed; an edit
     * like the form's reset that renders, undoes and saves like typing. False when the
     * settings block doesn't parse, so nothing came out.
     */
    async function replaceStyle(path: string, source: string, clear: boolean) {
        const before = clear ? await schemaOf(path) : null
        await lookChanged(path, () => api.replaceDocumentStyle(path, source))
        if (!clear) return true
        const after = await schemaOf(path)
        const keys = [before, after, { kind: 'fixed' } as const].flatMap(styleSettingKeys)
        if (!(await tabs.open('markdown', path))) return true
        const doc = documents.find(path)
        if (!doc) return true
        const text = doc.model.getValue()
        const next = withoutSettings(text, keys)
        if (next === null) return false
        if (next !== text) doc.replace(next)
        return true
    }

    /** The kind's other templates when `entry` is its default, else none. */
    function othersIfDefault(entry: DocumentEntry) {
        if (!entry.kind || !entry.template) return []
        const list = templatesOf(entries.value ?? [], entry.kind)
        return list[0]?.path === entry.path ? list.slice(1) : []
    }

    /** The successor's path; undefined when there was nothing to ask, null on cancel. */
    async function askSuccessor(entry: DocumentEntry, action: 'untemplate' | 'delete') {
        const others = othersIfDefault(entry)
        if (!others.length) return undefined
        return ports.pickSuccessor({ entry, others, action, ...removing(entry) })
    }

    /** What a delete loses: the applications linking it and its unsaved edits. */
    const removing = (entry: DocumentEntry) => ({
        linked: documentStore.links.trackersOf(entry.path).length,
        unsaved: dirtyPaths.value.has(entry.path),
    })

    /** Runs `act` once `successor` is the default, so the kind always has one; if `act` fails,
     *  `entry` is the default again (sc-697). */
    async function withSuccessorDefault(
        entry: DocumentEntry,
        successor: string | undefined,
        act: () => Promise<void>,
    ) {
        if (!successor) return act()
        await documentStore.setTemplate(successor, 'default')
        try {
            await act()
        } catch (err) {
            const restored = await documentStore.setTemplate(entry.path, 'default').then(
                () => true,
                () => false,
            )
            await documents.reloadAll()
            if (restored) throw err
            const error = ipcErrorMessage(err)
            const name = templateName(entry)
            throw new Error(t('composables.openFolder.defaultNotRestored', { error, name }), {
                cause: err,
            })
        }
    }

    async function setTemplate(entry: DocumentEntry, role: TemplateRole) {
        const successor = role === null ? await askSuccessor(entry, 'untemplate') : undefined
        if (successor === null) return
        await withSuccessorDefault(entry, successor, () =>
            documentStore.setTemplate(entry.path, role),
        )
        // Own writes raise no event, and the flags are in the open files' front matter.
        await documents.reloadAll()
    }

    /** False when the user declined. */
    async function remove(entry: DocumentEntry): Promise<boolean> {
        const successor = await askSuccessor(entry, 'delete')
        if (successor === null) return false
        if (successor === undefined && !(await ports.confirmRemove({ entry, ...removing(entry) })))
            return false
        await withSuccessorDefault(entry, successor, () => documentStore.delete(entry))
        tabs.forget(entry.path)
        // The new default's flag is in its front matter, which an open copy should show.
        if (successor) await documents.reloadAll()
        await folderStore.forgetDocument(entry)
        return true
    }

    /** Its tabs follow it to the path it ends up at. */
    async function rename(entry: DocumentEntry, name: string) {
        const to = await documentStore.rename(entry.path, name)
        if (to !== entry.path) tabs.renamePath(entry.path, to)
        // A file with no id is filed by path, so its folder follows the rename.
        if (!entry.id)
            await folderStore.rekeyDocument(documentKey(entry), documentKey({ id: null, path: to }))
    }

    /** A loose markdown file into a document folder of its own, then open. */
    async function makeDocument(entry: DocumentEntry) {
        const file = await documentStore.makeDocument(entry.path)
        // Its folder in the navigator follows it to its new key.
        await folderStore.rekeyDocument(documentKey(entry), documentKey(file))
        return tabs.open('markdown', file.path)
    }

    /** A kind's starter as a new template, opened. */
    async function addTemplate(kind: DocumentKind) {
        const file = await documentStore.createStarter(kind)
        return tabs.open('markdown', file.path)
    }

    /** A file a dialog wrote, which the index hasn't seen; one from an application is linked already. */
    async function openCreated(file: DocumentFile) {
        await reread()
        return tabs.open('markdown', file.path)
    }

    /** Runs `action` on the saved file, asking to save edits first; null when declined or the save failed. */
    const withSaved = <T>(path: string, action: () => Promise<T>) =>
        withSavedDocument(path, documents, ports.confirmSave, action)

    /** The buffer as a new document, its tabs following. False when the save failed. */
    async function saveAs(path: string, to: string): Promise<boolean> {
        const saved = await documents.saveAs(path, to)
        if (saved && saved !== path) tabs.renamePath(path, saved)
        return saved !== null
    }

    /** A version was written over the file: the buffer takes it, as one undoable edit. */
    async function restored(path: string) {
        await documents.restored(path)
    }

    function dispose() {
        documents.dispose()
        styles.dispose()
    }

    return {
        documents,
        styles,
        tabs,
        entries,
        indexError,
        dirtyPaths,
        readErrors,
        fileVersions: fileVersions as ReadonlyMap<string, number>,
        startUp,
        folderChanged,
        replaceStyle,
        setTemplate,
        remove,
        rename,
        makeDocument,
        addTemplate,
        openCreated,
        withSaved,
        saveAs,
        restored,
        dispose,
    }
}

export type OpenFolder = ReturnType<typeof useOpenFolder>
