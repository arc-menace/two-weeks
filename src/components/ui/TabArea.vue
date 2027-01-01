<template>
    <div ref="root" class="h-full min-h-0 min-w-0">
        <div v-if="columns.length" class="flex h-full min-h-0">
            <!-- Flex shares of columns-to-one (plus gaps) keep an open split zone exactly one column wide. -->
            <div
                class="grid h-full min-h-0 min-w-0 gap-x-page-gap"
                :style="{
                    flex: `${columns.length} 1 calc(${columns.length - 1} * var(--spacing-page-gap))`,
                    gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))`,
                    gridTemplateRows: 'auto minmax(0, 1fr)',
                }"
            >
                <TabStrip
                    v-for="(column, c) in columns"
                    :key="c"
                    class="relative z-[1] -mt-2 -ms-2 h-9 ps-2"
                    :style="{ gridColumn: c + 1, gridRow: 1 }"
                    :panes="stripPanes[c]"
                    :title="title"
                    :tooltip="tooltip"
                    :pinnable="!!actions.pin"
                    :shown-id="shown[c] ?? null"
                    :preview-id="layout.preview"
                    :dirty-ids="dirtyIds"
                    :new-pane="
                        c === columns.length - 1 && !canSplit && layout.panes.length < MAX_TAB_PANES
                    "
                    :movable-groups="groupCount(layout) > 1"
                    :group-slot="groupSlot"
                    :dom-id="stripDomId"
                    @activate="actions.focus"
                    @close="actions.close"
                    @pin="actions.pin?.($event)"
                    @unpin="actions.unpin?.($event)"
                    @menu="openMenu"
                    @drop="actions.move"
                    @new-pane="newPaneDrop"
                    @group-over="overGroup"
                    @group-drop="dropGroup"
                    @edge-covered="edgeCovered[c] = $event"
                    @focus-lost="refocus"
                >
                    <template #tab-icon="{ id }">
                        <slot :id="id" name="tab-icon" />
                    </template>
                    <template #tab-actions="{ id }">
                        <slot :id="id" name="tab-actions" />
                    </template>
                </TabStrip>

                <!-- An edge tab's outline carried down past the card's rounded corner, so it
                     reads as running behind the card. Before the bodies, which paint over it. -->
                <div
                    v-for="(column, c) in columns"
                    :key="`edge-${c}`"
                    class="pointer-events-none relative h-[var(--radius-card)] self-start"
                    :style="{ gridColumn: c + 1, gridRow: 2 }"
                    aria-hidden="true"
                >
                    <span
                        v-if="edgeCovered[c]?.leftOutline"
                        class="bg-line absolute inset-y-0 left-0 w-px"
                    />
                    <span
                        v-if="edgeCovered[c]?.rightOutline"
                        class="bg-line absolute inset-y-0 right-0 w-px"
                    />
                </div>

                <!-- Every tab's body in one flat list, placed by grid column, so moving a
                 tab to another group or pane never remounts it and its draft survives.
                 Mounted the first time it is shown; hidden ones keep their state. -->
                <div
                    v-for="id in bodyIds"
                    v-show="shown.includes(id)"
                    :id="domId(id, 'panel')"
                    :key="id"
                    :data-tab-body="id"
                    role="tabpanel"
                    :aria-labelledby="domId(id, 'tab')"
                    tabindex="-1"
                    class="tw-body bg-card rounded-card shadow-card min-h-0 min-w-0 overflow-hidden outline-none"
                    :class="{
                        'tw-body--dragging': dragKind !== null,
                        'tw-body--drop': dropBody === id,
                        'rounded-ss-none': onEdgeTab(id),
                        'rounded-se-none':
                            shown[columnOf(id)] === id && edgeCovered[columnOf(id)]?.right,
                    }"
                    :style="{ gridColumn: columnOf(id) + 1, gridRow: 2 }"
                    @pointerdown="actions.focus(id)"
                    @focusin="actions.focus(id)"
                    @dragover="bodyDragOver($event, id)"
                    @dragleave="bodyDragLeave"
                    @drop="bodyDrop($event, id)"
                >
                    <slot :id="id" name="body" />
                </div>
            </div>

            <div
                v-if="canSplit"
                class="tw-split min-w-0 overflow-hidden"
                :class="{ 'tw-split--open': showSplit }"
            >
                <div
                    class="tw-split-zone rounded-card border-brand-500 text-ink-soft flex h-full items-center justify-center border-2 border-dashed text-sm whitespace-nowrap"
                    :class="{ 'bg-brand-50': overSplit }"
                    @dragover="overSplit = acceptAnyDrag($event)"
                    @dragleave="overSplit = false"
                    @drop="newPaneDrop"
                >
                    {{ $t('ui.tabArea.dropToSplit') }}
                </div>
            </div>
        </div>

        <div
            v-else
            class="rounded-card h-full text-sm text-ink-soft"
            :class="{ 'tw-empty--drop': overSplit }"
            @dragover="overSplit = acceptTabDrag($event)"
            @dragleave="overSplit = false"
            @drop="newPaneDrop"
        >
            <slot name="empty" />
        </div>

        <ContextMenu ref="menu" />
    </div>
</template>

<script setup lang="ts">
// Tabs in groups, groups in panes, for the applications and resume pages. Each pane
// is a column showing its most recently focused group, and needs `minPaneWidth`;
// panes that don't fit share the last column rather than being merged. The caller
// owns the layout and changes it through `actions`.
import {
    computed,
    nextTick,
    onBeforeUnmount,
    onMounted,
    reactive,
    ref,
    useId,
    useTemplateRef,
    watch,
} from 'vue'
import TabStrip from './TabStrip.vue'
import type { EdgeCover } from './edgeCover'
import ContextMenu from './ContextMenu.vue'
import type { ContextMenuItem } from './contextMenuItem'
import type { TabActions } from './tabActions'
import { t } from '../../i18n'
import {
    MAX_TAB_PANES,
    MIN_TAB_PANE_WIDTH,
    activeTab,
    adjacentTab,
    canSplitRight,
    focusedTab,
    groupCount,
    groupStepSlot,
    groupTabs,
    isGroupNoop,
    locateTab,
    mostRecent,
    paneTab,
    stepRecentWalk,
    tabAtIndex,
    tabColumns,
    tabStepPosition,
    type RecentWalk,
    type TabLayout,
} from '../../composables/tabLayout'
import { useShortcuts } from '../../composables/shortcuts'
import {
    acceptAnyDrag,
    acceptGroupDrag,
    acceptTabDrag,
    dragKind,
    draggedGroup,
    draggedTabId,
    endDrag,
} from '../../composables/tabDrag'

const props = withDefaults(
    defineProps<{
        layout: TabLayout
        actions: TabActions
        dirtyIds: Set<string>
        title: (id: string) => string
        tooltip?: (id: string) => string
        minPaneWidth?: number
    }>(),
    { tooltip: undefined, minPaneWidth: MIN_TAB_PANE_WIDTH },
)

const layout = computed(() => props.layout)
const focusedId = computed(() => focusedTab(props.layout))

const root = useTemplateRef<HTMLElement>('root')

// --- Columns ------------------------------------------------------------------

const fit = ref(1)

function measure() {
    const width = root.value?.getBoundingClientRect().width ?? 0
    fit.value = Math.max(1, Math.min(MAX_TAB_PANES, Math.floor(width / props.minPaneWidth)))
}

let observer: ResizeObserver | null = null
onMounted(() => {
    measure()
    observer = new ResizeObserver(measure)
    if (root.value) observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())

const columns = computed(() => tabColumns(layout.value, fit.value))
/** The tab each column shows: the most recently focused of its tabs. */
const shown = computed(() => columns.value.map((c) => mostRecent(layout.value, c.tabs)))

function columnOf(id: string) {
    return Math.max(
        0,
        columns.value.findIndex((c) => c.tabs.includes(id)),
    )
}

// Computed, so a re-render for a drag marker doesn't hand every strip a new array to redraw.
const stripPanes = computed(() =>
    columns.value.map((column) =>
        column.panes.map((pane) => ({
            pane,
            groups: layout.value.panes[pane].map((tabs, group) => ({
                group,
                tabs,
                active: activeTab(layout.value, { pane, group }),
            })),
        })),
    ),
)

/** Per column, from its strip. */
const edgeCovered = reactive<EdgeCover[]>([])

/** Shown and first in its strip with nothing before it, so it sits on the card's
 *  top-left corner, which squares off to meet it. Matches the strip's edge group. */
function onEdgeTab(id: string) {
    const c = columnOf(id)
    // A strip scrolled so its shown tab lands on the edge counts too.
    if (shown.value[c] === id && edgeCovered[c]?.left) return true
    const pane = columns.value[c]?.panes[0]
    if (pane === undefined || groupCount(layout.value) > 1) return false
    return shown.value[c] === id && layout.value.panes[pane]?.[0]?.[0] === id
}

/** Room for one more column beside the others. */
const canSplit = computed(() => layout.value.panes.length < fit.value)
const showSplit = computed(() => canSplit.value && dragKind.value !== null)

// --- Bodies ---------------------------------------------------------------------

/** Insertion order, so a tab moving never reorders the DOM under mounted bodies. */
const everShown = reactive(new Set<string>())
watch(shown, (ids) => ids.forEach((id) => id && everShown.add(id)), { immediate: true })
watch(
    () => layout.value.recent,
    (open) => [...everShown].forEach((id) => open.includes(id) || everShown.delete(id)),
)
const bodyIds = computed(() => [...everShown])

// Encoded, since a tab id can be a file path and an IDREF list splits on spaces.
const uid = useId()
const domId = (id: string, part: 'tab' | 'panel') => `${uid}-${part}-${encodeURIComponent(id)}`
// A body mounts the first time its tab is shown, and aria-controls must not point at nothing.
const stripDomId = (id: string, part: 'tab' | 'panel') =>
    part === 'panel' && !everShown.has(id) ? undefined : domId(id, part)

const menu = useTemplateRef<InstanceType<typeof ContextMenu>>('menu')

function focusTabElement(id: string) {
    const tab = root.value?.querySelector(`[data-tab-id="${CSS.escape(id)}"]`)
    tab?.querySelector<HTMLElement>('[role="tab"]')?.focus()
}

/** Keeps the focus on `id`'s tab through a move, which redraws it when it changes group. */
async function keepFocus(id: string, move: () => void) {
    move()
    await nextTick()
    focusTabElement(id)
}

/** A column's last tab closed: its strip is gone, so the focus goes to the open tab of another. */
async function refocus() {
    await nextTick()
    const active = document.activeElement
    if (focusedId.value && (!active || active === document.body)) focusTabElement(focusedId.value)
}

/** The thumbtack's two actions. A pinned tab with unsaved edits can't be unpinned. */
function pinItems(id: string): ContextMenuItem[] {
    const { actions } = props
    if (!actions.pin) return []
    if (layout.value.preview === id) {
        return [{ label: t('ui.tabStrip.keepOpen'), run: () => actions.pin?.(id) }]
    }
    return [
        {
            label: t('ui.tabStrip.unpin'),
            disabled: props.dirtyIds.has(id),
            run: () => actions.unpin?.(id),
        },
    ]
}

/** What a drag does, a step at a time, for the keyboard. */
function moveItems(id: string): ContextMenuItem[] {
    const tabItem = (label: string, step: 1 | -1) => {
        const to = tabStepPosition(layout.value, id, step)
        const run = () => void (to && keepFocus(id, () => props.actions.move(id, to)))
        return { label, disabled: !to, run }
    }
    const items = [tabItem(t('ui.tabArea.moveLeft'), -1), tabItem(t('ui.tabArea.moveRight'), 1)]
    const group = locateTab(layout.value, id)
    if (!group || groupCount(layout.value) < 2) return items
    const groupItem = (label: string, step: 1 | -1) => {
        const to = groupStepSlot(layout.value, group, step)
        const run = () =>
            void (to && keepFocus(id, () => props.actions.moveGroup(group, to.pane, to.index)))
        return { label, disabled: !to, run }
    }
    return [
        ...items,
        groupItem(t('ui.tabArea.moveGroupLeft'), -1),
        groupItem(t('ui.tabArea.moveGroupRight'), 1),
    ]
}

/** Closes act within the tab's own group. */
function openMenu(event: MouseEvent, id: string) {
    const at = locateTab(layout.value, id)
    const tabs = at ? groupTabs(layout.value, at) : []
    const i = tabs.indexOf(id)
    const right = tabs.slice(i + 1)
    const left = tabs.slice(0, i)
    const others = tabs.filter((t) => t !== id)
    const { actions } = props
    const items: ContextMenuItem[] = [
        ...pinItems(id),
        {
            label: t('ui.tabArea.closeRight'),
            disabled: !right.length,
            run: () => void actions.closeMany(right),
        },
        {
            label: t('ui.tabArea.closeLeft'),
            disabled: !left.length,
            run: () => void actions.closeMany(left),
        },
        {
            label: t('ui.tabArea.closeOthers'),
            disabled: !others.length,
            run: () => void actions.closeMany(others),
        },
        { label: t('ui.tabArea.closeGroup'), run: () => void actions.closeMany(tabs) },
        ...moveItems(id),
        {
            label: t('ui.tabArea.splitRight'),
            disabled: !canSplitRight(layout.value, id),
            run: () => void keepFocus(id, () => actions.splitRight(id)),
        },
        {
            label: t('ui.tabArea.createGroup'),
            disabled: tabs.length < 2,
            run: () => void keepFocus(id, () => actions.createGroup(id)),
        },
        {
            label: t('ui.tabArea.unsplit'),
            disabled: layout.value.panes.length < 2,
            run: () => void keepFocus(id, () => actions.unsplit()),
        },
    ]
    void menu.value?.open(event, items)
}

// --- Dropping -------------------------------------------------------------------

const dropBody = ref<string | null>(null)
const overSplit = ref(false)
/** Where a dragged group would land: before group `index` of `pane`. Null over a
 *  spot that wouldn't move it. */
const groupSlot = ref<{ pane: number; index: number } | null>(null)

function overGroup(pane: number, index: number) {
    const from = draggedGroup()
    const slot = from && !isGroupNoop(from, pane, index) ? { pane, index } : null
    const now = groupSlot.value
    // dragover fires many times a second over one spot, and an equal slot would still redraw.
    if (slot?.pane !== now?.pane || slot?.index !== now?.index) groupSlot.value = slot
}

function dropGroup(event: DragEvent) {
    event.preventDefault()
    const from = draggedGroup()
    const slot = groupSlot.value
    clearDrop()
    endDrag()
    if (from && slot) props.actions.moveGroup(from, slot.pane, slot.index)
}

function clearDrop() {
    groupSlot.value = null
    dropBody.value = null
    overSplit.value = false
}

// A drag dropped anywhere else, or cancelled, leaves its marker behind otherwise.
onMounted(() => document.addEventListener('dragend', clearDrop))
onBeforeUnmount(() => document.removeEventListener('dragend', clearDrop))

/** A tab joins the shown group; a group goes on the end of this pane. */
function bodyDragOver(event: DragEvent, id: string) {
    if (acceptTabDrag(event)) {
        dropBody.value = id
    } else if (acceptGroupDrag(event)) {
        const at = locateTab(layout.value, id)
        if (at) overGroup(at.pane, layout.value.panes[at.pane].length)
        dropBody.value = groupSlot.value ? id : null
    }
}

function bodyDragLeave(event: DragEvent) {
    const into = event.relatedTarget as Node | null
    if (!into || !(event.currentTarget as HTMLElement).contains(into)) dropBody.value = null
}

function bodyDrop(event: DragEvent, bodyId: string) {
    if (acceptGroupDrag(event)) return dropGroup(event)
    const id = draggedTabId()
    if (!id) return
    event.preventDefault()
    clearDrop()
    endDrag()
    const at = locateTab(layout.value, bodyId)
    if (at) props.actions.move(id, { ...at, index: groupTabs(layout.value, at).length })
}

/** The split zone, the strip's "New pane", and the empty state all start a new pane. */
function newPaneDrop(event: DragEvent) {
    event.preventDefault()
    const id = draggedTabId()
    const group = draggedGroup()
    clearDrop()
    endDrag()
    const pane = layout.value.panes.length
    if (id) props.actions.move(id, { pane, group: 0, index: 0 })
    else if (group) props.actions.moveGroup(group, pane, 0)
}

// --- Shortcuts ------------------------------------------------------------------

/** Focuses the tab and moves the caret into its pane, so typing follows the switch. */
async function activate(id: string | null) {
    if (!id) return
    props.actions.focus(id)
    await nextTick()
    root.value?.querySelector<HTMLElement>(`[data-tab-body="${CSS.escape(id)}"]`)?.focus({
        preventScroll: true,
    })
}

// Like VS Code's Ctrl+Tab: repeats walk the group's tabs in recent order while
// the modifiers stay held, from the order when the walk began.
let walk: RecentWalk | null = null

function stepRecent(step: 1 | -1) {
    walk = stepRecentWalk(layout.value, walk, step)
    if (walk) void activate(walk.ids[walk.at])
}

function endWalk(event: KeyboardEvent) {
    if (!event.ctrlKey && !event.metaKey && !event.altKey) walk = null
}

// The keyup never arrives when the window loses focus with the modifier still down.
const resetWalk = () => (walk = null)

onMounted(() => {
    window.addEventListener('keyup', endWalk)
    window.addEventListener('blur', resetWalk)
})
onBeforeUnmount(() => {
    window.removeEventListener('keyup', endWalk)
    window.removeEventListener('blur', resetWalk)
})

/** A page's list can have the page to itself (sc-783), and a tab no one sees shouldn't switch or close. */
function hidden() {
    const el = root.value
    // jsdom lacks checkVisibility.
    return typeof el?.checkVisibility === 'function' && !el.checkVisibility()
}

/** Moves the tab the key was pressed on, which needn't be the open one, else the focused one. */
function stepTab(event: KeyboardEvent, step: 1 | -1) {
    const target = event.target instanceof Element ? event.target : null
    const pressed = target?.closest<HTMLElement>('[data-tab-id]')?.dataset.tabId
    const id = pressed ?? focusedId.value
    const to = id && tabStepPosition(layout.value, id, step)
    if (!id || !to) return
    const move = () => props.actions.move(id, to)
    // From inside the tab's body, the caret stays where it is.
    if (pressed) void keepFocus(id, move)
    else move()
}

const shortcuts: Record<string, (event: KeyboardEvent) => void> = {
    'tabs.close': () => {
        if (focusedId.value) void props.actions.close(focusedId.value)
    },
    'tabs.next': () => void activate(adjacentTab(layout.value, 1)),
    'tabs.previous': () => void activate(adjacentTab(layout.value, -1)),
    'tabs.recent': () => stepRecent(1),
    'tabs.recentBack': () => stepRecent(-1),
    'tabs.moveLeft': (event) => stepTab(event, -1),
    'tabs.moveRight': (event) => stepTab(event, 1),
    'tabs.goToLast': () => void activate(tabAtIndex(layout.value, 'last')),
}
for (let n = 1; n <= 9; n++) {
    shortcuts[`tabs.goTo${n}`] = () => void activate(tabAtIndex(layout.value, n - 1))
}
for (let n = 1; n <= MAX_TAB_PANES; n++) {
    shortcuts[`tabs.focusPane${n}`] = () => void activate(paneTab(layout.value, n - 1))
}
useShortcuts(
    Object.fromEntries(
        Object.entries(shortcuts).map(([action, run]) => [
            action,
            (event: KeyboardEvent) => void (hidden() || run(event)),
        ]),
    ),
)

defineExpose({ activate })
</script>

<style scoped>
.tw-empty--drop {
    outline: 2px dashed var(--color-brand-500);
    outline-offset: -2px;
}

/* Keeps an editor's own z-indexes inside the card, under the drag cover. */
.tw-body {
    position: relative;
    isolation: isolate;
}

/* Drag events land on this cover, not an editor that would scroll and move its caret. */
.tw-body--dragging::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: 10000;
    border-radius: inherit;
}

.tw-body--drop::after {
    border: 2px dashed var(--color-brand-500);
}

/* Opens only when dragging; closes at once so a drop doesn't animate beside the new pane. */
.tw-split {
    flex: 0 1 0px;
    padding-inline-start: 0;
}

.tw-split--open {
    flex: 1 1 var(--spacing-page-gap);
    padding-inline-start: var(--spacing-page-gap);
    transition:
        flex-grow 200ms ease-out,
        flex-basis 200ms ease-out,
        padding-inline-start 200ms ease-out;
}

.tw-split-zone {
    opacity: 0;
}

.tw-split--open .tw-split-zone {
    opacity: 1;
    transition: opacity 200ms ease-out;
}
</style>
