<template>
    <div ref="root" class="flex min-h-0 flex-1 flex-col gap-2">
        <PageTabs v-model="view.tab" :tabs="TABS" grow class="flex-none" />

        <NavigatorHeader
            :sortable="view.tab === 'documents'"
            :filtering="view.onlyWithDocuments || view.hideClosed"
            :disabled="busy"
            @collapse-all="collapseAll"
            @expand-all="expandAll"
            @sort="openSortMenu"
            @filter="openFilterMenu"
            @restore="emit('restoreDeleted')"
            @journal="emit('openJournal')"
        />

        <p v-if="error" role="alert" class="text-danger m-0 text-sm break-words">{{ error }}</p>

        <!-- Each top folder scrolls its own rows (NavigatorSection); the tab itself never
             scrolls. It runs into the panel's padding so the sections' bars sit there. -->
        <div
            v-if="view.tab === 'templates'"
            class="pe-bar-gap -me-3 flex min-h-0 flex-1 flex-col gap-2 overflow-hidden"
        >
            <div class="flex-none">
                <AppButton
                    variant="tonal"
                    size="small"
                    block
                    :disabled="busy"
                    @click="emit('importTemplate')"
                >
                    <IconPlus class="me-1.5 h-3 w-3" aria-hidden="true" />
                    {{ $t('resume.documentNavigator.importTemplate') }}
                </AppButton>
                <AppButton
                    variant="tonal"
                    size="small"
                    block
                    class="mt-1"
                    @click="emit('openGuide')"
                >
                    <IconCircleQuestion class="me-1.5 h-3 w-3" aria-hidden="true" />
                    {{ $t('resume.documentNavigator.resumeGuide') }}
                </AppButton>
            </div>
            <NavigatorSection
                v-for="kind in KINDS"
                :key="kind.value"
                :collapsed="isCollapsed(kind.section)"
                :animate="folding"
                :title="$t(kind.heading)"
                :count="loaded ? templates[kind.value].length : undefined"
                :add-label="$t(kind.add)"
                :disabled="busy"
                @update:collapsed="setCollapsed(kind.section, $event)"
                @add="emit('addTemplate', kind.value)"
            >
                <NavigatorRowsSkeleton v-if="reading" :count="2" :indent="indent(1)" />
                <p
                    v-else-if="loaded && !templates[kind.value].length"
                    class="text-ink-faint m-0 py-1 pe-2 text-xs"
                    :style="{ paddingInlineStart: indent(1) }"
                >
                    {{ $t(kind.empty) }}
                </p>
                <DocumentRow
                    v-for="(entry, i) in templates[kind.value]"
                    :key="entry.path"
                    :data-focus-row="entry.path"
                    :name="entry.name"
                    :display-name="templateName(entry)"
                    :kind="kind.value"
                    :label="i === 0 ? $t('resume.documentNavigator.defaultTemplate') : undefined"
                    :title="entry.path"
                    :preview-path="entry.path"
                    :active="entry.path === focusedPath"
                    :dirty="dirtyPaths.has(entry.path)"
                    :disabled="busy"
                    :renaming="renaming === entry.path"
                    :depth="1"
                    @open="emit('open', entry)"
                    @menu="openMenu($event, { entry, link: null })"
                    @rename="(name) => rename(entry, name)"
                    @cancel-rename="renaming = null"
                />
            </NavigatorSection>
        </div>

        <template v-else>
            <input
                v-model="view.query"
                type="search"
                class="text-ink bg-paper border-line w-full flex-none rounded-md border-[1px] border-solid px-2 py-1.5 text-sm"
                :placeholder="$t('resume.documentNavigator.search')"
                :aria-label="$t('resume.documentNavigator.search')"
            />
            <div class="pe-bar-gap -me-3 flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
                <NavigatorSection
                    :collapsed="isCollapsed('applications')"
                    :animate="folding"
                    :title="$t('resume.documentNavigator.applications')"
                    :count="appTree.count"
                    :add-label="$t('resume.documentNavigator.newFolderInApplications')"
                    :disabled="busy || !activeJobSearchId"
                    :dropping="drag.isDropTarget(APPLICATIONS_TOP)"
                    v-on="drag.listeners(APPLICATIONS_TOP)"
                    @update:collapsed="setCollapsed('applications', $event)"
                    @add="newFolder('applications', null)"
                >
                    <p
                        v-if="!applicationStore.activeApplicationTrackers.length"
                        class="text-ink-faint m-0 py-1 pe-2 text-sm"
                        :style="{ paddingInlineStart: indent(1) }"
                    >
                        {{ $t('resume.documentNavigator.noApplications') }}
                    </p>
                    <p
                        v-else-if="!cards.length"
                        class="text-ink-faint m-0 py-1 pe-2 text-sm"
                        :style="{ paddingInlineStart: indent(1) }"
                    >
                        {{ $t('resume.documentNavigator.noMatches') }}
                    </p>
                    <NavigatorFolderTree :level="appTree" :depth="1" :tree="appController">
                        <template #item="{ item: card, depth }">
                            <!-- A row of the section, and a list of its own for what is under it. -->
                            <div
                                :data-focus-row="card.tracker.id"
                                data-focus-list
                                class="flex flex-none flex-col"
                                v-on="
                                    drag.listeners({
                                        section: 'applications',
                                        folderId: card.tracker.folderId,
                                    })
                                "
                            >
                                <NavigatorApplicationRow
                                    :title="applicationName(card.tracker)"
                                    :company="companyOf(card.tracker)"
                                    :document-count="card.tracker.documents.length"
                                    :status="card.status"
                                    :expanded="isExpanded(card.tracker.id)"
                                    :depth="depth"
                                    :disabled="busy"
                                    @toggle="toggle(card.tracker.id)"
                                    @menu="openApplicationMenu($event, card.tracker)"
                                    @dragstart="
                                        drag.start(
                                            {
                                                section: 'applications',
                                                item: { type: 'application', id: card.tracker.id },
                                            },
                                            $event,
                                        )
                                    "
                                    @dragend="drag.end()"
                                />
                                <NavigatorReveal
                                    :open="isExpanded(card.tracker.id)"
                                    :animate="folding"
                                >
                                    <p
                                        v-if="!card.items.length && !card.tracker.questions.length"
                                        class="text-ink-faint m-0 py-1 pe-2 text-xs"
                                        :style="{ paddingInlineStart: indent(depth + 1) }"
                                    >
                                        {{ $t('resume.documentNavigator.noDocumentsLinked') }}
                                    </p>
                                    <DocumentRow
                                        v-for="item in card.items"
                                        :key="item.key"
                                        :data-focus-row="item.key"
                                        :name="item.name"
                                        :kind="item.kind"
                                        :title="
                                            item.entry?.path ?? item.link?.fileName ?? undefined
                                        "
                                        :active="!!item.entry && item.entry.path === focusedPath"
                                        :dirty="!!item.entry && dirtyPaths.has(item.entry.path)"
                                        :missing="!item.entry && !item.link?.fileName"
                                        :disabled="busy"
                                        :renaming="!!item.entry && renaming === item.entry.path"
                                        :notes="notesOf(item.link)"
                                        :depth="depth + 1"
                                        @open="openItem(item)"
                                        @menu="openMenu($event, { ...item, tracker: card.tracker })"
                                        @rename="(name) => item.entry && rename(item.entry, name)"
                                        @cancel-rename="renaming = null"
                                    >
                                        <template v-if="item.entry?.type === 'document'" #trailing>
                                            <PdfDragHandle
                                                class="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
                                                :path="item.entry.path"
                                                :tracker-id="card.tracker.id"
                                                :dirty="dirtyPaths.has(item.entry.path)"
                                                @save-pdf="
                                                    emit('savePdf', item.entry, card.tracker)
                                                "
                                            />
                                        </template>
                                    </DocumentRow>
                                    <!-- A question tab's path is the question's id, so focusedPath marks it too. -->
                                    <button
                                        v-for="question in card.tracker.questions"
                                        :key="question.id"
                                        :data-focus-row="question.id"
                                        type="button"
                                        class="flex min-w-0 cursor-pointer items-center gap-2 rounded-md border-0 border-s-[3px] border-solid py-1.5 pe-2 text-start text-sm disabled:cursor-default"
                                        :class="
                                            question.id === focusedPath
                                                ? 'bg-brand-50 border-brand-500 text-ink font-medium'
                                                : 'text-ink-soft hover:bg-paper border-transparent bg-transparent'
                                        "
                                        :style="{ paddingInlineStart: indent(depth + 1) }"
                                        :title="question.question"
                                        :aria-current="question.id === focusedPath || undefined"
                                        :disabled="busy"
                                        @click="emit('openQuestion', question.id)"
                                    >
                                        <IconCircleQuestion
                                            class="text-ink-faint h-3 w-3 flex-none"
                                            role="img"
                                            :aria-label="$t('resume.documentNavigator.question')"
                                        />
                                        <span class="min-w-0 flex-1 truncate">{{
                                            question.question
                                        }}</span>
                                        <span
                                            class="flex-none text-xs tabular-nums"
                                            :class="
                                                charactersOver(
                                                    question.answer,
                                                    question.characterLimit,
                                                )
                                                    ? 'text-danger'
                                                    : 'text-ink-faint'
                                            "
                                        >
                                            {{ questionCount(question) }}
                                        </span>
                                    </button>
                                </NavigatorReveal>
                            </div>
                        </template>
                    </NavigatorFolderTree>
                </NavigatorSection>

                <NavigatorSection
                    :collapsed="isCollapsed('other')"
                    :animate="folding"
                    :title="$t('resume.documentNavigator.otherDocuments')"
                    :count="loaded ? otherTree.count : undefined"
                    :add-label="$t('resume.documentNavigator.addToOther')"
                    :disabled="busy"
                    :dropping="drag.isDropTarget(OTHER_TOP)"
                    v-on="drag.listeners(OTHER_TOP)"
                    @update:collapsed="setCollapsed('other', $event)"
                    @add="openOtherAddMenu"
                >
                    <NavigatorRowsSkeleton v-if="reading" :count="3" :indent="indent(1)" />
                    <p
                        v-else-if="loaded && !otherTree.count && !otherTree.folders.length"
                        class="text-ink-faint m-0 py-1 pe-2 text-xs"
                        :style="{ paddingInlineStart: indent(1) }"
                    >
                        {{ $t('resume.documentNavigator.noOther') }}
                    </p>
                    <!-- Folders are known before the files, and would sit under the placeholders. -->
                    <NavigatorFolderTree
                        v-if="!reading"
                        :level="otherTree"
                        :depth="1"
                        :tree="otherController"
                    >
                        <template #item="{ item: entry, depth }">
                            <DocumentRow
                                :data-focus-row="entry.path"
                                :name="entry.name"
                                :kind="entry.kind"
                                :title="
                                    entry.type === 'markdown'
                                        ? $t('resume.documentNavigator.notADocument', {
                                              path: entry.path,
                                          })
                                        : entry.path
                                "
                                :active="entry.path === focusedPath"
                                :dirty="dirtyPaths.has(entry.path)"
                                :disabled="busy"
                                :renaming="renaming === entry.path"
                                :depth="depth"
                                draggable
                                v-on="
                                    drag.listeners({
                                        section: 'other',
                                        folderId: folderOfEntry(entry),
                                    })
                                "
                                @open="emit('open', entry)"
                                @menu="
                                    openMenu($event, {
                                        entry,
                                        link: null,
                                        movable: movingEntry(entry),
                                    })
                                "
                                @rename="(name) => rename(entry, name)"
                                @cancel-rename="renaming = null"
                                @dragstart="drag.start(movingEntry(entry), $event)"
                                @dragend="drag.end()"
                            />
                        </template>
                    </NavigatorFolderTree>
                </NavigatorSection>
            </div>
        </template>
        <ContextMenu ref="menu" />
        <!-- Native <dialog> like ConfirmDialog; closedby="any" adds closing on a click outside. -->
        <dialog
            ref="colorDialog"
            :aria-labelledby="titleId"
            closedby="any"
            class="bg-raised text-ink rounded-card shadow-card m-auto w-[min(22rem,90vw)] border-0 p-0 backdrop:bg-black/40"
            @close="afterFade(colorDialog, () => (coloring = null))"
        >
            <div class="flex flex-col gap-3 p-4">
                <h2 :id="titleId" class="text-ink m-0 text-base font-semibold">
                    {{ $t('resume.documentNavigator.folderColor') }}
                </h2>
                <ColorSwatches
                    :model-value="coloring?.color ?? null"
                    @update:model-value="setColor"
                />
                <div class="flex justify-end">
                    <AppButton variant="tonal" size="small" @click="colorDialog?.close()">{{
                        $t('common.done')
                    }}</AppButton>
                </div>
            </div>
        </dialog>
        <NavigatorMoveDialog :request="moveRequest" @move="finishMove" @close="moving = null" />
    </div>
