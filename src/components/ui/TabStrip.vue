<template>
    <!-- Groups shrink to a min width, then the whole strip scrolls too. The wheel moves the group under
         the pointer first, then the strip once that group can go no further. -->
    <div
        ref="root"
        class="tw-tab-scroll flex min-w-0 items-end overflow-x-auto overflow-y-hidden"
        :class="{ 'tw-gutter-clip': stripScrolled }"
        @wheel="scrollSideways"
        @scroll="checkEdge"
        @focusin="onFocusIn"
        @focusout="onFocusOut"
    >
        <!-- A tablist may hold only tabs, and a tab nothing to press, so it owns the tabs from
             beside them, leaving their buttons and the grips outside it (sc-661). -->
        <div role="tablist" :aria-owns="ownedTabs" />
        <template v-for="(p, pi) in panes" :key="p.pane">
            <!-- Only when a narrow window stacks panes into one column. -->
            <span
                v-if="pi > 0"
                class="bg-ink-faint mx-1 h-5 w-0.5 shrink-0 rounded-sm"
                aria-hidden="true"
            />
            <template v-for="(g, gi) in p.groups" :key="g.group">
                <!-- A dragged group's landing spot, doubling as the separator between groups.
                     None before the strip's first group, whose first tab starts at the card's
                     left edge; its bar is nudged in so the strip doesn't clip it. -->
                <span
                    class="flex h-6 shrink-0 items-center justify-center"
                    :class="pi === 0 && gi === 0 ? 'w-0' : gi === 0 ? 'w-[7px]' : 'w-[13px]'"
                    aria-hidden="true"
                >
                    <span
                        v-if="isSlot(p.pane, gi)"
                        class="bg-brand-500 h-6 w-[3px] shrink-0 rounded-sm"
                        :class="{ 'translate-x-[1.5px]': pi === 0 && gi === 0 }"
                    />
                    <span v-else-if="gi > 0" class="bg-line h-4 w-px" />
                </span>
                <!-- The last group stretches, so a drop on the empty end of the strip joins it. -->
                <div
                    class="flex h-full min-w-44 items-end"
                    :class="{ 'flex-1': pi === panes.length - 1 && gi === p.groups.length - 1 }"
                    @dragover="groupDragOver($event, p.pane, gi)"
                    @drop="groupDropped"
                >
                    <!-- Only for the pointer: the tab menu moves a group from the keyboard. -->
                    <span
                        v-if="movableGroups"
                        draggable="true"
                        aria-hidden="true"
                        :title="$t('ui.tabStrip.moveGroupTitle')"
                        class="text-ink-faint hover:text-ink flex h-7 shrink-0 cursor-grab items-center px-1"
                        @dragstart="
                            startGroupDrag($event, { pane: p.pane, group: g.group }, g.tabs.length)
                        "
                        @dragend="endDrag"
                    >
                        <IconGripVertical class="h-3 w-3" />
                    </span>
                    <!-- Tabs shrink to their min width, then the group scrolls on its own; the
                         padding leaves room for the focus ring and drop bars. None at the strip's
                         end, so the last tab scrolls flush with the pane's right edge. -->
                    <div
                        class="tw-tab-group flex h-full min-w-0 flex-1 items-end gap-1 overflow-x-auto overflow-y-hidden"
                        :class="[
                            isEdgeGroup(pi, gi)
                                ? [
                                      'tw-tab-group--edge -ms-2 ps-2',
                                      { 'tw-gutter-clip': edgeScrolled },
                                  ]
                                : 'ps-2',
                            isEndGroup(pi, gi, p.groups.length) ? 'tw-tab-group--end' : 'pe-2',
                        ]"
                        @wheel="scrollSideways"
                        @scroll="checkEdge"
                        @dragover="dragOver($event, p.pane, g)"
                        @dragleave="dragLeave"
                        @drop="drop"
                    >
                        <div
                            v-for="(id, i) in g.tabs"
                            :key="id"
                            data-tab
                            :data-tab-id="id"
                            draggable="true"
                            class="tw-tab-box group relative flex h-7 max-w-56 min-w-32 shrink cursor-pointer items-center gap-1 rounded-t-lg border-[1px] border-b-0 border-solid pe-1.5 text-sm select-none"
                            :class="[
                                tabClass(id, g.active),
                                {
                                    'tw-tab--edge': isEdgeGroup(pi, gi) && i === 0,
                                    'tw-tab--drop-before': isMarker(p.pane, g.group, i),
                                    'tw-tab--drop-after':
                                        i === g.tabs.length - 1 &&
                                        isMarker(p.pane, g.group, g.tabs.length),
                                },
                            ]"
                            @click="emit('activate', id)"
                            @dblclick="emit('pin', id)"
                            @mousedown.middle.prevent
                            @auxclick.middle="emit('close', id)"
                            @contextmenu="emit('menu', $event, id)"
                            @dragstart="startTabDrag($event, id)"
                            @dragend="endDrag"
                        >
                            <!-- Spans, since the tab's ::before and ::after are its drop bars. -->
                            <template v-if="id === shownId">
                                <span
                                    v-if="!(isEdgeGroup(pi, gi) && i === 0)"
                                    class="tw-tab-foot tw-tab-foot--left"
                                    aria-hidden="true"
                                />
                                <!-- None on the pane's right edge, where it would only widen the
                                     group's scroll and leave a gap after the last tab. -->
                                <span
                                    v-if="
                                        !(
                                            endFull &&
                                            isEndGroup(pi, gi, p.groups.length) &&
                                            i === g.tabs.length - 1
                                        )
                                    "
                                    class="tw-tab-foot tw-tab-foot--right"
                                    aria-hidden="true"
                                />
                                <span
                                    class="tw-tab-corner tw-tab-corner--left"
                                    aria-hidden="true"
                                />
                                <span
                                    class="tw-tab-corner tw-tab-corner--right"
                                    aria-hidden="true"
                                />
                            </template>
                            <div
                                :id="domId(id, 'tab')"
                                role="tab"
                                :tabindex="id === tabStop ? 0 : -1"
                                :aria-selected="id === shownId"
                                :aria-controls="domId(id, 'panel')"
                                aria-keyshortcuts="Delete"
                                :title="(tooltip ?? title)(id)"
                                class="flex h-full min-w-0 flex-1 items-center gap-1 ps-3 outline-none"
                                @keydown.enter.prevent="emit('activate', id)"
                                @keydown.space.prevent="emit('activate', id)"
                                @keydown="onTabKey($event, id)"
                            >
                                <slot :id="id" name="tab-icon" />
                                <span
                                    class="min-w-0 flex-1 truncate"
                                    :class="{ italic: id === previewId }"
                                >
                                    {{ title(id) }}
                                </span>
                                <slot :id="id" name="tab-actions" />
                            </div>
                            <!-- Not Tab stops: Delete closes a tab and its menu pins it. -->
                            <!-- The buttons keep their double clicks, or the tab would pin again after an unpin. -->
                            <!-- A tab with unsaved edits stays pinned, so its pin does nothing. -->
                            <button
                                v-if="pinnable"
                                type="button"
                                tabindex="-1"
                                :title="pinTitle(id)"
                                :aria-label="pinTitle(id)"
                                :aria-pressed="id !== previewId"
                                :disabled="id !== previewId && dirtyIds.has(id)"
                                class="group/pin flex shrink-0 cursor-pointer border-none bg-transparent p-0.5 disabled:cursor-default"
                                :class="pinClass(id)"
                                @click.stop="togglePin($event, id)"
                                @dblclick.stop
                            >
                                <IconThumbtack
                                    v-if="id === previewId"
                                    class="h-3 w-3"
                                    aria-hidden="true"
                                />
                                <IconThumbtackSlash v-else class="h-3 w-3" aria-hidden="true" />
                            </button>
                            <!-- A dirty tab shows a dot where its close button is, until hovered. -->
                            <button
                                type="button"
                                tabindex="-1"
                                :aria-label="
                                    dirtyIds.has(id)
                                        ? $t('ui.tabStrip.closeUnsaved')
                                        : $t('common.close')
                                "
                                class="flex shrink-0 cursor-pointer border-none bg-transparent p-0.5 text-current opacity-80 hover:opacity-100"
                                @click.stop="emit('close', id)"
                                @dblclick.stop
                            >
                                <span
                                    v-if="dirtyIds.has(id)"
                                    class="m-0.5 h-2 w-2 rounded-full bg-current group-focus-within:hidden group-hover:hidden"
                                    aria-hidden="true"
                                />
                                <IconXmark
                                    class="h-3 w-3"
                                    :class="{
                                        'hidden group-focus-within:block group-hover:block':
                                            dirtyIds.has(id),
                                    }"
                                    aria-hidden="true"
                                />
                            </button>
                        </div>
                        <!-- Where the end group's tabs end, unmoved by a sticky tab or its foot;
                             the negative margin takes back the gap before it. -->
                        <span
                            v-if="isEndGroup(pi, gi, p.groups.length)"
                            data-tab-end
                            class="-ms-1 w-0 shrink-0"
                            aria-hidden="true"
                        />
                    </div>
                </div>
            </template>
            <!-- No width at the strip's end, so a tab pinned there is flush with the pane's
                 right edge; its bar is nudged in so the strip doesn't clip it. -->
            <span
                class="flex h-6 shrink-0 justify-center"
                :class="pi === panes.length - 1 ? 'w-0' : 'w-[7px]'"
                aria-hidden="true"
            >
                <span
                    v-if="isSlot(p.pane, p.groups.length)"
                    class="bg-brand-500 h-6 w-[3px] shrink-0 rounded-sm"
                    :class="{ '-translate-x-[1.5px]': pi === panes.length - 1 }"
                />
            </span>
        </template>

        <div
            v-if="newPane && dragKind"
            class="tw-new-pane border-brand-500 text-ink-soft ms-1.5 flex h-7 shrink-0 items-center rounded-full border-[1px] border-dashed px-3 text-xs"
            :class="{ 'bg-brand-50': overNewPane }"
            @dragover="overNewPane = acceptAnyDrag($event)"
            @dragleave="overNewPane = false"
            @drop="dropNewPane"
        >
            {{ $t('ui.tabStrip.newPane') }}
        </div>
    </div>
