<template>
    <div ref="box" class="tw-swap" :class="{ 'tw-swap--inline': inline }">
        <Transition
            name="tw-swap"
            mode="out-in"
            @before-leave="hold"
            @enter="grow"
            @after-enter="release"
            @enter-cancelled="release"
        >
            <slot />
        </Transition>
    </div>
</template>

<script setup lang="ts">
// Swaps one child for another, such as a view and its edit form: the old fades out, then the new
// fades in while the box eases between their heights, so the page below glides rather than jumps.
// Reduced motion keeps the fade and snaps the height (index.css).
import { ref } from 'vue'

const props = defineProps<{
    /** For controls at the end of a row: the width eases too, opening out from that end. */
    inline?: boolean
}>()

const box = ref<HTMLElement | null>(null)

/** Pins the box at the outgoing child's size, so nothing below moves while it fades. */
function hold() {
    const el = box.value
    if (!el) return
    const { offsetHeight, offsetWidth } = el
    el.style.height = `${offsetHeight}px`
    if (props.inline) el.style.width = `${offsetWidth}px`
    // Not hidden, which would make the box a scroller and unpin a sticky header inside it.
    el.style.overflow = 'clip'
}

/** Eases the pinned box to the incoming child's natural size. */
function grow() {
    const el = box.value
    if (!el?.style.height) return
    const { height, width } = el.style
    Object.assign(el.style, { height: '', width: '' })
    const { offsetHeight, offsetWidth } = el
    Object.assign(el.style, { height, width })
    // Lay out at the old size first, or the browser skips straight to the new one.
    void el.offsetHeight
    el.style.height = `${offsetHeight}px`
    if (props.inline) el.style.width = `${offsetWidth}px`
}

function release() {
    const el = box.value
    if (!el) return
    Object.assign(el.style, { height: '', width: '', overflow: '' })
}
</script>

<!-- Not scoped: the transition classes land on the slot's elements, which carry the parent's scope. -->
<style>
.tw-swap {
    transition:
        height 200ms ease,
        width 200ms ease;
}

/* Held to the end, so what doesn't fit yet is cut off at the start. */
.tw-swap--inline {
    display: flex;
    justify-content: flex-end;
}

.tw-swap-enter-active {
    transition: opacity 200ms ease;
}

.tw-swap-leave-active {
    transition: opacity 120ms ease;
}

.tw-swap-enter-from,
.tw-swap-leave-to {
    opacity: 0;
}
</style>
