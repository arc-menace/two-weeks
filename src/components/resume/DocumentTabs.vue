<template>
    <TabArea
        ref="area"
        v-bind="$attrs"
        :layout="tabs.layout.value"
        :actions="actions"
        :dirty-ids="tabs.dirtyIds.value"
        :title="tabTitle"
        :tooltip="tabTooltip"
        :min-pane-width="MIN_CONTENT_WIDTH"
    >
        <template #tab-icon="{ id }">
            <component
                :is="TAB_ICONS[kindOf(id)!]"
                v-if="kindOf(id)"
                class="me-1 h-3 w-3 flex-none opacity-70"
                aria-hidden="true"
            />
        </template>
        <template #tab-actions="{ id }">
            <span
                v-if="unseenIds.has(id)"
                class="bg-ai-text h-2 w-2 flex-none rounded-full"
                role="status"
                :title="$t('resume.documentTabs.aiReplied')"
                :aria-label="$t('resume.documentTabs.aiReplied')"
            />
        </template>
        <template #body="{ id }">
            <JobDescriptionView v-if="kindOf(id) === 'listing'" :tracker-id="pathOf(id)" />
            <GuideView v-else-if="kindOf(id) === 'guide'" />
            <JournalView v-else-if="kindOf(id) === 'journal'" />
            <QuestionView
                v-else-if="kindOf(id) === 'question'"
                :question-id="pathOf(id)"
                :draft="questionDrafts.get(pathOf(id))"
                :chat="questionChats.get(pathOf(id))"
                :chat-open="aiEnabled ? layout.chatOpen : undefined"
                @toggle-chat="layout.chatOpen = !layout.chatOpen"
                @open-listing="(trackerId) => tabs.openListing(trackerId)"
            />
            <PdfFilePreview
                v-else-if="kindOf(id) === 'file'"
                :view-key="id"
                :load="() => api.readPdf(pathOf(id))"
                :version="fileVersions.get(pathOf(id)) ?? 0"
            />
            <LinkedPdfPreview
                v-else-if="kindOf(id) === 'linked'"
                :view-key="id"
                :link-id="pathOf(id)"
            />
            <PdfFilePreview
                v-else-if="kindOf(id) === 'sent'"
                :view-key="id"
                :load="() => loadSent(pathOf(id))"
                :label="
                    sentLink(pathOf(id))?.sentAt
                        ? sentLabel(sentLink(pathOf(id))!.sentAt!)
                        : undefined
                "
            />
            <template v-else-if="documents.find(pathOf(id))">
                <div v-if="kindOf(id) === 'markdown'" class="flex h-full min-h-0 flex-col">
                    <DocumentHeader
                        :read-kind="() => documentKind(pathOf(id))"
                        :has-details="hasDetails"
                        :has-listing="!!trackerFor(pathOf(id))"
                        :chat-open="aiEnabled ? layout.chatOpen : undefined"
                        @toggle-chat="layout.chatOpen = !layout.chatOpen"
                        @format="(format) => editors.get(pathOf(id))?.format(format)"
                        @lines="(format) => editors.get(pathOf(id))?.formatLines(format)"
                        @link="editors.get(pathOf(id))?.insertLink()"
                        @insert="(snippet) => editors.get(pathOf(id))?.insertBlock(snippet.body)"
                        @insert-details="insertDetails(pathOf(id))"
                        @open-pdf="void tabs.openPdf(pathOf(id))"
                        @open-listing="openListing(pathOf(id))"
                        @open-history="void tabs.openHistory(pathOf(id))"
                        @open-style="void tabs.openStyle(pathOf(id))"
                    >
                        <template #status>
                            <span
                                v-if="status(pathOf(id))"
                                class="truncate"
                                :class="
                                    status(pathOf(id))!.error ? 'text-danger' : 'text-ink-faint'
                                "
                                :title="status(pathOf(id))!.text"
                                role="status"
                            >
                                {{ status(pathOf(id))!.text }}
                            </span>
                        </template>
                        <template #save>
                            <DocumentSaveButton
                                :dirty="tabs.dirtyIds.value.has(id)"
                                :saving="saving(pathOf(id))"
                                @save="void tabs.save(id)"
                            />
                        </template>
                    </DocumentHeader>
                    <DocumentDiskNotice
                        :doc="documents.find(pathOf(id))!"
                        :comparing="isComparing(pathOf(id))"
                        @update:comparing="(on) => setComparing(pathOf(id), on)"
                        @keep-mine="documents.keepMine(pathOf(id))"
                        @take-theirs="documents.takeTheirs(pathOf(id))"
                        @save="void documents.save(pathOf(id))"
                        @save-as="(to) => void folder.saveAs(pathOf(id), to)"
                    />
                    <TemplateChangesBanner
                        :key="`${pathOf(id)}#${bannerReads.get(pathOf(id)) ?? 0}`"
                        :doc="documents.find(pathOf(id))!"
                        :style-dirty="!!styles.find(pathOf(id))?.dirty"
                        :style-busy="styleBusy.has(pathOf(id))"
                        @save="void documents.save(pathOf(id))"
                        @update-style="(update) => void updateStyle(pathOf(id), update)"
                    />
                    <ResumeBuildBanner
                        v-if="builds.has(documents.find(pathOf(id))!.model)"
                        @discard="emit('discardBuild', pathOf(id))"
                        @keep="builds.delete(documents.find(pathOf(id))!.model)"
                    />
                    <ProposalBar
                        v-if="proposedFor(pathOf(id), 'document')"
                        v-model:side-by-side="layout.proposalSideBySide"
                        :stale="!!proposedFor(pathOf(id), 'document')!.stale.length"
                        :editing="editingUnderReview.document.has(pathOf(id))"
                        :busy="chatOf(pathOf(id))!.status.value === 'replying'"
                        @update:editing="(on) => setEditingUnderReview(pathOf(id), on)"
                        @accept-all="chatOf(pathOf(id))!.acceptAll()"
                        @reject-all="chatOf(pathOf(id))!.rejectAll()"
                    />
                    <DocumentDetailsPanel
                        v-if="!isComparing(pathOf(id))"
                        :doc="documents.find(pathOf(id))!"
                    />
                    <DocumentDiff
                        v-if="isComparing(pathOf(id))"
                        class="min-h-0 flex-1"
                        :original="documents.find(pathOf(id))!.conflict!"
                        :model="documents.find(pathOf(id))!.model"
                    />
                    <ProposalDiff
                        v-else-if="reviewing(pathOf(id))"
                        class="min-h-0 flex-1"
                        :model="documents.find(pathOf(id))!.model"
                        :proposed="proposedFor(pathOf(id), 'document')!"
                        :side-by-side="layout.proposalSideBySide"
                        :busy="chatOf(pathOf(id))!.status.value === 'replying'"
                        @accept="(hunk) => chatOf(pathOf(id))?.acceptHunk('document', hunk)"
                        @reject="(hunk) => chatOf(pathOf(id))?.rejectHunk('document', hunk)"
                    />
                    <!-- Kept while comparing or reviewing, so the editor's view state lives. -->
                    <div
                        v-show="!isComparing(pathOf(id)) && !reviewing(pathOf(id))"
                        class="min-h-0 flex-1"
                    >
                        <MarkdownEditor
                            :ref="editorRef(pathOf(id))"
                            :model="documents.find(pathOf(id))!.model"
                            :read-only="
                                chatOf(pathOf(id))?.status.value === 'replying' ||
                                !!tailorOf(pathOf(id))?.locked.value
                            "
                        />
                    </div>
                    <ResumeChatPanel
                        v-if="aiEnabled && layout.chatOpen && chatOf(pathOf(id))"
                        :chat="chatOf(pathOf(id))!"
                        :linked="!!trackerFor(pathOf(id))"
                        :shorten-to="shortenTo(pathOf(id))"
                        :claim-check="claimChecks.get(documents.find(pathOf(id))!.model)"
                        reviewable
                        :tailor="tailorOf(pathOf(id))"
                        @hide="layout.chatOpen = false"
                    />
                </div>
                <DocumentHistoryView
                    v-else-if="kindOf(id) === 'history'"
                    :path="pathOf(id)"
                    :model="documents.find(pathOf(id))!.model"
                    :dirty="documents.find(pathOf(id))!.dirty"
                    @restored="void folder.restored(pathOf(id))"
                />
                <template v-else-if="kindOf(id) === 'style'">
                    <div v-if="styles.find(pathOf(id))" class="flex h-full min-h-0 flex-col">
                        <StyleHeader
                            :dirty="styles.find(pathOf(id))!.dirty"
                            :busy="styleBusy.has(pathOf(id))"
                            :mode="tabs.styleModeOf(pathOf(id))"
                            :resettable="styleForms.get(pathOf(id))?.resettable"
                            :can-reset="styleForms.get(pathOf(id))?.canReset"
                            @update:mode="(mode) => tabs.setStyleMode(pathOf(id), mode)"
                            @replace="void replaceStyle(pathOf(id))"
                            @reset="styleForms.get(pathOf(id))?.reset()"
                            @guide="tabs.openGuide(pathOf(id))"
                        >
                            <template #status>
                                <span
                                    v-if="styleStatus(pathOf(id))"
                                    class="truncate"
                                    :class="
                                        styleStatus(pathOf(id))!.error
                                            ? 'text-danger'
                                            : 'text-ink-faint'
                                    "
                                    :title="styleStatus(pathOf(id))!.text"
                                    role="status"
                                >
                                    {{ styleStatus(pathOf(id))!.text }}
                                </span>
                            </template>
                            <template #save>
                                <DocumentSaveButton
                                    :dirty="tabs.dirtyIds.value.has(id)"
                                    :saving="saving(pathOf(id))"
                                    @save="void tabs.save(id)"
                                />
                            </template>
                        </StyleHeader>
                        <DocumentDiskNotice
                            :doc="styles.find(pathOf(id))!"
                            :comparing="isComparingStyle(pathOf(id))"
                            :replaced-by="replacedBy(pathOf(id))"
                            @update:comparing="(on) => setComparingStyle(pathOf(id), on)"
                            @keep-mine="styles.keepMine(pathOf(id))"
                            @take-theirs="styles.takeTheirs(pathOf(id))"
                        />
                        <ProposalBar
                            v-if="proposedFor(pathOf(id), 'style')"
                            v-model:side-by-side="layout.proposalSideBySide"
                            :stale="!!proposedFor(pathOf(id), 'style')!.stale.length"
                            :editing="editingUnderReview.style.has(pathOf(id))"
                            for-style
                            :busy="chatOf(pathOf(id))!.status.value === 'replying'"
                            @update:editing="(on) => setEditingUnderReview(pathOf(id), on, 'style')"
                            @accept-all="chatOf(pathOf(id))!.acceptAll()"
                            @reject-all="chatOf(pathOf(id))!.rejectAll()"
                        />
                        <DocumentDiff
                            v-if="isComparingStyle(pathOf(id))"
                            class="min-h-0 flex-1"
                            :original="styles.find(pathOf(id))!.conflict!"
                            :model="styles.find(pathOf(id))!.model"
                        />
                        <ProposalDiff
                            v-else-if="reviewing(pathOf(id), 'style')"
                            class="min-h-0 flex-1"
                            :model="styles.find(pathOf(id))!.model"
                            :proposed="proposedFor(pathOf(id), 'style')!"
                            :side-by-side="layout.proposalSideBySide"
                            :busy="chatOf(pathOf(id))!.status.value === 'replying'"
                            @accept="(hunk) => chatOf(pathOf(id))?.acceptHunk('style', hunk)"
                            @reject="(hunk) => chatOf(pathOf(id))?.rejectHunk('style', hunk)"
                        />
                        <StyleForm
                            v-if="
                                tabs.styleModeOf(pathOf(id)) === 'form' &&
                                !isComparingStyle(pathOf(id)) &&
                                !reviewing(pathOf(id), 'style')
                            "
                            :ref="styleFormRef(pathOf(id))"
                            class="min-h-0 flex-1"
                            :doc="documents.find(pathOf(id))!"
                            :look="styles.find(pathOf(id))!"
                            :page-limit="userStore.user?.resumeValidation?.maxPages"
                            @rerender="documents.rerender(pathOf(id))"
                        />
                        <!-- Kept while the form shows, so the editor's view state lives. -->
                        <div
                            v-show="
                                tabs.styleModeOf(pathOf(id)) === 'file' &&
                                !isComparingStyle(pathOf(id)) &&
                                !reviewing(pathOf(id), 'style')
                            "
                            class="min-h-0 flex-1"
                        >
                            <StyleEditor
                                :ref="styleEditorRef(pathOf(id))"
                                :model="styles.find(pathOf(id))!.model"
                                :read-only="chatOf(pathOf(id))?.status.value === 'replying'"
                            />
                        </div>
                    </div>
                </template>
                <RenderPreview
                    v-else
                    :doc="documents.find(pathOf(id))!"
                    :api="api"
                    :validation="userStore.user?.resumeValidation"
                    :keywords="listingSkills(pathOf(id))"
                    :save-error="saveError(pathOf(id))"
                    @rerender="documents.rerender(pathOf(id), true)"
                    @go-to-line="(line) => goToLine(pathOf(id), line)"
                    @go-to-style-line="(line) => goToStyleLine(pathOf(id), line)"
                >
                    <template #export>
                        <button
                            type="button"
                            :class="TOOL_BUTTON"
                            :title="$t('resume.documentTabs.savePdfAs')"
                            :aria-label="$t('resume.documentTabs.savePdfAs')"
                            @click="emit('savePdf', pathOf(id))"
                        >
                            <IconDownload class="h-3 w-3" aria-hidden="true" />
                        </button>
                        <PdfDragHandle
                            :path="pathOf(id)"
                            :tracker-id="trackerFor(pathOf(id))?.id ?? null"
                            :dirty="documents.find(pathOf(id))!.dirty"
                            class="h-6 w-6 justify-center"
                            @save-pdf="emit('savePdf', pathOf(id))"
                        />
                    </template>
                    <template #save>
                        <DocumentSaveButton
                            :dirty="tabs.dirtyIds.value.has(id)"
                            :saving="saving(pathOf(id))"
                            @save="void tabs.save(id)"
                        />
                    </template>
                </RenderPreview>
            </template>
        </template>
        <template #empty>
            <!-- Until the stored tabs are back, so the empty state doesn't flash before them. -->
            <EditorSkeleton v-if="!tabs.restored.value" />
            <ResumeEmptyState v-else />
        </template>
    </TabArea>
    <ConfirmDialog ref="confirm" />
    <ReplaceStyleDialog ref="replaceDialog" />
