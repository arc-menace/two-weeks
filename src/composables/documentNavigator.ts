// The resume page's navigator (sc-255): a templates tab, and a documents tab with
// the active search's applications and their documents, then documents no application links. Pure
// apart from the per-machine view state, which is in localStorage like the layout.
import type { DocumentLinks } from './documentLinks'
import { persisted, storedRecord } from './persisted'
import type {
    ApplicationDocument,
    ApplicationTracker,
    ApplicationTrackerStatus,
    NavigatorFolder,
} from '../models'
import {
    currentStatus,
    isClosed,
    lastUpdated,
    statusPhase,
    type StatusKind,
} from '../shared/applicationStatus'
import {
    DOCUMENT_KINDS,
    templatesOf,
    type DocumentEntry,
    type DocumentKind,
} from '../shared/documents'
import { compareText, t } from '../i18n'

const NAME_ORDER: Intl.CollatorOptions = { numeric: true, sensitivity: 'base' }

const STORAGE_KEY = 'documentNavigator'

export type NavigatorView = {
    /** Tracker ids whose card is expanded. */
    expanded: string[]
    query: string
    onlyWithDocuments: boolean
    tab: NavigatorTab
    /** Top folders (`NAVIGATOR_SECTIONS`) and subfolders (`folderKey`) the user folded away. */
    collapsed: CollapseKey[]
    sort: NavigatorSort
    /** Hides rejected, withdrawn and ghosted applications. */
    hideClosed: boolean
}

export const NAVIGATOR_SORTS = ['name-asc', 'name-desc', 'updated', 'needs-work'] as const
export type NavigatorSort = (typeof NAVIGATOR_SORTS)[number]

/** Left padding for a row `depth` levels under its top folder, so the tree reads as nested. */
export const indent = (depth: number) => `${depth * 0.75}rem`

export type FolderKey = `folder:${string}`
/** A top folder's key or a subfolder's, for `collapsed`. */
export type CollapseKey = NavigatorSectionKey | FolderKey

/** A subfolder's key in `collapsed`, apart from the top folders'. */
export const folderKey = (id: string): FolderKey => `folder:${id}`

export const isFolderKey = (value: unknown): value is FolderKey =>
    typeof value === 'string' && value.startsWith('folder:') && value.length > 'folder:'.length

export type NavigatorTab = 'documents' | 'templates'

export const NAVIGATOR_SECTIONS = [
    'applications',
    'other',
    'resumeTemplates',
    'coverLetterTemplates',
] as const
export type NavigatorSectionKey = (typeof NAVIGATOR_SECTIONS)[number]

/** One row under a card: a resume folder document, a file link, or a link whose document is gone. */
export type NavigatorItem = {
    key: string
    name: string
    kind: DocumentKind | null
    /** The folder file, when the row is one. */
    entry: DocumentEntry | null
    /** The application's link, when the row comes from one. */
    link: ApplicationDocument | null
}

export type NavigatorCard = {
    tracker: ApplicationTracker
    items: NavigatorItem[]
    /** Newest of the application's and its documents' changes. */
    updated: number
    rank: number
    /** The application's current status, which `rank` is read from. */
    status: ApplicationTrackerStatus | null
}

export function parseNavigatorView(stored: unknown): NavigatorView {
    const value = storedRecord(stored)
    return {
        expanded: Array.isArray(value.expanded)
            ? value.expanded.filter((id): id is string => typeof id === 'string')
            : [],
        query: typeof value.query === 'string' ? value.query : '',
        onlyWithDocuments: value.onlyWithDocuments === true,
        tab: value.tab === 'templates' ? 'templates' : 'documents',
        collapsed: Array.isArray(value.collapsed)
            ? [
                  ...NAVIGATOR_SECTIONS.filter((k) => (value.collapsed as unknown[]).includes(k)),
                  ...new Set(value.collapsed.filter(isFolderKey)),
              ]
            : [],
        sort: NAVIGATOR_SORTS.includes(value.sort as NavigatorSort)
            ? (value.sort as NavigatorSort)
            : 'name-asc',
        hideClosed: value.hideClosed === true,
    }
}

let shared: NavigatorView | null = null

/** One copy for every caller, so it survives leaving the page. */
export function useNavigatorView() {
    return (shared ??= persisted(STORAGE_KEY, parseNavigatorView).value)
}

