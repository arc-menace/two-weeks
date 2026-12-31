<template>
    <ResumeWorkspace
        ref="workspace"
        :tools="tools"
        :checking="checking"
        :document-open="!tabs.restored.value || !!tabs.focusedId.value"
        @recheck="checkTools"
    >
        <template #navigator>
            <DocumentNavigator
                :entries="entries"
                :focused-path="focusedPath"
                :dirty-paths="dirtyPaths"
                :error="actionError ?? indexError"
                :busy="busy"
                @open="openEntry"
                @open-file="openLinkedFile"
                @rename="rename"
                @reveal="reveal"
                @unlink="unlink"
                @delete="remove"
                @set-template="setTemplate"
                @add-template="addTemplate"
                @new-from-template="newFromTemplateOpen = true"
                @new-with-ai="newWithAi"
                @tailor="(entry) => void show(tailor(entry.path))"
                @new-document="newDocument"
                @link-file="linkFile"
                @open-listing="openListing"
                @make-document="makeDocument"
                @export-document="exportDocument"
                @edit-style="(entry) => void show(tabs.openStyle(entry.path))"
                @import-template="importTemplate"
                @open-guide="void show(tabs.openGuide())"
                @open-journal="void show(tabs.openJournal())"
                @history="(entry) => void show(tabs.openHistory(entry.path))"
                @restore-deleted="restoreDeletedDialog?.open()"
                @save-pdf="(entry, tracker) => savePdf(entry.path, tracker.id)"
                @mark-sent="markSent"
                @open-sent="(link) => void show(tabs.open('sent', link.id))"
                @open-question="(id) => void show(tabs.open('question', id))"
                @new-question="newQuestion"
            />
        </template>
        <template #notices>
            <p
                v-if="documentError"
                role="alert"
                class="text-danger bg-card rounded-card shadow-card m-0 mb-page-gap px-4 py-2 text-sm"
            >
                {{ $t('pages.resumes.openDocumentError', { error: documentError }) }}
            </p>
            <p
                v-if="styleError"
                role="alert"
                class="text-danger bg-card rounded-card shadow-card m-0 mb-page-gap px-4 py-2 text-sm"
            >
                {{ $t('pages.resumes.openStyleError', { error: styleError }) }}
            </p>
            <p
                v-if="exportNotice"
                role="status"
                class="bg-card rounded-card shadow-card m-0 mb-page-gap flex items-center gap-2 px-4 py-2 text-sm"
            >
                <span class="flex-1">{{ exportNotice }}</span>
                <button
                    type="button"
                    class="text-ink-soft hover:text-ink -me-1 cursor-pointer rounded-md border-0 bg-transparent p-1.5"
                    :aria-label="$t('pages.resumes.dismiss')"
                    @click="exportNotice = null"
                >
                    <IconXmark class="h-4 w-4" aria-hidden="true" />
                </button>
            </p>
            <p
                v-if="historyNotice"
                role="status"
                class="bg-card rounded-card shadow-card m-0 mb-page-gap flex items-center gap-2 px-4 py-2 text-sm"
            >
                <span class="flex-1">{{ historyNotice }}</span>
                <button
                    type="button"
                    class="text-ink-soft hover:text-ink -me-1 cursor-pointer rounded-md border-0 bg-transparent p-1.5"
                    :aria-label="$t('pages.resumes.dismiss')"
                    @click="historyNotice = null"
                >
                    <IconXmark class="h-4 w-4" aria-hidden="true" />
                </button>
            </p>
        </template>
        <DocumentTabs
            ref="documentTabs"
            class="min-h-0 flex-1"
            :folder="folder"
            @save-pdf="(path) => savePdf(path, documentStore.links.trackerOf(path)?.id ?? null)"
            @discard-build="discardBuild"
        />
    </ResumeWorkspace>
    <UnsavedChangesDialog ref="unsaved" />
    <UnsavedDocumentsDialog ref="unsavedMany" />
    <ConfirmDialog ref="confirm" />
    <NewDefaultDialog ref="newDefault" />
    <NewQuestionDialog ref="newQuestionDialog" />
    <ImportTemplateDialog ref="importTemplateDialog" @installed="openCreated" />
    <ExportFontsDialog ref="exportFontsDialog" />
    <RestoreDeletedDialog ref="restoreDeletedDialog" @restored="openCreated" />
    <NewFromTemplateDialog
        v-model="newFromTemplateOpen"
        :dirty-paths="dirtyPaths"
        @created="openCreated"
    />
    <ResumeBuildDialog
        v-model="buildOpen"
        :tracker-id="buildFor"
        :dirty-paths="dirtyPaths"
        @created="onBuilt"
    />
    <NewApplicationDocumentDialog
        v-model="newForOpen"
        :tracker="newFor.tracker"
        :kind="newFor.kind"
        :dirty-paths="dirtyPaths"
        @created="openCreated"
    />