</template>

<script setup lang="ts">
// The resume page's Documents panel (sc-255): a Documents tab, found by
// application rather than by file path, and a Templates tab (sc-269). Since sc-375
// it reads as a folder tree, with virtual subfolders under Applications and Other
// documents. The page does the file work; this emits what was picked and files
// things into folders through the folder store.
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import {
    applicationCards,
    applicationName,
    cardBases,
    currentStatuses,
    folderKey,
    indent,
    navigatorTemplates,
    navigatorTree,
    otherDocuments,
    shownCards,
    treeKeys,
    useNavigatorView,
    type CollapseKey,
    type CurrentStatuses,
    type NavigatorCard,
    type NavigatorSectionKey,
    type NavigatorSort,
} from '../../composables/documentNavigator'
import { afterFade } from '../../composables/afterFade'
import { focusRow, keepFocusOnMove, neighbourFocus, removeRow } from '../../composables/deleteFocus'
import { showFailure } from '../../composables/failureNotice'
import { ipcErrorMessage } from '../../composables/ipcError'
import { documentLinks } from '../../composables/documentLinks'
import { useSectionFold } from '../../composables/sectionFold'
import { t, type MessageKey } from '../../i18n'
import type {
    ApplicationDocument,
    ApplicationQuestion,
    ApplicationTracker,
    NavigatorFolder,
} from '../../models'
import {
    templateName,
    type DocumentEntry,
    type DocumentKind,
    type TemplateRole,
} from '../../shared/documents'
import {
    documentKey,
    MAX_FOLDER_DEPTH,
    folderDepth,
    type DocumentKey,
    type NavigatorFolderSection,
} from '../../shared/navigatorFolders'
import {
    useNavigatorDrag,
    useNavigatorMoves,
    type DropTarget,
    type MovingItem,
} from '../../composables/navigatorMoves'
import { useNow } from '../../composables/now'
import { useUserStore } from '../../store/user'
import { useApplicationStore } from '../../store/applications'
import { useCompanyStore } from '../../store/companies'
import { useJobSearchStore } from '../../store/jobSearches'
import { useNavigatorFolderStore } from '../../store/navigatorFolders'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import ColorSwatches from '../ui/ColorSwatches.vue'
import ContextMenu from '../ui/ContextMenu.vue'
import type { ContextMenuItem } from '../ui/contextMenuItem'
import { attachedLabels, sentLabel } from '../../shared/documentExport'
import { charactersOver, countAgainstLimit } from '../../shared/applicationQuestion'
import DocumentRow from './DocumentRow.vue'
import NavigatorApplicationRow from './NavigatorApplicationRow.vue'
import NavigatorFolderTree from './NavigatorFolderTree.vue'
import type { FolderTreeController } from './folderTreeController'
import NavigatorHeader from './NavigatorHeader.vue'
import NavigatorMoveDialog from './NavigatorMoveDialog.vue'
import type { MoveRequest } from './moveRequest'
import NavigatorSection from './NavigatorSection.vue'
import NavigatorReveal from './NavigatorReveal.vue'
import NavigatorRowsSkeleton from './NavigatorRowsSkeleton.vue'
import PdfDragHandle from './PdfDragHandle.vue'
import IconCircleQuestion from '../../assets/icons/circle-question.svg?component'
import IconPlus from '../../assets/icons/plus.svg?component'
import AppButton from '../ui/AppButton.vue'
import PageTabs from '../ui/PageTabs.vue'

