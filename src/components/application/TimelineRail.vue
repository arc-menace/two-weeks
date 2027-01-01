<template>
    <!-- Fades steps scrolled off the left edge; the right has "Add event". -->
    <div class="tw-rail-frame" :class="{ 'tw-rail-frame--scrolled': scrolled }">
        <div
            ref="rail"
            class="tw-rail"
            :class="{ 'tw-rail--covered': covered }"
            @scroll.passive="updateEdges"
        >
            <div ref="track" data-focus-list class="tw-rail__track">
                <button
                    v-for="step in steps"
                    :key="step.id"
                    type="button"
                    class="tw-rail__step"
                    :class="{
                        'tw-rail__step--selected': step.id === selectedId,
                        'tw-rail__step--dragging': step.id === dragId,
                        'tw-rail__step--drop-before': dropAt?.id === step.id && !dropAt.after,
                        'tw-rail__step--drop-after': dropAt?.id === step.id && dropAt.after,
                    }"
                    :aria-pressed="step.id === selectedId"
                    :disabled="locked && step.id !== selectedId"
                    :draggable="!locked && !busy"
                    :title="step.title"
                    :data-step-id="step.id"
                    :data-focus-row="step.id"
                    @click="emit('select', step.id)"
                    @dragstart="dragStart($event, step.id)"
                    @dragover="dragOver($event, step.id)"
                    @drop="drop"
                    @dragend="dragEnd"
                >
                    <TimelineMarker
                        :icon="step.icon"
                        :color="step.color"
                        :complete="step.complete"
                        class="tw-rail__marker"
                        :style="{
                            '--tw-ring': step.color
                                ? statusShade(step.color)
                                : 'var(--color-ink-soft)',
                        }"
                    />
                    <span class="tw-rail__label">{{ step.title }}</span>
                    <span class="tw-rail__date">{{ step.date }}</span>
                    <!-- The marker's fill says this to the eye. -->
                    <span class="sr-only">{{
                        step.complete
                            ? $t('application.timelineDetails.completion.happened')
                            : $t('application.timelineDetails.completion.notHappened')
                    }}</span>
                </button>

                <button
                    v-if="showAdd"
                    type="button"
                    data-tour="timeline-add"
                    data-focus-fallback
                    class="tw-rail__step tw-rail__step--add"
                    :disabled="locked"
                    @click="emit('add')"
                    @dragover="dragOverEnd"
                    @drop="drop"
                >
                    <span class="tw-rail__add-marker">
                        <IconPlus class="h-3 w-3" aria-hidden="true" />
                    </span>
                    <span class="tw-rail__label">{{
                        $t('application.timelineRail.addEvent')
                    }}</span>
                    <span class="tw-rail__date">&nbsp;</span>
                </button>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
// The timeline's row of steps: selection, the pinned "Add event", edge fades and
// drag to reorder. Draws what it is given; the details panel owns the data.
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { statusShade } from '../../composables/statusColor'
import TimelineMarker from './TimelineMarker.vue'
import type { RailDrop, RailStep } from './railStep'
import IconPlus from '../../assets/icons/plus.svg?component'

const props = defineProps<{
    steps: RailStep[]
    selectedId: string | null
    /** A form is open: every other step is disabled, so its draft can't be
     *  dropped by clicking away, and nothing drags. */
    locked: boolean
    busy: boolean
    showAdd: boolean
}>()

const emit = defineEmits<{
    select: [id: string]
    add: []
    move: [id: string, at: RailDrop]
}>()

const rail = useTemplateRef<HTMLElement>('rail')
const track = useTemplateRef<HTMLElement>('track')

/** Steps are scrolled under the pinned "Add event", so it needs its backdrop. */
const covered = ref(false)
/** Steps are scrolled off the left edge. */
const scrolled = ref(false)
function updateEdges() {
    const el = rail.value
    if (!el) return
    covered.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    scrolled.value = el.scrollLeft > 1
}
function stepEl(id: string | null) {
    return rail.value?.querySelector<HTMLElement>(`[data-step-id="${id}"]`) ?? null
}

/** Brings a step into view with the least scroll. Horizontal only, as
 *  scrollIntoView would also scroll the details pane to the rail on load. */
function reveal(id: string | null) {
    const el = rail.value
    const step = stepEl(id)
    if (!el || !step) return
    const pinned = parseFloat(getComputedStyle(el).scrollPaddingInlineEnd) || 0
    const right = step.offsetLeft + step.offsetWidth
    if (step.offsetLeft < el.scrollLeft) el.scrollLeft = step.offsetLeft
    else if (right > el.scrollLeft + el.clientWidth - pinned) {
        el.scrollLeft = right - el.clientWidth + pinned
    }
}

/** Opens on what's next rather than the oldest steps: the first step not yet
 *  happened, led by the one before it for context; the end once all have. */
function scrollToNext() {
    const el = rail.value
    if (!el) return
    const next = props.steps.findIndex((s) => !s.complete)
    if (next === -1) {
        el.scrollLeft = el.scrollWidth
        return
    }
    el.scrollLeft = stepEl(props.steps[Math.max(next - 1, 0)].id)?.offsetLeft ?? 0
    reveal(props.steps[next].id)
}

/** A rail in a background tab has no width, so it is placed each time it shows. */
let shown = false
function placeWhenShown() {
    const visible = (rail.value?.clientWidth ?? 0) > 0
    if (visible && !shown) {
        if (props.selectedId) reveal(props.selectedId)
        else scrollToNext()
    }
    shown = visible
}