</template>

<script setup lang="ts">
// One column's tabs: its pane's groups, or several panes' when a narrow window
// stacks them. Each group is its own segment, and a drop lands in the segment
// under the pointer. Shared by the applications and resume pages.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import IconGripVertical from '../../assets/icons/grip-vertical.svg?component'
import IconThumbtack from '../../assets/icons/thumbtack.svg?component'
import IconThumbtackSlash from '../../assets/icons/thumbtack-slash.svg?component'
import IconXmark from '../../assets/icons/xmark.svg?component'
import { moveRovingFocus } from '../../composables/rovingFocus'
import { t } from '../../i18n'
import { scrollSideways } from '../../composables/sidewaysWheel'
import type { TabPosition } from '../../composables/tabLayout'
import type { EdgeCover } from './edgeCover'
import {
    acceptAnyDrag,
    acceptGroupDrag,
    acceptTabDrag,
    dragKind,
    draggedTabId,
    endDrag,
    startGroupDrag,
    startTabDrag,
} from '../../composables/tabDrag'

export interface StripGroup {
    group: number
    tabs: string[]
    /** The group's selected tab. */
    active: string | null
}

const props = defineProps<{
    panes: { pane: number; groups: StripGroup[] }[]
    title: (id: string) => string
    /** Defaults to the title. */
    tooltip?: (id: string) => string
    /** Shows the pin button, for layouts with a preview tab. */
    pinnable: boolean
    /** The tab the column's body shows; the other groups' `active` tabs are outlined. */
    shownId: string | null
    previewId: string | null
    dirtyIds: Set<string>
    /** Offers a drop target for a new pane when there is no room for its column. */
    newPane: boolean
    /** Shows each group's drag handle. */
    movableGroups: boolean
    /** Where a dragged group would land: before group `index` of `pane`. */
    groupSlot: { pane: number; index: number } | null
    /** DOM ids pairing each tab with its body, which the owner renders; undefined for a body not rendered yet. */
    domId: (id: string, part: 'tab' | 'panel') => string | undefined
}>()

