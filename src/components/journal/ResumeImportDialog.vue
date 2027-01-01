<template>
    <!-- Same shell as ImportApplicationsModal: a fixed height, so the review
         scrolls between the title and the buttons. -->
    <dialog
        ref="dialog"
        class="bg-raised text-ink m-auto w-[min(48rem,94vw)] overflow-hidden border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        aria-labelledby="resume-import-title"
        @close="onClose"
        @cancel="onCancel"
    >
        <div class="flex max-h-[min(48rem,90vh)] flex-col">
            <h2 id="resume-import-title" class="px-5 pt-5 pb-3 text-lg font-semibold">
                {{ $t('journal.resumeImportDialog.title') }}
            </h2>

            <div class="me-page-gap min-h-0 flex-1 overflow-y-auto pt-1 pe-3 pb-4 ps-5">
                <!-- File -->
                <div v-if="step === 'file'" class="flex flex-col gap-4">
                    <p class="text-ink-soft m-0 text-sm">
                        {{
                            providerLabel
                                ? $t('journal.resumeImportDialog.fileIntro', {
                                      provider: providerLabel,
                                  })
                                : $t('journal.resumeImportDialog.fileIntroNoProvider')
                        }}
                    </p>
                    <div class="flex items-center gap-3">
                        <AppButton
                            variant="tonal"
                            size="small"
                            :loading="opening"
                            @click="chooseFile"
                        >
                            {{
                                file
                                    ? $t('journal.resumeImportDialog.chooseAnotherFile')
                                    : $t('journal.resumeImportDialog.chooseFile')
                            }}
                        </AppButton>
                        <span v-if="file" class="min-w-0 truncate text-sm">
                            {{ file.fileName }}
                            <span class="text-ink-soft">
                                ·
                                {{
                                    $t(
                                        'journal.resumeImportDialog.characters',
                                        { count: formatNumber(file.text.length) },
                                        file.text.length,
                                    )
                                }}
                            </span>
                        </span>
                    </div>
                    <AiProvidersMissing
                        v-if="noProviderInstalled"
                        :providers="deviceStore.aiProviders"
                        :checking="checkingProviders"
                        @refresh="
                            void checkProviders(() => deviceStore.loadAiProviders({ fresh: true }))
                        "
                    />
                    <p
                        v-else-if="savedProviderMissing"
                        role="alert"
                        class="text-danger m-0 text-sm"
                    >
                        {{
                            $t('journal.resumeImportDialog.providerNotInstalled', {
                                provider: providerLabel,
                            })
                        }}
                    </p>
                    <AiModelsError v-else-if="deviceStore.aiModelsError" />
                    <div v-else>
                        <div class="flex items-end">
                            <SelectField
                                id="resume-import-model"
                                v-model="model"
                                :label="$t('journal.resumeImportDialog.model')"
                                :options="modelOptions"
                                class="w-40"
                            />
                            <Transition name="tw-reveal-inline">
                                <div v-if="modelSupportsEffort" class="ms-3 w-32 flex-none">
                                    <SelectField
                                        id="resume-import-effort"
                                        v-model="effort"
                                        :label="$t('journal.resumeImportDialog.thinking')"
                                        :options="effortOptions"
                                        class="w-32"
                                    />
                                </div>
                            </Transition>
                        </div>
                        <LimitedModelNote class="mt-3" :model="taskModel" />
                    </div>
                </div>

                <!-- Reading -->
                <div
                    v-else-if="step === 'reading'"
                    class="flex items-center gap-3 py-6"
                    role="status"
                >
                    <ProgressRing :size="20" :width="2" class="text-ai-text" />
                    <span class="text-sm">
                        {{ $t('journal.resumeImportDialog.reading') }}
                    </span>
                </div>

                <!-- Review -->
                <div v-else-if="step === 'review' && review" class="flex flex-col gap-6">
                    <p class="text-ink-soft m-0 text-sm">
                        {{ $t('journal.resumeImportDialog.reviewIntro') }}
                    </p>
                    <p v-if="dropped" class="text-warning m-0 text-sm">
                        {{
                            $t(
                                'journal.resumeImportDialog.dropped',
                                { count: formatNumber(dropped) },
                                dropped,
                            )
                        }}
                    </p>
                    <p v-if="nothingFound" class="m-0 text-sm">
                        {{ $t('journal.resumeImportDialog.nothingFound') }}
                    </p>

                    <section v-if="review.profile.length || review.links.length">
                        <h3 class="mb-2 text-base font-semibold">
                            {{ $t('journal.resumeImportDialog.profile') }}
                        </h3>
                        <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
                            <li v-for="r in review.profile" :key="r.field">
                                <label class="flex items-start gap-2 text-sm">
                                    <input
                                        v-model="r.checked"
                                        type="checkbox"
                                        class="accent-brand-500 mt-1"
                                    />
                                    <span>
                                        <span class="text-ink-soft">{{
                                            $t('journal.resumeImportDialog.fieldLabel', {
                                                label: r.label,
                                            })
                                        }}</span>
                                        {{ r.item }}
                                        <span v-if="r.current" class="text-ink-faint">
                                            {{
                                                $t('journal.resumeImportDialog.replaces', {
                                                    current: r.current,
                                                })
                                            }}
                                        </span>
                                    </span>
                                </label>
                            </li>
                            <li v-for="(r, i) in review.links" :key="`link-${i}`">
                                <label class="flex items-start gap-2 text-sm">
                                    <input
                                        v-model="r.checked"
                                        type="checkbox"
                                        class="accent-brand-500 mt-1"
                                    />
                                    <span class="min-w-0 break-words">
                                        <span class="text-ink-soft">
                                            {{
                                                r.item.label
                                                    ? $t('journal.resumeImportDialog.fieldLabel', {
                                                          label: r.item.label,
                                                      })
                                                    : $t('journal.resumeImportDialog.linkLabel')
                                            }}
                                        </span>
                                        {{ r.item.url }}
                                    </span>
                                </label>
                            </li>
                        </ul>
                    </section>

                    <section v-if="review.experiences.length || review.experienceUpdates.length">
                        <h3 class="mb-2 text-base font-semibold">
                            {{ $t('journal.resumeImportDialog.workExperience') }}
                        </h3>
                        <ul class="m-0 flex list-none flex-col gap-3 p-0">
                            <li v-for="(r, i) in review.experiences" :key="`job-${i}`">
                                <label class="flex items-start gap-2 text-sm">
                                    <input
                                        v-model="r.checked"
                                        type="checkbox"
                                        class="accent-brand-500 mt-1"
                                    />
                                    <span class="flex flex-col">
                                        <span class="font-medium">
                                            {{ jobLabel(r.item) }}
                                        </span>
                                        <span class="text-ink-soft">
                                            {{ jobDates(r.item) }}
                                            <DuplicateNote v-if="r.duplicate" />
                                        </span>
                                    </span>
                                </label>
                                <ul
                                    v-if="r.highlights.length"
                                    class="m-0 mt-1.5 ms-6 flex list-none flex-col gap-1 p-0"
                                    :class="r.checked ? '' : 'opacity-50'"
                                >
                                    <li v-for="(hl, j) in r.highlights" :key="j">
                                        <label class="flex items-start gap-2 text-sm">
                                            <input
                                                v-model="hl.checked"
                                                type="checkbox"
                                                class="accent-brand-500 mt-1"
                                                :disabled="!r.checked"
                                            />
                                            <span>
                                                <span
                                                    class="bg-card text-ink-soft me-1 rounded px-1 text-xs"
                                                >
                                                    {{ hl.item.type }}
                                                </span>
                                                {{ hl.item.title }}
                                            </span>
                                        </label>
                                    </li>
                                </ul>
                            </li>
                            <li v-for="(u, i) in review.experienceUpdates" :key="`job-update-${i}`">
                                <span class="text-sm font-medium">{{ u.update.label }}</span>
                                <UpdateNote />
                                <div class="mt-1.5 ms-6 flex flex-col gap-1.5">
                                    <ResumeChangeList v-model:changes="u.changes" />
                                    <label
                                        v-for="(hl, j) in u.highlights"
                                        :key="`new-${j}`"
                                        class="flex items-start gap-2 text-sm"
                                    >
                                        <input
                                            v-model="hl.checked"
                                            type="checkbox"
                                            class="accent-brand-500 mt-1"
                                        />
                                        <span>
                                            <span class="text-ink-soft">{{
                                                $t('journal.resumeImportDialog.newHighlight')
                                            }}</span>
                                            <span
                                                class="bg-card text-ink-soft mx-1 rounded px-1 text-xs"
                                            >
                                                {{ hl.item.type }}
                                            </span>
                                            {{ hl.item.title }}
                                            <DuplicateNote v-if="hl.duplicate" />
                                        </span>
                                    </label>
                                    <div v-for="(hu, j) in u.highlightUpdates" :key="`upd-${j}`">
                                        <span class="text-sm">{{ hu.update.label }}</span>
                                        <ResumeChangeList
                                            v-model:changes="hu.changes"
                                            class="mt-1 ms-6"
                                        />
                                    </div>
                                </div>
                            </li>
                        </ul>
                    </section>

                    <section v-for="s in sections" :key="s.title">
                        <h3 class="mb-2 text-base font-semibold">{{ s.title }}</h3>
                        <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
                            <li v-for="(r, i) in s.rows" :key="i">
                                <label class="flex items-start gap-2 text-sm">
                                    <input
                                        v-model="r.row.checked"
                                        type="checkbox"
                                        class="accent-brand-500 mt-1"
                                    />
                                    <span>
                                        {{ r.label }}
                                        <span v-if="r.detail" class="text-ink-soft">
                                            · {{ r.detail }}
                                        </span>
                                        <DuplicateNote v-if="r.row.duplicate" />
                                    </span>
                                </label>
                            </li>
                            <li v-for="(u, i) in s.updates" :key="`update-${i}`">
                                <span class="text-sm">{{ u.update.label }}</span>
                                <UpdateNote />
                                <ResumeChangeList v-model:changes="u.changes" class="mt-1.5 ms-6" />
                            </li>
                        </ul>
                    </section>

                    <section v-if="review.skills.length">
                        <h3 class="mb-2 text-base font-semibold">
                            {{ $t('journal.resumeImportDialog.skills') }}
                        </h3>
                        <div class="flex flex-wrap gap-x-4 gap-y-1.5">
                            <label
                                v-for="(r, i) in review.skills"
                                :key="i"
                                class="flex items-center gap-1.5 text-sm"
                            >
                                <input
                                    v-model="r.checked"
                                    type="checkbox"
                                    class="accent-brand-500"
                                />
                                {{ r.item.name }}
                                <span v-if="r.item.years !== null" class="text-ink-soft">
                                    ·
                                    {{
                                        $t(
                                            'journal.resumeImportDialog.years',
                                            { count: formatNumber(r.item.years) },
                                            r.item.years,
                                        )
                                    }}
                                </span>
                            </label>
                        </div>
                    </section>

                    <section v-if="review.notes">
                        <h3 class="mb-2 text-base font-semibold">
                            {{ $t('journal.resumeImportDialog.notes') }}
                        </h3>
                        <label class="flex items-start gap-2 text-sm">
                            <input
                                v-model="review.notes.checked"
                                type="checkbox"
                                class="accent-brand-500 mt-1"
                            />
                            <span>
                                {{
                                    review.notes.current
                                        ? $t('journal.resumeImportDialog.updateNotes')
                                        : $t('journal.resumeImportDialog.addNotes')
                                }}
                                <span v-if="review.notes.removes" class="text-warning">
                                    · {{ $t('journal.resumeImportDialog.removesText') }}
                                </span>
                            </span>
                        </label>
                        <TextDiff
                            v-if="review.notes.current"
                            :before="review.notes.current"
                            :after="review.notes.value"
                            class="border-line mt-2 ms-6 rounded-md border-[1px] border-solid px-3 py-2"
                        />
                        <MarkdownView
                            v-else
                            :source="review.notes.value"
                            class="border-line mt-2 ms-6 rounded-md border-[1px] border-solid px-3 py-2"
                        />
                    </section>

                    <p v-if="usageText" class="text-ink-faint m-0 text-xs">{{ usageText }}</p>
                </div>

                <!-- Done -->
                <div
                    v-else-if="step === 'done' && result"
                    class="flex flex-col gap-3"
                    role="status"
                >
                    <p class="m-0 text-sm">
                        {{
                            $t(
                                'journal.resumeImportDialog.saved',
                                { count: formatNumber(result.saved) },
                                result.saved,
                            )
                        }}
                    </p>
                    <template v-if="result.failures.length">
                        <p class="text-danger m-0 text-sm">
                            {{ $t('journal.resumeImportDialog.failures') }}
                        </p>
                        <ul class="text-danger m-0 ps-5 text-sm">
                            <li v-for="(f, i) in result.failures" :key="i">{{ f }}</li>
                        </ul>
                    </template>
                    <p class="text-ink-soft m-0 text-sm">
                        {{ $t('journal.resumeImportDialog.undoHint') }}
                    </p>
                </div>

                <template v-if="step === 'file' || step === 'review'">
                    <div v-if="openInterviews.length" class="mt-4 flex flex-col gap-2">
                        <p class="text-warning m-0 text-sm">
                            {{
                                $t(
                                    'journal.resumeImportDialog.openInterviews',
                                    openInterviews.length,
                                )
                            }}
                        </p>
                        <ul data-focus-list class="m-0 flex list-none flex-col gap-1 p-0">
                            <li
                                v-for="interview in openInterviews"
                                :key="interview.key"
                                :data-focus-row="interview.key"
                                class="flex flex-wrap items-center gap-x-3 gap-y-1"
                            >
                                <span class="min-w-0 text-sm font-medium break-words">
                                    {{ interview.label.value }}
                                </span>
                                <InterviewButtons
                                    class="ms-auto"
                                    started
                                    :answered="interview.answered.value"
                                    @open="continueInterview(interview)"
                                    @discard="discardInterview(interview)"
                                />
                            </li>
                        </ul>
                    </div>
                    <p v-if="hasOpenForm" class="text-warning m-0 mt-4 text-sm">
                        {{ $t('journal.resumeImportDialog.openEdits') }}
                    </p>
                </template>
                <p v-if="error" role="alert" class="text-danger m-0 mt-4 text-sm break-words">
                    {{ error }}
                </p>
            </div>

            <div ref="footer" class="flex items-center justify-end gap-2 px-5 pb-5">
                <template v-if="step === 'file'">
                    <AppButton variant="text" size="small" @click="close">{{
                        $t('common.cancel')
                    }}</AppButton>
                    <AppButton
                        variant="flat"
                        color="ai"
                        size="small"
                        :disabled="
                            !file ||
                            !deviceStore.aiProvider?.installed ||
                            !!deviceStore.aiModelsError ||
                            hasOpenEdit
                        "
                        @click="read"
                    >
                        {{ $t('journal.resumeImportDialog.readResume') }}
                    </AppButton>
                </template>
                <AppButton
                    v-else-if="step === 'reading'"
                    variant="tonal"
                    size="small"
                    @click="stop"
                >
                    {{ $t('journal.resumeImportDialog.stop') }}
                </AppButton>
                <template v-else-if="step === 'review'">
                    <span v-if="!count" class="text-ink-soft me-auto text-sm">
                        {{ $t('journal.resumeImportDialog.nothingToSave') }}
                    </span>
                    <AppButton
                        variant="text"
                        size="small"
                        :disabled="saving"
                        @click="step = 'file'"
                    >
                        {{ $t('common.back') }}
                    </AppButton>
                    <AppButton variant="text" size="small" :disabled="saving" @click="close">
                        {{ $t('common.cancel') }}
                    </AppButton>
                    <AppButton
                        variant="flat"
                        color="primary"
                        size="small"
                        :loading="saving"
                        :disabled="!count || saving || hasOpenEdit"
                        @click="save"
                    >
                        {{
                            $t(
                                'journal.resumeImportDialog.saveCount',
                                { count: formatNumber(count) },
                                count,
                            )
                        }}
                    </AppButton>
                </template>
                <AppButton v-else variant="flat" color="primary" size="small" @click="close">
                    {{ $t('common.done') }}
                </AppButton>
            </div>
        </div>
    </dialog>
