// The resume page's tabs, on the applications page's layout model. A markdown
// document has up to two tabs, its editor and its rendered PDF; a PDF from the
// folder has one, read-only. Both of a document's tabs share one open model
// (openDocuments.ts), which lives while either is open. A markdown tab can also
// show its PDF in place. An application's job description gets a read-only tab
// too (sc-258), keyed by the tracker's id, and so is a document's version history
// (sc-156), which shares the document's model to compare against. A document's
// Style tab (sc-318) edits its look file in a model of its own (openStyles.ts)
// and keeps the document's model too, so a save can re-render it. A PDF file
// linked to an application opens read-only by its link id (sc-300), so the path
// stays in main, and so does the version a link was sent as (sc-259). The resume
// guide (sc-299) is a read-only tab with no file, and so is the work journal.
import { computed, shallowRef, watch } from 'vue'
import { movedDocumentPath, type FolderMove } from '../shared/resumeFolders'
import {
    MAX_TAB_PANES,
    closeTab,
    createTabGroup,
    emptyTabLayout,
    focusTab,
    focusedTab,
    isTabOpen,
    locateTab,
    moveTab,
    moveTabGroup,
    normalizeTabLayout,
    openTab,
    splitRightTab,
    unsplitPanes,
    type GroupRef,
    type TabLayout,
    type TabPosition,
} from './tabLayout'
import { DOCUMENT_TABS_KEY } from './documentTabsHint'
import { readStored, writeStored } from './persisted'
import type { useOpenDocuments } from './openDocuments'
import type { StyleMode, useOpenStyles } from './openStyles'
import { t } from '../i18n'
import { DEFAULT_COPY_FOLDER } from '../shared/documentStarters'

const STORAGE_KEY = DOCUMENT_TABS_KEY

export const DOCUMENT_TAB_KINDS = [
    'markdown',
    'pdf',
    'file',
    'listing',
    'history',
    'style',
    'linked',
    'sent',
    'guide',
    'question',
    'journal',
] as const
/** `pdf` is a markdown document's render, `file` a PDF in the folder, `listing` an
 *  application's job description, whose "path" is the tracker id, `history` a
 *  document's versions (sc-156), `style` its look file (sc-318), `linked` a linked
 *  PDF file by its link id, `sent` the version a link was sent as (sc-259), by
 *  link id, `guide` the shipped resume guide (sc-299), at GUIDE_PATH, `question`
 *  an application question by its id (sc-429), and `journal` the work journal, read-only,
 *  at JOURNAL_PATH. */
export type DocumentTabKind = (typeof DOCUMENT_TAB_KINDS)[number]

export type DocumentTab = { kind: DocumentTabKind; path: string }

/** The guide tab's "path". Not a file, so renames and deletes never touch it. */
export const GUIDE_PATH = 'resume'
export const GUIDE_TAB_ID = `guide:${GUIDE_PATH}`

/** The journal tab's "path", which no file has. */
export const JOURNAL_PATH = 'work'
export const JOURNAL_TAB_ID = `journal:${JOURNAL_PATH}`

/** The kinds whose "path" is a file in a resume folder. The others' are ids, which no
 *  rename, delete or folder move may touch. */
const PATH_TAB_KINDS: readonly DocumentTabKind[] = ['markdown', 'pdf', 'file', 'history', 'style']

/** The kinds that show an application's link to a file, by the link's id. */
const LINK_TAB_KINDS: readonly DocumentTabKind[] = ['linked', 'sent']

export const documentTabId = (kind: DocumentTabKind, path: string) => `${kind}:${path}`

export function parseDocumentTabId(id: string): DocumentTab | null {
    const at = id.indexOf(':')
    const kind = DOCUMENT_TAB_KINDS.find((k) => k === id.slice(0, at))
    const path = id.slice(at + 1)
    return kind && path ? { kind, path } : null
}

const fileName = (path: string) => path.split('/').pop() ?? path

/** "Acme - Engineer" for `jobs/Acme - Engineer/Resume`, in the primary or a mount; else null. */
function jobFolderOf(path: string): string | null {
    const parts = path.split('/')
    // A dot-led first name is a mount, as in movedDocumentPath.
    if (parts[0]?.startsWith('.')) parts.shift()
    return parts.length === 3 && parts[0] === DEFAULT_COPY_FOLDER ? parts[1] : null
}