/** Templates by kind, the default first. */
export function navigatorTemplates(entries: readonly DocumentEntry[]) {
    return Object.fromEntries(
        DOCUMENT_KINDS.map((kind) => [kind, templatesOf(entries, kind)]),
    ) as Record<DocumentKind, DocumentEntry[]>
}

export function navigatorItems(tracker: ApplicationTracker, links: DocumentLinks): NavigatorItem[] {
    return tracker.documents.map((link) => {
        if (link.fileName)
            return {
                key: link.id,
                name: link.fileName,
                kind: link.kind,
                entry: null,
                link,
            }
        const entry = links.entryOf(link)
        return {
            key: link.id,
            name: entry?.name ?? t('composables.documentNavigator.missingDocument'),
            kind: link.kind,
            entry,
            link,
        }
    })
}

const queryWords = (query: string) => query.trim().toLowerCase().split(/\s+/).filter(Boolean)

export function matchesQuery(tracker: ApplicationTracker, query: string) {
    const words = queryWords(query)
    if (!words.length) return true
    const { jobTitle, company } = tracker.jobListing
    const text = `${jobTitle} ${company?.name ?? ''}`.toLowerCase()
    return words.every((w) => text.includes(w))
}

/**
 * Where a card sorts, lowest first: saved with nothing to send yet, then the
 * rest, then applied with its documents in, then the ones that are over. An
 * accepted one is over too: nothing more goes out for it.
 */
export function navigatorRank(kind: StatusKind | null, documentCount: number) {
    if (isClosed(kind)) return CLOSED_RANK
    if (kind === 'applied' && documentCount > 0) return 2
    if ((kind === null || statusPhase(kind) === 'unsent') && documentCount === 0) return 0
    return 1
}

const CLOSED_RANK = 3

/** Natural order, so "Resume 2" comes before "Resume 10". Called once per sort, not per pair. */
const byName = () => compareText(NAME_ORDER)

export const applicationName = (tracker: ApplicationTracker) =>
    tracker.jobListing.jobTitle.trim() || t('composables.documentNavigator.untitledApplication')

/** By name either way, else newest first; `needs-work` breaks ties by rank first. */
function compareBy<T>(
    sort: NavigatorSort,
    name: (item: T) => string,
    updated: (item: T) => number,
    rank: (item: T) => number = () => 0,
) {
    const names = byName()
    return (a: T, b: T) => {
        if (sort === 'name-asc') return names(name(a), name(b)) || updated(b) - updated(a)
        if (sort === 'name-desc') return names(name(b), name(a)) || updated(b) - updated(a)
        if (sort === 'needs-work') return rank(a) - rank(b) || updated(b) - updated(a)
        return updated(b) - updated(a) || names(name(a), name(b))
    }
}

/** A card before its status: the part neither the clock nor a search or sort changes. */
export type NavigatorCardBase = Pick<NavigatorCard, 'tracker' | 'items' | 'updated'>

/** Every application's documents and last change, in the trackers' order. */
export function cardBases(
    trackers: readonly ApplicationTracker[],
    links: DocumentLinks,
): NavigatorCardBase[] {
    return trackers.map((tracker) => {
        const items = navigatorItems(tracker, links)
        const updated = Math.max(
            lastUpdated(tracker),
            ...items.map((i) => i.entry?.modified.getTime() ?? 0),
        )
        return { tracker, items, updated }
    })
}

export type CurrentStatuses = ReadonlyMap<string, ApplicationTrackerStatus | null>

/** Each application's current status by tracker id; `previous` itself when none changed, so a clock tick that completes nothing changes nothing. */
export function currentStatuses(
    trackers: readonly ApplicationTracker[],
    { autoComplete, now }: { autoComplete: boolean; now: Date },
    previous?: CurrentStatuses,
): CurrentStatuses {
    const next = new Map(
        trackers.map((t) => [t.id, currentStatus(t.statuses, autoComplete, now)] as const),
    )
    const same =
        previous?.size === next.size &&
        [...next].every(([id, status]) => previous.has(id) && previous.get(id) === status)
    return same ? previous : next
}

/** The bases with their status and rank; a card of `previous` is kept when neither changed, so only a changed row redraws. */
export function applicationCards(
    bases: readonly NavigatorCardBase[],
    statuses: CurrentStatuses,
    previous: readonly NavigatorCard[] = [],
): NavigatorCard[] {
    const before = new Map(previous.map((card) => [card.tracker.id, card]))
    return bases.map((base) => {
        const status = statuses.get(base.tracker.id) ?? null
        // Read each time, since the store may change a status's kind in place.
        const rank = navigatorRank(status?.kind ?? null, base.items.length)
        const kept = before.get(base.tracker.id)
        // The same items array means the same base: `cardBases` makes a new one each time.
        if (kept?.items === base.items && kept.status === status && kept.rank === rank) return kept
        return { ...base, rank, status }
    })
}