</template>

<script setup lang="ts">
import {
    computed,
    defineAsyncComponent,
    onBeforeUnmount,
    onMounted,
    onUnmounted,
    ref,
    useTemplateRef,
    watch,
} from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import IconXmark from '../assets/icons/xmark.svg?component'
import ConfirmDialog from '../components/ui/ConfirmDialog.vue'
import EditorSkeleton from '../components/layout/EditorSkeleton.vue'
import DocumentNavigator from '../components/resume/DocumentNavigator.vue'
import NewApplicationDocumentDialog from '../components/resume/NewApplicationDocumentDialog.vue'
import NewDefaultDialog from '../components/resume/NewDefaultDialog.vue'
import NewQuestionDialog from '../components/resume/NewQuestionDialog.vue'
import NewFromTemplateDialog from '../components/resume/NewFromTemplateDialog.vue'
import ResumeBuildDialog from '../components/resume/ResumeBuildDialog.vue'
import ImportTemplateDialog from '../components/resume/ImportTemplateDialog.vue'
import ExportFontsDialog from '../components/resume/ExportFontsDialog.vue'
import ResumeWorkspace from '../components/resume/ResumeWorkspace.vue'
import UnsavedDocumentsDialog from '../components/resume/UnsavedDocumentsDialog.vue'
import RestoreDeletedDialog from '../components/resume/RestoreDeletedDialog.vue'
import UnsavedChangesDialog from '../components/ui/UnsavedChangesDialog.vue'
import { ipcErrorMessage } from '../composables/ipcError'
import { formatNumber, t, tm } from '../i18n'
import { useOpenFolder, type OpenQuery } from '../composables/openFolder'
import { useResumeLayout } from '../composables/resumeLayout'
import { useShortcuts } from '../composables/shortcuts'
import type { ApplicationDocument, ApplicationTracker } from '../models'
import {
    isPdfName,
    templateName,
    type DocumentEntry,
    type DocumentFile,
    type DocumentKind,
    type TemplateRole,
} from '../shared/documents'
import { useApplicationStore } from '../store/applications'
import { useDocumentStore } from '../store/documents'
import { useUserStore } from '../store/user'
import type { RenderToolStatus, RenderToolsStatus } from '../shared/render'
import type { ResumeBuildResult } from '../shared/resumeBuild'
import { until } from '../composables/until'

const isLinkedPdf = (link: ApplicationDocument) => !!link.fileName && isPdfName(link.fileName)

// Monaco is large; it loads with the tabs, not at startup.
const DocumentTabs = defineAsyncComponent({
    loader: () => import('../components/resume/DocumentTabs.vue'),
    loadingComponent: EditorSkeleton,
    // Mounted at once and timed by its own reveal, which continues the page skeleton's.
    delay: 0,
})

const route = useRoute()
const router = useRouter()
const tools = ref<RenderToolsStatus | null>(null)
const checking = ref(false)

// Main runs the check fresh on every ask, so Check again picks up a tools:fetch.
async function checkTools() {
    checking.value = true
    try {
        tools.value = await window.api.getRenderToolsStatus()
    } catch (err) {
        const failed: RenderToolStatus = { ok: false, error: ipcErrorMessage(err) }
        tools.value = { pandoc: failed, typst: failed }
    } finally {
        checking.value = false
    }
}

const applicationStore = useApplicationStore()
const documentStore = useDocumentStore()
const userStore = useUserStore()
/** Why the last navigator action failed; the folder's own read error shows when there is none. */
const actionError = ref<string | null>(null)
const busy = ref(false)

/** Runs one navigator action. The document store rereads the folder after its own
 *  writes. False when it failed. */
async function run(action: () => Promise<unknown>): Promise<boolean> {
    if (busy.value) return false
    busy.value = true
    actionError.value = null
    // Its store write rereads the index, which a stale read error would otherwise outlast.
    folder.indexError.value = null
    try {
        await action()
        return true
    } catch (err) {
        actionError.value = ipcErrorMessage(err)
        return false
    } finally {
        busy.value = false
    }
}

const confirm = useTemplateRef<InstanceType<typeof ConfirmDialog>>('confirm')
const newDefault = useTemplateRef<InstanceType<typeof NewDefaultDialog>>('newDefault')
const unsaved = useTemplateRef<InstanceType<typeof UnsavedChangesDialog>>('unsaved')
const unsavedMany = useTemplateRef<InstanceType<typeof UnsavedDocumentsDialog>>('unsavedMany')

