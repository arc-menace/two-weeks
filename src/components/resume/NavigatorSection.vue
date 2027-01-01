<template>
    <!-- Open, it takes the height its rows need and shrinks toward MIN_OPEN_HEIGHT to share
         the tab when they don't all fit; the rows scroll, never the tab. Drops anywhere in it that
         no subfolder takes land at the top folder itself. -->
    <section
        data-focus-list
        :data-nav-section="collapsed ? 'shut' : 'open'"
        class="relative flex flex-col gap-0.5 rounded-md"
        :class="[collapsed ? 'flex-none' : 'min-h-0 flex-[0_1_auto]', { 'bg-brand-50': dropping }]"
        :style="collapsed ? undefined : { minHeight: `${MIN_OPEN_HEIGHT}px` }"
        :aria-label="title"
        @dragover="emit('dragover', $event)"
        @dragleave="emit('dragleave', $event)"
        @drop="emit('drop', $event)"
    >
        <div class="group flex flex-none items-center gap-1">
            <button
                type="button"
                class="text-ink-soft hover:text-ink flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md border-none bg-transparent px-1 py-1 text-start text-xs font-medium"
                :aria-expanded="!collapsed"
                @click="collapsed = !collapsed"
            >
                <IconChevronRight
                    class="text-ink-faint h-2.5 w-2.5 flex-none transition-transform"
                    :class="{ 'rotate-90': !collapsed }"
                    aria-hidden="true"
                />
                <component
                    :is="collapsed ? IconFolder : IconFolderOpen"
                    class="text-ink-faint h-3 w-3 flex-none"
                    aria-hidden="true"
                />
                <span class="min-w-0 flex-1 truncate">{{ title }}</span>
                <span v-if="count !== undefined" class="text-ink-faint flex-none">{{ count }}</span>
            </button>
            <button
                v-if="addLabel"
                data-focus-fallback
                type="button"
                class="text-ink-faint hover:text-ink flex h-6 w-6 flex-none cursor-pointer items-center justify-center rounded-full border-none bg-transparent disabled:cursor-default disabled:opacity-40"
                :aria-label="addLabel"
                :title="addLabel"
                :disabled="disabled"
                @click="emit('add', $event)"
            >
                <IconPlus class="h-3 w-3" aria-hidden="true" />
            </button>
        </div>
        <Transition name="tw-nav-rows" :css="animate" @before-leave="pin">
            <!-- Takes any height the section's minimum adds. Runs into the tab's right
                 padding so the scrollbar sits beside the rows, not on them; by exactly that
                 padding, or the tab scrolls sideways. The top padding clears the focus ring of
                 a new folder's name field, the first row. -->
            <div
                v-if="!collapsed"
                data-nav-rows
                class="pe-bar-gap -me-bar-gap -ms-1 flex min-h-0 grow flex-col gap-0.5 overflow-y-auto pt-0.5 pb-1 ps-1"
            >
                <slot />
            </div>
        </Transition>
    </section>
</template>

<script setup lang="ts">
// A top folder in the Documents panel (sc-375): a caret, folder icon, name and
// count, a + on the right, and rows that scroll on their own so headings never move.
import IconChevronRight from '../../assets/icons/chevron-right.svg?component'
import IconFolder from '../../assets/icons/folder.svg?component'
import IconFolderOpen from '../../assets/icons/folder-open.svg?component'
import IconPlus from '../../assets/icons/plus.svg?component'

/** Px an open section keeps (its heading and about two rows) so its list never shrinks to a
 * sliver; small enough that the open sections fit the shortest window, so the tab never scrolls. */
const MIN_OPEN_HEIGHT = 96

defineProps<{
    title: string
    count?: number
    /** The + button's label; no button without one. */
    addLabel?: string
    disabled?: boolean
    /** A drag over it that it would take. */
    dropping?: boolean
    /** Opening or closing now fades the rows; `useSectionFold` moves the height. */
    animate?: boolean
}>()
const collapsed = defineModel<boolean>('collapsed', { required: true })
const emit = defineEmits<{
    add: [event: MouseEvent]
    dragover: [event: DragEvent]
    dragleave: [event: DragEvent]
    drop: [event: DragEvent]
}>()

/** Takes the closing rows out of the layout where they are, scrolled as they were. */
function pin(el: Element) {
    const rows = el as HTMLElement
    const { offsetTop: top, offsetLeft: left, offsetWidth: width, offsetHeight: height } = rows
    Object.assign(rows.style, {
        top: `${top}px`,
        left: `${left}px`,
        width: `${width}px`,
        height: `${height}px`,
        margin: '0',
    })
}
</script>

<style scoped>
.tw-nav-rows-enter-active,
.tw-nav-rows-leave-active {
    transition: opacity 200ms ease;
}

.tw-nav-rows-leave-active {
    position: absolute;
    box-sizing: border-box;
}

.tw-nav-rows-enter-from,
.tw-nav-rows-leave-to {
    opacity: 0;
}
</style>
