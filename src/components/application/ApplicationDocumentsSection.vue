<template>
    <PaneSection :title="$t('application.documentsSection.title')">
        <!-- A kind is its name with one Add menu, and its links under it, so an
             empty kind is a single line rather than a heading over three buttons. -->
        <div ref="root" class="flex flex-col gap-1">
            <div
                v-for="kind in KINDS"
                :key="kind.value"
                data-focus-list
                class="flex min-w-0 flex-col"
            >
                <div class="flex min-h-7 items-center gap-2">
                    <h3 class="text-ink m-0 me-auto text-sm font-semibold">
                        {{ $t(kind.heading) }}
                    </h3>
                    <AppButton
                        v-if="kind.value === 'resume' && canTailorFromMaster"
                        variant="tonal"
                        size="small"
                        color="ai"
                        :title="$t('application.documentsSection.tailorTitle')"
                        :disabled="busy"
                        @click="tailorFromMaster"
                    >
                        <IconSparkles class="me-1.5 h-3 w-3" aria-hidden="true" />
                        {{ $t('application.documentsSection.tailor') }}
                    </AppButton>
                    <AppButton
                        data-focus-fallback
                        variant="tonal"
                        size="small"
                        :disabled="busy"
                        :aria-label="$t(kind.add)"
                        :popovertarget="`${popoverId}-${kind.value}`"
                        :style="{ anchorName: `--${popoverId}-${kind.value}` }"
                    >
                        <IconPlus class="me-1.5 h-3 w-3" aria-hidden="true" />
                        {{ $t('common.add') }}
                        <IconChevronDown class="ms-1.5 h-2.5 w-2.5" aria-hidden="true" />
                    </AppButton>
                    <AnchoredPopover
                        :id="`${popoverId}-${kind.value}`"
                        :ref="(el) => (menus[kind.value] = el as Menu)"
                        :anchor="`--${popoverId}-${kind.value}`"
                        align="right"
                        class="w-64 p-1"
                        @closed="picking = null"
                    >
                        <!-- The folder list takes the menu's place while picking. -->
                        <div
                            v-if="picking === kind.value"
                            :id="`${popoverId}-${kind.value}-files`"
                            tabindex="-1"
                            class="max-h-72 overflow-y-auto outline-none"
                        >
                            <p
                                v-if="folderError"
                                class="text-danger px-2 py-1.5 text-sm"
                                role="alert"
                            >
                                {{ folderError }}
                            </p>
                            <p v-else-if="!folderFiles" class="text-ink-faint px-2 py-1.5 text-sm">
                                {{ $t('common.loading') }}
                            </p>
                            <p
                                v-else-if="!folderFiles.length"
                                class="text-ink-faint px-2 py-1.5 text-sm"
                            >
                                {{ $t('application.documentsSection.noFolderDocuments') }}
                            </p>
                            <ul v-else class="m-0 flex list-none flex-col p-0">
                                <li v-for="file in folderFiles" :key="file">
                                    <button
                                        type="button"
                                        :class="MENU_ITEM"
                                        :title="file"
                                        :disabled="busy"
                                        @click="pick(kind.value, file)"
                                    >
                                        <span class="truncate">{{ file }}</span>
                                    </button>
                                </li>
                            </ul>
                        </div>
                        <div v-else role="menu" class="flex flex-col">
                            <button
                                type="button"
                                role="menuitem"
                                :class="MENU_ITEM"
                                @click="choose(kind.value, () => newDocument(kind.value))"
                            >
                                <IconPlus class="me-2 h-3 w-3 shrink-0" aria-hidden="true" />
                                {{ $t(kind.create) }}
                            </button>
                            <button
                                type="button"
                                role="menuitem"
                                :class="MENU_ITEM"
                                @click="choose(kind.value, () => linkFile(kind.value))"
                            >
                                <IconPaperclip class="me-2 h-3 w-3 shrink-0" aria-hidden="true" />
                                {{ $t('application.documentsSection.attachFile') }}
                            </button>
                            <button
                                type="button"
                                role="menuitem"
                                :class="MENU_ITEM"
                                @click="startPicking(kind.value)"
                            >
                                <IconFile class="me-2 h-3 w-3 shrink-0" aria-hidden="true" />
                                {{ $t('application.documentsSection.pickFromResumes') }}
                            </button>
                        </div>
                    </AnchoredPopover>
                </div>

                <ul class="m-0 flex min-w-0 list-none flex-col p-0">
                    <li
                        v-for="link in linksOf(kind.value)"
                        :key="link.id"
                        :data-focus-row="link.id"
                        class="flex min-w-0 items-start gap-2"
                    >
                        <IconFile
                            class="text-ink-faint mt-[0.4375rem] h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                        />
                        <div class="flex min-w-0 flex-1 flex-col py-1">
                            <button
                                v-if="isFound(link)"
                                type="button"
                                class="text-ink block min-w-0 cursor-pointer truncate border-none bg-transparent p-0 text-start text-sm hover:underline"
                                :title="targetOf(link)?.path ?? undefined"
                                :disabled="busy"
                                @click="open(link)"
                            >
                                {{ nameOf(link) }}
                            </button>
                            <span v-else class="text-ink-soft block min-w-0 truncate text-sm">
                                {{ nameOf(link) }}
                            </span>
                            <!-- Where it lives, when it was attached and went out, and the rarer actions as links. -->
                            <span class="text-ink-faint flex min-w-0 flex-wrap gap-x-1 text-xs">
                                <span>{{
                                    link.documentId
                                        ? $t('application.documentsSection.inResumeFolder')
                                        : $t('application.documentsSection.file')
                                }}</span>
                                <span v-if="attached.has(link.id)"
                                    >· {{ attached.get(link.id) }}</span
                                >
                                <span v-if="link.sentAt">· {{ sentLabel(link.sentAt) }}</span>
                                <span v-if="isMissing(link)" class="text-danger">
                                    ·
                                    {{
                                        link.fileName
                                            ? $t('application.documentsSection.fileNotFound')
                                            : $t('application.documentsSection.notInFolders')
                                    }}
                                </span>
                                <template v-if="isFound(link) && link.sentCommit">
                                    <span>·</span>
                                    <button
                                        type="button"
                                        :class="LINK"
                                        :disabled="busy"
                                        @click="open(link, true)"
                                    >
                                        {{ $t('application.documentsSection.openCurrent') }}
                                    </button>
                                </template>
                                <!-- Clearing works on a missing target too, since it only touches the link. -->
                                <template v-if="link.sentAt">
                                    <span>·</span>
                                    <button
                                        type="button"
                                        :class="LINK"
                                        :disabled="busy"
                                        @click="clearSent(link)"
                                    >
                                        {{ $t('application.documentsSection.clearSent') }}
                                    </button>
                                </template>
                            </span>
                        </div>

                        <span class="flex shrink-0 items-center">
                            <AppButton
                                v-if="canTailor(link)"
                                icon
                                variant="text"
                                size="small"
                                color="ai"
                                :aria-label="$t('application.documentsSection.tailor')"
                                :title="$t('application.documentsSection.tailor')"
                                :disabled="busy"
                                @click="tailor(link)"
                            >
                                <IconSparkles class="h-3.5 w-3.5" aria-hidden="true" />
                            </AppButton>
                            <AppButton
                                v-if="isFound(link)"
                                icon
                                variant="text"
                                size="small"
                                :aria-label="markSentLabel(link)"
                                :title="markSentLabel(link)"
                                :disabled="busy"
                                @click="markSent(link)"
                            >
                                <IconSend class="h-3.5 w-3.5" aria-hidden="true" />
                            </AppButton>
                            <AppButton
                                icon
                                variant="text"
                                size="small"
                                class="tw-delete"
                                :aria-label="$t('application.documentsSection.unlink')"
                                :title="$t('application.documentsSection.unlink')"
                                :disabled="busy"
                                @click="unlink(link)"
                            >
                                <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                            </AppButton>
                        </span>
                    </li>
                </ul>
            </div>
        </div>
        <p v-if="error" role="alert" class="text-danger mt-1 text-sm">{{ error }}</p>
        <NewApplicationDocumentDialog
            v-model="newOpen"
            :tracker="tracker"
            :kind="newKind"
            @created="openCreated"
        />
        <ConfirmDialog ref="confirmDialog" />
    </PaneSection>