// Names the dialog by its heading; useId since a page can mount more than one.
const titleId = useId()

const TABS = computed(
    () =>
        [
            { value: 'documents', label: t('resume.documentNavigator.tabs.documents') },
            { value: 'templates', label: t('resume.documentNavigator.tabs.templates') },
        ] as const,
)

// Keys, not text: each kind has whole sentences of its own, and the text is read at render.
const KINDS = [
    {
        value: 'resume',
        heading: 'resume.documentNavigator.kinds.resume.heading',
        add: 'resume.documentNavigator.kinds.resume.add',
        empty: 'resume.documentNavigator.kinds.resume.empty',
        section: 'resumeTemplates',
    },
    {
        value: 'cover-letter',
        heading: 'resume.documentNavigator.kinds.coverLetter.heading',
        add: 'resume.documentNavigator.kinds.coverLetter.add',
        empty: 'resume.documentNavigator.kinds.coverLetter.empty',
        section: 'coverLetterTemplates',
    },
] as const satisfies readonly {
    value: DocumentKind
    heading: MessageKey
    add: MessageKey
    empty: MessageKey
    section: NavigatorSectionKey
}[]

const SORTS: { value: NavigatorSort; label: MessageKey }[] = [
    { value: 'name-asc', label: 'resume.documentNavigator.sorts.nameAsc' },
    { value: 'name-desc', label: 'resume.documentNavigator.sorts.nameDesc' },
    { value: 'updated', label: 'resume.documentNavigator.sorts.updated' },
    { value: 'needs-work', label: 'resume.documentNavigator.sorts.needsWork' },
]