/** Put before a file's name so three open "Resume" tabs differ (sc-419); null for templates. */
function documentOwner(path: string, company?: string | null): string | null {
    return company?.trim() || jobFolderOf(path)
}

/**
 * "Acme · Resume" when it has an owner, else "Resume" (sc-419). A name that already
 * leads with it ("Acme - Developer - Resume") stays as it is.
 */
export const ownedName = (name: string, owner?: string | null) =>
    owner && !name.toLowerCase().startsWith(owner.toLowerCase())
        ? t('composables.documentTabs.title.owned', { owner, name })
        : name

/** A document by its folder's name, "Resume", and its render "Resume.pdf", owner first (sc-419). */
export function documentTabTitle(id: string, owner?: string | null): string {
    const tab = parseDocumentTabId(id)
    if (!tab) return id
    if (tab.kind === 'listing') return t('composables.documentTabs.title.listing')
    if (tab.kind === 'linked') return t('composables.documentTabs.title.linked')
    if (tab.kind === 'sent') return t('composables.documentTabs.title.sent')
    if (tab.kind === 'guide') return t('composables.documentTabs.title.guide')
    if (tab.kind === 'question') return t('composables.documentTabs.title.question')
    if (tab.kind === 'journal') return t('composables.documentTabs.title.journal')
    const name = ownedName(fileName(tab.path), owner)
    if (tab.kind === 'history') return t('composables.documentTabs.title.history', { name })
    if (tab.kind === 'style') return t('composables.documentTabs.title.style', { name })
    return tab.kind === 'pdf' ? `${name}.pdf` : name
}

export function documentTabTooltip(id: string): string {
    const tab = parseDocumentTabId(id)
    if (!tab) return id
    if (tab.kind === 'listing') return t('composables.documentTabs.tooltip.listing')
    if (tab.kind === 'linked') return t('composables.documentTabs.tooltip.linked')
    if (tab.kind === 'sent') return t('composables.documentTabs.tooltip.sent')
    if (tab.kind === 'guide') return t('composables.documentTabs.tooltip.guide')
    if (tab.kind === 'question') return t('composables.documentTabs.tooltip.question')
    if (tab.kind === 'journal') return t('composables.documentTabs.tooltip.journal')
    if (tab.kind === 'history')
        return t('composables.documentTabs.tooltip.history', { path: tab.path })
    if (tab.kind === 'style') return t('composables.documentTabs.tooltip.style', { path: tab.path })
    return tab.kind === 'pdf'
        ? t('composables.documentTabs.tooltip.pdf', { path: tab.path })
        : tab.path
}

/** The tab kinds that share a document's model. */
const MODEL_TAB_KINDS = ['markdown', 'pdf', 'history', 'style'] as const

/** What restoring checks tabs against: listed files, live trackers for listing tabs,
 *  live links to PDF files for linked tabs, sent links for sent tabs and live
 *  questions for question tabs. */
export type ListedFiles = {
    markdown: Set<string>
    pdf: Set<string>
    listings?: Set<string>
    links?: Set<string>
    sent?: Set<string>
    questions?: Set<string>
}

/** Keeps tabs whose file is still listed, as its kind. Malformed input reads as empty. */
export function normalizeDocumentTabs(raw: unknown, files: ListedFiles): TabLayout {
    return normalizeTabLayout(raw, (id) => {
        const tab = parseDocumentTabId(id)
        if (!tab) return false
        if (tab.kind === 'listing') return !!files.listings?.has(tab.path)
        if (tab.kind === 'linked') return !!files.links?.has(tab.path)
        if (tab.kind === 'sent') return !!files.sent?.has(tab.path)
        if (tab.kind === 'guide') return tab.path === GUIDE_PATH
        if (tab.kind === 'journal') return tab.path === JOURNAL_PATH
        if (tab.kind === 'question') return !!files.questions?.has(tab.path)
        return tab.kind === 'file' ? files.pdf.has(tab.path) : files.markdown.has(tab.path)
    })
}

/** Unchecked: restoring checks it against the files listed by then. */
export const readStoredDocumentTabs = () => readStored(STORAGE_KEY, (stored) => stored)

/** The layout with every id put through `swap`, each tab keeping its place. */
function swapTabIds(layout: TabLayout, swap: (id: string) => string): TabLayout {
    return {
        panes: layout.panes.map((pane) => pane.map((group) => group.map(swap))),
        recent: layout.recent.map(swap),
        preview: layout.preview && swap(layout.preview),
    }
}

