<template>
    <div class="flex h-full flex-col">
        <h2 class="text-ink text-2xl leading-tight font-semibold tracking-tight">
            {{ title }}
        </h2>
        <p v-if="subtitle" class="text-ink-soft mt-2 text-sm leading-relaxed">
            {{ subtitle }}
        </p>

        <!-- min-h-0 + flex-1 so a step can hand its own slack to one child
             (the terms box) instead of stacking a second scrollbar. -->
        <div class="mt-7 flex min-h-0 flex-1 flex-col">
            <slot />
        </div>
    </div>
</template>

<script setup lang="ts">
// The heading block every wizard step shares, so the four of them line up
// instead of each inventing its own spacing.
defineProps<{
    title: string
    subtitle?: string
}>()
</script>
