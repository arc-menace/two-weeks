<template>
    <!-- Placeholder rows while the documents folder is read, so a section isn't
         taken for empty. Revealed on the page skeleton's timing, so a quick read shows none. -->
    <div
        class="tw-skeleton-reveal flex flex-col gap-2.5 py-1.5 pe-2"
        :style="{ paddingInlineStart: indent, ...reveal }"
        aria-hidden="true"
    >
        <div
            v-for="i in count"
            :key="i"
            class="tw-skeleton h-3"
            :class="i % 2 ? 'w-3/4' : 'w-1/2'"
        ></div>
    </div>
</template>

<script setup lang="ts">
import { useSkeletonReveal } from '../../composables/skeletonReveal'

defineProps<{ count: number; indent: string }>()

const reveal = useSkeletonReveal()
</script>