/** The layout with every tab of the file `from` pointing at `to`, in place. */
export function renameDocumentTabs(layout: TabLayout, from: string, to: string): TabLayout {
    return swapTabIds(layout, (id) => {
        const tab = parseDocumentTabId(id)
        const renamed = tab?.path === from && PATH_TAB_KINDS.includes(tab.kind)
        return renamed ? documentTabId(tab.kind, to) : id
    })
}

/**
 * The layout after a change to the resume folders (sc-372): each file tab
 * follows its folder's new mount, and a tab of a folder that left the list
 * closes. All at once, since Make primary swaps two folders' paths.
 */
export function moveDocumentTabs(layout: TabLayout, moves: readonly FolderMove[]): TabLayout {
    const target = (id: string) => {
        const tab = parseDocumentTabId(id)
        if (!tab || !PATH_TAB_KINDS.includes(tab.kind)) return id
        const path = movedDocumentPath(tab.path, moves)
        return path === null ? null : documentTabId(tab.kind, path)
    }
    const gone = layout.panes.flat(2).filter((id) => target(id) === null)
    const kept = gone.reduce((next, id) => closeTab(next, id), layout)
    return swapTabIds(kept, (id) => target(id) ?? id)
}

/**
 * Moves the stored tabs after a change to the resume folders. Only storage: the
 * change is made in Settings, a page away, so the Resumes page restores from it.
 */
export function moveStoredDocumentTabs(moves: readonly FolderMove[]) {
    if (!moves.length) return
    const stored = readStoredDocumentTabs()
    if (stored)
        writeStored(
            STORAGE_KEY,
            moveDocumentTabs(
                normalizeTabLayout(stored, () => true),
                moves,
            ),
        )
}

export type UnsavedChoice = 'save' | 'discard' | 'cancel' | null

/** A document or a style with unsaved edits, as the leave prompt lists it. */
export type UnsavedItem = {
    key: string
    /** The document's folder name; "<name> style" for its style. */
    name: string
    /** The folder it is in, since many documents are named "Resume". */
    detail: string
}
export type UnsavedAnswers = Record<string, 'save' | 'discard'>

export type DocumentTabsOptions = {
    /** Asks what to do with a document's unsaved edits. */
    ask: (message: string) => Promise<UnsavedChoice>
    /** Asks about several at once when leaving; null stays. Without it each is asked in turn. */
    askMany?: (items: UnsavedItem[]) => Promise<UnsavedAnswers | null>
    /** The Style tabs' files (sc-318); without it a style tab never opens. */
    styles?: ReturnType<typeof useOpenStyles>
    /** The company of the application linking `path`, for its name (sc-419). */
    companyOf?: (path: string) => string | null | undefined
}