</template>

<script setup lang="ts">
// Resumes and cover letters linked to an application: attached files, copied into the app (sc-335) and
// opened with the OS (a PDF in a Resumes page tab), or documents in the resume folder, opened on the Resumes
// page. Links write immediately; unlinking never touches the user's file.
import {
    computed,
    nextTick,
    onBeforeUnmount,
    onMounted,
    reactive,
    ref,
    useId,
    useTemplateRef,
    watch,
} from 'vue'
import { useRouter } from 'vue-router'

import AnchoredPopover from '../ui/AnchoredPopover.vue'
import ConfirmDialog from '../ui/ConfirmDialog.vue'
import NewApplicationDocumentDialog from '../resume/NewApplicationDocumentDialog.vue'
import PaneSection from '../ui/PaneSection.vue'
import IconChevronDown from '../../assets/icons/chevron-down.svg?component'
import IconFile from '../../assets/icons/file-lines.svg?component'
import IconPaperclip from '../../assets/icons/paperclip.svg?component'
import IconPlus from '../../assets/icons/plus.svg?component'
import IconSend from '../../assets/icons/paper-plane.svg?component'
import IconSparkles from '../../assets/icons/wand-magic-sparkles.svg?component'
import IconTrash from '../../assets/icons/trash.svg?component'
import { removeRowById } from '../../composables/deleteFocus'
import { ipcErrorMessage } from '../../composables/ipcError'
import { startTailoring } from '../../composables/resumeTailor'
import { t, type MessageKey } from '../../i18n'
import type {
    ApplicationDocument,
    ApplicationDocumentTarget,
    ApplicationTracker,
} from '../../models'
import { attachedLabels, sentLabel } from '../../shared/documentExport'
import { isPdfName, type DocumentFile, type DocumentKind } from '../../shared/documents'
import { sameValue } from '../../shared/sameValue'
import { APPLICATION_DOCUMENT_NAMES } from '../../shared/documentStarters'
import { useApplicationStore } from '../../store/applications'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import { useDocumentStore } from '../../store/documents'
import AppButton from '../ui/AppButton.vue'

