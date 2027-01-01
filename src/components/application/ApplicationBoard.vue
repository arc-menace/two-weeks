<template>
    <!-- The dialog and the error sit beside the zoomed element: even a top layer dialog takes its
         parent's zoom, which cut its buttons off above 100%. -->
    <div class="flex min-h-0">
        <div
            ref="board"
            role="group"
            :aria-label="$t('application.board.label')"
            class="-ms-page-gap ps-page-gap flex min-h-0 min-w-0 flex-1 gap-3 overflow-x-auto pb-1"
            :style="{ zoom }"
            @wheel="onWheel"
            @dragover="onBoardDragOver"
            @dragleave="onBoardLeave"
            @drop="onBoardDrop"
        >
            <!-- A filter changes the board out of sight of the search box, so the count is read out. -->
            <p class="sr-only" role="status">{{ matchCount }}</p>
            <template v-for="column in columns" :key="keyOf(column)">
                <section
                    :aria-labelledby="headingId(column)"
                    class="tw-column rounded-card flex min-h-0 w-72 shrink-0 flex-col"
                    :class="{
                        'tw-column--over': over === keyOf(column),
                        'tw-column--lifted': draggingColumn === keyOf(column),
                        'tw-column--before': landing?.key === keyOf(column) && !landing.after,
                        'tw-column--after': landing?.key === keyOf(column) && landing.after,
                        'tw-column--landed': landed === keyOf(column),
                    }"
                    @dragover="onDragOver($event, column)"
                    @dragleave="onDragLeave($event, column)"
                    @drop="onDrop($event, column)"
                    @animationend.self="landed = null"
                >
                    <header class="flex items-center gap-2 px-3 pt-3 pb-2">
                        <!-- Before the title, where the column is picked up. "No status" stays first. -->
                        <button
                            v-if="column.status"
                            type="button"
                            draggable="true"
                            class="text-ink-faint hover:text-ink -ms-1.5 flex h-6 w-5 flex-none cursor-grab items-center justify-center rounded border-none bg-transparent p-0"
                            :aria-label="
                                $t('application.board.moveColumn', { status: column.status.status })
                            "
                            :title="$t('application.board.moveColumnTitle')"
                            @dragstart="startColumnDrag($event, column.status.key)"
                            @dragend="endDrag"
                            @keydown.left.prevent="stepColumn(column.status.key, -1)"
                            @keydown.right.prevent="stepColumn(column.status.key, 1)"
                        >
                            <IconGrip class="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <component
                            :is="iconComponent(column.status.icon)"
                            v-if="column.status && iconComponent(column.status.icon)"
                            class="h-3.5 w-3.5 shrink-0"
                            :style="{ color: shadeOf(column) }"
                            aria-hidden="true"
                        />
                        <span
                            v-else
                            class="mx-[3px] h-2 w-2 shrink-0 rounded-full"
                            :style="{ background: shadeOf(column) }"
                            aria-hidden="true"
                        ></span>
                        <h2
                            :id="headingId(column)"
                            class="min-w-0 truncate text-sm font-semibold"
                            :title="nameOf(column)"
                        >
                            {{ nameOf(column) }}
                        </h2>
                        <span
                            class="text-ink-soft ms-auto shrink-0 text-sm"
                            :title="countLabel(column)"
                        >
                            <span aria-hidden="true">{{
                                formatNumber(column.trackers.length)
                            }}</span>
                            <span class="sr-only">{{ countLabel(column) }}</span>
                        </span>
                    </header>
                    <!-- Padded on every side, so the scroll box doesn't clip the cards' shadows. -->
                    <div
                        data-board-cards
                        class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2 pt-1 pb-3"
                    >
                        <div
                            v-for="tracker in column.trackers"
                            :key="tracker.id"
                            :data-focus-row="tracker.id"
                            @dragstart="dragging = { id: tracker.id, from: keyOf(column) }"
                            @dragend="endDrag"
                        >
                            <ApplicationSummaryCard
                                :application-tracker="tracker"
                                board
                                @select="(id: string) => emit('select', id)"
                            />
                        </div>
                        <p
                            v-if="!column.trackers.length"
                            class="text-ink-faint m-0 py-4 text-center text-sm"
                        >
                            {{ $t('application.board.emptyColumn') }}
                        </p>
                    </div>
                </section>
            </template>
        </div>
        <!-- Fixed over the board's corner, so a failed drop is said without moving the columns. -->
        <p
            v-if="moveError"
            role="alert"
            class="bg-raised text-danger rounded-card shadow-card fixed end-4 bottom-4 z-10 m-0 max-w-sm px-4 py-3 text-sm"
        >
            {{ moveError }}
        </p>
        <BoardDropDialog
            ref="dropDialog"
            v-model:quick="quickDrop"
            @saved-with-error="(message: string) => (moveError = message)"
        />
    </div>
