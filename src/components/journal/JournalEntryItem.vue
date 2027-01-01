<template>
    <article
        ref="root"
        :data-focus-row="entry.id"
        class="border-line rounded-lg border-[1px] border-solid p-4"
    >
        <SwapTransition>
            <div v-if="draft" class="flex flex-col gap-3">
                <ChangedOutsideBar v-if="changedOutside" @reload="reload" />
                <JournalEntryForm
                    v-model="draft"
                    :id-prefix="`entry-${entry.id}`"
                    :saving="saving"
                    :error="error"
                    @save="save"
                    @cancel="cancel"
                />
            </div>

            <div v-else>
                <header class="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span
                        class="bg-brand-50 text-brand-700 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize"
                    >
                        {{ entry.type }}
                    </span>
                    <h4 class="text-base font-semibold">{{ entry.title }}</h4>
                    <span v-if="dates" class="text-ink-soft text-sm">{{ dates }}</span>
                    <span class="ms-auto flex items-center">
                        <EditButton :label="$t('common.edit')" @click="edit" />
                        <ConfirmButton
                            color="error"
                            density="comfortable"
                            :label="$t('common.delete')"
                            :prompt="$t('journal.journalEntryItem.deletePrompt')"
                            :busy="deleting"
                            @confirm="remove"
                        >
                            <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                        </ConfirmButton>
                    </span>
                </header>

                <ul
                    v-if="entry.keyMetrics.length > 0"
                    class="m-0 mt-3 flex list-none flex-wrap gap-x-6 gap-y-2 p-0"
                >
                    <li
                        v-for="(metric, i) in entry.keyMetrics"
                        :key="i"
                        class="flex items-baseline gap-2"
                    >
                        <span class="text-brand-600 text-xl font-semibold">{{ metric.value }}</span>
                        <span class="text-ink-soft text-sm">{{ metric.label }}</span>
                    </li>
                </ul>

                <MarkdownView v-if="entry.description" :source="entry.description" class="mt-3" />
                <TagList
                    :tags="entry.tags"
                    :years-of="(tag) => journalStore.skillYears.get(skillKey(tag)) ?? null"
                    class="mt-3"
                />
                <p v-if="error" role="alert" class="text-danger mt-2 text-sm">{{ error }}</p>
            </div>
        </SwapTransition>
    </article>
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'

import JournalEntryForm from './JournalEntryForm.vue'
import SwapTransition from '../ui/SwapTransition.vue'
import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import ConfirmButton from '../ui/ConfirmButton.vue'
import EditButton from '../ui/EditButton.vue'
import IconTrash from '../../assets/icons/trash.svg?component'
import MarkdownView from '../ui/MarkdownView.vue'
import TagList from '../ui/TagList.vue'
import { entryDraftOf, entryDraftProblem, entryFromDraft } from '../../drafts/journalDraft'
import type { JournalEntry } from '../../models'
import { formatMonthRange } from '../../shared/journal'
import { skillKey } from '../../shared/skills'
import { useDraftEditor } from '../../composables/draftEditor'
import { useJournalStore } from '../../store/journal'

const props = defineProps<{ entry: JournalEntry }>()
const journalStore = useJournalStore()

const dates = computed(() => formatMonthRange(props.entry.startMonth, props.entry.endMonth))

const root = useTemplateRef<HTMLElement>('root')
const { draft, saving, deleting, error, changedOutside, reload, edit, cancel, save, remove } =
    useDraftEditor({
        row: () => root.value,
        draftOf: () => entryDraftOf(props.entry),
        save: (d) =>
            journalStore.updateJournalEntry({
                id: props.entry.id,
                ...entryFromDraft(d, props.entry.workExperienceId),
            }),
        problem: entryDraftProblem,
        remove: () => journalStore.deleteJournalEntry(props.entry),
    })
</script>
