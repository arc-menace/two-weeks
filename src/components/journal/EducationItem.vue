<template>
    <article ref="root" :data-focus-row="education.id" class="bg-card rounded-card shadow-card p-5">
        <SwapTransition>
            <div v-if="draft" class="flex flex-col gap-3">
                <ChangedOutsideBar v-if="changedOutside" @reload="reload" />
                <EducationForm
                    v-model="draft"
                    :id-prefix="`education-${education.id}`"
                    :saving="saving"
                    :error="error"
                    @save="save"
                    @cancel="cancel"
                />
            </div>

            <div v-else class="flex flex-col gap-2">
                <header class="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <IconGraduation class="text-ink-faint h-4 w-4" aria-hidden="true" />
                    <h3 class="text-base font-semibold">{{ education.school }}</h3>
                    <span v-if="dates" class="text-ink-soft text-sm">{{ dates }}</span>
                    <span class="ms-auto flex items-center">
                        <InterviewButtons
                            v-if="aiEnabled"
                            :started="started"
                            :answered="answered"
                            @open="open = true"
                            @discard="discard"
                        />
                        <EditButton :label="$t('common.edit')" @click="edit" />
                        <ConfirmButton
                            color="error"
                            density="comfortable"
                            :label="$t('journal.educationItem.deleteLabel')"
                            :prompt="$t('journal.educationItem.deletePrompt')"
                            :confirm-label="$t('common.delete')"
                            :busy="deleting"
                            @confirm="remove"
                        >
                            <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                        </ConfirmButton>
                    </span>
                </header>
                <p v-if="summary" class="text-ink-soft text-sm">{{ summary }}</p>
                <MarkdownView v-if="education.description" :source="education.description" />
                <TagList
                    :tags="education.tags"
                    :years-of="(tag) => journalStore.skillYears.get(skillKey(tag)) ?? null"
                />
                <p v-if="error || interviewError" role="alert" class="text-danger text-sm">
                    {{ error ?? interviewError }}
                </p>
            </div>
        </SwapTransition>
        <InterviewDialog
            v-if="aiEnabled && opened"
            v-model="open"
            :interview="interview"
            :target="target"
            @apply="saveInterview"
        />
    </article>
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'

import EducationForm from './EducationForm.vue'
import InterviewButtons from './InterviewButtons.vue'
import InterviewDialog from './InterviewDialog.vue'
import SwapTransition from '../ui/SwapTransition.vue'
import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import ConfirmButton from '../ui/ConfirmButton.vue'
import MarkdownView from '../ui/MarkdownView.vue'
import TagList from '../ui/TagList.vue'
import IconGraduation from '../../assets/icons/graduation-cap.svg?component'
import IconTrash from '../../assets/icons/trash.svg?component'
import { useDraftEditor } from '../../composables/draftEditor'
import { useSavedItemInterview } from '../../composables/journalInterview'
import {
    educationDraftOf,
    educationDraftProblem,
    educationFromDraft,
} from '../../drafts/journalDraft'
import type { Education } from '../../models'
import { educationDates, educationSummary } from '../../shared/journal'
import { skillKey } from '../../shared/skills'
import { useJournalStore } from '../../store/journal'
import EditButton from '../ui/EditButton.vue'

const props = defineProps<{ education: Education }>()
const journalStore = useJournalStore()

const dates = computed(() => educationDates(props.education))
const summary = computed(() => educationSummary(props.education))

const root = useTemplateRef<HTMLElement>('root')
const { draft, saving, deleting, error, changedOutside, reload, edit, cancel, save, remove } =
    useDraftEditor({
        row: () => root.value,
        draftOf: () => educationDraftOf(props.education),
        save: (d) =>
            journalStore.updateEducation({ id: props.education.id, ...educationFromDraft(d) }),
        problem: educationDraftProblem,
        remove: () => journalStore.deleteEducation(props.education.id),
    })

const {
    aiEnabled,
    interview,
    target,
    open,
    opened,
    started,
    answered,
    discard,
    interviewError,
    saveInterview,
} = useSavedItemInterview('education', () => props.education.id, {
    row: () => props.education,
    write: (fields) => journalStore.updateEducation({ id: props.education.id, ...fields }),
    closeForm: cancel,
})
</script>