export function useDocumentTabs(
    documents: ReturnType<typeof useOpenDocuments>,
    { ask, askMany, styles, companyOf }: DocumentTabsOptions,
) {
    const ownerOf = (path: string) => documentOwner(path, companyOf?.(path))
    /** A file's name as its tabs and prompts show it, "Acme · Resume" (sc-419). */
    const nameOf = (path: string) => ownedName(fileName(path), ownerOf(path))

    /** A tab's title, its owner first for a file of an application (sc-419). */
    function title(id: string) {
        const tab = parseDocumentTabId(id)
        const owned = tab && PATH_TAB_KINDS.includes(tab.kind)
        return documentTabTitle(id, owned ? ownerOf(tab.path) : null)
    }

    const layout = shallowRef<TabLayout>(emptyTabLayout())
    /** False until the stored tabs are back, so the page can tell "still restoring" from "none open". */
    const restored = shallowRef(false)

    watch(layout, (value) => restored.value && writeStored(STORAGE_KEY, value), { flush: 'sync' })

    /** Paths whose Style tab shows the file rather than the form (sc-319). Not stored. */
    const styleFiles = shallowRef<ReadonlySet<string>>(new Set())

    const styleModeOf = (path: string): StyleMode => (styleFiles.value.has(path) ? 'file' : 'form')

    function setStyleMode(path: string, mode: StyleMode) {
        if (styleModeOf(path) === mode) return
        const next = new Set(styleFiles.value)
        if (mode === 'file') next.add(path)
        else next.delete(path)
        styleFiles.value = next
    }

    const focusedId = computed(() => focusedTab(layout.value))
    const focused = computed(() => (focusedId.value ? parseDocumentTabId(focusedId.value) : null))

    /** A document is one thing across its tabs: unsaved edits to its markdown or its style
     *  mark every open tab that shows it. */
    const dirtyIds = computed(() => {
        const paths = new Set([
            ...documents.dirty.value.map((d) => d.path),
            ...(styles?.dirty.value ?? []).map((s) => s.path),
        ])
        return new Set(
            [...paths].flatMap((path) =>
                MODEL_TAB_KINDS.map((kind) => documentTabId(kind, path)).filter((id) =>
                    isTabOpen(layout.value, id),
                ),
            ),
        )
    })

    function needsModel(tab: DocumentTab | null) {
        return !!tab && (MODEL_TAB_KINDS as readonly string[]).includes(tab.kind)
    }

    const hasModelTab = (among: TabLayout, path: string) =>
        MODEL_TAB_KINDS.some((kind) => isTabOpen(among, documentTabId(kind, path)))

    /** The document's model, and its style's for a style tab. */
    async function load(kind: DocumentTabKind, path: string) {
        if (!(await documents.open(path))) return false
        if (kind !== 'style' || (!!styles && (await styles.open(path)))) return true
        // Opened for the style alone, so no tab would ever close it.
        if (!hasModelTab(layout.value, path)) documents.close(path)
        return false
    }

    /** Stops waiting for stored tabs when the folder couldn't be listed to check them against. */
    function skipRestore() {
        restored.value = true
    }

    /** Puts back the stored tabs that still have a file, loading their documents. */
    async function restore(files: ListedFiles) {
        let next = normalizeDocumentTabs(readStoredDocumentTabs(), files)
        const paths = new Set(
            next.recent
                .map(parseDocumentTabId)
                .filter(needsModel)
                .map((t) => t!.path),
        )
        for (const path of paths) {
            if (await documents.open(path)) continue
            for (const kind of MODEL_TAB_KINDS) next = closeTab(next, documentTabId(kind, path))
        }
        for (const id of next.recent) {
            const tab = parseDocumentTabId(id)
            if (tab?.kind !== 'style' || (await styles?.open(tab.path))) continue
            next = closeTab(next, id)
            // Its document was opened above; with no other tab, nothing would close it.
            if (!hasModelTab(next, tab.path)) documents.close(tab.path)
        }
        documents.openError.value = null
        if (styles) styles.openError.value = null
        // Anything opened while restoring goes on top of what was stored.
        for (const id of [...layout.value.recent].reverse()) next = openTab(next, id, true)
        layout.value = next
        restored.value = true
        writeStored(STORAGE_KEY, next)
    }

    /** Focuses the tab if open; otherwise loads the document and opens it in the
     *  focused group, or the group `pane` shows. */
    async function open(kind: DocumentTabKind, path: string, pane?: number): Promise<boolean> {
        const id = documentTabId(kind, path)
        if (isTabOpen(layout.value, id)) {
            layout.value = focusTab(layout.value, id)
            return true
        }
        if (needsModel({ kind, path }) && !(await load(kind, path))) return false
        layout.value = openTab(layout.value, id, true, pane)
        return true
    }

    /** Opens `id` in the pane right of `anchor`, starting one if there is room. */
    function placeBeside(anchor: string, id: string) {
        const at = locateTab(layout.value, anchor)
        const pane = (at?.pane ?? 0) + 1
        const current = layout.value
        layout.value =
            pane < current.panes.length
                ? openTab(current, id, true, pane)
                : pane < MAX_TAB_PANES
                  ? moveTab(current, id, { pane, group: 0, index: 0 })
                  : openTab(focusTab(current, anchor), id, true)
    }

    /** A document's PDF opens in the pane right of its markdown, starting one if
     *  needed. */
    async function openPdf(path: string): Promise<boolean> {
        const markdown = documentTabId('markdown', path)
        const pdf = documentTabId('pdf', path)
        if (!isTabOpen(layout.value, markdown) || isTabOpen(layout.value, pdf)) {
            return open('pdf', path)
        }
        if (!(await documents.open(path))) return false
        placeBeside(markdown, pdf)
        return true
    }

    /** An application's job description, beside `path`'s markdown tab when that is
     *  open, else in the focused group. Focuses it if already open. */
    function openListing(trackerId: string, path?: string) {
        const id = documentTabId('listing', trackerId)
        if (isTabOpen(layout.value, id)) return void (layout.value = focusTab(layout.value, id))
        const markdown = path ? documentTabId('markdown', path) : null
        if (markdown && isTabOpen(layout.value, markdown)) placeBeside(markdown, id)
        else layout.value = openTab(layout.value, id, true)
    }

    /** A document's version history, beside its markdown tab when that is open. */
    async function openHistory(path: string): Promise<boolean> {
        const id = documentTabId('history', path)
        const markdown = documentTabId('markdown', path)
        if (isTabOpen(layout.value, id) || !isTabOpen(layout.value, markdown))
            return open('history', path)
        if (!(await documents.open(path))) return false
        placeBeside(markdown, id)
        return true
    }

    /** A document's style, right after its markdown tab in that tab's group when it is open
     *  (sc-318), so the two share a pane rather than splitting the window. */
    async function openStyle(path: string): Promise<boolean> {
        const id = documentTabId('style', path)
        const markdown = documentTabId('markdown', path)
        if (isTabOpen(layout.value, id) || !isTabOpen(layout.value, markdown))
            return open('style', path)
        if (!(await load('style', path))) return false
        layout.value = openTab(focusTab(layout.value, markdown), id, true)
        return true
    }

    /** The resume guide (sc-299), beside `path`'s style tab when that is open. */
    function openGuide(path?: string) {
        if (isTabOpen(layout.value, GUIDE_TAB_ID))
            return void (layout.value = focusTab(layout.value, GUIDE_TAB_ID))
        const style = path ? documentTabId('style', path) : null
        if (style && isTabOpen(layout.value, style)) placeBeside(style, GUIDE_TAB_ID)
        else layout.value = openTab(layout.value, GUIDE_TAB_ID, true)
    }

    /** The work journal, read-only: focused wherever it is when already open. */
    function openJournal() {
        layout.value = isTabOpen(layout.value, JOURNAL_TAB_ID)
            ? focusTab(layout.value, JOURNAL_TAB_ID)
            : openTab(layout.value, JOURNAL_TAB_ID, true)
    }

    /** Another tab of `path` that shows its model, which keeps its edits when `id` closes. */
    const modelShownElsewhere = (id: string, path: string) =>
        MODEL_TAB_KINDS.some((kind) => {
            const other = documentTabId(kind, path)
            return other !== id && isTabOpen(layout.value, other)
        })

    /** The save shortcut on any tab of a document: its markdown, then its style, which a Style
     *  form's edits may need (RES-128). Both are tried, so a failed markdown save doesn't hold
     *  back the style's. False when a save failed. */
    async function save(id: string): Promise<boolean> {
        const tab = parseDocumentTabId(id)
        if (!tab || !needsModel(tab)) return true
        const doc = await documents.save(tab.path)
        const style = styles?.find(tab.path)?.dirty ? await styles.save(tab.path) : true
        return doc && style
    }

    /**
     * Before closing tab `id`, asks about the edits that would go with it. The markdown's go
     * only with the document's last tab, since the others still hold them; the style's go with
     * the Style tab, its only one. Resolves false when the user stays, or a save failed.
     */
    async function settle(id: string): Promise<boolean> {
        const tab = parseDocumentTabId(id)
        if (!tab || !needsModel(tab)) return true
        const styleDirty = tab.kind === 'style' && !!styles?.find(tab.path)?.dirty
        const docDirty = !!documents.find(tab.path)?.dirty && !modelShownElsewhere(id, tab.path)
        if (!styleDirty && !docDirty) return true
        layout.value = focusTab(layout.value, id)
        const name = nameOf(tab.path)
        const choice = await ask(
            styleDirty && docDirty
                ? t('composables.documentTabs.unsaved.both', { name })
                : styleDirty
                  ? t('composables.documentTabs.unsaved.style', { name })
                  : t('composables.documentTabs.unsaved.document', { name }),
        )
        if (!choice || choice === 'cancel') return false
        if (choice === 'discard') return true
        if (docDirty && !(await documents.save(tab.path))) return false
        return !styleDirty || !styles || styles.save(tab.path)
    }

    function drop(id: string) {
        layout.value = closeTab(layout.value, id)
        const tab = parseDocumentTabId(id)
        if (!tab || !needsModel(tab)) return
        if (tab.kind === 'style') styles?.close(tab.path)
        if (!hasModelTab(layout.value, tab.path)) documents.close(tab.path)
    }

    async function close(id: string): Promise<boolean> {
        if (!(await settle(id))) return false
        drop(id)
        return true
    }

    /** Follows a rename on disk: the tabs and the open model keep their place and edits.
     *  False, changing nothing, when `to` already has a tab. */
    function renamePath(from: string, to: string): boolean {
        if (PATH_TAB_KINDS.some((kind) => isTabOpen(layout.value, documentTabId(kind, to))))
            return false
        documents.rename(from, to)
        styles?.rename(from, to)
        layout.value = renameDocumentTabs(layout.value, from, to)
        if (styleFiles.value.has(from)) {
            setStyleMode(from, 'form')
            setStyleMode(to, 'file')
        }
        return true
    }

    function dropKinds(kinds: readonly DocumentTabKind[], path: string) {
        for (const kind of kinds) {
            const id = documentTabId(kind, path)
            if (isTabOpen(layout.value, id)) drop(id)
        }
    }

    /** Closes every tab of `path` without asking, for a file that was deleted. */
    const forget = (path: string) => dropKinds(PATH_TAB_KINDS, path)

    /** Closes the tabs showing a link that was removed from its application. */
    const forgetLink = (linkId: string) => dropKinds(LINK_TAB_KINDS, linkId)

    async function closeMany(ids: string[]) {
        for (const id of ids) if (!(await close(id))) return
    }

    /** Every document and style with unsaved edits, with how to save it and a tab that shows it. */
    function unsaved() {
        const folder = (path: string) => path.split('/').slice(0, -1).join('/')
        const tabOf = (path: string, kinds: DocumentTabKind[]) =>
            kinds.map((kind) => documentTabId(kind, path)).find((id) => isTabOpen(layout.value, id))
        return [
            ...documents.dirty.value.map((doc) => ({
                item: {
                    key: `markdown:${doc.path}`,
                    name: nameOf(doc.path),
                    detail: folder(doc.path),
                },
                message: t('composables.documentTabs.unsaved.document', {
                    name: nameOf(doc.path),
                }),
                save: () => documents.save(doc.path),
                tab: tabOf(doc.path, ['markdown', 'style', 'pdf', 'history']),
            })),
            ...(styles?.dirty.value ?? []).map((style) => ({
                item: {
                    key: `style:${style.path}`,
                    name: t('composables.documentTabs.title.style', { name: nameOf(style.path) }),
                    detail: folder(style.path),
                },
                message: t('composables.documentTabs.unsaved.style', {
                    name: nameOf(style.path),
                }),
                save: () => styles!.save(style.path),
                tab: tabOf(style.path, ['style']),
            })),
        ]
    }

    /**
     * Before leaving the page, which drops every open document. Two or more
     * unsaved are asked about together; one, or with no `askMany`, in turn.
     * False when the user stays or a save failed. A failed save leaves the ones
     * marked Discard as they were, since nothing was left behind.
     */
    async function confirmAll(): Promise<boolean> {
        const pending = unsaved()
        if (!askMany || pending.length < 2) {
            for (const { save, tab, message } of pending) {
                if (tab) layout.value = focusTab(layout.value, tab)
                const choice = await ask(message)
                if (!choice || choice === 'cancel') return false
                if (choice === 'save' && !(await save())) return false
            }
            return true
        }
        const answers = await askMany(pending.map((p) => p.item))
        if (!answers) return false
        for (const { item, save, tab } of pending) {
            if (answers[item.key] !== 'save' || (await save())) continue
            if (tab) layout.value = focusTab(layout.value, tab)
            return false
        }
        return true
    }

    return {
        layout,
        restored,
        skipRestore,
        focusedId,
        focused,
        dirtyIds,
        title,
        nameOf,
        styleModeOf,
        setStyleMode,
        restore,
        open,
        openPdf,
        openListing,
        openHistory,
        openStyle,
        openGuide,
        openJournal,
        close,
        closeMany,
        save,
        confirmAll,
        renamePath,
        forget,
        forgetLink,
        focus: (id: string) => (layout.value = focusTab(layout.value, id)),
        move: (id: string, to: TabPosition) => (layout.value = moveTab(layout.value, id, to)),
        moveGroup: (from: GroupRef, pane: number, index: number) =>
            (layout.value = moveTabGroup(layout.value, from, pane, index)),
        createGroup: (id: string) => (layout.value = createTabGroup(layout.value, id)),
        unsplit: () => (layout.value = unsplitPanes(layout.value)),
        splitRight: (id: string) => (layout.value = splitRightTab(layout.value, id)),
    }
}
