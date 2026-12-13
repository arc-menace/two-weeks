<template>
    <section>
        <!-- Tall enough for a small button, so a header without one lines up with one that has it. -->
        <div class="flex min-h-7 items-center gap-3">
            <h2 class="text-ink-soft text-sm font-medium">{{ title }}</h2>
            <slot name="summary" />
            <div v-if="$slots.actions" class="ms-auto flex items-center gap-1">
                <slot name="actions" />
            </div>
        </div>
        <div class="mt-1.5">
            <slot />
        </div>
    </section>
</template>

<script setup lang="ts">
// A details pane section: a quiet title, a summary beside it and actions at
// the right edge, so every section reads the same way.
defineProps<{ title: string }>()
</script>
