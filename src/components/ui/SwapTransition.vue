<template>
    <div ref="box" class="tw-swap">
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

const box = ref<HTMLElement | null>(null)

/** Pins the box at the outgoing child's height, so nothing below moves while it fades. */
function hold() {
    const el = box.value
    if (!el) return
    el.style.height = `${el.offsetHeight}px`
    el.style.overflow = 'hidden'
}

/** Eases the pinned box to the incoming child's natural height. */
function grow() {
    const el = box.value
    if (!el?.style.height) return
    const from = el.style.height
    el.style.height = ''
    const to = el.offsetHeight
    el.style.height = from
    // Lay out at the old height first, or the browser skips straight to the new one.
    void el.offsetHeight
    el.style.height = `${to}px`
}

function release() {
    const el = box.value
    if (!el) return
    el.style.height = ''
    el.style.overflow = ''
}
</script>

<!-- Not scoped: the transition classes land on the slot's elements, which carry the parent's scope. -->
<style>
.tw-swap {
    transition: height 200ms ease;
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