/** `cards` filtered and sorted as the view says. */
export function shownCards(
    cards: readonly NavigatorCard[],
    view: Pick<NavigatorView, 'query' | 'onlyWithDocuments' | 'sort' | 'hideClosed'>,
): NavigatorCard[] {
    const shown = cards
        .filter((c) => matchesQuery(c.tracker, view.query))
        .filter((c) => !view.onlyWithDocuments || c.tracker.documents.length > 0)
        .filter((c) => !view.hideClosed || c.rank !== CLOSED_RANK)
    const company = (c: NavigatorCard) => c.tracker.jobListing.company?.name ?? ''
    const names = new Map(shown.map((c) => [c, `${applicationName(c.tracker)} ${company(c)}`]))
    return shown.sort(
        compareBy<NavigatorCard>(
            view.sort,
            (c) => names.get(c)!,
            (c) => c.updated,
            (c) => c.rank,
        ),
    )
}

/** Documents and loose files that are not a template and that no application links; `links` spans every search. */
export function otherDocuments(
    entries: readonly DocumentEntry[],
    links: DocumentLinks,
    view: Pick<NavigatorView, 'query' | 'sort'> = { query: '', sort: 'updated' },
): DocumentEntry[] {
    const words = queryWords(view.query)
    return entries
        .filter((e) => !e.template && !links.trackerOf(e.path))
        .filter((e) => words.every((w) => e.name.toLowerCase().includes(w)))
        .sort(
            compareBy<DocumentEntry>(
                view.sort,
                (e) => e.name,
                (e) => e.modified.getTime(),
            ),
        )
}

export type NavigatorFolderNode<T> = {
    folder: NavigatorFolder
    depth: number
    folders: NavigatorFolderNode<T>[]
    items: T[]
    /** Items here and in every subfolder. */
    count: number
}

export type NavigatorTreeLevel<T> = {
    folders: NavigatorFolderNode<T>[]
    items: T[]
    count: number
}

/**
 * Files already-sorted items into the section's folders, folders first by name.
 * An item whose folder is gone sits at the top. With `prune`, a folder with
 * nothing under it is left out, so a search shows only where matches are.
 */
export function navigatorTree<T>(
    folders: readonly NavigatorFolder[],
    items: readonly T[],
    folderOf: (item: T) => string | null,
    { sort, prune }: { sort: NavigatorSort; prune: boolean },
): NavigatorTreeLevel<T> {
    const live = new Set(folders.map((f) => f.id))
    const itemsIn = new Map<string | null, T[]>()
    for (const item of items) {
        const id = folderOf(item)
        const at = id && live.has(id) ? id : null
        const list = itemsIn.get(at)
        if (list) list.push(item)
        else itemsIn.set(at, [item])
    }
    const childrenOf = new Map<string | null, NavigatorFolder[]>()
    for (const f of folders) {
        const parent = f.parentId && live.has(f.parentId) ? f.parentId : null
        const list = childrenOf.get(parent)
        if (list) list.push(f)
        else childrenOf.set(parent, [f])
    }
    const order = sort === 'name-desc' ? -1 : 1
    const names = byName()
    const seen = new Set<string>()
    const level = (id: string | null, depth: number): NavigatorTreeLevel<T> => {
        const subfolders = (childrenOf.get(id) ?? [])
            .filter((f) => !seen.has(f.id) && seen.add(f.id))
            .sort((a, b) => order * names(a.name, b.name))
            .map((folder): NavigatorFolderNode<T> => ({
                folder,
                depth,
                ...level(folder.id, depth + 1),
            }))
            .filter((node) => !prune || node.count > 0)
        const here = itemsIn.get(id) ?? []
        return {
            folders: subfolders,
            items: here,
            count: here.length + subfolders.reduce((n, f) => n + f.count, 0),
        }
    }
    return level(null, 1)
}

/** Every subfolder key in a tree, for "Expand all" and "Collapse all". */
export function treeKeys<T>(level: NavigatorTreeLevel<T>): FolderKey[] {
    return level.folders.flatMap((node) => [folderKey(node.folder.id), ...treeKeys(node)])
}