const APPLICATIONS_TOP: DropTarget = { section: 'applications', folderId: null }
const OTHER_TOP: DropTarget = { section: 'other', folderId: null }

const props = defineProps<{
    /** Null until the folder has been read. */
    entries: DocumentEntry[] | null
    focusedPath: string | null
    dirtyPaths: Set<string>
    error?: string | null
    busy?: boolean
}>()

type SettleFocus = (removed: boolean) => Promise<unknown>

const emit = defineEmits<{
    open: [entry: DocumentEntry]
    openFile: [link: ApplicationDocument]
    rename: [entry: DocumentEntry, name: string]
    reveal: [target: { entry: DocumentEntry } | { link: ApplicationDocument }]
    /** `settleFocus`, called once it is done, focuses the neighbour, or the row if it stayed. */
    unlink: [tracker: ApplicationTracker, link: ApplicationDocument, settleFocus: SettleFocus]
    delete: [entry: DocumentEntry, linked: boolean, settleFocus: SettleFocus]
    setTemplate: [entry: DocumentEntry, role: TemplateRole]
    addTemplate: [kind: DocumentKind]
    newFromTemplate: []
    /** sc-297: a resume built from the journal, for the application when given. */
    newWithAi: [tracker: ApplicationTracker | null]
    /** sc-293: "Tailor with AI" on a resume linked to an application. */
    tailor: [entry: DocumentEntry]
    newDocument: [tracker: ApplicationTracker, kind: DocumentKind]
    linkFile: [tracker: ApplicationTracker, kind: DocumentKind]
    openListing: [tracker: ApplicationTracker]
    openQuestion: [questionId: string]
    newQuestion: [tracker: ApplicationTracker]
    makeDocument: [entry: DocumentEntry]
    exportDocument: [entry: DocumentEntry]
    editStyle: [entry: DocumentEntry]
    importTemplate: []
    /** sc-299: the resume guide. */
    openGuide: []
    /** The work journal, read-only. */
    openJournal: []
    history: [entry: DocumentEntry]
    restoreDeleted: []
    /** sc-259: the document's saved PDF through a save dialog. */
    savePdf: [entry: DocumentEntry, tracker: ApplicationTracker]
    markSent: [tracker: ApplicationTracker, link: ApplicationDocument, sent: boolean]
    openSent: [link: ApplicationDocument]
}>()

