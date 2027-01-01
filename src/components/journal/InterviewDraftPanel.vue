<template>
    <!-- Flat on purpose: no boxes inside the dialog's own panes, only hairlines
         between entries and a tint on what the AI just changed. -->
    <section class="flex min-h-0 flex-col" aria-labelledby="interview-draft-title">
        <header class="flex flex-wrap items-center gap-x-2 gap-y-1 px-5 pt-3">
            <h3 id="interview-draft-title" class="text-sm font-semibold">
                {{ $t(`journal.interviewDraftPanel.heading.${kind}`) }}
            </h3>
            <span v-if="locked" class="text-ink-faint text-xs">
                {{ $t('journal.interviewDraftPanel.locked') }}
            </span>
        </header>

        <div class="me-page-gap flex flex-1 flex-col overflow-y-auto pt-2 pe-4 pb-4 ps-5">
            <div v-if="job" :class="itemClass(SUBJECT)" data-draft-item="experience">
                <InterviewJobForm
                    v-if="editingKey === SUBJECT && jobDraft"
                    v-model="jobDraft"
                    id-prefix="interview-job"
                    :saving="saving"
                    @save="saveJob"
                    @cancel="cancelEdit"
                />
                <template v-else>
                    <header class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <h4 v-if="job.title" class="text-base font-semibold">{{ job.title }}</h4>
                        <h4 v-else class="text-ink-faint text-base font-semibold italic">
                            {{ $t('journal.interviewDraftPanel.noTitle') }}
                        </h4>
                        <span class="ms-auto">
                            <AppButton
                                variant="tonal"
                                size="small"
                                :disabled="busy"
                                @click="editSubject"
                            >
                                {{ $t('common.edit') }}
                            </AppButton>
                        </span>
                    </header>
                    <p v-if="jobLine" class="text-ink-soft text-sm">{{ jobLine }}</p>
                    <MarkdownView v-if="job.description" :source="job.description" class="mt-2" />
                    <TagList :tags="job.tags" class="mt-2" />
                </template>
            </div>

            <div v-if="education" :class="itemClass(SUBJECT)" data-draft-item="education">
                <EducationForm
                    v-if="editingKey === SUBJECT && educationDraft"
                    v-model="educationDraft"
                    id-prefix="interview-education"
                    :saving="saving"
                    @save="saveEducation"
                    @cancel="cancelEdit"
                />
                <template v-else>
                    <header class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <h4 v-if="education.school" class="text-base font-semibold">
                            {{ education.school }}
                        </h4>
                        <h4 v-else class="text-ink-faint text-base font-semibold italic">
                            {{ $t('journal.interviewDraftPanel.noSchool') }}
                        </h4>
                        <span v-if="educationDates(education)" class="text-ink-soft text-sm">
                            {{ educationDates(education) }}
                        </span>
                        <span class="ms-auto">
                            <AppButton
                                variant="tonal"
                                size="small"
                                :disabled="busy"
                                @click="editSubject"
                            >
                                {{ $t('common.edit') }}
                            </AppButton>
                        </span>
                    </header>
                    <p v-if="educationSummary(education)" class="text-ink-soft text-sm">
                        {{ educationSummary(education) }}
                    </p>
                    <MarkdownView
                        v-if="education.description"
                        :source="education.description"
                        class="mt-2"
                    />
                    <TagList :tags="education.tags" class="mt-2" />
                </template>
            </div>

            <div v-if="award" :class="itemClass(SUBJECT)" data-draft-item="award">
                <AwardForm
                    v-if="editingKey === SUBJECT && awardDraft"
                    v-model="awardDraft"
                    id-prefix="interview-award"
                    no-work-experience
                    :saving="saving"
                    @save="saveAward"
                    @cancel="cancelEdit"
                />
                <template v-else>
                    <header class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <h4 v-if="award.name" class="text-base font-semibold">{{ award.name }}</h4>
                        <h4 v-else class="text-ink-faint text-base font-semibold italic">
                            {{ $t('journal.interviewDraftPanel.noName') }}
                        </h4>
                        <span v-if="award.issuer" class="text-ink-soft text-sm">
                            {{ award.issuer }}
                        </span>
                        <span class="ms-auto">
                            <AppButton
                                variant="tonal"
                                size="small"
                                :disabled="busy"
                                @click="editSubject"
                            >
                                {{ $t('common.edit') }}
                            </AppButton>
                        </span>
                    </header>
                    <p v-if="award.receivedMonth" class="text-ink-soft text-sm">
                        {{ formatMonth(award.receivedMonth) }}
                    </p>
                    <MarkdownView
                        v-if="award.description"
                        :source="award.description"
                        class="mt-2"
                    />
                    <TagList :tags="award.tags" class="mt-2" />
                </template>
            </div>

            <template v-if="hasEntries">
                <h4
                    class="text-ink-soft mb-1 text-xs font-semibold tracking-wide uppercase"
                    :class="workingCopy.subject && 'mt-4'"
                >
                    {{ $t('journal.interviewDraftPanel.highlights') }}
                </h4>
                <p v-if="!workingCopy.entries.length" class="text-ink-soft text-sm">
                    {{ $t('journal.interviewDraftPanel.noHighlights') }}
                </p>
                <article
                    v-for="(entry, index) in workingCopy.entries"
                    :key="entry.ref"
                    :class="[
                        itemClass(entry.ref),
                        index > 0 &&
                            'border-line border-x-0 border-t-[1px] border-b-0 border-solid',
                    ]"
                    :data-draft-item="entry.ref"
                >
                    <JournalEntryForm
                        v-if="editingKey === entry.ref && entryDraft"
                        v-model="entryDraft"
                        :id-prefix="`interview-entry-${entry.ref}`"
                        :saving="saving"
                        @save="saveEntry(entry.ref)"
                        @cancel="cancelEdit"
                    />
                    <template v-else>
                        <div>
                            <EntryDraftView :entry="entryDraftFromInterview(entry)">
                                <template #badge>
                                    <span
                                        v-if="entry.removal"
                                        :class="BADGE"
                                        class="bg-danger/10 text-danger"
                                    >
                                        {{ $t('journal.interviewDraftPanel.removeBadge') }}
                                    </span>
                                    <span
                                        v-else-if="reviewing && badgeOf(entry)"
                                        :class="BADGE"
                                        class="bg-ai-100 text-ai-text"
                                    >
                                        {{ badgeOf(entry) }}
                                    </span>
                                </template>
                                <template #actions>
                                    <AppButton
                                        v-if="entry.removal"
                                        variant="tonal"
                                        size="small"
                                        :disabled="busy"
                                        @click="save({ op: 'keep', ref: entry.ref })"
                                    >
                                        {{ $t('journal.interviewDraftPanel.keepHighlight') }}
                                    </AppButton>
                                    <template v-else>
                                        <EditButton
                                            :label="$t('common.edit')"
                                            :disabled="busy"
                                            @click="editEntry(entry)"
                                        />
                                        <ConfirmButton
                                            v-if="!entry.id"
                                            color="error"
                                            density="comfortable"
                                            :label="
                                                $t('journal.interviewDraftPanel.removeHighlight')
                                            "
                                            :prompt="$t('journal.interviewDraftPanel.removePrompt')"
                                            :confirm-label="$t('common.remove')"
                                            :disabled="busy"
                                            @confirm="save({ op: 'remove', ref: entry.ref })"
                                        >
                                            <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                                        </ConfirmButton>
                                        <AppButton
                                            v-else
                                            variant="text"
                                            size="small"
                                            color="error"
                                            density="comfortable"
                                            icon
                                            :aria-label="
                                                $t('journal.interviewDraftPanel.removeHighlight')
                                            "
                                            :title="
                                                $t('journal.interviewDraftPanel.removeHighlight')
                                            "
                                            :disabled="busy"
                                            @click="save({ op: 'remove', ref: entry.ref })"
                                        >
                                            <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                                        </AppButton>
                                    </template>
                                </template>
                            </EntryDraftView>
                        </div>
                        <p v-if="entry.removal?.reason" class="text-ink-soft mt-2 text-sm">
                            {{ entry.removal.reason }}
                        </p>
                    </template>
                </article>
            </template>
        </div>
    </section>
