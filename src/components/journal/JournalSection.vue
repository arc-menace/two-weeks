<template>
    <section class="flex flex-col gap-3" :aria-labelledby="`journal-${id}`">
        <header class="flex items-center gap-1.5">
            <CollapseToggle v-model="collapsed" :label="title" :controls="`journal-${id}-body`" />
            <h2 :id="`journal-${id}`" class="me-auto text-lg font-semibold">{{ title }}</h2>
            <slot name="actions" />
        </header>
        <!-- v-show, not v-if: collapsing must not throw away an edit in progress. -->
        <div v-show="!collapsed" :id="`journal-${id}-body`">
            <slot />
        </div>
    </section>
</template>

<script setup lang="ts">
// One section of the journal page: a collapsible heading over its content.
import { computed } from 'vue'

import CollapseToggle from '../ui/CollapseToggle.vue'
import { useJournalStore } from '../../store/journal'

const props = defineProps<{ id: string; title: string }>()

const journalStore = useJournalStore()

// Held in the store so it survives leaving the page; a section opens itself
// through the same key (see WorkExperienceSection's "Add").
const collapsed = computed({
    get: () => journalStore.journalCollapsed.has(`section:${props.id}`),
    set: (value: boolean) => journalStore.setJournalCollapsed(`section:${props.id}`, value),
})
</script>
