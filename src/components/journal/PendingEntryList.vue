<template>
    <div class="flex flex-col gap-2">
        <h4 class="text-ink-soft text-xs font-semibold tracking-wide uppercase">
            {{ $t('journal.pendingEntryList.heading') }}
        </h4>
        <p class="text-ink-faint -mt-1 text-xs">
            {{ $t('journal.pendingEntryList.savedWithJob') }}
        </p>
        <article
            v-for="(entry, index) in entries"
            :key="index"
            class="rounded-lg border-[1px] border-solid p-4"
            :class="editingIndex === index ? 'border-brand-500' : 'border-line'"
        >
            <JournalEntryForm
                v-if="editingIndex === index && editDraft"
                v-model="editDraft"
                :id-prefix="`pending-entry-${index}`"
                :save-label="$t('common.done')"
                @save="finishEdit"
                @cancel="cancelEdit"
            />
            <EntryDraftView v-else :entry="entry">
                <template #actions>
                    <EditButton
                        :label="$t('common.edit')"
                        :disabled="editingIndex !== null"
                        @click="startEdit(index)"
                    />
                    <AppButton
                        variant="text"
                        size="small"
                        color="error"
                        density="comfortable"
                        icon
                        :aria-label="$t('common.remove')"
                        :title="$t('common.remove')"
                        :disabled="editingIndex !== null"
                        @click="remove(index)"
                    >
                        <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                    </AppButton>
                </template>
            </EntryDraftView>
        </article>
    </div>
</template>

<script setup lang="ts">
// Entries the interview produced for a job that is not saved yet. Edited on a
// copy, so Cancel leaves the entry as it was; nothing is written until the
// job's own Save.
import { ref, watch } from 'vue'

import EntryDraftView from './EntryDraftView.vue'
import JournalEntryForm from './JournalEntryForm.vue'
import { entryDraftCopy, type EntryDraft } from '../../drafts/journalDraft'
import AppButton from '../ui/AppButton.vue'
import EditButton from '../ui/EditButton.vue'
import IconTrash from '../../assets/icons/trash.svg?component'

const entries = defineModel<EntryDraft[]>({ required: true })
/** True while an entry is open, so the job's Save can wait for it. */
const editing = defineModel<boolean>('editing', { default: false })

const editingIndex = ref<number | null>(null)
const editDraft = ref<EntryDraft | null>(null)

watch(editingIndex, (index) => (editing.value = index !== null))

function startEdit(index: number) {
    editingIndex.value = index
    editDraft.value = entryDraftCopy(entries.value[index])
}

function finishEdit() {
    const index = editingIndex.value
    if (index === null || !editDraft.value) return
    entries.value = entries.value.map((e, i) => (i === index ? editDraft.value! : e))
    cancelEdit()
}

function cancelEdit() {
    editingIndex.value = null
    editDraft.value = null
}

function remove(index: number) {
    entries.value = entries.value.filter((_, i) => i !== index)
}
</script>
