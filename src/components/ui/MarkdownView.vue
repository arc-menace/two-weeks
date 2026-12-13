<template>
    <!-- eslint-disable-next-line vue/no-v-html -- sanitized in renderMarkdown() -->
    <div class="markdown text-ink text-sm" v-html="html" />
</template>

<script setup lang="ts">
import { computed } from 'vue'

import { renderMarkdown } from '../../composables/markdown'

const props = defineProps<{ source: string }>()

const html = computed(() => renderMarkdown(props.source))
</script>

<style scoped>
/* No Preflight, so the basics are restated here rather than pulling in a
   typography plugin. */
.markdown {
    line-height: 1.55;
}
.markdown :deep(> * + *) {
    margin-top: 0.5rem;
}
.markdown :deep(ul) {
    list-style: disc;
    padding-inline-start: 1.25rem;
}
.markdown :deep(ol) {
    list-style: decimal;
    padding-inline-start: 1.25rem;
}
.markdown :deep(h1),
.markdown :deep(h2),
.markdown :deep(h3),
.markdown :deep(h4) {
    font-size: 0.95rem;
    font-weight: 600;
}
.markdown :deep(a) {
    color: var(--color-brand-600);
    text-decoration: underline;
}
.markdown :deep(code) {
    font-family: ui-monospace, monospace;
    font-size: 0.85em;
    background: var(--color-surface);
    padding: 0.05rem 0.3rem;
    border-radius: 4px;
}
.markdown :deep(pre) {
    background: var(--color-surface);
    padding: 0.5rem 0.75rem;
    border-radius: 6px;
    overflow-x: auto;
}
.markdown :deep(pre code) {
    padding: 0;
}
.markdown :deep(table) {
    border-collapse: collapse;
}
.markdown :deep(th),
.markdown :deep(td) {
    border: 1px solid var(--color-line);
    padding: 0.25rem 0.5rem;
    text-align: start;
}
.markdown :deep(blockquote) {
    margin: 0;
    border-inline-start: 3px solid var(--color-line);
    padding-inline-start: 0.75rem;
    color: var(--color-ink-soft);
}
</style>