type Menu = InstanceType<typeof AnchoredPopover> | null

const props = defineProps<{ tracker: ApplicationTracker }>()

const router = useRouter()
const applicationStore = useApplicationStore()
const documentStore = useDocumentStore()
const popoverId = `doc-add-${useId()}`

const MENU_ITEM =
    'text-ink hover:bg-surface flex w-full min-w-0 cursor-pointer items-center rounded-md border-none bg-transparent px-2 py-1.5 text-start text-sm disabled:cursor-default disabled:opacity-40'
const LINK =
    'text-brand-600 cursor-pointer border-none bg-transparent p-0 text-xs hover:underline disabled:cursor-default disabled:opacity-40'

// A whole message per kind for "Add …" and "New …", since a kind's noun can change the words around it.
const KINDS = [
    {
        value: 'resume',
        heading: 'application.documentsSection.kinds.resume.heading',
        add: 'application.documentsSection.kinds.resume.add',
        create: 'application.documentsSection.kinds.resume.new',
    },
    {
        value: 'cover-letter',
        heading: 'application.documentsSection.kinds.coverLetter.heading',
        add: 'application.documentsSection.kinds.coverLetter.add',
        create: 'application.documentsSection.kinds.coverLetter.new',
    },
] as const satisfies readonly {
    value: DocumentKind
    heading: MessageKey
    add: MessageKey
    create: MessageKey
}[]

const linksOf = (kind: DocumentKind) => props.tracker.documents.filter((d) => d.kind === kind)

const attached = computed(() => attachedLabels(props.tracker.documents))

// --- Where each link points ---------------------------------------------------

const targets = ref(new Map<string, ApplicationDocumentTarget>())

// Only the latest request's reply counts: an older one can land after a newer, or after the last link went.
let requests = 0

