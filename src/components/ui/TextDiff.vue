<template>
    <!-- Raw text, not rendered markdown: a diff mark inside a heading or list
         would be lost or break the markup. -->
    <div class="max-h-80 overflow-y-auto text-sm break-words whitespace-pre-wrap">
        <template v-for="(part, i) in parts" :key="i">
            <ins v-if="part.added" class="bg-brand-500/15 rounded-sm no-underline">{{
                part.value
            }}</ins>
            <del v-else-if="part.removed" class="text-danger bg-danger/10 rounded-sm">{{
                part.value
            }}</del>
            <span v-else>{{ part.value }}</span>
        </template>
    </div>
</template>

<script setup lang="ts">
// A word diff of two texts, for reviewing a proposed rewrite (sc-327's notes and
// descriptions) without reading both in full.
import { diffWordsWithSpace } from 'diff'
import { computed } from 'vue'

const props = defineProps<{ before: string | null; after: string }>()

const parts = computed(() => diffWordsWithSpace(props.before ?? '', props.after))
</script>