const emit = defineEmits<{
    activate: [id: string]
    close: [id: string]
    pin: [id: string]
    unpin: [id: string]
    menu: [event: MouseEvent, id: string]
    drop: [id: string, to: TabPosition]
    newPane: [event: DragEvent]
    groupOver: [pane: number, index: number]
    groupDrop: [event: DragEvent]
    edgeCovered: [covered: EdgeCover]
    /** The strip is going, as its column closed, with the focus in it. */
    focusLost: []
}>()

/** Each group's selected tab is primary: solid for the one the body shows,
 *  outlined for the rest. */
// The shown tab is the panel's color and sits on it, so the two read as one card.
function tabClass(id: string, active: string | null) {
    if (id === props.shownId) return 'tw-tab--shown bg-card text-ink border-transparent'
    // A faint outline so unshown tabs read as tabs rather than text on the page.
    if (id === active) return 'text-ink font-medium hover:bg-surface border-line'
    return 'text-ink-soft hover:bg-surface hover:text-ink border-line'
}

/** A double click's second click is dropped, or it would undo the first. */
function togglePin(event: MouseEvent, id: string) {
    if (event.detail > 1) return
    if (id === props.previewId) emit('pin', id)
    else emit('unpin', id)
}

function pinTitle(id: string) {
    if (id === props.previewId) return t('ui.tabStrip.keepOpen')
    return props.dirtyIds.has(id) ? t('ui.tabStrip.keptOpen') : t('ui.tabStrip.unpin')
}

