<template>
    <JournalSection id="awards" data-focus-list :title="$t('journal.awardSection.title')">
        <template #actions>
            <AddButton
                :label="$t('journal.awardSection.add')"
                data-focus-fallback
                :disabled="draft !== null"
                @click="startAdding"
            />
        </template>

        <div class="flex flex-col gap-4">
            <div v-if="draft" class="bg-card rounded-card shadow-card flex flex-col gap-5 p-5">
                <div class="-mb-1 flex items-center gap-3">
                    <h3 class="text-base font-semibold">
                        {{ $t('journal.awardSection.newHeading') }}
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
                <AwardForm
                    v-model="draft"
                    id-prefix="award-new"
                    :saving="saving"
                    :error="error"
                    @save="save"
                    @cancel="cancelNew"
                />
                <InterviewDialog
                    v-if="aiEnabled"
                    v-model="open"
                    :interview="interview"
                    :target="{ kind: 'award', id: null }"
                    :draft="interviewAwardOf(draft)"
                    @apply="applyInterview"
                />
            </div>

            <AwardItem v-for="item in sorted" :key="item.id" :award="item" />

            <div
                v-if="sorted.length === 0 && !draft"
                class="bg-card rounded-card shadow-card text-ink-soft px-5 py-8 text-center text-sm"
            >
                {{ $t('journal.awardSection.empty') }}
            </div>
        </div>
    </JournalSection>
</template>

<script setup lang="ts">
// The award list and its "New award" card. The card's interview belongs to the card: it
// lives until Save, Cancel or Discard, and an unfinished one reopens the card.
import { computed } from 'vue'

import AwardForm from './AwardForm.vue'
import AwardItem from './AwardItem.vue'
import InterviewButtons from './InterviewButtons.vue'
import InterviewDialog from './InterviewDialog.vue'
import JournalSection from './JournalSection.vue'
import { useDraftEditor } from '../../composables/draftEditor'
import { useNewItemInterview } from '../../composables/journalInterview'
import {
    awardDraftFromInterview,
    awardDraftOf,
    awardDraftProblem,
    awardFromDraft,
    interviewAwardOf,
    type AwardDraft,
} from '../../drafts/journalDraft'
import { compareAwards } from '../../shared/journal'
import { useJournalStore } from '../../store/journal'
import AddButton from '../ui/AddButton.vue'

const journalStore = useJournalStore()

const sorted = computed(() => [...journalStore.awards].sort(compareAwards))

// The interview doesn't see the job picked here, so filling the form keeps it; a restored
// card has none, as the transcript doesn't keep it.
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
} = useNewItemInterview('award', {
    form: (): AwardDraft | null => draft.value,
    open: startAdding,
    fill: (fields) =>
        (draft.value = awardDraftFromInterview(fields, draft.value?.workExperienceId || null)),
    cancel() {
        cancel()
    },
    kept(form) {
        keptAt({ ...(form ?? awardDraftOf(null)), workExperienceId: '' })
    },
})

const { draft, saving, error, keptAt, edit, cancel, save } = useDraftEditor({
    draftOf: () => awardDraftOf(null),
    async save(d) {
        const id = await journalStore.createAward(awardFromDraft(d))
        void finish(id)
    },
    problem: awardDraftProblem,
    newItem: true,
    leaving,
})

function startAdding() {
    edit()
    journalStore.setJournalCollapsed('section:awards', false)
}
</script>
