<template>
    <JournalSection id="education" data-focus-list :title="$t('journal.educationSection.title')">
        <template #actions>
            <AddButton
                :label="$t('journal.educationSection.add')"
                data-focus-fallback
                :disabled="draft !== null"
                @click="startAdding"
            />
        </template>

        <div class="flex flex-col gap-4">
            <div v-if="draft" class="bg-card rounded-card shadow-card flex flex-col gap-5 p-5">
                <div class="-mb-1 flex items-center gap-3">
                    <h3 class="text-base font-semibold">
                        {{ $t('journal.educationSection.newHeading') }}
                    </h3>
                    <InterviewButtons
                        v-if="aiEnabled"
                        class="ms-auto"
                        :started="started"
                        :answered="answered"
                        @open="open = true"
                        @discard="discard"
                    />
                </div>
                <EducationForm
                    v-model="draft"
                    id-prefix="education-new"
                    :saving="saving"
                    :error="error"
                    @save="save"
                    @cancel="cancelNew"
                />
                <InterviewDialog
                    v-if="aiEnabled"
                    v-model="open"
                    :interview="interview"
                    :target="{ kind: 'education', id: null }"
                    :draft="educationFromDraft(draft)"
                    @apply="applyInterview"
                />
            </div>

            <EducationItem v-for="item in sorted" :key="item.id" :education="item" />

            <div
                v-if="sorted.length === 0 && !draft"
                class="bg-card rounded-card shadow-card text-ink-soft px-5 py-8 text-center text-sm"
            >
                {{ $t('journal.educationSection.empty') }}
            </div>
        </div>
    </JournalSection>
</template>

<script setup lang="ts">
// The education list and its "New education" card. The card's interview belongs to the
// card: Save changes ends it, the card's Save keeps its conversation and Cancel or Discard
// deletes it. An unfinished one reopens the card.
import { computed } from 'vue'

import EducationForm from './EducationForm.vue'
import EducationItem from './EducationItem.vue'
import InterviewButtons from './InterviewButtons.vue'
import InterviewDialog from './InterviewDialog.vue'
import JournalSection from './JournalSection.vue'
import { useDraftEditor } from '../../composables/draftEditor'
import { useNewItemInterview } from '../../composables/journalInterview'
import {
    educationDraftOf,
    educationDraftProblem,
    educationFromDraft,
    type EducationDraft,
} from '../../drafts/journalDraft'
import { compareEducation } from '../../shared/journal'
import { useJournalStore } from '../../store/journal'
import AddButton from '../ui/AddButton.vue'

const journalStore = useJournalStore()

const sorted = computed(() => [...journalStore.education].sort(compareEducation))

const {
    aiEnabled,
    interview,
    open,
    started,
    answered,
    discard,
    finish,
    cancelNew,
    applyInterview,
    leaving,
} = useNewItemInterview('education', {
    form: (): EducationDraft | null => draft.value,
    open: startAdding,
    fill: (fields) => (draft.value = educationDraftOf(fields)),
    cancel() {
        cancel()
    },
    kept(form) {
        keptAt(form ?? educationDraftOf(null))
    },
})

const { draft, saving, error, keptAt, edit, cancel, save } = useDraftEditor({
    draftOf: () => educationDraftOf(null),
    async save(d) {
        const id = await journalStore.createEducation(educationFromDraft(d))
        void finish(id)
    },
    problem: educationDraftProblem,
    newItem: true,
    leaving,
})

function startAdding() {
    edit()
    journalStore.setJournalCollapsed('section:education', false)
}
</script>