/** "Delete document?"'s message: whole sentences, each its own message, joined. */
function deleteMessage(entry: DocumentEntry, linked: number, unsaved: boolean) {
    return [
        t('pages.resumes.deleteDocument.trash', { name: entry.name }),
        linked
            ? t('pages.resumes.deleteDocument.unlinked', { count: formatNumber(linked) }, linked)
            : '',
        unsaved ? t('pages.resumes.deleteDocument.unsavedLost') : '',
    ]
        .filter(Boolean)
        .join(' ')
}

const layout = useResumeLayout()
const folder = useOpenFolder(window.api, {
    autoRender: () => layout.autoRender,
    ask: async (message) => {
        const choice = await unsaved.value?.ask(message, { offerAlways: false })
        return choice === 'alwaysSave' ? 'save' : (choice ?? null)
    },
    askMany: async (items) => (await unsavedMany.value?.ask(items)) ?? null,
    pickSuccessor: async ({ entry, others, action, linked, unsaved }) => {
        const isDefault = t(
            entry.kind === 'cover-letter'
                ? 'pages.resumes.defaultTemplate.coverLetter'
                : 'pages.resumes.defaultTemplate.resume',
        )
        const ask =
            action === 'delete'
                ? {
                      title: t('pages.resumes.deleteDocument.title'),
                      message: deleteMessage(entry, linked, unsaved),
                      confirm: t('common.delete'),
                  }
                : {
                      title: t('pages.resumes.removeFromTemplates.title'),
                      message: t('pages.resumes.removeFromTemplates.message', {
                          name: templateName(entry),
                      }),
                      confirm: t('common.remove'),
                  }
        return (
            (await newDefault.value?.ask({
                ...ask,
                message: `${ask.message} ${isDefault}`,
                options: others.map((o) => ({ value: o.path, label: templateName(o) })),
            })) ?? null
        )
    },
    confirmRemove: async ({ entry, linked, unsaved }) =>
        (await confirm.value?.ask({
            title: t('pages.resumes.deleteDocument.title'),
            message: deleteMessage(entry, linked, unsaved),
            confirm: t('common.delete'),
            danger: true,
        })) ?? false,
    confirmSave: async (name) =>
        (await confirm.value?.ask({
            title: t('pages.resumes.saveFirst.title'),
            message: t('pages.resumes.saveFirst.message', { name }),
            confirm: t('common.save'),
        })) ?? false,
})
const { documents, styles, tabs, entries, indexError, dirtyPaths } = folder
// A file that wouldn't open, else one an outside change couldn't reread (sc-698).
const documentError = computed(() => documents.openError.value ?? folder.readErrors.value.document)
const styleError = computed(() => styles.openError.value ?? folder.readErrors.value.style)

const workspace = useTemplateRef<InstanceType<typeof ResumeWorkspace>>('workspace')

/** Opens something picked in the panel, which a narrow window shows in the panel's place. Not when it
 *  answers false: a failed open's error shows above the panel. */
async function show<T>(opening: T): Promise<Awaited<T>> {
    const opened = await opening
    if (opened !== false) workspace.value?.showDocument()
    return opened
}
const openCreated = (file: DocumentFile) => show(folder.openCreated(file))

watch(
    () => layout.autoRender,
    (on) => on && documents.renderOutOfDate(),
)

const importTemplateDialog =
    useTemplateRef<InstanceType<typeof ImportTemplateDialog>>('importTemplateDialog')

const restoreDeletedDialog =
    useTemplateRef<InstanceType<typeof RestoreDeletedDialog>>('restoreDeletedDialog')

const importTemplate = () =>
    run(async () => {
        await importTemplateDialog.value?.start()
    })
const exportFontsDialog =
    useTemplateRef<InstanceType<typeof ExportFontsDialog>>('exportFontsDialog')

/** Asks about licensed fonts first when the export would pack any (sc-417). */
const exportDocument = (entry: DocumentEntry) =>
    run(async () => {
        const licensed = await window.api.exportLicensedFonts(entry.path)
        let include = false
        if (licensed.length) {
            const remembered = userStore.user?.exportLicensedFonts ?? false
            const answer = await exportFontsDialog.value?.ask(licensed, remembered)
            if (!answer) return
            include = answer.include
            if (include !== remembered)
                // Only a preference; the export goes ahead either way.
                await userStore
                    .updateUser({ exportLicensedFonts: include })
                    .catch((err) => console.error('[export] could not remember the choice:', err))
        }
        await documentStore.exportDocument(entry.path, include)
    })