</template>

<script setup lang="ts">
// "Import from resume" (sc-327): pick a file, the AI reads it in main and merges it
// with the journal, and the review here picks which changes to keep before
// anything is written.
import { computed, h, ref, useTemplateRef, watch } from 'vue'
import InterviewButtons from './InterviewButtons.vue'
import ResumeChangeList from './ResumeChangeList.vue'
import MarkdownView from '../ui/MarkdownView.vue'
import AiModelsError from '../ui/AiModelsError.vue'
import AiProvidersMissing from '../ui/AiProvidersMissing.vue'
import LimitedModelNote from '../ui/LimitedModelNote.vue'
import SelectField from '../ui/SelectField.vue'
import TextDiff from '../ui/TextDiff.vue'
import { formatNumber, t } from '../../i18n'
import { useBusy } from '../../composables/busy'
import { removeRowById } from '../../composables/deleteFocus'
import { ipcErrorMessage } from '../../composables/ipcError'
import {
    hasOpenEdit,
    hasOpenForm,
    openInterviews,
    type OpenInterview,
} from '../../composables/openEdits'
import {
    checkedCount,
    reviewOf,
    saveResumeImport,
    type ResumeImportResult,
    type ResumeReview,
} from '../../composables/resumeImport'
import { AI_EFFORTS, isAiEffort, type AiUsage } from '../../shared/ai'
import { formatMonth, formatMonthRange } from '../../shared/journal'
import type { ResumeExperienceProposal, ResumeFile } from '../../shared/resumeImport'
import { showIfFailed } from '../../composables/failureNotice'
import { useJournalStore } from '../../store/journal'
import { useUserStore } from '../../store/user'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import AppButton from '../ui/AppButton.vue'
import ProgressRing from '../ui/ProgressRing.vue'

