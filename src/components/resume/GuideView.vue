<template>
    <section class="flex h-full min-h-0 flex-col" :aria-label="$t('resume.guideView.title')">
        <div
            class="border-line text-ink-soft flex min-h-10 flex-none items-center border-0 border-b-[1px] border-solid px-3 py-1 text-xs"
        >
            <span>{{ $t('resume.guideView.readOnly') }}</span>
        </div>
        <div class="guide min-h-0 flex-1 overflow-y-auto px-5 py-4">
            <MarkdownView :source="RESUME_GUIDE" class="max-w-3xl" />
        </div>
    </section>
</template>

<script setup lang="ts">
// The shipped resume guide (sc-299): what the markdown, styles and templates
// can do. One file, so the AI tools can read the same text.
import RESUME_GUIDE from '../../assets/resume-guide.md?raw'
import MarkdownView from '../ui/MarkdownView.vue'
</script>

<style scoped>
/* MarkdownView sizes every heading alike; a long guide needs them apart. */
.guide :deep(h1) {
    font-size: 1.25rem;
}
.guide :deep(h2) {
    font-size: 1.1rem;
    margin-top: 1.5rem;
}
.guide :deep(h3) {
    font-size: 0.95rem;
    margin-top: 1rem;
}
</style>