const makeDocument = (entry: DocumentEntry) => run(() => show(folder.makeDocument(entry)))

/** A linked PDF opens in a tab (sc-300); other files with the OS. */
function openLinkedFile(link: ApplicationDocument) {
    if (isLinkedPdf(link)) return show(tabs.open('linked', link.id))
    return run(() => window.api.openApplicationFile(link.id))
}
async function unlink(
    tracker: ApplicationTracker,
    link: ApplicationDocument,
    settleFocus: (removed: boolean) => Promise<unknown>,
) {
    const unlinked = await run(async () => {
        await applicationStore.unlinkApplicationDocument(tracker.id, link.id)
        tabs.forgetLink(link.id)
    })
    await settleFocus(unlinked)
}

const setTemplate = (entry: DocumentEntry, role: TemplateRole) =>
    run(() => folder.setTemplate(entry, role))

const exportNotice = ref<string | null>(null)

function savePdf(path: string, trackerId: string | null) {
    return run(async () => {
        const name = await folder.withSaved(path, () => window.api.savePdfAs(path, trackerId))
        if (name) exportNotice.value = t('pages.resumes.savedPdf', { name })
    })
}

/** Keeps the document's saved version on the link, so the application opens what was sent. */
function markSent(tracker: ApplicationTracker, link: ApplicationDocument, sent: boolean) {
    const path = documentStore.links.entryOf(link)?.path
    return run(async () => {
        const mark = () => applicationStore.setApplicationDocumentSent(tracker.id, link.id, sent)
        if (!path || !sent) return mark()
        return folder.withSaved(path, mark)
    })
}

const linkFile = (tracker: ApplicationTracker, kind: DocumentKind) =>
    run(() => applicationStore.linkApplicationFile(tracker.id, kind))

// From an application: `?open=<path>` for a linked document, `?openLinked=<link id>`
// for a linked PDF file, `?openSent=<link id>` for the version it was sent as,
// `?openQuestion=<question id>` for an application question (sc-429), `?tailor=<path>`
// for "Tailor with AI" on a linked resume (sc-293). Taken off the route once read, so a
// reload doesn't open or run them again.
function takeOpenQuery(): { query: OpenQuery; tailor: string | null } {
    const { open, openLinked, openSent, openQuestion, tailor } = route.query
    const query: OpenQuery = {}
    if (typeof open === 'string') query.open = open
    if (typeof openLinked === 'string') query.openLinked = openLinked
    if (typeof openSent === 'string') query.openSent = openSent
    if (typeof openQuestion === 'string') query.openQuestion = openQuestion
    const tailorPath = typeof tailor === 'string' ? tailor : null
    if (Object.keys(query).length || tailorPath)
        void router.replace({
            query: {
                ...route.query,
                open: undefined,
                openLinked: undefined,
                openSent: undefined,
                openQuestion: undefined,
                tailor: undefined,
            },
        })
    return { query, tailor: tailorPath }
}

const newQuestionDialog =
    useTemplateRef<InstanceType<typeof NewQuestionDialog>>('newQuestionDialog')

/** "Add question" on an application's card: asks for the text, then opens it to answer. */
async function newQuestion(tracker: ApplicationTracker) {
    const question = await newQuestionDialog.value?.ask()
    if (!question) return
    try {
        const id = await applicationStore.createApplicationQuestion({
            applicationTrackerId: tracker.id,
            question,
        })
        await show(tabs.open('question', id))
    } catch (err) {
        actionError.value = ipcErrorMessage(err)
    }
}

const newFromTemplateOpen = ref(false)
const newForOpen = ref(false)
/** The application "New resume" / "New cover letter" was picked on. */
const newFor = ref<{ tracker: ApplicationTracker | null; kind: DocumentKind }>({
    tracker: null,
    kind: 'resume',
})

function newDocument(tracker: ApplicationTracker, kind: DocumentKind) {
    newFor.value = { tracker, kind }
    newForOpen.value = true
}

const buildOpen = ref(false)
/** The application "New resume with AI" was picked on, if any. */
const buildFor = ref<string | null>(null)
const documentTabs = useTemplateRef<{
    startBuild: (path: string, message: string) => Promise<boolean>
    startTailor: (path: string) => Promise<void>
}>('documentTabs')

/** Aborted as the page goes, so an AI run stops waiting for the tabs. */
const unmounted = new AbortController()

/** The tabs load with Monaco, after the page. Undefined when the page goes first. */
async function loadedTabs() {
    // Asks for a method because Vue points the ref at the loading skeleton first.
    const loaded = await until(() => !!documentTabs.value?.startTailor, unmounted.signal)
    return loaded ? documentTabs.value : undefined
}

