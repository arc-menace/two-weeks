<template>
    <JournalSection id="notes" :title="$t('journal.notesSection.title')">
        <template #actions>
            <EditButton
                :label="$t('journal.notesSection.edit')"
                :disabled="draft !== null"
                @click="startEditing"
            />
        </template>

        <div class="bg-card rounded-card shadow-card p-5">
            <SwapTransition>
                <div v-if="draft !== null" class="flex flex-col gap-4">
                    <ChangedOutsideBar v-if="changedOutside" @reload="reload" />
                    <form id="notes-form" @submit.prevent="save">
                        <AutoGrowTextarea
                            id="journal-notes"
                            v-model="draft"
                            :label="$t('journal.notesSection.label')"
                            :placeholder="$t('journal.notesSection.placeholder')"
                            :hint="$t('journal.notesSection.markdownHint')"
                            :max-rows="24"
                        />
                    </form>
                    <JournalFormButtons
                        form="notes-form"
                        :saving="saving"
                        :error="error"
                        @cancel="cancel"
                    />
                </div>

                <MarkdownView v-else-if="notes" :source="notes" />

                <p v-else class="text-ink-soft py-3 text-center text-sm">
                    {{ $t('journal.notesSection.empty') }}
                </p>
            </SwapTransition>
        </div>
    </JournalSection>
</template>

<script setup lang="ts">
// One free-form markdown document on the user row.
import { computed } from 'vue'

import AutoGrowTextarea from '../ui/AutoGrowTextarea.vue'
import JournalFormButtons from './JournalFormButtons.vue'
import JournalSection from './JournalSection.vue'
import MarkdownView from '../ui/MarkdownView.vue'
import SwapTransition from '../ui/SwapTransition.vue'
import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import EditButton from '../ui/EditButton.vue'
import { useDraftEditor } from '../../composables/draftEditor'
import { useJournalStore } from '../../store/journal'
import { useUserStore } from '../../store/user'

const userStore = useUserStore()
const journalStore = useJournalStore()
const notes = computed(() => userStore.user?.journalNotes ?? null)

const { draft, saving, error, changedOutside, reload, edit, cancel, save } = useDraftEditor({
    draftOf: () => notes.value ?? '',
    // Untouched, it writes nothing, so it can't put back notes an undo changed meanwhile.
    save: async (d, opened) => {
        if (d !== opened) await userStore.updateUser({ journalNotes: d.trim() || null })
    },
})

function startEditing() {
    edit()
    journalStore.setJournalCollapsed('section:notes', false)
}
</script>