/** Grey until hovered when unpinned, primary when pinned. On the solid primary
 *  pill, primary would vanish, so the pill's own text color stands in. */
function pinClass(id: string) {
    const pinned = id !== props.previewId
    return pinned ? 'text-brand-500' : 'text-ink-faint hover:text-brand-500'
}

/** The strip's last group, whose end is the pane's right edge. */
function isEndGroup(paneIndex: number, groupIndex: number, groupCount: number) {
    return paneIndex === props.panes.length - 1 && groupIndex === groupCount - 1
}

/** The strip's first group with no grip before it: its first tab sits on the card's corner. */
function isEdgeGroup(paneIndex: number, groupIndex: number) {
    return paneIndex === 0 && groupIndex === 0 && !props.movableGroups
}

function isSlot(pane: number, index: number) {
    return props.groupSlot?.pane === pane && props.groupSlot.index === index
}

const root = useTemplateRef<HTMLElement>('root')

/** The strip is one Tab stop, the shown tab (the first when none is); arrows reach the rest. */
const tabStop = computed(() => {
    const ids = props.panes.flatMap((p) => p.groups.flatMap((g) => g.tabs))
    return props.shownId && ids.includes(props.shownId) ? props.shownId : ids[0]
})

const ownedTabs = computed(() =>
    props.panes
        .flatMap((p) => p.groups.flatMap((g) => g.tabs))
        .map((id) => props.domId(id, 'tab'))
        .join(' '),
)

function stripTabs() {
    return [...(root.value?.querySelectorAll<HTMLElement>('[data-tab]') ?? [])]
}

/** The part of a tab that takes focus. */
function focusTarget(tab: HTMLElement | null | undefined) {
    return tab?.querySelector<HTMLElement>('[role="tab"]')
}