</template>

<script setup lang="ts">
// The resume page's tabs: a markdown editor, a PDF or a job description in each,
// on the shared tab area. Every markdown tab has its own editor, so its view state
// stays with it. A Style tab edits the
// document's look file (sc-318). A markdown tab can open an AI chat under its
// editor (sc-292).
import {
    computed,
    nextTick,
    onBeforeUnmount,
    reactive,
    shallowReactive,
    useTemplateRef,
    watch,
    type Component,
} from 'vue'
import { keyedRefs } from '../../composables/keyedRefs'
import { locateTab, paneTab } from '../../composables/tabLayout'
import {
    documentTabId,
    documentTabTooltip,
    ownedName,
    parseDocumentTabId,
    type DocumentTabKind,
} from '../../composables/documentTabs'
import { resumeRunLabel } from '../../composables/aiUsage'
import { createQuestionChat, type QuestionChat } from '../../composables/questionChat'
import { createQuestionDraft, type QuestionDraft } from '../../composables/questionDraft'
import { ipcErrorMessage } from '../../composables/ipcError'
import { t } from '../../i18n'
import type { OpenDocument, PreviewApi } from '../../composables/openDocuments'
import type { OpenFolder } from '../../composables/openFolder'
import {
    createResumeChat,
    savedChat,
    type ChatAccess,
    type ChatFile,
    type ResumeChat,
    type ResumeChatStyleAccess,
} from '../../composables/resumeChat'
import { replaceLines } from '../../composables/fileBuffer'
import {
    disposeKeptChats,
    keepQuestionChat,
    keepResumeChat,
    resumeChatKey,
    takeQuestionChat,
    takeResumeChat,
} from '../../composables/keptChats'
import { MIN_CONTENT_WIDTH } from '../../composables/collapsibleList'
import { useResumeLayout } from '../../composables/resumeLayout'
import { claimMarker, createClaimCheck, type ClaimCheck } from '../../composables/claimCheck'
import { createResumeTailor, whenRendered, type ResumeTailor } from '../../composables/resumeTailor'
import { parseFrontMatter, withFrontMatterEntries } from '../../shared/documents'
import { sentLabel } from '../../shared/documentExport'
import type { StyleUpdate } from '../../shared/templateChanges'
import {
    DEFAULT_VALIDATION_SETTINGS,
    documentValidationSettings,
    pageLimitOf,
} from '../../shared/resumeValidation'
import { profileEntries, starterProfile } from '../../shared/documentStarters'
import type { ApplicationTracker } from '../../models'
import { useApplicationStore } from '../../store/applications'
import { useCompanyStore } from '../../store/companies'
import { useDocumentStore } from '../../store/documents'
import { useUserStore } from '../../store/user'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import ConfirmDialog from '../ui/ConfirmDialog.vue'
import TabArea from '../ui/TabArea.vue'
import type { TabActions } from '../ui/tabActions'
import DocumentDetailsPanel from './DocumentDetailsPanel.vue'
import DocumentDiff from './DocumentDiff.vue'
import DocumentDiskNotice from './DocumentDiskNotice.vue'
import DocumentHeader from './DocumentHeader.vue'
import DocumentHistoryView from './DocumentHistoryView.vue'
import DocumentSaveButton from './DocumentSaveButton.vue'
import GuideView from './GuideView.vue'
import JournalView from './JournalView.vue'
import JobDescriptionView from './JobDescriptionView.vue'
import MarkdownEditor from './MarkdownEditor.vue'
import PdfDragHandle from './PdfDragHandle.vue'
import LinkedPdfPreview from './LinkedPdfPreview.vue'
import PdfFilePreview from './PdfFilePreview.vue'
import ProposalBar from './ProposalBar.vue'
import ProposalDiff from './ProposalDiff.vue'
import QuestionView from './QuestionView.vue'
import RenderPreview from './RenderPreview.vue'
import ReplaceStyleDialog from './ReplaceStyleDialog.vue'
import ResumeChatPanel from './ResumeChatPanel.vue'
import StyleEditor from './StyleEditor.vue'
import StyleForm from './StyleForm.vue'
import StyleHeader from './StyleHeader.vue'
import TemplateChangesBanner from './TemplateChangesBanner.vue'
import ResumeBuildBanner from './ResumeBuildBanner.vue'
import ResumeEmptyState from './ResumeEmptyState.vue'
import EditorSkeleton from '../layout/EditorSkeleton.vue'
import IconBook from '../../assets/icons/book.svg?component'
import IconBookOpen from '../../assets/icons/book-open.svg?component'
import IconBriefcase from '../../assets/icons/briefcase.svg?component'
import IconCircleQuestion from '../../assets/icons/circle-question.svg?component'
import IconClockRotateLeft from '../../assets/icons/clock-rotate-left.svg?component'
import IconCode from '../../assets/icons/code.svg?component'
import IconDownload from '../../assets/icons/download.svg?component'
import IconFileLines from '../../assets/icons/file-lines.svg?component'
import IconFilePdf from '../../assets/icons/file-pdf.svg?component'
import IconPaperPlane from '../../assets/icons/paper-plane.svg?component'
import IconPen from '../../assets/icons/pen.svg?component'
import { TOOL_BUTTON } from './toolButton'

