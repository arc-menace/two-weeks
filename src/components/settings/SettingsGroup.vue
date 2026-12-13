<template>
    <section
        :id="id"
        :aria-labelledby="`${id}-heading`"
        class="flex scroll-mt-32 flex-col gap-3 @3xl:scroll-mt-6"
    >
        <div
            class="flex items-center justify-between gap-4"
            :class="{ 'tw-setting-row': actionIsSwitch }"
        >
            <!-- Focusable so jumping here from the rail moves focus with the scroll. Larger and in
                 the accent, so a group reads apart from the settings under it. -->
            <h2
                :id="`${id}-heading`"
                tabindex="-1"
                class="text-brand-600 text-xl font-semibold outline-none"
            >
                {{ title }}
            </h2>
            <!-- A control for the whole group, centered on the heading. -->
            <slot name="action" />
        </div>
        <div class="flex flex-col gap-6">
            <slot />
        </div>
    </section>
</template>

<script setup lang="ts">
defineProps<{
    id: string
    title: string
    /** The action is a switch for the whole group, so the heading row tints on hover like a setting's. */
    actionIsSwitch?: boolean
}>()
</script>