// Left and Right walk every tab in the strip, across groups; Enter or Space then opens it.
function onTabKey(event: KeyboardEvent, id: string) {
    const plain = !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey
    // Once per press, or holding it would close every tab.
    if (event.key === 'Delete' && plain && !event.repeat) {
        event.preventDefault()
        emit('close', id)
        return
    }
    moveRovingFocus(event, {
        axis: 'horizontal',
        options: stripTabs().flatMap((tab) => focusTarget(tab) ?? []),
    })
}

// A closed tab takes the focus with it; hand it to the shown tab rather than drop it on <body>.
let focusInStrip = false
function onFocusIn() {
    focusInStrip = true
}
function onFocusOut(event: FocusEvent) {
    // A focused tab being removed may blur on its way out; that focus is still the strip's.
    if (!event.relatedTarget && !(event.target as Node).isConnected) return
    focusInStrip = !!root.value?.contains(event.relatedTarget as Node | null)
}
watch(
    () => props.panes.map((p) => p.groups.map((g) => g.tabs.join()).join('|')).join('/'),
    async () => {
        if (!focusInStrip) return
        await nextTick()
        const active = document.activeElement
        if (active && active !== document.body) {
            // A tab moved to another strip takes the focus with it.
            focusInStrip = !!root.value?.contains(active)
            return
        }
        const shown = focusTarget(shownTab() ?? stripTabs()[0])
        if (shown) shown.focus({ preventScroll: true })
        else focusInStrip = false
    },
    { flush: 'post' },
)

/** The strip and its edge group reach 8px past the pane's left edge to make room for
 *  the edge tab's shadow; once scrolled, that gutter is clipped so tabs stay on the pane. */
const stripScrolled = ref(false)
const edgeScrolled = ref(false)
/** The end group's tabs reach its right edge, so its last tab can sit on the pane's. */
const endFull = ref(false)

function shownTab() {
    return props.shownId
        ? root.value?.querySelector<HTMLElement>(`[data-tab-id="${CSS.escape(props.shownId)}"]`)
        : null
}

// Read from the elements, as the edge group can change without it scrolling.
function checkEdge() {
    const el = root.value
    stripScrolled.value = (el?.scrollLeft ?? 0) > 0
    edgeScrolled.value = (el?.querySelector('.tw-tab-group--edge')?.scrollLeft ?? 0) > 0
    const end = el?.querySelector<HTMLElement>('.tw-tab-group--end')
    const mark = end?.querySelector('[data-tab-end]')
    // In scrolled coordinates, so it reads the same at any scroll position.
    endFull.value =
        !!end &&
        !!mark &&
        mark.getBoundingClientRect().left - end.getBoundingClientRect().left + end.scrollLeft >=
            end.clientWidth - 0.5
    reportEdge()
}

// A scrolled tab left on the pane's edge would otherwise show the card's rounded corner beneath it.
// Empty so a new strip always reports, clearing what an old one at its index left.
let lastCovered = ''
function reportEdge() {
    const box = shownTab()?.getBoundingClientRect()
    const strip = root.value?.getBoundingClientRect()
    // The strip starts 8px left of the pane, in the gutter. Not with group grips, whose
    // strip keeps the card's corner round like its unscrolled look. The tab must still
    // reach past the edge, since the strip can scroll it out of view.
    const left =
        !props.movableGroups &&
        !!box &&
        !!strip &&
        box.left <= strip.left + 9 &&
        box.right > strip.left + 8
    // The strip ends at the pane's right edge.
    const right = !!box && !!strip && box.right >= strip.right - 1 && box.left < strip.right
    // Another tab whose own border, not a scrolled-off cut, lines up with an edge.
    const others = strip
        ? stripTabs()
              .filter((tab) => tab.dataset.tabId !== props.shownId)
              .map((tab) => tab.getBoundingClientRect())
        : []
    const leftOutline =
        !left &&
        !props.movableGroups &&
        others.some((b) => Math.abs(b.left - (strip!.left + 8)) < 1)
    const rightOutline = !right && others.some((b) => Math.abs(b.right - strip!.right) < 1)
    const key = `${left},${right},${leftOutline},${rightOutline}`
    if (key === lastCovered) return
    lastCovered = key
    emit('edgeCovered', { left, right, leftOutline, rightOutline })
}

