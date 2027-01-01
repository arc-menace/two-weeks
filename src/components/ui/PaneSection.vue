<template>
    <section>
        <!-- Tall enough for a small button, so a header without one lines up with one that has it. -->
        <!-- Pinned, it reaches past the section's sides, so focus rings scroll under it too. -->
        <div
            class="flex min-h-7 items-center gap-3"
            :class="
                pinnedOn && [
                    pinnedOn,
                    'border-line sticky top-0 z-10 -mx-2 -mt-2 border-0 border-b-[1px] border-solid px-2 py-2',
                ]
            "
        >
            <h2 class="text-ink-soft text-sm font-medium">{{ title }}</h2>
            <slot name="summary" />
            <div v-if="$slots.actions" class="ms-auto flex items-center gap-1">
                <slot name="actions" />
            </div>
        </div>
        <div :class="pinnedOn ? 'mt-3' : 'mt-1.5'">
            <slot />
        </div>
    </section>
</template>

<script setup lang="ts">
// A details pane section: a quiet title, a summary beside it and actions at
// the right edge, so every section reads the same way.
defineProps<{
    title: string
    /** Keeps the header in view while the section scrolls, on this background: the pane's own. */
    pinnedOn?: string
}>()
</script>
