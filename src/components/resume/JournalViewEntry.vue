<template>
    <article class="border-line rounded-lg border-[1px] border-solid p-3">
        <header class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span
                class="bg-brand-50 text-brand-700 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize"
            >
                {{ entry.type }}
            </span>
            <h4 class="text-sm font-semibold">{{ entry.title }}</h4>
            <span v-if="dates" class="text-ink-soft text-sm">{{ dates }}</span>
        </header>
        <ul
            v-if="entry.keyMetrics.length"
            class="m-0 mt-2 flex list-none flex-wrap gap-x-6 gap-y-1 p-0"
        >
            <li v-for="(metric, i) in entry.keyMetrics" :key="i" class="flex items-baseline gap-2">
                <span class="text-brand-600 font-semibold">{{ metric.value }}</span>
                <span class="text-ink-soft text-sm">{{ metric.label }}</span>
            </li>
        </ul>
        <MarkdownView v-if="entry.description" :source="entry.description" class="mt-2" />
    </article>
</template>

<script setup lang="ts">
// One journal entry in the read-only journal tab: JournalEntryItem without its edit and delete.
import { computed } from 'vue'
import MarkdownView from '../ui/MarkdownView.vue'
import type { JournalEntry } from '../../models'
import { formatMonthRange } from '../../shared/journal'

const props = defineProps<{ entry: JournalEntry }>()

const dates = computed(() => formatMonthRange(props.entry.startMonth, props.entry.endMonth))
</script>