// Resizes move the shown tab on or off an edge without a scroll event.
const resizeObserver = new ResizeObserver(() => checkEdge())
let observedTab: HTMLElement | null = null
// Watches the shown tab too, as a title edit resizes it without resizing the strip.
function trackShown() {
    const tab = shownTab() ?? null
    if (tab !== observedTab) {
        if (observedTab) resizeObserver.unobserve(observedTab)
        if (tab) resizeObserver.observe(tab)
        observedTab = tab
    }
    checkEdge()
}
onMounted(() => {
    if (root.value) resizeObserver.observe(root.value)
    trackShown()
})
onBeforeUnmount(() => {
    resizeObserver.disconnect()
    if (root.value?.contains(document.activeElement)) emit('focusLost')
})

// A new shown tab, or tabs and groups coming and going, can move it on or off an edge.
watch(
    () => [
        props.shownId,
        props.movableGroups,
        props.panes
            .map((p) => p.groups.map((g) => `${g.group}:${g.tabs.join()}`).join('|'))
            .join('/'),
    ],
    trackShown,
    { flush: 'post' },
)

// Keeps each group's selected tab in view when it changes.
watch(
    () =>
        props.panes
            .flatMap((p) => p.groups)
            .map((g) => g.active)
            .join(),
    async () => {
        await nextTick()
        for (const { active } of props.panes.flatMap((p) => p.groups)) {
            if (!active) continue
            root.value
                ?.querySelector(`[data-tab-id="${CSS.escape(active)}"]`)
                ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        }
        checkEdge()
    },
    { immediate: true },
)

const marker = ref<TabPosition | null>(null)
const overNewPane = ref(false)

function isMarker(pane: number, group: number, index: number) {
    const m = marker.value
    return m?.pane === pane && m.group === group && m.index === index
}

function dragOver(event: DragEvent, pane: number, group: StripGroup) {
    if (!acceptTabDrag(event)) return
    const tabs = [...(event.currentTarget as HTMLElement).querySelectorAll('[data-tab]')]
    const index = tabs.findIndex((el) => {
        const box = el.getBoundingClientRect()
        return event.clientX < box.left + box.width / 2
    })
    const at = index === -1 ? group.tabs.length : index
    // dragover fires many times a second over one spot, and an equal marker would still redraw.
    if (!isMarker(pane, group.group, at)) marker.value = { pane, group: group.group, index: at }
}

function dragLeave(event: DragEvent) {
    const into = event.relatedTarget as Node | null
    if (!into || !(event.currentTarget as HTMLElement).contains(into)) marker.value = null
}

function drop(event: DragEvent) {
    const id = draggedTabId()
    if (!id) return
    event.preventDefault()
    const at = marker.value
    marker.value = null
    endDrag()
    if (at) emit('drop', id, at)
}

/** Left half of a group lands before it, right half after. */
function groupDragOver(event: DragEvent, pane: number, group: number) {
    if (!acceptGroupDrag(event)) return
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
    emit('groupOver', pane, group + (event.clientX > box.left + box.width / 2 ? 1 : 0))
}

function groupDropped(event: DragEvent) {
    if (acceptGroupDrag(event)) emit('groupDrop', event)
}

function dropNewPane(event: DragEvent) {
    overNewPane.value = false
    emit('newPane', event)
}
</script>

<style scoped>
/* Around the whole tab, its buttons included, though only the part before them takes focus. */
.tw-tab-box:has(> [role='tab']:focus-visible) {
    outline: 2px solid var(--color-brand-600);
    outline-offset: -2px;
}