/** Tells kinds apart when crowded tabs truncate their titles. */
const TAB_ICONS: Record<DocumentTabKind, Component> = {
    markdown: IconPen,
    pdf: IconFileLines,
    file: IconFilePdf,
    linked: IconFilePdf,
    sent: IconPaperPlane,
    listing: IconBriefcase,
    history: IconClockRotateLeft,
    style: IconCode,
    guide: IconBookOpen,
    question: IconCircleQuestion,
    journal: IconBook,
}

const props = withDefaults(
    defineProps<{
        /** The open documents, their styles, the tabs and the rules across them (sc-402). */
        folder: OpenFolder
        api?: PreviewApi
    }>(),
    { api: () => window.api },
)
// The page makes one folder for its life, so these never change under the component.
const { tabs, documents, styles, fileVersions } = props.folder
// The dialogs sit beside the tab area; the page's class goes on the area.
defineOptions({ inheritAttrs: false })
const emit = defineEmits<{
    /** "Save PDF as…" on a document's PDF (sc-259). */
    savePdf: [path: string]
    /** "Discard" on a resume "New resume with AI" made (sc-297): delete it. */
    discardBuild: [path: string]
}>()

const area = useTemplateRef<InstanceType<typeof TabArea>>('area')

const actions: TabActions = {
    focus: (id) => tabs.focus(id),
    close: (id) => tabs.close(id),
    closeMany: (ids) => tabs.closeMany(ids),
    move: (id, to) => tabs.move(id, to),
    moveGroup: (from, pane, index) => tabs.moveGroup(from, pane, index),
    createGroup: (id) => tabs.createGroup(id),
    unsplit: () => tabs.unsplit(),
    splitRight: (id) => tabs.splitRight(id),
}