const resizeObserver = new ResizeObserver(() => {
    placeWhenShown()
    updateEdges()
})
onMounted(() => {
    if (rail.value) resizeObserver.observe(rail.value)
    if (track.value) resizeObserver.observe(track.value)
    placeWhenShown()
})
onBeforeUnmount(() => resizeObserver.disconnect())

watch(
    () => props.selectedId,
    async () => {
        await nextTick()
        reveal(props.selectedId)
    },
)

const dragId = ref<string | null>(null)
/** The step the drop marker sits on, and which side of it. */
const dropAt = ref<RailDrop | null>(null)

function dragStart(event: DragEvent, id: string) {
    dragId.value = id
    if (!event.dataTransfer) return
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', id)
}

function dragOver(event: DragEvent, id: string) {
    if (!dragId.value) return
    event.preventDefault()
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
    dropAt.value = { id, after: event.clientX > box.left + box.width / 2 }
}

/** "Add event" stands for the end of the rail. */
function dragOverEnd(event: DragEvent) {
    const last = props.steps.at(-1)
    if (!dragId.value || !last) return
    event.preventDefault()
    dropAt.value = { id: last.id, after: true }
}

function dragEnd() {
    dragId.value = null
    dropAt.value = null
}

function drop(event: DragEvent) {
    event.preventDefault()
    const id = dragId.value
    const at = dropAt.value
    dragEnd()
    if (id && at && at.id !== id) emit('move', id, at)
}
</script>

<style scoped>
.tw-rail-frame {
    position: relative;
}

.tw-rail-frame--scrolled::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    z-index: 1;
    width: 1.5rem;
    background: linear-gradient(to left, transparent, var(--color-card));
    pointer-events: none;
}

.tw-rail {
    --tw-pad-top: 0.5rem;
    --tw-marker-size: 2rem;
    /* The details pane's background, which the markers and ring cut out of. */
    --tw-marker-bg: var(--color-card);
    overflow-x: auto;
    /* Room for the selection ring, which the scroll box would otherwise clip. */
    padding: 0.25rem 0;
    /* Scrolling a step into view stops short of the pinned "Add event". */
    scroll-padding-inline-end: 7.5rem;
}

/* Inline so it is as wide as its steps when they overflow, and the line drawn
   on it spans the whole scrolled length; at least the rail's width otherwise. */
.tw-rail__track {
    display: inline-flex;
    min-width: 100%;
    position: relative;
}

/* One line under all the markers, fading out at both ends like the card's. */
.tw-rail__track::before {
    content: '';
    position: absolute;
    top: calc(var(--tw-pad-top) + var(--tw-marker-size) / 2);
    left: 0;
    right: 0;
    height: 1.5px;
    background: linear-gradient(
        to right,
        transparent,
        currentColor 3rem,
        currentColor calc(100% - 3rem),
        transparent
    );
    opacity: 0.22;
}

.tw-rail__step {
    flex: 1 0 7.5rem;
    width: 7.5rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.375rem;
    padding: var(--tw-pad-top) 0.25rem 0.375rem;
    border: 0;
    border-radius: 0.5rem;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: center;
    position: relative;
    cursor: pointer;
}

.tw-rail__step:disabled {
    cursor: default;
    opacity: 0.45;
}

.tw-rail__step:focus-visible {
    outline-offset: -2px;
}

.tw-rail__marker {
    transition: box-shadow 150ms;
}

.tw-rail__step--selected .tw-rail__marker {
    box-shadow:
        0 0 0 3px var(--tw-marker-bg),
        0 0 0 4.5px var(--tw-ring);
}

.tw-rail__label {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.8125rem;
    font-weight: 500;
    line-height: 1.25;
}

.tw-rail__step--dragging {
    opacity: 0.45;
}

.tw-rail__step--drop-before {
    box-shadow: inset 2px 0 0 var(--color-brand-500);
}

.tw-rail__step--drop-after {
    box-shadow: inset -2px 0 0 var(--color-brand-500);
}

.tw-rail__step--selected .tw-rail__label {
    font-weight: 650;
}

.tw-rail__date {
    margin-top: -0.25rem;
    font-size: 0.75rem;
    line-height: 1.25;
    color: var(--color-ink-soft);
}

.tw-rail__add-marker {
    width: var(--tw-marker-size);
    height: var(--tw-marker-size);
    display: grid;
    place-items: center;
    border-radius: 9999px;
    border: 1.5px dashed var(--color-ink-faint);
    background: var(--tw-marker-bg);
    color: var(--color-ink-faint);
    position: relative;
    transition:
        color 150ms,
        border-color 150ms;
}

/* Pinned to the right edge so it stays reachable once the rail scrolls. Only
   backed, with a fade, while steps are actually under it. */
.tw-rail__step--add {
    position: sticky;
    right: 0;
    border-radius: 0;
}

/* The add label is short and the same on every rail, so a longer language wraps it rather than cutting it. */
.tw-rail__step--add .tw-rail__label {
    white-space: normal;
}

/* Dims the contents, not the button, so its backdrop stays opaque. */
.tw-rail__step--add:disabled {
    opacity: 1;
}

.tw-rail__step--add:disabled > * {
    opacity: 0.45;
}

.tw-rail--covered .tw-rail__step--add {
    background: var(--tw-marker-bg);
}

.tw-rail--covered .tw-rail__step--add::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    right: 100%;
    width: 1.5rem;
    background: linear-gradient(to right, transparent, var(--tw-marker-bg));
    pointer-events: none;
}

.tw-rail__step--add .tw-rail__label {
    color: var(--color-ink-soft);
    font-weight: 400;
}

.tw-rail__step--add:not(:disabled):hover .tw-rail__add-marker {
    border-color: var(--color-brand-500);
    color: var(--color-brand-500);
}
</style>