const userStore = useUserStore()
const applicationStore = useApplicationStore()
const companyStore = useCompanyStore()
const jobSearchStore = useJobSearchStore()
const folderStore = useNavigatorFolderStore()
const deviceStore = useDeviceSettingsStore()
const view = useNavigatorView()

const entries = computed(() => props.entries ?? [])
/** The folder has been read, so an empty list means empty. */
const loaded = computed(() => props.entries !== null)
// A failed read leaves entries null for good, so the error ends the placeholders.
const reading = computed(() => !loaded.value && !props.error)
const templates = computed(() => navigatorTemplates(entries.value))
const activeJobSearchId = computed(() => jobSearchStore.activeJobSearchId)
// From the entries prop rather than the document store's, so the list and the links agree.
const links = computed(() => documentLinks(entries.value, applicationStore.applicationTrackers))
const now = useNow()
// Apart from `cards`, so a search keystroke or a new sort only filters and orders these.
const bases = computed(() => cardBases(applicationStore.activeApplicationTrackers, links.value))
// The clock is read here alone: a tick that completes no step hands back the same map, so nothing below runs.
const statuses = computed<CurrentStatuses>((previous) =>
    currentStatuses(
        applicationStore.activeApplicationTrackers,
        { autoComplete: userStore.autoCompleteStatuses, now: now.value },
        previous,
    ),
)
const allCards = computed<NavigatorCard[]>((previous) =>
    applicationCards(bases.value, statuses.value, previous),
)
const cards = computed(() => shownCards(allCards.value, view))
// One list per link, so a row's `notes` prop is the same array from render to render.
const notes = computed(() => {
    const byLink = new Map<string, string[]>()
    for (const tracker of applicationStore.activeApplicationTrackers) {
        // By application, since only files on the same one are told apart.
        const attached = attachedLabels(tracker.documents)
        for (const link of tracker.documents)
            byLink.set(
                link.id,
                [attached.get(link.id), link.sentAt && sentLabel(link.sentAt)].filter(
                    (n) => n != null,
                ),
            )
    }
    return byLink
})
const NO_NOTES: string[] = []
const notesOf = (link: ApplicationDocument | null) => (link && notes.value.get(link.id)) ?? NO_NOTES
const others = computed(() => otherDocuments(entries.value, links.value, view))

const appFolders = computed(() =>
    folderStore.folders.filter(
        (f) => f.section === 'applications' && f.jobSearchId === activeJobSearchId.value,
    ),
)
const otherFolders = computed(() => folderStore.folders.filter((f) => f.section === 'other'))
const foldersOf = (section: NavigatorFolderSection) =>
    section === 'applications' ? appFolders.value : otherFolders.value

/** Searching or filtering shows only the folders something matched in, all open. */
// The filters are about applications, so only the search narrows Other documents.
const searching = computed(() => !!view.query.trim())
const narrowed = computed(() => searching.value || view.onlyWithDocuments || view.hideClosed)
const applicationTree = (shown: readonly NavigatorCard[]) =>
    navigatorTree(appFolders.value, shown, (c) => c.tracker.folderId, {
        sort: view.sort,
        prune: narrowed.value,
    })
const appTree = computed(() => applicationTree(cards.value))

// By id first, then by path: a file filed before it had an id keeps its folder.
const documentFolders = computed(() => {
    const byKey = new Map<DocumentKey, string>()
    for (const f of otherFolders.value) for (const key of f.documents) byKey.set(key, f.id)
    return byKey
})
const folderOfEntry = (entry: DocumentEntry) =>
    (entry.id && documentFolders.value.get(documentKey(entry))) ||
    documentFolders.value.get(documentKey({ id: null, path: entry.path })) ||
    null
const otherTree = computed(() =>
    navigatorTree(otherFolders.value, others.value, folderOfEntry, {
        sort: view.sort,
        prune: searching.value,
    }),
)

// A delete's push can re-sort the rows after focus has moved on.
keepFocusOnMove([appTree, otherTree, templates])

const isCollapsed = (key: CollapseKey) => view.collapsed.includes(key)
// Only what the user opens or closes moves; a search opens its matches at once.
const { folding, fold } = useSectionFold(useTemplateRef<HTMLElement>('root'))
function setCollapsed(key: CollapseKey, collapsed: boolean) {
    void fold(() => {
        view.collapsed = collapsed
            ? [...new Set([...view.collapsed, key])]
            : view.collapsed.filter((k) => k !== key)
    })
}