type Editor = InstanceType<typeof MarkdownEditor>
const editors = new Map<string, Editor>()
const editorRef = keyedRefs(editors)

type StyleEditorInstance = InstanceType<typeof StyleEditor>
const styleEditors = new Map<string, StyleEditorInstance>()
const styleEditorRef = keyedRefs(styleEditors)

// Reactive, so the header's reset shows once the form mounts and goes when it unmounts.
type StyleFormInstance = InstanceType<typeof StyleForm>
const styleForms = shallowReactive(new Map<string, StyleFormInstance>())
const styleFormRef = keyedRefs(styleForms)

const kindOf = (id: string) => parseDocumentTabId(id)?.kind
const pathOf = (id: string) => parseDocumentTabId(id)?.path ?? ''

const applicationStore = useApplicationStore()
const documentStore = useDocumentStore()
const companyStore = useCompanyStore()

/** The application a folder document is linked to; the first, when several. */
function trackerFor(path: string): ApplicationTracker | null {
    return documentStore.links.trackerOf(path)
}

/** The linked application's listing skills, for the resume checks; null when nothing links it. */
function listingSkills(path: string): string[] | null {
    return trackerFor(path)?.jobListing.skills.map((s) => s.name) ?? null
}

function openListing(path: string) {
    const tracker = trackerFor(path)
    if (tracker) tabs.openListing(tracker.id, path)
}

/** A listing tab's company and job title, from the stores so edits show. */
function listingNames(id: string) {
    const listing =
        kindOf(id) === 'listing'
            ? applicationStore.applicationTrackers.find((t) => t.id === pathOf(id))?.jobListing
            : undefined
    if (!listing) return null
    return { company: companyStore.nameOf(listing.company), jobTitle: listing.jobTitle.trim() }
}

const linkById = (linkId: string) => documentStore.links.link(linkId)?.link