async function resolve() {
    const trackerId = props.tracker.id
    const request = ++requests
    // Most applications link nothing, and every open one asks on each window focus.
    if (!props.tracker.documents.length) {
        if (targets.value.size) targets.value = new Map()
        return
    }
    try {
        const found = await window.api.resolveApplicationDocuments(trackerId)
        if (request !== requests || trackerId !== props.tracker.id) return
        const unchanged =
            found.length === targets.value.size &&
            found.every((target) => sameValue(target, targets.value.get(target.id)))
        // The same answer keeps the old map, so a focus that found nothing new renders nothing.
        if (!unchanged) targets.value = new Map(found.map((target) => [target.id, target]))
    } catch (err) {
        error.value = ipcErrorMessage(err)
    }
}

watch(
    () => `${props.tracker.id}:${props.tracker.documents.map((d) => d.id).join(',')}`,
    () => void resolve(),
    { immediate: true },
)

// A resume folder document moved or deleted in another app shows as missing when the user comes back.
const onFocus = () => void resolve()
onMounted(() => window.addEventListener('focus', onFocus))
onBeforeUnmount(() => window.removeEventListener('focus', onFocus))

const targetOf = (link: ApplicationDocument) => targets.value.get(link.id)
const isFound = (link: ApplicationDocument) => !!targetOf(link)?.path
const isMissing = (link: ApplicationDocument) => !!targetOf(link) && !targetOf(link)?.path

function nameOf(link: ApplicationDocument) {
    const target = targetOf(link)
    if (target?.name) return target.name
    if (link.fileName) return link.fileName
    return target ? t('application.documentsSection.missingDocument') : '…'
}

// --- Actions ----------------------------------------------------------------

const busy = ref(false)
const error = ref<string | null>(null)

watch(
    () => props.tracker.id,
    () => (error.value = null),
)

async function run(action: () => Promise<unknown>) {
    if (busy.value) return false
    busy.value = true
    error.value = null
    try {
        await action()
        return true
    } catch (err) {
        error.value = ipcErrorMessage(err)
        return false
    } finally {
        busy.value = false
    }
}

function linkFile(kind: DocumentKind) {
    return run(() => applicationStore.linkApplicationFile(props.tracker.id, kind))
}

const confirmDialog = useTemplateRef<InstanceType<typeof ConfirmDialog>>('confirmDialog')

/** Asks before overwriting a sent mark, since there is no undo for what went out. */
async function confirmSentChange(link: ApplicationDocument, again: boolean) {
    if (!link.sentAt) return true
    const params = { name: nameOf(link), sent: sentLabel(link.sentAt) }
    const copy = link.sentCommit ? 'withCopy' : 'dateOnly'
    return (
        (await confirmDialog.value?.ask(
            again
                ? {
                      title: t('application.documentsSection.confirmMarkAgain.title'),
                      message: t(`application.documentsSection.confirmMarkAgain.${copy}`, params),
                      confirm: t('application.documentsSection.markSentAgain'),
                  }
                : {
                      title: t('application.documentsSection.confirmClear.title'),
                      message: t(`application.documentsSection.confirmClear.${copy}`, params),
                      confirm: t('application.documentsSection.clearSent'),
                      danger: true,
                  },
        )) ?? false
    )
}

/** Keeps the document's saved version on the link. Leaving the Resumes page saved or dropped any edits. */
async function markSent(link: ApplicationDocument) {
    if (!(await confirmSentChange(link, true))) return
    return run(() => applicationStore.setApplicationDocumentSent(props.tracker.id, link.id, true))
}

const markSentLabel = (link: ApplicationDocument) =>
    link.sentAt
        ? t('application.documentsSection.markSentAgain')
        : t('application.documentsSection.markSent')

async function clearSent(link: ApplicationDocument) {
    if (!(await confirmSentChange(link, false))) return
    return run(() => applicationStore.setApplicationDocumentSent(props.tracker.id, link.id, false))
}

const root = useTemplateRef<HTMLElement>('root')

function unlink(link: ApplicationDocument) {
    return removeRowById(root.value, link.id, () =>
        run(() => applicationStore.unlinkApplicationDocument(props.tracker.id, link.id)),
    )
}

