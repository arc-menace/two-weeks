<template>
    <div ref="root" :data-focus-row="experience.id" class="flex flex-col gap-4">
        <!-- Sticky inside this role's box, so it hands off to the next role's. That's why it
             sits out here, collapsing on its own, rather than inside the swap below. -->
        <!-- The rule is a pseudo-element so it spans the content width, not the bleed. -->
        <Transition name="role-header">
            <header
                v-if="!draft"
                class="bg-card after:bg-line sticky top-0 z-10 -mx-5 -my-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 px-5 py-2 after:absolute after:inset-x-5 after:bottom-0 after:h-px after:content-['']"
            >
                <h3 class="text-brand-600 text-lg font-semibold">{{ experience.title }}</h3>
                <span v-if="movedTo" class="text-ink-soft text-sm">{{ movedTo }}</span>
                <span class="text-ink-soft text-sm">{{ dates }}</span>
                <span class="ms-auto flex items-center">
                    <!-- Every role has one; the tour lights the first. -->
                    <InterviewButtons
                        v-if="aiEnabled"
                        data-tour="journal-interview"
                        :started="started"
                        :answered="answered"
                        @open="interviewOpen = true"
                        @discard="discardInterview"
                    />
                    <EditButton :label="$t('common.edit')" @click="edit" />
                    <ConfirmButton
                        color="error"
                        density="comfortable"
                        :label="$t('common.delete')"
                        :prompt="$t('journal.workExperienceRole.deletePrompt')"
                        :busy="deleting"
                        @confirm="remove"
                    >
                        <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                    </ConfirmButton>
                </span>
            </header>
        </Transition>

        <!-- Pulled up over the gap and padded back inside, so an empty view adds no space. -->
        <SwapTransition class="-mt-4">
            <div v-if="draft" class="flex flex-col gap-3 pt-4">
                <ChangedOutsideBar v-if="changedOutside" @reload="reload" />
                <WorkExperienceForm
                    v-model="draft"
                    :id-prefix="`experience-${experience.id}`"
                    :saving="saving"
                    :error="error"
                    @save="save"
                    @cancel="cancel"
                />
            </div>
            <div v-else class="flex flex-col gap-4 pt-4 empty:pt-0">
                <MarkdownView v-if="experience.description" :source="experience.description" />
                <TagList
                    :tags="experience.tags"
                    :years-of="(tag) => journalStore.skillYears.get(skillKey(tag)) ?? null"
                />
                <p v-if="error" role="alert" class="text-danger text-sm">{{ error }}</p>
            </div>
        </SwapTransition>

        <InterviewDialog
            v-if="aiEnabled && interviewOpened"
            v-model="interviewOpen"
            :interview="interview"
            :target="interviewTarget"
            @apply="saveInterview"
        />

        <!-- Each row carries the space under it, so it slides in and out with the row. -->
        <div data-focus-list class="flex flex-col">
            <h4 class="text-ink-soft mb-2 text-xs font-semibold tracking-wide uppercase">
                {{ $t('journal.workExperienceRole.highlights') }}
            </h4>
            <TransitionGroup name="tw-reveal" tag="div" class="flex flex-col">
                <div v-for="entry in experience.entries" :key="entry.id">
                    <JournalEntryItem :entry="entry" class="mb-2" />
                </div>
            </TransitionGroup>
            <SwapTransition>
                <div
                    v-if="newEntry"
                    class="border-brand-500 rounded-lg border-[1px] border-solid p-4"
                >
                    <JournalEntryForm
                        v-model="newEntry"
                        :id-prefix="`experience-${experience.id}-new-entry`"
                        :saving="savingEntry"
                        :error="entryError"
                        @save="saveEntry"
                        @cancel="newEntry = null"
                    />
                </div>
                <div v-else class="flex">
                    <AppButton data-focus-fallback variant="tonal" size="small" @click="addEntry">
                        <IconPlus class="me-1.5 h-3 w-3" aria-hidden="true" />
                        {{ $t('journal.workExperienceRole.addHighlight') }}
                    </AppButton>
                </div>
            </SwapTransition>
        </div>

        <div class="flex flex-col gap-2">
            <h4 class="text-ink-soft text-xs font-semibold tracking-wide uppercase">
                {{ $t('journal.workExperienceRole.references') }}
            </h4>
            <ReferenceList
                :experience="experience"
                @edit-contact="(id: string) => emit('editContact', id)"
            />
        </div>
    </div>