</template>

<script setup lang="ts">
// The applications page as a kanban board: a column per status, each holding the applications
// sitting at it. The header's search, sort and filters apply as they do to the list, and the
// status checklist picks the columns. A click only reports which application was picked; a card
// dropped on another column has its timeline changed by BoardDropDialog, which is what moves it.
import { computed, nextTick, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue'

import IconGrip from '../../assets/icons/grip-vertical.svg?component'

import {
    boardColumns,
    currentStatusOptions,
    moveKey,
    orderStatuses,
    sameColumns,
    type BoardColumn,
} from '../../composables/applicationFilter'
import { stepBoardZoom } from '../../composables/applicationsView'
import { iconComponent } from '../../composables/icons'
import { ipcErrorMessage } from '../../composables/ipcError'
import { useNow } from '../../composables/now'
import { useShownApplications } from '../../composables/shownApplications'
import { statusShade } from '../../composables/statusColor'
import { formatNumber, t } from '../../i18n'
import { DEFAULT_STATUS_COLOR } from '../../shared/applicationStatus'
import { useApplicationStore } from '../../store/applications'
import { useSettingsStore } from '../../store/settings'
import { useUserStore } from '../../store/user'
import ApplicationSummaryCard from './ApplicationSummaryCard.vue'
import BoardDropDialog from './BoardDropDialog.vue'

const emit = defineEmits<{ select: [trackerId: string] }>()

/** Scales the columns and their cards as CSS `zoom`, which lays out again, so more columns fit. */
const zoom = defineModel<number>('zoom', { default: 1 })

/** Whether a drop writes its event without the dialog asking to set it up. */
const quickDrop = defineModel<boolean>('quickDrop', { default: false })

/** The columns as dragged into place, as status keys. */
const columnOrder = defineModel<string[]>('columnOrder', { default: () => [] })

/** How far the wheel turns for one zoom level: a mouse wheel's notch. */
const WHEEL_NOTCH = 100
/** The turn so far toward the next level. A trackpad pinch arrives as many small turns, which
 *  taken one level each would run the zoom to its end in one gesture. */
let wheelTurn = 0

/** Ctrl or Cmd with the wheel zooms, as it does a map or a document; a plain wheel scrolls. */
function onWheel(event: WheelEvent) {
    if (!(event.ctrlKey || event.metaKey) || !event.deltaY) return
    event.preventDefault()
    // A change of direction starts over, rather than first undoing the turn the other way.
    if (Math.sign(event.deltaY) !== Math.sign(wheelTurn)) wheelTurn = 0
    wheelTurn += event.deltaY
    if (Math.abs(wheelTurn) < WHEEL_NOTCH) return
    zoom.value = stepBoardZoom(zoom.value, wheelTurn < 0 ? 1 : -1)
    wheelTurn = 0
}

const userStore = useUserStore()
const settingsStore = useSettingsStore()
const applicationStore = useApplicationStore()

const board = useTemplateRef<HTMLElement>('board')
const dropDialog = useTemplateRef<InstanceType<typeof BoardDropDialog>>('dropDialog')
const id = useId()
/** Keys the column of applications with no status; a status's own key is never empty. */
const NO_STATUS = ''

const now = useNow()
const shown = useShownApplications(now, { savedOnly: false })

/** Every status in the columns' order, the ones the filter hides too, so they keep their places. */
const statuses = computed(() =>
    orderStatuses(
        currentStatusOptions(
            settingsStore.applicationStatusOptions,
            applicationStore.activeApplicationTrackers,
            userStore.autoCompleteStatuses,
            now.value,
        ),
        columnOrder.value,
    ),
)

const columns = computed((drawn?: BoardColumn[]) => {
    const next = boardColumns(
        statuses.value,
        shown.value,
        applicationStore.applicationFilter.statuses,
        userStore.autoCompleteStatuses,
        now.value,
    )
    // The clock's tick reruns this and rarely moves a card; the same columns back redraw nothing.
    return drawn && sameColumns(drawn, next) ? drawn : next
})

const keyOf = (column: BoardColumn) => column.status?.key ?? NO_STATUS

/** The card being dragged and the column it left. */
const dragging = ref<{ id: string; from: string } | null>(null)
/** The column a drop would land in, for its outline. */
const over = ref<string | null>(null)
const moveError = ref<string | null>(null)

/** Not its own column, and not "No status", which no step puts an application in. */
const takesDrop = (column: BoardColumn) =>
    !!dragging.value && !!column.status && column.status.key !== dragging.value.from

/** The column being dragged by its grip, and where it would land: before or after another. */
const draggingColumn = ref<string | null>(null)
const landing = ref<{ key: string; after: boolean } | null>(null)

/** The column just dropped, while it settles into its new place. */
const landed = ref<string | null>(null)

/**
 * The column as the drag's picture, not just its grip. A copy rather than the column itself:
 * Chromium draws a see-through element's picture with whatever is behind and beside it, which
 * took in the columns to its right. The copy has a solid backing and is cut to a card or two.
 */
function startColumnDrag(event: DragEvent, key: string) {
    draggingColumn.value = key
    const section = (event.currentTarget as Element).closest('section')
    if (!event.dataTransfer) return
    event.dataTransfer.effectAllowed = 'move'
    if (!section) return
    const box = section.getBoundingClientRect()
    const ghost = document.createElement('div')
    Object.assign(ghost.style, {
        position: 'fixed',
        top: '0',
        left: '-10000px',
        width: `${box.width}px`,
        height: `${Math.min(box.height, GHOST_HEIGHT)}px`,
        overflow: 'hidden',
        borderRadius: 'var(--radius-card)',
        background: 'var(--color-page)',
    })
    const copy = section.cloneNode(true) as HTMLElement
    // The board's zoom, which the copy leaves behind with the board.
    Object.assign(copy.style, { zoom: String(zoom.value), width: '100%', height: '100%' })
    copy.removeAttribute('aria-labelledby')
    // The copy is pictured at once and off screen, where a lazy logo would still be blank.
    for (const img of copy.querySelectorAll('img')) {
        img.loading = 'eager'
        img.decoding = 'sync'
    }
    ghost.append(copy)
    document.body.append(ghost)
    event.dataTransfer.setDragImage(ghost, 16, 16)
    setTimeout(() => ghost.remove())
}

/** Enough of the column to recognise it, without a picture as tall as the window. */
const GHOST_HEIGHT = 320

/** The side of `column` the pointer is on; null where a drop would leave the order as it is. */
function landingAt(event: DragEvent, column: BoardColumn) {
    const key = column.status?.key
    const moving = draggingColumn.value
    if (!moving || !key || key === moving) return null
    const box = (event.currentTarget as Element).getBoundingClientRect()
    const after = event.clientX > box.left + box.width / 2
    const keys = columns.value.map(keyOf)
    // Beside the dragged column already, on the side it is on.
    if (keys[keys.indexOf(key) + (after ? 1 : -1)] === moving) return null
    return { key, after }
}

/** Saves the whole order, hidden statuses included, with `key` moved beside `target`. */
function moveColumn(key: string, target: string, after: boolean) {
    const here: { key: string }[] = statuses.value
    const known = new Set(here.map((s) => s.key))
    // Placed before but not a status now, like one only another job search uses: it keeps its place.
    const away = [...new Set(columnOrder.value)].filter((k) => !known.has(k))
    columnOrder.value = moveKey(
        orderStatuses([...here, ...away.map((k) => ({ key: k }))], columnOrder.value).map(
            (s) => s.key,
        ),
        key,
        target,
        after,
    )
}

/** From the keyboard: past the column shown next to it, keeping focus on the grip. */
async function stepColumn(key: string, by: 1 | -1) {
    const shownKeys = columns.value.flatMap((c) => (c.status ? [c.status.key] : []))
    const target = shownKeys[shownKeys.indexOf(key) + by]
    if (target === undefined) return
    const grip = document.activeElement
    moveColumn(key, target, by === 1)
    await nextTick()
    if (grip instanceof HTMLElement) grip.focus()
}

function onDragOver(event: DragEvent, column: BoardColumn) {
    if (draggingColumn.value) {
        const to = landingAt(event, column)
        if (!to) return void (landing.value = null)
        if (to.key !== landing.value?.key || to.after !== landing.value.after) landing.value = to
        event.preventDefault()
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
        return
    }
    if (!takesDrop(column)) return
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
    over.value = keyOf(column)
}

function onDragLeave(event: DragEvent, column: BoardColumn) {
    // Moving between a column's own cards fires this too.
    const left = !(event.currentTarget as Element).contains(event.relatedTarget as Node | null)
    if (left && over.value === keyOf(column)) over.value = null
}

/** How near an edge, in px, a drag starts the board scrolling, and its top speed per frame. */
const SCROLL_EDGE = 96
const SCROLL_SPEED = 18

/** Px per frame the board is scrolling sideways under a drag; 0 when it isn't. */
let scrollBy = 0
let scrollFrame = 0

function scrollStep() {
    scrollFrame = 0
    if (!scrollBy || !board.value) return
    board.value.scrollLeft += scrollBy
    scrollFrame = requestAnimationFrame(scrollStep)
}

function stopScroll() {
    scrollBy = 0
    cancelAnimationFrame(scrollFrame)
    scrollFrame = 0
}

/**
 * A card or column held near the board's left or right edge scrolls it that way, faster the
 * nearer the edge: a drag takes the wheel and the scrollbar away, so columns out of view could
 * not be reached. It runs on frames, since the pointer can sit still at the edge.
 */
function onBoardDragOver(event: DragEvent) {
    if (!dragging.value && !draggingColumn.value) return
    // The landing line is drawn in the gap between columns, so the gap takes the drop too.
    if (draggingColumn.value && landing.value) event.preventDefault()
    const box = (event.currentTarget as Element).getBoundingClientRect()
    const fromStart = event.clientX - box.left
    const fromEnd = box.right - event.clientX
    const near = Math.min(fromStart, fromEnd)
    scrollBy =
        near >= SCROLL_EDGE
            ? 0
            : Math.ceil(SCROLL_SPEED * (1 - Math.max(near, 0) / SCROLL_EDGE)) *
              (fromStart < fromEnd ? -1 : 1)
    if (scrollBy && !scrollFrame) scrollFrame = requestAnimationFrame(scrollStep)
}

/** A column dropped in the gap, on its landing line. One dropped on a column is done by then. */
function onBoardDrop(event: DragEvent) {
    const moving = draggingColumn.value
    const to = landing.value
    if (!moving || !to) return
    event.preventDefault()
    dropColumn(moving, to)
}

function onBoardLeave(event: DragEvent) {
    if ((event.currentTarget as Element).contains(event.relatedTarget as Node | null)) return
    landing.value = null
    stopScroll()
}

function dropColumn(key: string, to: { key: string; after: boolean }) {
    moveColumn(key, to.key, to.after)
    landed.value = key
    endDrag()
}

function endDrag() {
    dragging.value = null
    over.value = null
    draggingColumn.value = null
    landing.value = null
    stopScroll()
}
onBeforeUnmount(stopScroll)

/** What the drop does to the timeline is the dialog's: an event to set up, or later ones to remove. */
async function onDrop(event: DragEvent, column: BoardColumn) {
    if (draggingColumn.value) {
        const to = landingAt(event, column)
        if (!to) return endDrag()
        event.preventDefault()
        return dropColumn(draggingColumn.value, to)
    }
    const dropped = dragging.value
    const status = column.status
    if (!dropped || !status || !takesDrop(column)) return
    event.preventDefault()
    endDrag()
    moveError.value = null
    try {
        await dropDialog.value?.move(dropped.id, status)
    } catch (err) {
        moveError.value = ipcErrorMessage(err)
    }
}

const headingId = (column: BoardColumn) => `board-column-${id}-${columns.value.indexOf(column)}`
const nameOf = (column: BoardColumn) => column.status?.status ?? t('application.board.noStatus')
const shadeOf = (column: BoardColumn) =>
    column.status
        ? statusShade(column.status.color ?? DEFAULT_STATUS_COLOR)
        : 'var(--color-ink-faint)'
const countLabel = (column: BoardColumn) =>
    t(
        'application.board.count',
        { count: formatNumber(column.trackers.length) },
        column.trackers.length,
    )

const matchCount = computed(() => {
    const total = applicationStore.activeApplicationTrackers.length
    return total && shown.value.length !== total
        ? t('application.summaryCardList.matchCount', {
              shown: formatNumber(shown.value.length),
              total: formatNumber(total),
          })
        : ''
})

// A new search, sort or filter starts every column from the top, as it does the list.
watch(
    () => applicationStore.applicationFilter,
    () => {
        for (const cards of board.value?.querySelectorAll('[data-board-cards]') ?? [])
            cards.scrollTo({ top: 0 })
    },
    { deep: true },
)
</script>

<style scoped>
/* A faint well, so a column reads as one thing even when it is empty. */
.tw-column {
    background: color-mix(in srgb, var(--color-ink) 5%, transparent);
    outline: 2px solid transparent;
    outline-offset: -2px;
}

/* Where a dragged column would land: a bar in the gap on that side (the board's start padding
   is that gap for the first column). A marker rather than a column-sized opening, which moved the
   columns under the pointer and made the place hard to hold. */
.tw-column--before,
.tw-column--after {
    position: relative;
}

.tw-column--before::before,
.tw-column--after::after {
    content: '';
    position: absolute;
    inset-block: 0;
    width: 3px;
    border-radius: 2px;
    background: var(--color-brand-500);
}

.tw-column--before::before {
    inset-inline-start: -8px;
}

.tw-column--after::after {
    inset-inline-end: -8px;
}

/* The column being carried stays as a faint mark of where it came from. */
.tw-column--lifted {
    opacity: 0.35;
}

/* Dropped: it comes up to full strength in its new place. */
.tw-column--landed {
    animation: tw-column-land 220ms cubic-bezier(0.4, 0, 0.2, 1);
}

@keyframes tw-column-land {
    from {
        opacity: 0.35;
        transform: scale(0.97);
    }
}

/* Keyframes aren't covered by the app's reduced motion rule, so this opts out here. */
@media (prefers-reduced-motion: reduce) {
    .tw-column--landed {
        animation: none;
    }
}

/* Where a dragged card would land. */
.tw-column--over {
    outline-color: var(--color-brand-500);
    background: color-mix(in srgb, var(--color-brand-500) 10%, transparent);
}
</style>