/** A sent document opens as it was sent (sc-259) unless `current`. */
async function open(link: ApplicationDocument, current = false) {
    const path = targetOf(link)?.path
    if (!path) return
    if (link.sentCommit && !current) {
        await router.push({ path: '/resumes', query: { openSent: link.id } })
        return
    }
    if (link.documentId) {
        await router.push({ path: '/resumes', query: { open: path } })
        return
    }
    // A PDF opens in a read-only tab (sc-300).
    if (isPdfName(path)) {
        await router.push({ path: '/resumes', query: { openLinked: link.id } })
        return
    }
    if (!(await run(() => window.api.openApplicationFile(link.id)))) await resolve()
}

// --- Tailor with AI (sc-293) ---------------------------------------------------

const deviceStore = useDeviceSettingsStore()

/** A resume in the resume folder, so its chat can tailor it. */
const canTailor = (link: ApplicationDocument) =>
    deviceStore.aiEnabled && link.kind === 'resume' && !!link.documentId && isFound(link)

/**
 * No resume folder resume is linked, so tailoring starts from a copy of the master.
 * A link counts until it resolves as missing, so one that is there doesn't flash the button.
 */
const canTailorFromMaster = computed(
    () =>
        deviceStore.aiEnabled &&
        !linksOf('resume').some((link) => link.documentId && !isMissing(link)),
)

function tailor(link: ApplicationDocument) {
    const path = targetOf(link)?.path
    if (path) void startOn(path)
}

const tailorFromMaster = () => startOn(null)

/** Runs on the Resumes page, where the document's chat is; `path` null copies the master here first. */
function startOn(path: string | null) {
    const trackerId = props.tracker.id
    return run(() =>
        startTailoring(
            { trackerId, path },
            {
                create: async (id) => {
                    const file = await applicationStore.createApplicationDocument({
                        applicationTrackerId: id,
                        kind: 'resume',
                        name: APPLICATION_DOCUMENT_NAMES.resume,
                        // The default resume template is the master the chat and claim check read.
                        sourcePath: null,
                        via: 'tailor',
                    })
                    return file.path
                },
                open: (to) => router.push({ path: '/resumes', query: { tailor: to } }),
            },
        ),
    )
}

// --- The Add menu -------------------------------------------------------------

const menus = reactive<Partial<Record<DocumentKind, Menu>>>({})
/** The kind whose menu shows the resume folder's documents. */
const picking = ref<DocumentKind | null>(null)

function choose(kind: DocumentKind, action: () => unknown) {
    menus[kind]?.hide()
    action()
}

// --- New from a template or another application's document ---------------------

const newOpen = ref(false)
const newKind = ref<DocumentKind>('resume')

function newDocument(kind: DocumentKind) {
    newKind.value = kind
    newOpen.value = true
}

// Linked already; it opens in a tab on the Resumes page.
function openCreated(file: DocumentFile) {
    void router.push({ path: '/resumes', query: { open: file.path } })
}

// --- Pick from the resume folder ----------------------------------------------

const folderFiles = ref<string[] | null>(null)
const folderError = ref<string | null>(null)

async function startPicking(kind: DocumentKind) {
    picking.value = kind
    folderError.value = null
    // The clicked item is gone, so focus would drop out of the menu and Escape couldn't hand it back.
    const focusList = async () => {
        await nextTick()
        const list = document.getElementById(`${popoverId}-${kind}-files`)
        const idle = document.activeElement === document.body || document.activeElement === list
        if (idle) (list?.querySelector<HTMLElement>('button:enabled') ?? list)?.focus()
    }
    void focusList()
    try {
        folderFiles.value = await documentStore.documentPaths()
    } catch (err) {
        folderError.value = ipcErrorMessage(err)
    }
    await focusList()
}

async function pick(kind: DocumentKind, path: string) {
    menus[kind]?.hide()
    await run(() =>
        applicationStore.linkApplicationDocument({
            applicationTrackerId: props.tracker.id,
            kind,
            path,
        }),
    )
}
</script>

<style scoped>
.tw-delete:not(:disabled):hover {
    color: var(--color-danger);
}
</style>