</template>

<script setup lang="ts">
// The interview's working copy beside the chat, as the AI fills it in: a job and
// its entries, an education's or an award's fields alone, or outside work's entries
// alone. Each can be edited between turns; an edit goes to main, which tells the
// model about it with the user's next message.
import { computed, ref, watch } from 'vue'

import AwardForm from './AwardForm.vue'
import ConfirmButton from '../ui/ConfirmButton.vue'
import EditButton from '../ui/EditButton.vue'
import EducationForm from './EducationForm.vue'
import EntryDraftView from './EntryDraftView.vue'
import InterviewJobForm from './InterviewJobForm.vue'
import JournalEntryForm from './JournalEntryForm.vue'
import MarkdownView from '../ui/MarkdownView.vue'
import TagList from '../ui/TagList.vue'
import IconTrash from '../../assets/icons/trash.svg?component'
import { sameDraftFields } from '../../composables/outsideChange'
import { trackUnsavedEdit } from '../../composables/unsavedEdits'
import {
    awardDraftFromInterview,
    awardDraftProblem,
    educationDraftOf,
    educationDraftProblem,
    educationFromDraft,
    entryDraftFromInterview,
    entryDraftProblem,
    interviewAwardOf,
    interviewEntryFieldsFromDraft,
    interviewFieldsFromJobDraft,
    interviewJobDraftOf,
    interviewJobDraftProblem,
    type AwardDraft,
    type EducationDraft,
    type EntryDraft,
    type InterviewJobDraft,
} from '../../drafts/journalDraft'
import {
    SUBJECT_KEY,
    type InterviewEdit,
    type InterviewForm,
    type InterviewKind,
    type InterviewSubjects,
    type InterviewWorkingCopy,
    type InterviewWorkingEntry,
} from '../../shared/ai'
import { t } from '../../i18n'
import {
    educationDates,
    educationSummary,
    formatMonth,
    formatMonthRange,
} from '../../shared/journal'
import AppButton from '../ui/AppButton.vue'

