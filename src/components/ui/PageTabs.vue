<template>
    <div class="tw-tabs" :class="{ 'tw-tabs--grow': grow }" role="tablist">
        <button
            v-for="tab in tabs"
            :key="tab.value"
            type="button"
            role="tab"
            class="tw-tabs__tab"
            :data-tour="tab.tour"
            :aria-selected="tab.value === model"
            :tabindex="tab.value === model ? 0 : -1"
            @click="model = tab.value"
            @keydown="onKey"
        >
            {{ tab.label }}
            <span v-if="tab.value === model" ref="bar" class="tw-tabs__bar"></span>
        </button>
    </div>
</template>

<script setup lang="ts" generic="T extends string">
// A row of underlined tabs that switches what a page or panel shows. The caller
// owns the panels; this only picks one. Not TabStrip, which is the document tabs.
import { useTemplateRef, watch } from 'vue'
import { SLIDE } from '../../composables/collapsibleList'
import { prefersReducedMotion } from '../../composables/reducedMotion'
import { moveRovingFocus } from '../../composables/rovingFocus'

const props = defineProps<{
    /** `tour` is the `data-tour` anchor of a tab the guided tour opens. */
    tabs: readonly { value: T; label: string; tour?: string }[]
    /** Tabs share the full width instead of hugging their labels. */
    grow?: boolean
}>()

const model = defineModel<T>({ required: true })

// Arrow keys, Home and End move the selection with the focus, as the tabs pattern expects.
function onKey(event: KeyboardEvent) {
    const next = moveRovingFocus(event, { axis: 'horizontal' })
    if (next !== null) model.value = props.tabs[next].value
}

// The bar slides from the old tab to the new one. From script, since a CSS transition would also
// run when the panel is resized.
const bar = useTemplateRef<HTMLElement[]>('bar')
let from: DOMRect | undefined
// Before the render, while the old tab's bar is still there; mid-slide this is where it has got to.
watch(model, () => (from = bar.value?.[0]?.getBoundingClientRect()))
watch(
    model,
    () => {
        const el = bar.value?.[0]
        // jsdom has no animate.
        if (!from || !el || typeof el.animate !== 'function' || prefersReducedMotion()) return
        const to = el.getBoundingClientRect()
        // Hidden, as a company page's tabs are when it is wide.
        if (!from.width || !to.width) return
        el.animate(
            {
                transform: [
                    `translateX(${from.left - to.left}px) scaleX(${from.width / to.width})`,
                    'none',
                ],
            },
            SLIDE,
        )
    },
    { flush: 'post' },
)
</script>

<style scoped>
@layer components {
    .tw-tabs {
        display: flex;
        height: 36px;
    }

    .tw-tabs__tab {
        position: relative;
        min-width: 90px;
        /* The bottom is the bar's, so the label stays centred above it. */
        padding: 0 16px 2px;
        border: 0;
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
        color: var(--color-brand-500);
    }

    .tw-tabs__bar {
        position: absolute;
        inset: auto 0 0;
        height: 2px;
        background: var(--color-brand-500);
        /* The slide's offsets are measured between left edges. */
        transform-origin: left;
        pointer-events: none;
    }
}
</style>