/* The card's shadow, clipped to the strip's 8px and off the panel; above neighbors so its feet cover their outlines.
   Sticky so it stays in view as its group scrolls; -8px reaches past the group's padding to sit flush with its edge. */
.tw-tab--shown {
    z-index: 1;
    box-shadow: var(--shadow-card);
    clip-path: inset(-8px -8px 0 -8px);
    position: sticky;
    left: -8px;
    right: -8px;
}

/* The edge group's padding is the clipped gutter, so the pane's edge is its padding edge. */
.tw-tab-group--edge > .tw-tab--shown {
    left: 0;
}

/* The end group has no right padding, so the pane's edge is its own. */
.tw-tab-group--end > .tw-tab--shown {
    right: 0;
}

/* Concave corners where the tab flares into its panel; the edge tab sits on a squared corner. */
.tw-tab-foot {
    position: absolute;
    bottom: 0;
    width: 6px;
    height: 6px;
    pointer-events: none;
}

.tw-tab-foot--left {
    /* Past the tab's 1px border, which offsets are measured inside of. */
    left: -7px;
    background: radial-gradient(circle at 0 0, transparent 6px, var(--color-surface) 6.5px);
}

.tw-tab-foot--right {
    right: -7px;
    background: radial-gradient(circle at 100% 0, transparent 6px, var(--color-surface) 6.5px);
}

/* Page color outside the rounded top corners, so a pinned tab hides the tabs scrolling behind it there too. */
.tw-tab-corner {
    position: absolute;
    /* Past the tab's 1px border, which offsets are measured inside of. */
    top: -1px;
    z-index: -1;
    width: var(--radius-lg);
    height: var(--radius-lg);
    pointer-events: none;
}

.tw-tab-corner--left {
    left: -1px;
    background: radial-gradient(
        circle at 100% 100%,
        transparent calc(var(--radius-lg) - 0.5px),
        var(--color-page) var(--radius-lg)
    );
}

.tw-tab-corner--right {
    right: -1px;
    background: radial-gradient(
        circle at 0 100%,
        transparent calc(var(--radius-lg) - 0.5px),
        var(--color-page) var(--radius-lg)
    );
}

/* A bar in the gap beside the tab, since an inset one would bend with its corners. */
.tw-tab--drop-before::before,
.tw-tab--drop-after::after {
    content: '';
    position: absolute;
    top: 2px;
    bottom: 2px;
    width: 2px;
    border-radius: 1px;
    background: var(--color-brand-500);
}

.tw-tab--drop-before::before {
    left: -4px;
}

/* No gap before the edge tab, so its bar goes inside. */
.tw-tab--edge.tw-tab--drop-before::before {
    left: 0;
}

.tw-tab--drop-after::after {
    right: -4px;
}

/* No gap after the strip's last tab, so its bar goes inside. */
.tw-tab-group--end > .tw-tab--drop-after:last-child::after {
    right: 0;
}

/* Eases in so the drop target doesn't pop up the moment a drag starts. */
.tw-new-pane {
    animation: tw-new-pane-in 200ms ease-out;
}

@keyframes tw-new-pane-in {
    from {
        opacity: 0;
        transform: scale(0.9);
    }
}

/* Fades in without the grow, which is motion. */
@media (prefers-reduced-motion: reduce) {
    .tw-new-pane {
        animation-name: tw-new-pane-fade;
    }
}

@keyframes tw-new-pane-fade {
    from {
        opacity: 0;
    }
}

/* A bar would eat the strip's height. The scroll padding keeps a tab scrolled into
   view clear of the clipped gutter. */
.tw-tab-scroll,
.tw-tab-group {
    scrollbar-width: none;
    scroll-padding-inline: 8px;
}

.tw-gutter-clip {
    clip-path: inset(0 0 0 8px);
}
</style>