const BADGE = 'rounded-full px-2.5 py-0.5 text-xs font-semibold'
const SUBJECT = SUBJECT_KEY

const props = defineProps<{
    kind: InterviewKind
    workingCopy: InterviewWorkingCopy
    /** What the AI changed since the user last sent something, highlighted. */
    changed: ReadonlySet<string>
    /** The AI has the turn: nothing can be edited. */
    locked: boolean
    /** Saved entries are in the draft, so they show New and Updated. */
    reviewing: boolean
    /** Sends an edit to main; false if it was refused. */
    submitEdit: (edit: InterviewEdit) => Promise<boolean>
    /** Why the last edit was refused. */
    submitError: string | null
}>()

/** True while a form is open, so the dialog can hold the next message back. */
const editing = defineModel<boolean>('editing', { default: false })

/** The subject as its kind's fields, or null for any other kind. */
function subjectAs<K extends keyof InterviewSubjects>(kind: K) {
    return computed(() =>
        props.kind === kind ? (props.workingCopy.subject as InterviewSubjects[K]) : null,
    )
}
const job = subjectAs('job')
const education = subjectAs('education')
const award = subjectAs('award')
/** Education and awards are their fields alone. */
const hasEntries = computed(() => props.kind === 'job' || props.kind === 'outsideWork')

const jobLine = computed(() => {
    const e = job.value
    if (!e) return ''
    return [e.companyName, formatMonthRange(e.startMonth, e.endMonth, e.current)]
        .filter(Boolean)
        .join(' · ')
})