/** A linked file tab's file name, from the link, after its application's company (sc-419). */
function linkedName(id: string) {
    const found = kindOf(id) === 'linked' ? documentStore.links.link(pathOf(id)) : null
    if (!found?.link.fileName) return null
    return ownedName(found.link.fileName, companyStore.nameOf(found.tracker.jobListing.company))
}

/** A sent link with the version it keeps (sc-259). */
const sentLink = (linkId: string) => {
    const link = linkById(linkId)
    return link?.sentCommit ? link : undefined
}

/** A sent tab's "<document> as sent". */
function sentName(id: string) {
    if (kindOf(id) !== 'sent') return null
    const link = linkById(pathOf(id))
    const entry = link && documentStore.links.entryOf(link)
    return entry ? t('resume.documentTabs.sentName', { name: tabs.nameOf(entry.path) }) : null
}

async function loadSent(linkId: string) {
    const result = await props.api.renderSentDocument(linkId)
    if (!result.ok)
        throw new Error(t('resume.documentTabs.sentRenderFailed', { error: result.message }))
    return props.api.readRenderedPdf(result.pdfPath)
}

/** A question tab's question text, from the store so edits show. */
function questionText(id: string) {
    if (kindOf(id) !== 'question') return null
    const question = applicationStore.applicationTrackers
        .flatMap((t) => t.questions)
        .find((q) => q.id === pathOf(id))
    return question?.question.trim() || null
}

/** Long enough to tell questions apart on a tab. */
const QUESTION_TITLE_LENGTH = 32

function tabTitle(id: string) {
    const question = questionText(id)
    if (question) {
        return question.length > QUESTION_TITLE_LENGTH
            ? `${question.slice(0, QUESTION_TITLE_LENGTH).trimEnd()}…`
            : question
    }
    const linked = linkedName(id) ?? sentName(id)
    if (linked) return linked
    const names = listingNames(id)
    const name = names?.company || names?.jobTitle
    return name ? t('resume.documentTabs.listingTitle', { name }) : tabs.title(id)
}

function tabTooltip(id: string) {
    const question = questionText(id)
    if (question) return question
    const linked = linkedName(id)
    if (linked) return t('resume.documentTabs.linkedTooltip', { name: linked })
    const names = listingNames(id)
    if (!names) return documentTabTooltip(id)
    const { jobTitle, company } = names
    if (jobTitle && company)
        return t('resume.documentTabs.listingTooltipForAt', { jobTitle, company })
    if (jobTitle) return t('resume.documentTabs.listingTooltipFor', { jobTitle })
    if (company) return t('resume.documentTabs.listingTooltipAt', { company })
    return t('resume.documentTabs.listingTooltip')
}

async function goToLine(path: string, line: number) {
    if (!(await tabs.open('markdown', path))) return
    await area.value?.activate(documentTabId('markdown', path))
    // A first showing mounts the editor.
    await nextTick()
    editors.get(path)?.goToLine(line)
}

/** A render error in the look file, at its line in the Style tab (sc-318). */
async function goToStyleLine(path: string, line: number) {
    if (!(await tabs.openStyle(path))) return
    tabs.setStyleMode(path, 'file')
    await area.value?.activate(documentTabId('style', path))
    await nextTick()
    styleEditors.get(path)?.goToLine(line)
}

const confirm = useTemplateRef<InstanceType<typeof ConfirmDialog>>('confirm')
const replaceDialog = useTemplateRef<InstanceType<typeof ReplaceStyleDialog>>('replaceDialog')
const styleBusy = reactive(new Set<string>())
/** Why a "Copy style from…" or "Update style" failed, by path, until the next one. */
const styleErrors = reactive(new Map<string, string>())

/** Runs a change to the saved look file, the caller going through `folder` so the buffer, the PDF and the index follow it. */
async function runLookChange(path: string, run: () => Promise<unknown>) {
    styleBusy.add(path)
    styleErrors.delete(path)
    try {
        await run()
    } catch (err) {
        styleErrors.set(path, ipcErrorMessage(err))
    } finally {
        styleBusy.delete(path)
    }
}

/**
 * The Style tab's "Copy style from…" (sc-413), which its header holds back until
 * the style's edits are saved, as it replaces the saved look.
 */
async function replaceStyle(path: string) {
    const open = styles.find(path)
    if (!open || open.dirty) return
    const entry = documentStore.entries?.find((e) => e.path === path)
    const answer = await replaceDialog.value?.ask({
        path,
        kind: documents.find(path) ? documentKind(path) : (entry?.kind ?? 'resume'),
        styleName: open.name,
    })
    if (!answer) return
    await runLookChange(path, async () => {
        if (!(await props.folder.replaceStyle(path, answer.source, answer.clear)))
            styleErrors.set(path, t('resume.styleForm.fixSettings'))
    })
    await showStyleError(path)
}

/** Bumped per path to remount its template changes bar, which reads again on mount. */
const bannerReads = reactive(new Map<string, number>())

/** The template changes bar's "Update style" (sc-415); it overwrites the copy's own style, so an edited one asks first. */
async function updateStyle(path: string, update: StyleUpdate) {
    if (update.edited) {
        const yes = await confirm.value?.ask({
            title: t('resume.documentTabs.updateStyleTitle'),
            message: t('resume.documentTabs.updateStyleMessage', {
                template: update.templateName,
            }),
            confirm: t('resume.documentTabs.updateStyle'),
        })
        if (!yes) return
    }
    await runLookChange(path, () => props.folder.replaceStyle(path, update.templatePath, false))
    await showStyleError(path)
    bannerReads.set(path, (bannerReads.get(path) ?? 0) + 1)
}

async function openStyleTab(path: string) {
    if (await tabs.openStyle(path)) await area.value?.activate(documentTabId('style', path))
}

/** A failed style change shows in the Style tab, so one opens when none is. */
async function showStyleError(path: string) {
    if (styleErrors.has(path) && !styles.find(path)) await openStyleTab(path)
}