const isExpanded = (id: string) => view.expanded.includes(id)
function toggle(id: string) {
    void fold(() => {
        view.expanded = isExpanded(id)
            ? view.expanded.filter((e) => e !== id)
            : [...view.expanded, id]
    })
}

/** The keys this tab folds: its top folders and, on Documents, every subfolder. */
function tabKeys(): CollapseKey[] {
    if (view.tab === 'templates') return KINDS.map((k) => k.section)
    return ['applications', 'other', ...treeKeys(appTree.value), ...treeKeys(otherTree.value)]
}

function collapseAll() {
    const keys = tabKeys()
    void fold(() => {
        view.collapsed = [...new Set([...view.collapsed, ...keys])]
        if (view.tab === 'documents') view.expanded = []
    })
}

function expandAll() {
    const keys = new Set(tabKeys())
    void fold(() => {
        view.collapsed = view.collapsed.filter((k) => !keys.has(k))
        if (view.tab === 'documents') view.expanded = cards.value.map((c) => c.tracker.id)
    })
}

function openSortMenu(event: MouseEvent) {
    void menu.value?.open(
        event,
        SORTS.map((s) => ({
            label: t(s.label),
            checked: view.sort === s.value,
            run: () => (view.sort = s.value),
        })),
    )
}

function openFilterMenu(event: MouseEvent) {
    void menu.value?.open(event, [
        {
            label: t('resume.documentNavigator.filters.onlyWithDocuments'),
            checked: view.onlyWithDocuments,
            run: () => (view.onlyWithDocuments = !view.onlyWithDocuments),
        },
        {
            label: t('resume.documentNavigator.filters.hideClosed'),
            checked: view.hideClosed,
            run: () => (view.hideClosed = !view.hideClosed),
        },
    ])
}

// Tight, since the row is narrow.
const questionCount = (q: ApplicationQuestion) =>
    countAgainstLimit(q.answer, q.characterLimit, true)

const companyOf = (t: ApplicationTracker) => companyStore.companyOf(t.jobListing.company)

function openItem(item: { entry: DocumentEntry | null; link: ApplicationDocument | null }) {
    if (item.entry) emit('open', item.entry)
    else if (item.link?.fileName) emit('openFile', item.link)
}

const renaming = ref<string | null>(null)

function rename(entry: DocumentEntry, name: string) {
    renaming.value = null
    emit('rename', entry, name)
}

const menu = useTemplateRef<InstanceType<typeof ContextMenu>>('menu')

type MenuTarget = {
    entry: DocumentEntry | null
    link: ApplicationDocument | null
    tracker?: ApplicationTracker
    /** Set on an Other documents row, which can be moved into a folder. */
    movable?: MovingItem
}

/** The row a menu was opened on. */
const rowOf = (event: MouseEvent) =>
    event.target instanceof Element ? event.target.closest('[data-focus-row]') : null

/**
 * The rows under Applications that go once `goes` says which links do: the links, then the
 * applications and folders the filter hides for having none left.
 */
function leavingRows(goes: (link: ApplicationDocument) => boolean): Set<string> {
    const leaving = new Set(
        cards.value.flatMap((c) => c.tracker.documents.filter(goes).map((link) => link.id)),
    )
    if (!view.onlyWithDocuments) return leaving
    const stays = (c: NavigatorCard) => c.tracker.documents.some((link) => !leaving.has(link.id))
    const folders = new Set(treeKeys(applicationTree(cards.value.filter(stays))))
    for (const c of cards.value) if (!stays(c)) leaving.add(c.tracker.id)
    for (const f of appFolders.value) if (!folders.has(folderKey(f.id))) leaving.add(f.id)
    return leaving
}

/**
 * Notes where `row` sits, for a delete or unlink that may be declined or fail. `goes` picks the
 * links that go with it: a delete unlinks every application, but only when the push lands.
 */
function focusAfter(
    row: Element | null,
    goes: (link: ApplicationDocument) => boolean,
    tracker?: ApplicationTracker,
): SettleFocus {
    const leaving = leavingRows(goes)
    const card = row?.parentElement?.closest('[data-focus-row]')
    const from = tracker && leaving.has(tracker.id) ? card : row
    const next = neighbourFocus(from, undefined, leaving)
    return async (removed) => {
        if (removed) return next()
        // Its buttons were disabled while the page's dialog closed, so they couldn't take focus back.
        await nextTick()
        return !!row && focusRow(row)
    }
}

