<template>
    <article ref="root" :data-focus-row="award.id" class="bg-card rounded-card shadow-card p-5">
        <SwapTransition>
            <div v-if="draft" class="flex flex-col gap-3">
                <ChangedOutsideBar v-if="changedOutside" @reload="reload" />
                <AwardForm
                    v-model="draft"
                    :id-prefix="`award-${award.id}`"
                    :saving="saving"
                    :error="error"
                    @save="save"
                    @cancel="cancel"
                />
            </div>

            <div v-else class="flex flex-col gap-2">
                <header class="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <IconTrophy class="text-ink-faint h-4 w-4" aria-hidden="true" />
                    <h3 class="text-base font-semibold">{{ award.name }}</h3>
                    <span v-if="award.issuer" class="text-ink-soft text-sm">{{
                        award.issuer
                    }}</span>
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
                            :label="$t('journal.awardItem.deleteLabel')"
                            :prompt="$t('journal.awardItem.deletePrompt')"
                            :confirm-label="$t('common.delete')"
                            :busy="deleting"
                            @confirm="remove"
                        >
                            <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                        </ConfirmButton>
                    </span>
                </header>
                <p v-if="details" class="text-ink-soft text-sm">{{ details }}</p>
                <MarkdownView v-if="award.description" :source="award.description" />
                <TagList
                    :tags="award.tags"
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

import AwardForm from './AwardForm.vue'
import InterviewButtons from './InterviewButtons.vue'
import InterviewDialog from './InterviewDialog.vue'
import SwapTransition from '../ui/SwapTransition.vue'
import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import ConfirmButton from '../ui/ConfirmButton.vue'
import MarkdownView from '../ui/MarkdownView.vue'
import TagList from '../ui/TagList.vue'
import IconTrash from '../../assets/icons/trash.svg?component'
import IconTrophy from '../../assets/icons/trophy.svg?component'
import { useDraftEditor } from '../../composables/draftEditor'
import { useSavedItemInterview } from '../../composables/journalInterview'
import { awardDraftOf, awardDraftProblem, awardFromDraft } from '../../drafts/journalDraft'
import type { Award } from '../../models'
import { experienceLabel, formatMonth } from '../../shared/journal'
import { skillKey } from '../../shared/skills'
import { useJournalStore } from '../../store/journal'
import EditButton from '../ui/EditButton.vue'

const props = defineProps<{ award: Award }>()
const journalStore = useJournalStore()

// A deleted job reads as none.
const experience = computed(
    () => journalStore.workExperiences.find((e) => e.id === props.award.workExperienceId) ?? null,
)

/** 'Mar 2024 · Senior Engineer at Acme' */
const details = computed(() => {
    const received = props.award.receivedMonth ? formatMonth(props.award.receivedMonth) : ''
    return [received, experience.value ? experienceLabel(experience.value) : '']
        .filter(Boolean)
        .join(' · ')
})

const root = useTemplateRef<HTMLElement>('root')
const { draft, saving, deleting, error, changedOutside, reload, edit, cancel, save, remove } =
    useDraftEditor({
        row: () => root.value,
        draftOf: () => ({
            ...awardDraftOf(props.award),
            workExperienceId: experience.value?.id ?? '',
        }),
        save: (d) => journalStore.updateAward({ id: props.award.id, ...awardFromDraft(d) }),
        problem: awardDraftProblem,
        remove: () => journalStore.deleteAward(props.award.id),
    })

// The interview doesn't see the award's job, so its Save keeps the one it has.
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
} = useSavedItemInterview('award', () => props.award.id, {
    row: () => props.award,
    write: (fields) =>
        journalStore.updateAward({
            id: props.award.id,
            ...fields,
            workExperienceId: experience.value?.id ?? null,
        }),
    closeForm: cancel,
})
</script>