</template>

<script setup lang="ts">
// One job: its own fields in view or edit, then its entries and references,
// each of which edits independently. An interview's Save changes writes the
// job and its entry changes together.
import { computed, ref, useTemplateRef, watch } from 'vue'

import InterviewButtons from './InterviewButtons.vue'
import InterviewDialog from './InterviewDialog.vue'
import JournalEntryForm from './JournalEntryForm.vue'
import JournalEntryItem from './JournalEntryItem.vue'
import ReferenceList from './ReferenceList.vue'
import WorkExperienceForm from './WorkExperienceForm.vue'
import ConfirmButton from '../ui/ConfirmButton.vue'
import EditButton from '../ui/EditButton.vue'
import MarkdownView from '../ui/MarkdownView.vue'
import SwapTransition from '../ui/SwapTransition.vue'
import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import TagList from '../ui/TagList.vue'
import IconPlus from '../../assets/icons/plus.svg?component'
import IconTrash from '../../assets/icons/trash.svg?component'
import { removeRow } from '../../composables/deleteFocus'
import { ipcErrorMessage } from '../../composables/ipcError'
import { useJournalInterview } from '../../composables/journalInterview'
import {
    entryChangesFromInterview,
    entryDraftOf,
    entryDraftProblem,
    entryFromDraft,
    entrySaveOf,
    experienceDraftFromInterview,
    experienceDraftOf,
    experienceDraftProblem,
    experienceFromDraft,
    sameDraft,
    type EntryDraft,
    type ExperienceDraft,
} from '../../drafts/journalDraft'
import type { WorkExperience } from '../../models'
import {
    resultOfWorkingCopy,
    type InterviewExperienceFields,
    type InterviewWorkingCopy,
} from '../../shared/ai'
import { interviewJobFields, rebaseInterview } from '../../shared/interviewRebase'
import { formatMonthRange } from '../../shared/journal'
import { skillKey } from '../../shared/skills'
import { useCompanyStore } from '../../store/companies'
import { trackOpenEdit } from '../../composables/openEdits'
import { useOutsideChange } from '../../composables/outsideChange'
import { trackUnsavedEdit } from '../../composables/unsavedEdits'
import { useJournalStore } from '../../store/journal'
import AppButton from '../ui/AppButton.vue'

const props = defineProps<{
    experience: WorkExperience
    /** Its company, while it waits on another company's card (WorkExperienceSection). */
    movedTo?: string
}>()
const emit = defineEmits<{
    editContact: [contactId: string]
    /** The interview opened, maybe from outside the card: a collapsed one would hide its dialog. */
    reveal: []
}>()
const journalStore = useJournalStore()
const companyStore = useCompanyStore()

const dates = computed(() =>
    formatMonthRange(props.experience.startMonth, props.experience.endMonth, true),
)

// The experience's own fields: a draft until Save, discarded on Cancel.
const draft = ref<ExperienceDraft | null>(null)
trackOpenEdit(draft)
const saving = ref(false)
const deleting = ref(false)
const error = ref<string | null>(null)
const { changedOutside, edited, opened, closed, reload, rebased } = useOutsideChange({
    draft,
    current: () => experienceDraftOf(props.experience),
    saving: () => saving.value,
})

function edit() {
    draft.value = experienceDraftOf(props.experience)
    opened(draft.value)
    error.value = null
}

function cancel() {
    draft.value = null
    closed()
    error.value = null
}

async function save() {
    if (!draft.value || saving.value) return
    const { draft: saved } = rebased(draft.value)
    saving.value = true
    error.value = null
    try {
        await journalStore.updateWorkExperience({
            id: props.experience.id,
            ...experienceFromDraft(saved),
            ...companyStore.pickedCompanyLink(saved.companyId, saved.newCompanyName),
        })
        draft.value = null
        closed()
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        saving.value = false
    }
}