function openMenu(event: MouseEvent, { entry, link, tracker, movable }: MenuTarget) {
    const items: ContextMenuItem[] = []
    const row = rowOf(event)
    // PDFs in the folder are read-only to the app (sc-145); a loose markdown file
    // only becomes a document (sc-316).
    const editable = entry?.type === 'document'
    const loose = entry?.type === 'markdown'
    if (editable && link && tracker && entry.kind === 'resume' && deviceStore.aiEnabled)
        items.push({ label: m('tailorWithAi'), ai: true, run: () => emit('tailor', entry) })
    if (editable || loose)
        items.push({ label: m('rename'), run: () => (renaming.value = entry.path) })
    if (entry) items.push({ label: m('showInExplorer'), run: () => emit('reveal', { entry }) })
    else if (link?.fileName)
        items.push({ label: m('showInExplorer'), run: () => emit('reveal', { link }) })
    if (loose) items.push({ label: m('makeDocument'), run: () => emit('makeDocument', entry) })
    if (editable && !entry.template)
        items.push({ label: m('makeTemplate'), run: () => emit('setTemplate', entry, 'template') })
    if (editable && entry.template && !isDefault(entry))
        items.push({
            label: m('makeDefaultTemplate'),
            run: () => emit('setTemplate', entry, 'default'),
        })
    if (editable && entry.template)
        items.push({ label: m('removeFromTemplates'), run: () => emit('setTemplate', entry, null) })
    if (editable) items.push({ label: m('versionHistory'), run: () => emit('history', entry) })
    if (editable) items.push({ label: m('editStyle'), run: () => emit('editStyle', entry) })
    if (editable) items.push({ label: m('export'), run: () => emit('exportDocument', entry) })
    if (editable && tracker)
        items.push({ label: m('savePdfAs'), run: () => emit('savePdf', entry, tracker) })
    if (link && tracker && (link.fileName || editable)) {
        if (link.sentCommit) items.push({ label: m('openSent'), run: () => emit('openSent', link) })
        items.push({
            label: link.sentAt ? m('markSentAgain') : m('markSent'),
            run: () => emit('markSent', tracker, link, true),
        })
        if (link.sentAt)
            items.push({ label: m('clearSent'), run: () => emit('markSent', tracker, link, false) })
    }
    if (link && tracker)
        items.push({
            label: m('unlink'),
            run: () =>
                emit(
                    'unlink',
                    tracker,
                    link,
                    focusAfter(row, (l) => l.id === link.id, tracker),
                ),
        })
    if (entry && movable) items.push(...moveToItems(movable, entry.name))
    if (editable || loose)
        items.push({
            label: t('common.delete'),
            run: () => {
                const goes = (l: ApplicationDocument) => links.value.entryOf(l)?.path === entry.path
                emit('delete', entry, !!link, focusAfter(row, goes, tracker))
            },
        })
    void menu.value?.open(event, items)
}

type MenuLabel<K = MessageKey> = K extends `resume.documentNavigator.menu.${infer L}` ? L : never
/** A context menu item's label. */
const m = (label: MenuLabel) => t(`resume.documentNavigator.menu.${label}`)

const isDefault = (entry: DocumentEntry) =>
    !!entry.kind && templates.value[entry.kind][0]?.path === entry.path

/** What an application's menu makes, ahead of attaching files. */
function newItems(tracker: ApplicationTracker): ContextMenuItem[] {
    return [
        { label: m('newResume'), run: () => emit('newDocument', tracker, 'resume') },
        ...aiItems(tracker),
        { label: m('newCoverLetter'), run: () => emit('newDocument', tracker, 'cover-letter') },
        { label: m('addQuestion'), run: () => emit('newQuestion', tracker) },
    ]
}

function openApplicationMenu(event: MouseEvent, tracker: ApplicationTracker) {
    void menu.value?.open(event, [
        ...newItems(tracker),
        { label: m('attachResume'), run: () => emit('linkFile', tracker, 'resume') },
        { label: m('attachCoverLetter'), run: () => emit('linkFile', tracker, 'cover-letter') },
        { label: m('jobDescription'), run: () => emit('openListing', tracker) },
        ...moveToItems(
            { section: 'applications', item: { type: 'application', id: tracker.id } },
            applicationName(tracker),
        ),
    ])
}

function openOtherAddMenu(event: MouseEvent) {
    void menu.value?.open(event, [
        { label: m('newFolder'), run: () => void newFolder('other', null) },
        { label: m('newFromTemplate'), run: () => emit('newFromTemplate') },
        ...aiItems(null),
    ])
}

/** "New resume with AI…", only while AI features are on. */
function aiItems(tracker: ApplicationTracker | null): ContextMenuItem[] {
    if (!deviceStore.aiEnabled) return []
    return [{ label: m('newResumeWithAi'), ai: true, run: () => emit('newWithAi', tracker) }]
}

// Folders: new, rename, color and delete.
const renamingFolder = ref<string | null>(null)
const coloring = ref<NavigatorFolder | null>(null)
const colorDialog = useTemplateRef<HTMLDialogElement>('colorDialog')
watch(coloring, (folder) => {
    if (folder && !colorDialog.value?.open) colorDialog.value?.showModal()
    else if (!folder && colorDialog.value?.open) colorDialog.value.close()
})
function folderError(err: unknown) {
    console.error('[navigator] folder change failed:', err)
    showFailure(ipcErrorMessage(err))
}

