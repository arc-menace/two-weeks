<template>
    <!-- Stands in for the resume page's document tabs while Monaco loads and they are restored:
         that many tab placeholders, or the empty state itself when none will come back. -->
    <ResumeEmptyState v-if="!tabCount" />
    <div
        v-else
        class="bg-card rounded-card shadow-card flex h-full min-h-0 flex-col gap-3 p-5"
        :class="{ 'tw-skeleton-reveal': reveal }"
        :style="reveal ? revealStyle : undefined"
        role="status"
        aria-busy="true"
        :aria-label="$t('layout.editorSkeleton.loading')"
    >
        <div class="flex gap-2">
            <div
                v-for="i in Math.min(tabCount, MAX_TABS)"
                :key="i"
                class="tw-skeleton h-6"
                :class="TAB_WIDTHS[i % 2]"
            ></div>
        </div>
        <div class="tw-skeleton mt-2 h-3.5 w-2/5"></div>
        <div class="tw-skeleton h-3.5 w-4/5"></div>
        <div class="tw-skeleton h-3.5 w-3/4"></div>
        <div class="tw-skeleton h-3.5 w-1/2"></div>
        <div class="tw-skeleton h-3.5 w-2/3"></div>
    </div>
</template>

<script setup lang="ts">
import ResumeEmptyState from '../resume/ResumeEmptyState.vue'
import { storedDocumentTabCount } from '../../composables/documentTabsHint'
import { useSkeletonReveal } from '../../composables/skeletonReveal'

const { reveal = true } = defineProps<{
    /** False inside the page skeleton, which reveals itself. */
    reveal?: boolean
}>()

// Past this the strip would overflow a narrow window; the real one scrolls.
const MAX_TABS = 5
const TAB_WIDTHS = ['w-24', 'w-32']

// Read once: the skeleton is gone before the tabs could change.
const tabCount = storedDocumentTabCount()
const revealStyle = useSkeletonReveal()
</script>