function styleStatus(path: string) {
    const style = styles.find(path)
    if (!style) return null
    const error = styleErrors.get(path)
    if (error) return { text: error, error: true }
    if (style.saveError)
        return {
            text: t('resume.documentTabs.saveFailed', { error: style.saveError }),
            error: true,
        }
    if (style.saving) return { text: t('common.saving'), error: false }
    // The form edits the markdown, which may have no tab of its own open.
    return status(path)
}

/** Paths whose style conflict shows as a diff in place of the editor. */
const comparingStyles = reactive(new Set<string>())

const isComparingStyle = (path: string) =>
    comparingStyles.has(path) && styles.find(path)?.conflict != null && !replacedBy(path)

/** The other kind of look file that replaced this one under unsaved edits (sc-388). */
function replacedBy(path: string) {
    const style = styles.find(path)
    return style?.otherFileConflict ? style.diskName : null
}

watch(
    () => [...comparingStyles].filter((path) => styles.find(path)?.conflict == null),
    (resolved) => resolved.forEach((path) => comparingStyles.delete(path)),
)

function setComparingStyle(path: string, on: boolean) {
    if (on) comparingStyles.add(path)
    else comparingStyles.delete(path)
}

const userStore = useUserStore()
const deviceStore = useDeviceSettingsStore()
const layout = useResumeLayout()
const aiEnabled = computed(() => deviceStore.aiEnabled)

/** Each open document's AI chat (sc-292), by its model, which a rename keeps. */
const chats = shallowReactive(new Map<object, ResumeChat>())
/** Each open document's claim check (sc-295), living as long as its chat. */
const claimChecks = shallowReactive(new Map<object, ClaimCheck>())
/** Each open document's "Tailor with AI" (sc-293), over its chat and claim check. */
const tailors = shallowReactive(new Map<object, ResumeTailor>())

/** The page limit to shorten to while the document's latest PDF is over it (sc-294). */
function shortenTo(path: string) {
    const doc = documents.find(path)
    const render = doc?.render
    if (!doc || !render?.ok || render.pages === null) return null
    // The text as of now, not the render: a render follows each change, and re-runs this.
    const limit = pageLimitOf(
        documentValidationSettings(
            userStore.user?.resumeValidation ?? DEFAULT_VALIDATION_SETTINGS,
            doc.model.getValue(),
        ),
    )
    return limit !== null && render.pages > limit ? limit : null
}

const chatOf = (path: string) => {
    const doc = documents.find(path)
    return doc ? chats.get(doc.model) : undefined
}

const tailorOf = (path: string) => {
    const doc = documents.find(path)
    return doc ? tailors.get(doc.model) : undefined
}

/**
 * The limit "Tailor with AI" shortens to (sc-293). For edits waiting for review it is the page
 * count main's check rendered (sc-291), there when the reply ends, before the preview's render.
 */
async function tailorLimit(doc: OpenDocument, chat: ResumeChat, signal: AbortSignal) {
    if (chat.proposal.value) return proposalLimit(doc.path)
    const rendered = await whenRendered(
        () => (documents.find(doc.path) === doc ? doc : null),
        () => documents.rerender(doc.path),
        signal,
    )
    return rendered ? shortenTo(doc.path) : null
}

/** Where a document's chat waits while the page is away (sc-427). */
const keptKey = (doc: { path: string; model: { getValue(): string } }) =>
    resumeChatKey(parseFrontMatter(doc.model.getValue()).id, doc.path)

// A chat lives as long as its document is open, so hiding the panel or
// switching tabs keeps the conversation. Nothing runs until its first message.
// Leaving the page parks it (onBeforeUnmount), and opening the document takes it back.
watch(
    () => aiEnabled.value && documents.docs.map((d) => d.model),
    (models) => {
        if (!models) disposeKeptChats()
        const open = new Set<object>(models || [])
        for (const [model, chat] of chats) {
            if (open.has(model)) continue
            chat.dispose()
            chats.delete(model)
            builds.delete(model)
            claimChecks.get(model)?.dispose()
            claimChecks.delete(model)
            tailors.get(model)?.dispose()
            tailors.delete(model)
        }
        for (const doc of models ? documents.docs : []) {
            if (chats.has(doc.model)) continue
            const { model } = doc
            // eslint-disable-next-line prefer-const -- the style access reads it as chat?. and may run before it is assigned
            let chat: ResumeChat | undefined
            const access: ChatAccess = {
                // The model works on \n line ends; the buffer keeps its own.
                read: () => ({
                    path: doc.path,
                    text: model.getValue().replace(/\r\n/g, '\n'),
                    trackerId: trackerFor(doc.path)?.id ?? null,
                }),
                // Accepted review edits go in line by line; direct edits and undo as one span, as before.
                write(text, how) {
                    if (how?.accepted) {
                        doc.edits.as('ai', () => replaceLines(model, text))
                        return
                    }
                    const next =
                        model.getEOL() === '\n' ? text : text.replace(/\n/g, model.getEOL())
                    if (how?.undo) doc.edits.tookBack(next)
                    doc.replace(next, how?.undo || how?.draft ? undefined : 'ai')
                },
                save: () => void documents.save(doc.path),
                style: chatStyle(
                    () => doc.path,
                    () => {
                        // A Style tab closed as the document's last tab takes the document with it.
                        if (!model.isDisposed()) chat?.bufferChanged()
                    },
                ),
            }
            const kept = takeResumeChat(keptKey(doc))
            if (kept) void kept.attach(access)
            chat =
                kept ??
                createResumeChat({
                    ...access,
                    runLabel: () => resumeRunLabel(deviceStore),
                    // By the front matter id, so a rename or move keeps the conversation.
                    saved: savedChat('resume', (text) => parseFrontMatter(text).id),
                    review: () => deviceStore.settings?.resumeAiReview ?? true,
                })
            const owned = chat
            model.onDidChangeContent(() => owned.bufferChanged())
            chats.set(model, owned)
            const markClaims = claimMarker(model)
            const claimCheck = createClaimCheck({
                // Edits waiting for review are what the user is judging, so their claims are checked.
                read: () => ({ path: doc.path, text: owned.proposedFiles().document }),
                // Lines of a proposal aren't the buffer's, so they go unmarked; the card still lists them.
                mark: (claims) => markClaims(owned.proposal.value?.files.document ? [] : claims),
            })
            claimChecks.set(model, claimCheck)
            tailors.set(
                model,
                createResumeTailor({
                    chat: owned,
                    claimCheck,
                    overLimit: (signal) => tailorLimit(doc, owned, signal),
                }),
            )
        }
    },
    { immediate: true },
)