const editingKey = ref<string | null>(null)
const jobDraft = ref<InterviewJobDraft | null>(null)
const educationDraft = ref<EducationDraft | null>(null)
const awardDraft = ref<AwardDraft | null>(null)
const entryDraft = ref<EntryDraft | null>(null)
const saving = ref(false)

/** The open form: its draft, why it can't be saved yet, and its own Save. */
function openForm() {
    const entryRef = editingKey.value
    if (jobDraft.value) {
        const draft = jobDraft.value
        return { draft, problem: interviewJobDraftProblem(draft), save: saveJob }
    }
    if (educationDraft.value) {
        const draft = educationDraft.value
        return { draft, problem: educationDraftProblem(draft), save: saveEducation }
    }
    if (awardDraft.value) {
        const draft = awardDraft.value
        return { draft, problem: awardDraftProblem(draft), save: saveAward }
    }
    if (entryDraft.value && entryRef !== null) {
        const draft = entryDraft.value
        return { draft, problem: entryDraftProblem(draft), save: () => saveEntry(entryRef) }
    }
    return null
}
/** The open form's draft as it opened. */
let opened: unknown = null

trackUnsavedEdit({
    dirty() {
        const form = openForm()
        return form !== null && !sameDraftFields(form.draft, opened)
    },
    open: () => editingKey.value !== null,
    async save() {
        await openForm()?.save()
        return editingKey.value === null
    },
    discard: cancelEdit,
    problem: () => openForm()?.problem ?? null,
    error: () => props.submitError,
    // A new item's Save ends the interview the edit is kept in.
    savesFirst: true,
})

const busy = computed(() => props.locked || saving.value || editingKey.value !== null)

watch(editingKey, (key) => (editing.value = key !== null))

/** Padded out past the text so the tint has room around it. */
function itemClass(key: string) {
    const changed = props.changed.has(key) && editingKey.value !== key
    return ['-mx-2 px-2 py-3 transition-colors', changed && 'bg-ai-50 rounded-lg']
}

function badgeOf(entry: InterviewWorkingEntry) {
    if (!entry.id) return t('journal.interviewDraftPanel.newBadge')
    return entry.updated ? t('journal.interviewDraftPanel.updatedBadge') : null
}

/** Call with the form's draft in place. */
function startEdit(key: string) {
    editingKey.value = key
    opened = JSON.parse(JSON.stringify(openForm()?.draft ?? null))
}

function editSubject() {
    if (job.value) jobDraft.value = interviewJobDraftOf(job.value)
    if (education.value) educationDraft.value = educationDraftOf(education.value)
    // The job it came from isn't the interview's: the form hides it.
    if (award.value) awardDraft.value = awardDraftFromInterview(award.value, null)
    startEdit(SUBJECT)
}

function editEntry(entry: InterviewWorkingEntry) {
    entryDraft.value = entryDraftFromInterview(entry)
    startEdit(entry.ref)
}

function cancelEdit() {
    editingKey.value = null
    jobDraft.value = null
    educationDraft.value = null
    awardDraft.value = null
    entryDraft.value = null
}

async function send(edit: InterviewEdit) {
    if (saving.value) return
    saving.value = true
    try {
        if (await props.submitEdit(edit)) cancelEdit()
    } finally {
        saving.value = false
    }
}

async function saveSubject(fields: InterviewForm | null) {
    if (fields) await send({ op: 'set', fields })
}

const saveJob = () => saveSubject(jobDraft.value && interviewFieldsFromJobDraft(jobDraft.value))
const saveEducation = () =>
    saveSubject(educationDraft.value && educationFromDraft(educationDraft.value))
const saveAward = () => saveSubject(awardDraft.value && interviewAwardOf(awardDraft.value))

async function saveEntry(ref: string) {
    if (entryDraft.value) {
        await send({ op: 'update', ref, fields: interviewEntryFieldsFromDraft(entryDraft.value) })
    }
}

function save(edit: InterviewEdit) {
    void send(edit)
}
</script>
