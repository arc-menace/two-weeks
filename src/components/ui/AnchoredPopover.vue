<template>
    <div
        ref="popover"
        :popover="manual ? 'manual' : 'auto'"
        class="tw-anchored-popover bg-paper text-ink border-line rounded-lg border-[1px] border-solid p-3"
        :class="{ 'tw-anchored-popover--right': align === 'right', 'tw-pop': !manual }"
        :style="{ positionAnchor: anchor }"
        @beforetoggle="onBeforeToggle"
        @toggle="onToggle"
        @keydown="onMenuKeydown"
    >
        <slot />
    </div>
</template>

<script setup lang="ts">
// A native popover pinned under the element whose `anchor-name` is `anchor`.
// Native: it opens in the top layer, so it also works inside a modal <dialog>,
// and it brings light dismiss and Escape with it.
import { useTemplateRef } from 'vue'

import { afterFade } from '../../composables/afterFade'
import { usePopoverFocus } from '../../composables/popoverFocus'
import { markPopoverSide } from '../../composables/popoverSide'

const props = withDefaults(
    defineProps<{
        anchor: string
        /** Which edge of the anchor it lines up with. */
        align?: 'left' | 'right'
        /** Stays open until hide(): no light dismiss, Escape or motion, for the tour. */
        manual?: boolean
    }>(),
    { align: 'left', manual: false },
)

const emit = defineEmits<{
    /** Before it shows, so content mounted on open is there for the first paint. */
    opening: []
    /** Once it has faded out, so content dropped on close doesn't vanish from it first. */
    closed: []
}>()

const popover = useTemplateRef<HTMLElement>('popover')

function show() {
    if (!popover.value?.matches(':popover-open')) popover.value?.showPopover()
}

function hide() {
    if (popover.value?.matches(':popover-open')) popover.value.hidePopover()
}

// Shown without an invoker, it won't hand focus back on close; this does, so Escape doesn't drop it on <body>.
const { rememberOpener, restoreFocus, menuItems, onMenuKeydown } = usePopoverFocus(
    () => popover.value,
)
let focusWasInside = false

function onBeforeToggle(event: Event) {
    markPopoverSide(event)
    if ((event as ToggleEvent).newState === 'open') {
        rememberOpener()
        emit('opening')
    } else {
        focusWasInside = !!popover.value?.contains(document.activeElement)
    }
}

function onToggle(event: Event) {
    // A menu takes focus on its first item, as the menu pattern expects.
    if ((event as ToggleEvent).newState === 'open') {
        if (popover.value?.querySelector('[role="menu"]')) menuItems()[0]?.focus()
        return
    }
    // The tour moves focus itself between its stops.
    restoreFocus(!props.manual && focusWasInside)
    focusWasInside = false
    afterFade(popover.value, () => emit('closed'))
}

defineExpose({ show, hide })
</script>

<style scoped>
/* [popover] defaults to centered in the viewport; this pins it under the
   anchor, flipping above or to the other edge when there is no room. */
.tw-anchored-popover {
    inset: auto;
    margin: 0;
    margin-top: 4px;
    top: anchor(bottom);
    left: anchor(left);
    max-width: calc(100vw - 16px);
    max-height: calc(100vh - 16px);
    overflow: auto;
    position-try-fallbacks:
        flip-block,
        flip-inline,
        flip-block flip-inline;
    box-shadow: var(--shadow-card);
}

.tw-anchored-popover--right {
    left: auto;
    right: anchor(right);
    --tw-pop-edge: right;
}
</style>
