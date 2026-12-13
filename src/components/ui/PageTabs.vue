<template>
    <div class="tw-tabs" :class="{ 'tw-tabs--grow': grow }" role="tablist">
        <button
            v-for="tab in tabs"
            :key="tab.value"
            type="button"
            role="tab"
            class="tw-tabs__tab"
            :aria-selected="tab.value === model"
            :tabindex="tab.value === model ? 0 : -1"
            @click="model = tab.value"
            @keydown="onKey"
        >
            {{ tab.label }}
        </button>
    </div>
</template>

<script setup lang="ts" generic="T extends string">
// A row of underlined tabs that switches what a page or panel shows. The caller
// owns the panels; this only picks one. Not TabStrip, which is the document tabs.
import { moveRovingFocus } from '../../composables/rovingFocus'

const props = defineProps<{
    tabs: readonly { value: T; label: string }[]
    /** Tabs share the full width instead of hugging their labels. */
    grow?: boolean
}>()

const model = defineModel<T>({ required: true })

// Arrow keys, Home and End move the selection with the focus, as the tabs pattern expects.
function onKey(event: KeyboardEvent) {
    const next = moveRovingFocus(event, { axis: 'horizontal' })
    if (next !== null) model.value = props.tabs[next].value
}
</script>

<style scoped>
@layer components {
    .tw-tabs {
        display: flex;
        height: 36px;
    }

    .tw-tabs__tab {
        min-width: 90px;
        padding: 0 16px;
        border: 0;
        /* Always there, so selecting a tab doesn't shift its label. */
        border-bottom: 2px solid transparent;
        background: transparent;
        color: var(--color-ink);
        white-space: nowrap;
        transition: background-color 150ms;
    }

    .tw-tabs--grow .tw-tabs__tab {
        flex: 1 1 0;
        min-width: 0;
    }

    .tw-tabs__tab:hover,
    .tw-tabs__tab:focus-visible {
        background: color-mix(in srgb, currentColor 8%, transparent);
    }

    /* Inset, so a row of tabs flush against a card edge doesn't clip it. */
    .tw-tabs__tab:focus-visible {
        outline-offset: -2px;
    }

    .tw-tabs__tab[aria-selected='true'] {
        border-bottom-color: var(--color-brand-500);
        color: var(--color-brand-500);
    }
}
</style>