/** Documents "New resume with AI" made, by model, until kept or closed (sc-297). */
const builds = shallowReactive(new Set<object>())

/**
 * Opens the new resume's chat and sends the message that builds it. False when
 * there is no chat (AI off) or main refused the message.
 */
async function startBuild(path: string, message: string) {
    // The chat is made by a watcher on the open documents, which may not have run yet.
    await nextTick()
    const doc = documents.find(path)
    const chat = chatOf(path)
    if (!doc || !chat) return false
    builds.add(doc.model)
    layout.chatOpen = true
    // Straight in, whatever the review setting: the build replaces a template's placeholders,
    // which a diff would show line by line to no purpose, and the Discard bar already undoes it.
    return chat.send(message, { direct: true })
}

/** "Tailor with AI" from outside the editor (sc-293): opens the tab and chat, then starts the run.
 *  False when the document couldn't be opened. */
async function startTailor(path: string): Promise<boolean> {
    if (!(await tabs.open('markdown', path))) return false
    await area.value?.activate(documentTabId('markdown', path))
    // The chat is made by a watcher on the open documents, which may not have run yet.
    await nextTick()
    const tailor = tailorOf(path)
    if (!tailor) return true
    layout.chatOpen = true
    void tailor.start()
    return true
}

defineExpose({ startBuild, startTailor })

/** The chat's way into a document's Style tab buffer; `changed` runs on every edit to it. */
function chatStyle(path: () => string, changed: () => void): ResumeChatStyleAccess {
    // A closed Style tab disposes its model, so a reopened one is hooked again.
    const hooked = new WeakSet<object>()
    const buffer = () => {
        const style = styles.find(path())
        if (!style || style.model.isDisposed()) return undefined
        if (!hooked.has(style.model)) {
            hooked.add(style.model)
            style.model.onDidChangeContent(changed)
            // Closing the tab takes its buffer, and any edits waiting for it, away (sc-291).
            style.model.onWillDispose(() => queueMicrotask(changed))
        }
        return style
    }
    const lf = (text: string) => text.replace(/\r\n/g, '\n')
    return {
        async prepare() {
            // The page shows open's error as its own; a chat message shouldn't set or clear it.
            const shown = styles.openError.value
            const ok = await styles.open(path())
            styles.openError.value = shown
            const style = ok ? buffer() : undefined
            return style ? { name: style.name, text: lf(style.model.getValue()) } : null
        },
        read: () => {
            const style = buffer()
            return style ? lf(style.model.getValue()) : null
        },
        write(text, how) {
            const style = buffer()
            if (!style) return
            const eol = style.model.getEOL()
            if (how?.accepted) replaceLines(style.model, text)
            else style.replace(eol === '\n' ? text : text.replace(/\n/g, eol))
            // Unsaved like the document's edits, so its tab shows where to save them.
            void tabs.openStyle(path())
        },
        save: () => void styles.save(path()),
        show: () => void tabs.openStyle(path()),
    }
}

/** A document's edits to `file` waiting for review in its chat (sc-291), as of the last finished reply. */
function proposedFor(path: string, file: ChatFile) {
    return chatOf(path)?.shownProposal.value?.files[file] ?? null
}

/** Paths whose markdown, or style, shows the editor during a review ("Edit the document"). */
const editingUnderReview: Record<ChatFile, Set<string>> = {
    document: reactive(new Set<string>()),
    style: reactive(new Set<string>()),
}

const reviewing = (path: string, file: ChatFile = 'document') =>
    !!proposedFor(path, file) && !editingUnderReview[file].has(path)

function setEditingUnderReview(path: string, on: boolean, file: ChatFile = 'document') {
    if (on) editingUnderReview[file].add(path)
    else editingUnderReview[file].delete(path)
}

// Editing ends with its review, so the next one starts on the diff.
watch(
    () =>
        (['document', 'style'] as const).flatMap((file) =>
            [...editingUnderReview[file]]
                .filter((path) => !proposedFor(path, file))
                .map((path) => [file, path] as const),
        ),
    (ended) => ended.forEach(([file, path]) => editingUnderReview[file].delete(path)),
)

/** The document's limit while the page count the check rendered for the proposal is over it. */
function proposalLimit(path: string) {
    const proposal = chatOf(path)?.proposal.value
    if (proposal?.pages == null) return null
    const text = proposal.files.document?.text ?? documents.find(path)?.model.getValue() ?? ''
    const limit = pageLimitOf(
        documentValidationSettings(
            userStore.user?.resumeValidation ?? DEFAULT_VALIDATION_SETTINGS,
            text,
        ),
    )
    return limit !== null && proposal.pages > limit ? limit : null
}

// The preview shows the AI's draft while it waits for review, so its pages and checks are the draft's.
watch(
    () =>
        documents.docs.map((d) => [d.path, proposedFor(d.path, 'document')?.text ?? null] as const),
    (texts) => texts.forEach(([path, text]) => documents.preview(path, text)),
)

/** The tracker holding a question, which its draft needs to find it in the store. */
function questionAt(questionId: string) {
    for (const tracker of applicationStore.applicationTrackers) {
        if (tracker.questions.some((q) => q.id === questionId)) return tracker.id
    }
    return null
}

/** Each open question tab's draft and AI chat, kept while the tab is, like a document's chat. */
const questionDrafts = shallowReactive(new Map<string, QuestionDraft>())
const questionChats = shallowReactive(new Map<string, QuestionChat>())