const problem = () => draft.value && experienceDraftProblem(draft.value)
trackUnsavedEdit({
    dirty: () => edited.value,
    open: () => draft.value !== null,
    async save() {
        await save()
        return draft.value === null
    },
    discard: cancel,
    problem,
    error: () => error.value,
})

const root = useTemplateRef<HTMLElement>('root')

function remove() {
    return removeRow(root.value, async () => {
        deleting.value = true
        error.value = null
        try {
            await journalStore.deleteWorkExperience(props.experience.id)
            return true
        } catch (err) {
            error.value = ipcErrorMessage(err)
            deleting.value = false
            return false
        }
    })
}

// A new entry is a draft too; nothing is written until it is saved.
const newEntry = ref<EntryDraft | null>(null)
const savingEntry = ref(false)
const entryError = ref<string | null>(null)

function addEntry() {
    newEntry.value = entryDraftOf(null)
    entryError.value = null
}

async function saveEntry() {
    if (!newEntry.value || savingEntry.value) return
    savingEntry.value = true
    entryError.value = null
    try {
        await journalStore.createJournalEntry(entryFromDraft(newEntry.value, props.experience.id))
        newEntry.value = null
    } catch (err) {
        entryError.value = ipcErrorMessage(err)
    } finally {
        savingEntry.value = false
    }
}

const entryProblem = () => newEntry.value && entryDraftProblem(newEntry.value)
trackUnsavedEdit({
    open: () => newEntry.value !== null,
    dirty: () => newEntry.value !== null && !sameDraft(newEntry.value, entryDraftOf(null)),
    async save() {
        await saveEntry()
        return newEntry.value === null
    },
    discard: () => (newEntry.value = null),
    problem: entryProblem,
    error: () => entryError.value,
})

const {
    aiEnabled,
    interview,
    open: interviewOpen,
    opened: interviewOpened,
    target: interviewTarget,
    started,
    answered,
    discard: discardInterview,
} = useJournalInterview(() => ({ kind: 'job', id: props.experience.id }))
watch(interviewOpen, (isOpen) => {
    if (isOpen) emit('reveal')
})

/** One write, so a refusal saves nothing and keeps the interview to save again. */
async function saveInterview(copy: InterviewWorkingCopy) {
    if (saving.value) return
    // Only what the interview changed, on top of the job as an undo or an edit has left it.
    type JobCopy = InterviewWorkingCopy<InterviewExperienceFields>
    const result = resultOfWorkingCopy(
        rebaseInterview(copy as JobCopy, interview.startCopy.value as JobCopy | null, {
            subject: interviewJobFields(props.experience),
            entries: props.experience.entries,
        }),
    )
    saving.value = true
    error.value = null
    interviewOpen.value = false
    draft.value = null
    closed()
    try {
        const company = companyStore.companyLinkFor(
            result.experience.companyName,
            props.experience.company,
        )
        await journalStore.saveWorkExperienceWithEntries({
            experience: {
                id: props.experience.id,
                ...experienceFromDraft(experienceDraftFromInterview(result, company)),
                newCompany: company.newCompany,
            },
            ...entrySaveOf(entryChangesFromInterview(result, props.experience.entries)),
        })
        void interview.finish(props.experience.id)
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        saving.value = false
    }
}
</script>

<style scoped>
/* Timed with SwapTransition: it collapses as the view fades out, and returns as the view fades
   in, after the form's 120ms fade. At height 0 its -my-2 margins cancel the gap below it. */
.role-header-enter-active,
.role-header-leave-active {
    interpolate-size: allow-keywords;
    overflow: hidden;
    transition:
        height 200ms ease,
        padding 200ms ease,
        opacity 200ms ease;
}

.role-header-enter-active {
    transition-delay: 120ms;
}

.role-header-enter-from,
.role-header-leave-to {
    height: 0;
    padding-block: 0;
    opacity: 0;
}
</style>