const open = defineModel<boolean>({ required: true })

const userStore = useUserStore()
const deviceStore = useDeviceSettingsStore()
const journalStore = useJournalStore()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const footer = useTemplateRef<HTMLElement>('footer')

const DuplicateNote = () =>
    h(
        'span',
        { class: 'bg-card text-ink-soft ms-1 rounded px-1 text-xs' },
        t('journal.resumeImportDialog.duplicate'),
    )

const UpdateNote = () =>
    h(
        'span',
        { class: 'bg-card text-ink-soft ms-1 rounded px-1 text-xs' },
        t('journal.resumeImportDialog.update'),
    )

type Step = 'file' | 'reading' | 'review' | 'done'
const step = ref<Step>('file')
const file = ref<ResumeFile | null>(null)
const opening = ref(false)
const review = ref<ResumeReview | null>(null)
const dropped = ref(0)
const usage = ref<AiUsage | null>(null)
const saving = ref(false)
const result = ref<ResumeImportResult | null>(null)
const error = ref<string | null>(null)
let requestId: string | null = null

if (!deviceStore.aiProviders.length) void deviceStore.loadAiProviders()

// Read stays held while providers load; the notice waits for the list so it doesn't flash.
const noProviderInstalled = computed(
    () => deviceStore.aiProviders.length > 0 && !deviceStore.aiProviders.some((p) => p.installed),
)
// The saved provider is gone while another is installed: Settings is where to switch.
const savedProviderMissing = computed(
    () => deviceStore.aiProviders.length > 0 && !deviceStore.aiProvider?.installed,
)
const { busy: checkingProviders, run: checkProviders } = useBusy()

