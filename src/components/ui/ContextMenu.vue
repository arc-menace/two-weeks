<template>
    <div
        ref="menu"
        popover="auto"
        role="menu"
        class="tw-pop tw-context-menu bg-raised text-ink border-line rounded-lg border-[1px] border-solid p-1"
        :style="{ top: `${y}px`, left: `${x}px`, transformOrigin: origin }"
        @keydown="onKeydown"
        @toggle="onToggle"
    >
        <button
            v-for="item in items"
            :key="item.label"
            type="button"
            :role="item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'"
            :aria-checked="item.checked"
            :disabled="item.disabled"
            :class="item.ai ? 'text-ai-text hover:bg-ai-50' : 'hover:bg-surface'"
            class="flex w-full cursor-pointer items-center gap-2 rounded-md border-none bg-transparent px-3 py-1.5 text-start text-sm whitespace-nowrap disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent"
            @click="choose(item)"
        >
            <!-- A checkable list keeps every label in line, ticked or not. -->
            <span v-if="item.checked !== undefined" class="flex h-3 w-3 flex-none">
                <IconCheck v-if="item.checked" class="h-3 w-3" aria-hidden="true" />
            </span>
            <IconSparkles v-if="item.ai" class="h-3 w-3 flex-none" aria-hidden="true" />
            {{ item.label }}
        </button>
    </div>
</template>

<script setup lang="ts">
// A right-click menu at the pointer. A native popover for the same reasons as
// AnchoredPopover: top layer, light dismiss and Escape.
import { nextTick, ref, shallowRef, useTemplateRef } from 'vue'
import IconCheck from '../../assets/icons/check.svg?component'
import IconSparkles from '../../assets/icons/wand-magic-sparkles.svg?component'
import { usePopoverFocus } from '../../composables/popoverFocus'
import type { ContextMenuItem } from './contextMenuItem'

const menu = useTemplateRef<HTMLElement>('menu')
const items = shallowRef<ContextMenuItem[]>([])
const x = ref(0)
const y = ref(0)
/** The corner at the pointer, which it grows out of. */
const origin = ref('top left')

const { rememberOpener, restoreFocus, menuItems, onMenuKeydown } = usePopoverFocus(() => menu.value)

/** The pointer, or under the target when the Menu key, Shift+F10 or Enter on a button opened it. */
function anchorPoint(event: MouseEvent) {
    const fromKeyboard =
        (event as PointerEvent).pointerType === '' || (!event.clientX && !event.clientY)
    if (!fromKeyboard || !(event.target instanceof Element)) {
        return { x: event.clientX, y: event.clientY }
    }
    const box = event.target.getBoundingClientRect()
    return { x: box.left, y: box.bottom }
}

/** Kept inside the window, flipping left or up at the edges. */
async function open(event: MouseEvent, next: ContextMenuItem[]) {
    event.preventDefault()
    rememberOpener()
    const point = anchorPoint(event)
    // macOS fires contextmenu on mouse down; shown now, the release outside the
    // menu would light-dismiss it. Wait for the release first.
    if (event.buttons) {
        await new Promise((resolve) => {
            window.addEventListener('pointerup', resolve, { once: true, capture: true })
            window.addEventListener('blur', resolve, { once: true })
        })
        await new Promise((resolve) => setTimeout(resolve))
    }
    items.value = next
    x.value = point.x
    y.value = point.y
    const el = menu.value
    if (!el) return
    if (!el.matches(':popover-open')) el.showPopover()
    await nextTick()
    // Not getBoundingClientRect, which is still scaled down as it opens.
    const { offsetWidth: width, offsetHeight: height } = el
    const left = point.x + width > window.innerWidth
    const up = point.y + height > window.innerHeight
    if (left) x.value = Math.max(0, point.x - width)
    if (up) y.value = Math.max(0, point.y - height)
    origin.value = `${up ? 'bottom' : 'top'} ${left ? 'right' : 'left'}`
    menuItems()[0]?.focus()
}

function choose(item: ContextMenuItem) {
    menu.value?.hidePopover()
    item.run()
}

// Tab closes, as a native menu does.
function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Tab') {
        event.preventDefault()
        menu.value?.hidePopover()
        return
    }
    onMenuKeydown(event)
}

// After Escape or a pick, focus goes back to where the menu was opened from, unless the pick moved it.
function onToggle(event: Event) {
    if ((event as ToggleEvent).newState === 'closed') restoreFocus()
}

defineExpose({ open })
</script>

<style scoped>
.tw-context-menu {
    /* Only grows: which way it opens isn't known until it is measured. */
    --tw-pop-y: 0px;
    position: fixed;
    inset: auto;
    margin: 0;
    min-width: 12rem;
    box-shadow: var(--shadow-card);
}
</style>