async function newFolder(section: NavigatorFolderSection, parentId: string | null) {
    const jobSearchId = section === 'applications' ? activeJobSearchId.value : null
    if (section === 'applications' && !jobSearchId) return
    try {
        const id = await folderStore.createFolder({
            section,
            jobSearchId,
            parentId,
            // Stored as the folder's name, so it is in the language of the day it was made.
            name: t('resume.documentNavigator.newFolderName'),
        })
        // Open the way down to it, so the name field is on screen.
        setCollapsed(section, false)
        if (parentId) setCollapsed(folderKey(parentId), false)
        renamingFolder.value = id
    } catch (err) {
        folderError(err)
    }
}

function folderMenu(folder: NavigatorFolder, event: MouseEvent) {
    const items: ContextMenuItem[] = []
    const row = rowOf(event)
    if (folderDepth(foldersOf(folder.section), folder.id) < MAX_FOLDER_DEPTH)
        items.push({ label: m('newFolder'), run: () => void newFolder(folder.section, folder.id) })
    items.push(
        { label: m('rename'), run: () => (renamingFolder.value = folder.id) },
        { label: m('color'), run: () => (coloring.value = folder) },
        ...moveToItems(
            { section: folder.section, item: { type: 'folder', id: folder.id } },
            folder.name,
        ),
        {
            label: t('common.delete'),
            run: () =>
                void removeRow(row, () => folderStore.deleteFolder(folder.id)).catch(folderError),
        },
    )
    void menu.value?.open(event, items)
}

function renameFolder(folder: NavigatorFolder, name: string) {
    renamingFolder.value = null
    void folderStore.updateFolder({ id: folder.id, name, color: folder.color }).catch(folderError)
}

function setColor(color: string | null) {
    const folder = coloring.value
    if (!folder) return
    coloring.value = { ...folder, color }
    void folderStore.updateFolder({ id: folder.id, name: folder.name, color }).catch(folderError)
}

// Dragging and "Move to…" share one set of rules, so the list never offers what a drop refuses.
const moves = useNavigatorMoves({
    foldersOf,
    sort: () => view.sort,
    movedInto: (folderId) => setCollapsed(folderKey(folderId), false),
    failed: folderError,
})
const drag = useNavigatorDrag(moves)

// Keyed as filed, so a file filed by path before it had an id moves from where it shows.
const movingEntry = (entry: DocumentEntry): MovingItem => ({
    section: 'other',
    item: { type: 'document', key: folderStore.filedKey(entry) },
})

// "Move to…" (sc-432): the same move without dragging, so it can be done from the keyboard.
const moving = ref<{ target: MovingItem; name: string } | null>(null)
// Recomputed while open, so an undo or a pushed change under the dialog shows in its list.
const moveRequest = computed<MoveRequest | null>(() => {
    if (!moving.value) return null
    const { target, name } = moving.value
    const topName = t(
        target.section === 'applications'
            ? 'resume.documentNavigator.applications'
            : 'resume.documentNavigator.otherDocuments',
    )
    return { name, topName, targets: moves.targets(target) }
})

/** "Move to…", only when there is somewhere other than where it is. */
function moveToItems(target: MovingItem, name: string): ContextMenuItem[] {
    if (!moves.targets(target).some((place) => !place.current)) return []
    return [{ label: m('moveTo'), run: () => (moving.value = { target, name }) }]
}

function finishMove(folderId: string | null) {
    const target = moving.value?.target
    moving.value = null
    if (target && moves.canMove(target, { section: target.section, folderId }))
        moves.move(target.item, folderId)
}

/** One top folder's tree: its state as getters, so the tree reads them live. */
function folderTreeController<T>(
    section: NavigatorFolderSection,
    keyOf: (item: T) => string,
): FolderTreeController<T> {
    return {
        keyOf,
        // Narrowed, a subfolder shows open so a match is never hidden in a closed one.
        isCollapsed: (id) =>
            isCollapsed(folderKey(id)) &&
            !(section === 'applications' ? narrowed.value : searching.value),
        setCollapsed: (id, collapsed) => setCollapsed(folderKey(id), collapsed),
        get animate() {
            return folding.value
        },
        get renamingId() {
            return renamingFolder.value
        },
        get dropTargetId() {
            return drag.dropFolderIn(section)
        },
        get disabled() {
            return !!props.busy
        },
        add: (folder) => void newFolder(section, folder.id),
        menu: folderMenu,
        rename: renameFolder,
        cancelRename: () => (renamingFolder.value = null),
        dragStart: (item, event) => drag.start({ section, item }, event),
        dragEnd: drag.end,
        dragOver: (folderId, event) => drag.over({ section, folderId }, event),
        dragLeave: (folderId, event) => drag.leave({ section, folderId }, event),
        drop: (folderId, event) => drag.drop({ section, folderId }, event),
    }
}

const appController = folderTreeController<(typeof cards.value)[number]>(
    'applications',
    (c) => c.tracker.id,
)
const otherController = folderTreeController<DocumentEntry>('other', (e) => e.path)
</script>