// The interview's model and thinking level: one AI setting for the journal.
// Null reads as "your AI provider", inside the intro's own sentence.
const providerLabel = computed(() => deviceStore.aiProvider?.label ?? null)
const modelOptions = computed(() =>
    (deviceStore.aiProvider?.models ?? []).map((m) => ({ value: m.id, label: m.label })),
)
const effortOptions = computed(() =>
    AI_EFFORTS.map((e) => ({ value: e, label: t(`journal.resumeImportDialog.effort.${e}`) })),
)
const taskModel = computed(() => deviceStore.taskModel('resume-import'))
const model = computed({
    get: () => taskModel.value?.id ?? '',
    set: (value: string) => {
        if (modelOptions.value.some((m) => m.value === value)) {
            showIfFailed(deviceStore.updateDeviceSettings({ aiModel: value }))
        }
    },
})
const effort = computed({
    get: () => deviceStore.taskEffort('resume-import'),
    set: (value: string) => {
        if (isAiEffort(value)) showIfFailed(deviceStore.updateDeviceSettings({ aiEffort: value }))
    },
})
const modelSupportsEffort = computed(
    () => !!deviceStore.aiProvider?.capabilities.effort && !!taskModel.value?.supportsEffort,
)

const tokens = (n: number) => formatNumber(n, { notation: 'compact', maximumFractionDigits: 1 })
const usageText = computed(() =>
    usage.value
        ? t('journal.resumeImportDialog.usage', {
              input: tokens(usage.value.inputTokens),
              output: tokens(usage.value.outputTokens),
          })
        : '',
)