const openQuestionIds = computed(() =>
    tabs.layout.value.recent
        .map(parseDocumentTabId)
        .filter((t) => t?.kind === 'question')
        .map((t) => t!.path),
)

watch(
    () => [openQuestionIds.value, aiEnabled.value, applicationStore.applicationTrackers] as const,
    ([ids, ai]) => {
        if (!ai) disposeKeptChats()
        const open = new Set(ids)
        for (const [id, draft] of questionDrafts) {
            if (open.has(id)) continue
            questionChats.get(id)?.dispose()
            questionChats.delete(id)
            draft.dispose()
            questionDrafts.delete(id)
        }
        for (const id of ids) {
            const kept = ai && !questionDrafts.has(id) ? takeQuestionChat(id) : undefined
            if (kept) {
                questionDrafts.set(id, kept.draft)
                questionChats.set(id, kept.chat)
                void kept.chat.attach()
                continue
            }
            if (!questionDrafts.has(id)) {
                const trackerId = questionAt(id)
                if (!trackerId) continue
                questionDrafts.set(id, createQuestionDraft(trackerId, id))
            }
            const draft = questionDrafts.get(id)!
            if (ai && !questionChats.has(id)) {
                questionChats.set(
                    id,
                    createQuestionChat(id, draft, {
                        runLabel: () => resumeRunLabel(deviceStore),
                        saved: savedChat('question', () => id),
                    }),
                )
            } else if (!ai && questionChats.has(id)) {
                questionChats.get(id)!.dispose()
                questionChats.delete(id)
            }
        }
    },
    { immediate: true },
)

/** Tabs whose chat got a reply while the window was unfocused. */
const unseenIds = computed(
    () =>
        new Set([
            ...documents.docs
                .filter((d) => chats.get(d.model)?.unseen.value)
                .map((d) => documentTabId('markdown', d.path)),
            ...[...questionChats]
                .filter(([, chat]) => chat.unseen.value)
                .map(([id]) => documentTabId('question', id)),
        ]),
)

/** The dot goes once the user can see the reply: the window focused, the tab showing, the chat open. */
function markSeen() {
    if (!document.hasFocus() || !layout.chatOpen) return
    const tabLayout = tabs.layout.value
    for (const id of unseenIds.value) {
        const at = locateTab(tabLayout, id)
        if (!at || paneTab(tabLayout, at.pane) !== id) continue
        if (kindOf(id) === 'question') questionChats.get(pathOf(id))?.seen()
        else chatOf(pathOf(id))?.seen()
    }
}

window.addEventListener('focus', markSeen)
watch(() => [tabs.layout.value, layout.chatOpen], markSeen)

// The page takes every buffer with it, but not the chats: each is parked by what it is
// about, a reply in progress running on, and comes back when that is open again (sc-427).
// Runs before the page disposes the models (its onUnmounted), so the chats can read them.
onBeforeUnmount(() => {
    window.removeEventListener('focus', markSeen)
    for (const doc of documents.docs) {
        const chat = chats.get(doc.model)
        if (!chat) continue
        chat.detach()
        keepResumeChat(keptKey(doc), chat)
        chats.delete(doc.model)
    }
    for (const chat of chats.values()) chat.dispose()
    chats.clear()
    // Not parked like the chats: a check is quick to run again and marks a model that is going away.
    for (const check of claimChecks.values()) check.dispose()
    claimChecks.clear()
    for (const tailor of tailors.values()) tailor.dispose()
    tailors.clear()
    for (const [id, draft] of questionDrafts) {
        const chat = questionChats.get(id)
        if (!chat) {
            draft.dispose()
            continue
        }
        chat.detach()
        keepQuestionChat(id, { chat, draft })
    }
    questionChats.clear()
    questionDrafts.clear()
})

const profile = computed(() => profileEntries(starterProfile(userStore.user)))
const hasDetails = computed(() => profile.value.length > 0)

const documentKind = (path: string) =>
    parseFrontMatter(documents.find(path)?.model.getValue() ?? '').kind

/** Why "Fill details from Journal" changed nothing, by path, until the next edit there. */
const detailsErrors = reactive(new Map<string, string>())

function insertDetails(path: string) {
    const doc = documents.find(path)
    if (!doc) return
    const next = withFrontMatterEntries(doc.model.getValue(), profile.value)
    if (next === null) {
        detailsErrors.set(path, t('resume.documentTabs.detailsNeedFrontMatter'))
        const sub = doc.model.onDidChangeContent(() => {
            detailsErrors.delete(path)
            sub.dispose()
        })
        return
    }
    doc.replace(next)
    editors.get(path)?.focus()
}

/** Paths whose conflict shows as a diff in place of the editor. */
const comparing = reactive(new Set<string>())

const isComparing = (path: string) => comparing.has(path) && documents.find(path)?.conflict != null

// Comparing ends with its conflict, so the next one starts on the editor.
watch(
    () => [...comparing].filter((path) => documents.find(path)?.conflict == null),
    (resolved) => resolved.forEach((path) => comparing.delete(path)),
)

function setComparing(path: string, on: boolean) {
    if (on) comparing.add(path)
    else comparing.delete(path)
}

function status(path: string) {
    const doc = documents.find(path)
    if (!doc) return null
    const detailsError = detailsErrors.get(path)
    if (detailsError) return { text: detailsError, error: true }
    const failed = saveError(path)
    if (failed) return { text: failed, error: true }
    if (saving(path)) return { text: t('common.saving'), error: false }
    return null
}

// Both files' on every tab, since Save on any of them saves both.
function saveError(path: string) {
    const error = documents.find(path)?.saveError ?? styles.find(path)?.saveError
    return error ? t('resume.documentTabs.saveFailed', { error }) : undefined
}

const saving = (path: string) => !!documents.find(path)?.saving || !!styles.find(path)?.saving
</script>
