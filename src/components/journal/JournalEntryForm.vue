<template>
    <form class="flex flex-col gap-4" @submit.prevent="submit">
        <div class="grid grid-cols-1 gap-4 md:grid-cols-[12rem_1fr]">
            <!-- A combobox, not a select: the presets are suggestions, and a
                 type nobody anticipated is just typed in. -->
            <ComboField
                :id="`${idPrefix}-type`"
                v-model="draft.type"
                :label="$t('journal.journalEntryForm.type')"
                :suggestions="typeSuggestions"
            />
            <TextField
                :id="`${idPrefix}-title`"
                v-model="draft.title"
                :label="$t('journal.journalEntryForm.title')"
                :placeholder="$t('journal.journalEntryForm.titlePlaceholder')"
            />
        </div>

        <div class="flex flex-wrap gap-4">
            <TextField
                :id="`${idPrefix}-start`"
                v-model="draft.startMonth"
                :label="$t('journal.journalEntryForm.start')"
                type="month"
                input-class="w-44"
            />
            <TextField
                :id="`${idPrefix}-end`"
                v-model="draft.endMonth"
                :label="$t('journal.journalEntryForm.end')"
                type="month"
                input-class="w-44"
                :min="draft.startMonth || undefined"
            />
        </div>

        <AutoGrowTextarea
            :id="`${idPrefix}-description`"
            v-model="draft.description"
            :label="$t('journal.journalEntryForm.description')"
            :placeholder="$t('journal.journalEntryForm.descriptionPlaceholder')"
            :hint="$t('journal.journalEntryForm.markdownHint')"
        />

        <KeyMetricsEditor v-model="draft.keyMetrics" />

        <JournalTagInput
            :id="`${idPrefix}-tags`"
            v-model="draft.tags"
            :label="$t('journal.journalEntryForm.tags')"
        />

        <div class="flex flex-wrap items-center gap-2">
            <AppButton
                color="primary"
                size="small"
                type="submit"
                :loading="saving"
                :disabled="problem !== null"
            >
                {{ saveLabel ?? $t('common.save') }}
            </AppButton>
            <AppButton
                variant="text"
                size="small"
                type="button"
                :disabled="saving"
                @click="emit('cancel')"
            >
                {{ $t('common.cancel') }}
            </AppButton>
            <span v-if="error" role="alert" class="text-danger text-sm">{{ error }}</span>
            <span v-else-if="problem && draft.title" class="text-ink-faint text-sm">
                {{ problem }}
            </span>
        </div>
    </form>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import AutoGrowTextarea from '../ui/AutoGrowTextarea.vue'
import ComboField from '../ui/ComboField.vue'
import KeyMetricsEditor from './KeyMetricsEditor.vue'
import JournalTagInput from './JournalTagInput.vue'
import TextField from '../ui/TextField.vue'
import { entryDraftProblem, type EntryDraft } from '../../drafts/journalDraft'
import { journalEntryTypePresets } from '../../shared/journal'
import { useJournalStore } from '../../store/journal'
import AppButton from '../ui/AppButton.vue'

withDefaults(
    defineProps<{
        idPrefix: string
        saving?: boolean
        error?: string | null
        saveLabel?: string
    }>(),
    // Unset reads as the catalog's Save, in the template.
    { saving: false, error: null, saveLabel: undefined },
)

const emit = defineEmits<{ save: []; cancel: [] }>()
const draft = defineModel<EntryDraft>({ required: true })
const journalStore = useJournalStore()

/** Presets first, then whatever else the user has saved before. */
const typeSuggestions = computed(() => {
    const presets = journalEntryTypePresets()
    const seen = new Set(presets.map((t) => t.toLowerCase()))
    return [...presets, ...journalStore.journalEntryTypes.filter((t) => !seen.has(t.toLowerCase()))]
})

const problem = computed(() => entryDraftProblem(draft.value))

function submit() {
    if (problem.value === null) emit('save')
}
</script>