const jobLabel = (job: ResumeExperienceProposal) =>
    job.companyName
        ? t('journal.resumeImportDialog.jobAt', { title: job.title, company: job.companyName })
        : job.title

const jobDates = (job: ResumeExperienceProposal) =>
    formatMonthRange(job.startMonth, job.endMonth, job.current)

const monthOrNull = (month: string | null) => (month ? formatMonth(month) : null)

/** Outside work, education, certifications and awards share one plain row layout; `row` is the
 *  review's own, so a checkbox writes through to what Save writes. */
const sections = computed(() => {
    const r = review.value
    if (!r) return []
    const join = (...parts: (string | null)[]) => parts.filter(Boolean).join(', ') || null
    return [
        {
            title: t('journal.resumeImportDialog.outsideWork'),
            updates: r.highlightUpdates,
            rows: r.highlights.map((row) => ({
                row,
                label: row.item.title,
                detail: join(
                    row.item.type,
                    formatMonthRange(row.item.startMonth, row.item.endMonth) || null,
                ),
            })),
        },
        {
            title: t('journal.resumeImportDialog.education'),
            updates: r.educationUpdates,
            rows: r.education.map((row) => ({
                row,
                label: row.item.school,
                detail: join(
                    row.item.degree,
                    row.item.fieldOfStudy,
                    formatMonthRange(row.item.startMonth, row.item.endMonth) || null,
                ),
            })),
        },
        {
            title: t('journal.resumeImportDialog.certifications'),
            updates: r.certificationUpdates,
            rows: r.certifications.map((row) => ({
                row,
                label: row.item.name,
                detail: join(row.item.issuer, monthOrNull(row.item.issuedMonth)),
            })),
        },
        {
            title: t('journal.resumeImportDialog.awards'),
            updates: r.awardUpdates,
            rows: r.awards.map((row) => ({
                row,
                label: row.item.name,
                detail: join(row.item.issuer, monthOrNull(row.item.receivedMonth)),
            })),
        },
    ].filter((s) => s.rows.length || s.updates.length)
})

