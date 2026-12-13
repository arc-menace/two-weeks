<template>
    <header class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <slot name="badge" />
        <span
            class="bg-brand-50 text-brand-700 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize"
        >
            {{ entry.type }}
        </span>
        <h5 class="text-sm font-semibold">{{ entry.title }}</h5>
        <span v-if="dates" class="text-ink-soft text-sm">{{ dates }}</span>
        <span class="ms-auto flex items-center">
            <slot name="actions" />
        </span>
    </header>
    <ul
        v-if="entry.keyMetrics.length > 0"
        class="m-0 mt-2 flex list-none flex-wrap gap-x-6 gap-y-1 p-0"
    >
        <li v-for="(metric, i) in entry.keyMetrics" :key="i" class="flex items-baseline gap-2">
            <span class="text-brand-600 font-semibold">{{ metric.value }}</span>
            <span class="text-ink-soft text-sm">{{ metric.label }}</span>
        </li>
    </ul>
    <MarkdownView v-if="entry.description" :source="entry.description" class="mt-2" />
    <TagList :tags="entry.tags" class="mt-2" />
</template>

<script setup lang="ts">
// An entry that is not saved as shown: one from an interview, or a saved
// entry's old version next to its rewrite.
import { computed } from 'vue'

import MarkdownView from '../ui/MarkdownView.vue'
import TagList from '../ui/TagList.vue'
import type { EntryDraft } from '../../drafts/journalDraft'
import { formatMonthRange } from '../../shared/journal'

const props = defineProps<{ entry: EntryDraft }>()

const dates = computed(() =>
    formatMonthRange(props.entry.startMonth || null, props.entry.endMonth || null),
)
</script>
