<template>
    <JournalSection
        id="outside-work"
        data-focus-list
        :title="$t('journal.standaloneEntriesSection.title')"
    >
        <template #actions>
            <InterviewButtons
                v-if="aiEnabled"
                :started="started"
                :answered="answered"
                @open="open = true"
                @discard="discard"
            />
            <!-- Here rather than in the body, which a collapsed section hides. -->
            <InterviewDialog
                v-if="aiEnabled && opened"
                v-model="open"
                :interview="interview"
                :target="TARGET"
                @apply="saveInterview"
            />
            <AddButton
                :label="$t('journal.standaloneEntriesSection.add')"
                data-focus-fallback
                :disabled="draft !== null"
                @click="startAdding"
            />
        </template>

        <SwapTransition>
            <!-- Each row carries the space under it, so it slides in and out with the row; the
                 bottom padding is short by the last one's. -->
            <div
                v-if="draft || journalStore.standaloneEntries.length > 0"
                class="bg-card rounded-card shadow-card flex flex-col p-5 pb-3"
            >
                <TransitionGroup name="tw-reveal" tag="div" class="flex flex-col">
                    <div v-for="entry in journalStore.standaloneEntries" :key="entry.id">
                        <JournalEntryItem :entry="entry" class="mb-2" />
                    </div>
                </TransitionGroup>
                <Transition name="tw-reveal">
                    <div v-if="draft">
                        <div class="border-brand-500 mb-2 rounded-lg border-[1px] border-solid p-4">
                            <JournalEntryForm
                                v-model="draft"
                                id-prefix="standalone-new-entry"
                                :saving="saving"
                                :error="error"
                                @save="save"
                                @cancel="cancel"
                            />
                        </div>
                    </div>
                </Transition>
            </div>
            <div
                v-else
                class="bg-card rounded-card shadow-card text-ink-soft px-5 py-8 text-center text-sm"
            >
                {{ $t('journal.standaloneEntriesSection.empty') }}
            </div>
        </SwapTransition>
        <p v-if="interviewError" role="alert" class="text-danger mt-2 text-sm">
            {{ interviewError }}
        </p>
    </JournalSection>
</template>

<script setup lang="ts">
// Entries that belong to no job, so side projects and volunteering have a home. Its
// interview covers them all at once, and its Save writes every change in one go.
import { ref } from 'vue'

import InterviewButtons from './InterviewButtons.vue'
import InterviewDialog from './InterviewDialog.vue'
import JournalEntryForm from './JournalEntryForm.vue'
import JournalEntryItem from './JournalEntryItem.vue'
import JournalSection from './JournalSection.vue'
import { useDraftEditor } from '../../composables/draftEditor'
import { ipcErrorMessage } from '../../composables/ipcError'
import { useJournalInterview } from '../../composables/journalInterview'
import {
    entryChangesFromInterview,
    entryDraftOf,
    entryDraftProblem,
    entryFromDraft,
    entrySaveOf,
} from '../../drafts/journalDraft'
import {
    entriesOfWorkingCopy,
    type InterviewTarget,
    type InterviewWorkingCopy,
} from '../../shared/ai'
import { rebaseInterview } from '../../shared/interviewRebase'
import { useJournalStore } from '../../store/journal'
import AddButton from '../ui/AddButton.vue'
import SwapTransition from '../ui/SwapTransition.vue'

const TARGET: InterviewTarget = { kind: 'outsideWork', id: null }

const journalStore = useJournalStore()

const { draft, saving, error, edit, cancel, save } = useDraftEditor({
    draftOf: () => entryDraftOf(null),
    save: (d) => journalStore.createJournalEntry(entryFromDraft(d, null)),
    problem: entryDraftProblem,
    newItem: true,
})

function startAdding() {
    edit()
    journalStore.setJournalCollapsed('section:outside-work', false)
}

const { aiEnabled, interview, open, opened, started, answered, discard } = useJournalInterview(
    () => TARGET,
)
const interviewError = ref<string | null>(null)
const savingInterview = ref(false)

/** One write, so a refusal saves nothing and keeps the interview to save again. */
async function saveInterview(copy: InterviewWorkingCopy) {
    if (savingInterview.value) return
    savingInterview.value = true
    interviewError.value = null
    open.value = false
    try {
        const rows = journalStore.standaloneEntries
        const rebased = rebaseInterview(copy, interview.startCopy.value, {
            subject: null,
            entries: rows,
        })
        const changes = entryChangesFromInterview(entriesOfWorkingCopy(rebased), rows)
        await journalStore.saveStandaloneEntries(entrySaveOf(changes))
        void interview.finish(null)
    } catch (err) {
        interviewError.value = ipcErrorMessage(err)
    } finally {
        savingInterview.value = false
    }
}
</script>