const count = computed(() => (review.value ? checkedCount(review.value) : 0))

const nothingFound = computed(() => {
    const r = review.value
    if (!r) return false
    return (
        !r.profile.length &&
        !r.links.length &&
        !r.experiences.length &&
        !r.experienceUpdates.length &&
        !r.highlights.length &&
        !r.highlightUpdates.length &&
        !r.education.length &&
        !r.educationUpdates.length &&
        !r.certifications.length &&
        !r.certificationUpdates.length &&
        !r.awards.length &&
        !r.awardUpdates.length &&
        !r.skills.length &&
        !r.notes
    )
})

async function chooseFile() {
    opening.value = true
    error.value = null
    try {
        const picked = await window.api.openResumeFile()
        if (picked) file.value = picked
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        opening.value = false
    }
}

async function read() {
    // An open edit blocks Read too, so a long read isn't wasted on an import Save would refuse.
    if (!file.value || hasOpenEdit.value) return
    error.value = null
    step.value = 'reading'
    const id = crypto.randomUUID()
    requestId = id
    try {
        const proposal = await window.api.readResumeWithAi(id, file.value.text)
        if (requestId !== id) return
        if (!proposal) {
            step.value = 'file'
            return
        }
        review.value = reviewOf(proposal, userStore.user, journalStore)
        dropped.value = proposal.dropped
        usage.value = proposal.usage
        step.value = 'review'
    } catch (err) {
        if (requestId !== id) return
        error.value = ipcErrorMessage(err)
        step.value = 'file'
    } finally {
        if (requestId === id) requestId = null
    }
}

function stop() {
    if (requestId) void window.api.stopResumeRead(requestId)
    requestId = null
    step.value = 'file'
}

async function save() {
    if (!review.value || saving.value || hasOpenEdit.value) return
    saving.value = true
    error.value = null
    try {
        result.value = await saveResumeImport(review.value)
        step.value = 'done'
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        saving.value = false
    }
}

function reset() {
    step.value = 'file'
    file.value = null
    review.value = null
    dropped.value = 0
    usage.value = null
    result.value = null
    error.value = null
}

function close() {
    dialog.value?.close()
}

/** Closes this first: a refused interview save shows its error on the page, which this would cover. */
function continueInterview(interview: OpenInterview) {
    close()
    interview.resume()
}

function discardInterview(interview: OpenInterview) {
    return removeRowById(
        dialog.value,
        interview.key,
        async () => {
            await interview.discard()
            return true
        },
        // The last one gone: the step's main button, or Cancel while that is still held.
        () => [...(footer.value?.querySelectorAll<HTMLElement>('button:enabled') ?? [])].at(-1),
    )
}

/** Escape mid-save would hide a write that still finishes; the summary must show. */
function onCancel(event: Event) {
    if (saving.value) event.preventDefault()
}

function onClose() {
    if (requestId) void window.api.stopResumeRead(requestId)
    requestId = null
    open.value = false
}

watch(open, (isOpen) => {
    if (isOpen) {
        reset()
        dialog.value?.showModal()
    } else if (dialog.value?.open) {
        dialog.value.close()
    }
})
</script>