/** "Tailor with AI" (sc-293): the document's tab and chat open, and the run starts there. */
async function tailor(path: string) {
    return (await loadedTabs())?.startTailor(path)
}

function newWithAi(tracker: ApplicationTracker | null) {
    buildFor.value = tracker?.id ?? null
    buildOpen.value = true
}

/** The new resume opens with its chat, whose first message builds it (sc-297). */
async function onBuilt({ file, message }: ResumeBuildResult) {
    await openCreated(file)
    await (await loadedTabs())?.startBuild(file.path, message)
}

/** "Discard" on a built resume: the same delete, and confirmation, as the panel's. */
function discardBuild(path: string) {
    const entry = entries.value?.find((e) => e.type === 'document' && e.path === path)
    if (entry) void remove(entry)
}

/** The guide's and journal's paths are no document's, so they mark no row. */
const focusedPath = computed(() => {
    const focused = tabs.focused.value
    return focused && focused.kind !== 'guide' && focused.kind !== 'journal' ? focused.path : null
})

/** Beside the focused markdown tab, so the two can be read side by side. */
function openListing(tracker: ApplicationTracker) {
    const focused = tabs.focused.value
    void show(tabs.openListing(tracker.id, focused?.kind === 'markdown' ? focused.path : undefined))
}

async function openEntry(entry: DocumentEntry) {
    if (entry.type === 'markdown') {
        const yes = await confirm.value?.ask({
            title: t('pages.resumes.makeDocument.title'),
            message: t('pages.resumes.makeDocument.message', { name: entry.name }),
            confirm: t('pages.resumes.makeDocument.confirm'),
        })
        if (yes) await makeDocument(entry)
        return
    }
    void show(tabs.open(entry.type === 'document' ? 'markdown' : 'file', entry.path))
}

const rename = (entry: DocumentEntry, name: string) => run(() => folder.rename(entry, name))

function reveal(target: { entry: DocumentEntry } | { link: ApplicationDocument }) {
    return run(() =>
        'entry' in target
            ? window.api.showDocumentInFolder(target.entry.path)
            : window.api.showApplicationFile(target.link.id),
    )
}

/** `settleFocus` is the navigator's; a delete from elsewhere has no row to move on from. */
async function remove(
    entry: DocumentEntry,
    _linked?: boolean,
    settleFocus?: (removed: boolean) => Promise<unknown>,
) {
    let removed = false
    await run(async () => {
        removed = await folder.remove(entry)
    })
    await settleFocus?.(removed)
}

const addTemplate = (kind: DocumentKind) => run(() => show(folder.addTemplate(kind)))

useShortcuts({
    'documents.save': () => {
        const id = tabs.focusedId.value
        if (id) void tabs.save(id)
    },
})

/** False when the user stays, or a save failed and its error needs to stay on screen. */
const confirmLeave = () => tabs.confirmAll()

// Closing the window: Electron cancels the unload and main asks (see main.ts).
function onBeforeUnload(event: BeforeUnloadEvent) {
    if (documents.dirty.value.length || styles.dirty.value.length) event.preventDefault()
}

/** The folder's history started over (sc-155); main hands the notice out once. */
const historyNotice = ref<string | null>(null)
async function takeHistoryNotice() {
    try {
        const notice = await window.api.takeHistoryNotice()
        if (notice) historyNotice.value = tm(notice)
    } catch (err) {
        // Logged, not shown: missing the notice loses nothing in the folder.
        console.error('[resumes] history notice not read:', err)
    }
}

let stopListening: (() => void)[] = []

onBeforeRouteLeave(confirmLeave)
onMounted(() => {
    void checkTools()
    const { query, tailor: tailorPath } = takeOpenQuery()
    void folder.startUp(query).then(() => (tailorPath ? tailor(tailorPath) : undefined))
    void takeHistoryNotice()
    window.addEventListener('beforeunload', onBeforeUnload)
    stopListening = [
        // Another program, or the CLI, changed the folder (sc-146).
        window.api.onDataChanged((changes) => {
            if (changes.documents?.length) folder.folderChanged(changes.documents)
        }),
        window.api.onHistoryReset(() => void takeHistoryNotice()),
    ]
})
onBeforeUnmount(() => {
    unmounted.abort()
    window.removeEventListener('beforeunload', onBeforeUnload)
    stopListening.forEach((stop) => stop())
})
// After the children's own unmount hooks, which a parent's onBeforeUnmount precedes: the
// tabs park each AI chat with its document's text first (sc-427).
onUnmounted(() => folder.dispose())
</script>
