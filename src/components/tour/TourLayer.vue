<template>
    <!-- Centered rather than anchored: it is offered before any stop is on screen. -->
    <div
        ref="offer"
        popover="manual"
        role="dialog"
        aria-labelledby="tour-offer-title"
        class="tw-tour-offer bg-paper text-ink border-line rounded-lg border-[1px] border-solid p-4"
        @keydown="onOfferKeydown"
        @mouseup.stop
    >
        <h2 id="tour-offer-title" class="text-base font-semibold">
            {{ $t('tour.tourLayer.offerTitle') }}
        </h2>
        <p class="text-ink-soft mt-1 text-sm">
            {{ $t('tour.tourLayer.offerBody') }}
        </p>
        <div class="mt-4 flex justify-end gap-2">
            <AppButton variant="text" color="secondary" size="small" @click="declineOffer">
                {{ $t('tour.tourLayer.notNow') }}
            </AppButton>
            <AppButton
                ref="offerAccept"
                variant="flat"
                color="primary"
                size="small"
                @click="acceptOffer"
            >
                {{ $t('tour.tourLayer.showMe') }}
            </AppButton>
        </div>
    </div>

    <!-- Inside a modal dialog for a stop in one: everything outside an open modal is inert and
         drawn under it. -->
    <Teleport :to="dialogHost ?? 'body'" :disabled="!dialogHost">
        <!-- Swallows clicks while the tour runs: a stop is something to look at, and a click
         elsewhere could navigate away from it. mouseup too, or a mouse's back button would.
         A stop that waits for a click has a hole over what to click. -->
        <div
            v-if="offering || tour.active.value || tour.moving.value"
            class="fixed inset-0 z-[2400]"
            :style="hole ? { clipPath: holePath(hole) } : undefined"
            aria-hidden="true"
            @mousedown.prevent
            @mouseup.stop
            @click.stop
        />
        <!-- Dims all but the lit boxes: a cutout each, which a single box's shadow can't give two of. -->
        <div
            v-if="tour.active.value && box"
            class="tw-tour-dim"
            :style="{ clipPath: dimPath([box, ...extraBoxes]) }"
            aria-hidden="true"
        />
        <!-- What the popover sits inside, for a stop whose card goes over part of the page. -->
        <div
            v-if="tour.active.value && placeBox"
            class="tw-tour-place"
            :style="{
                top: `${placeBox.top}px`,
                left: `${placeBox.left}px`,
                width: `${placeBox.width}px`,
                height: `${placeBox.height}px`,
            }"
            aria-hidden="true"
        />
        <div
            v-if="tour.active.value && box"
            class="tw-tour-spotlight"
            :style="{
                top: `${box.top}px`,
                left: `${box.left}px`,
                width: `${box.width}px`,
                height: `${box.height}px`,
            }"
            aria-hidden="true"
        />

        <!-- On a button the stop waits for: two rings in its shape keep leaving it, to say "press this". -->
        <div
            v-if="tour.active.value && pulse"
            class="tw-tour-pulse"
            :style="{
                top: `${pulse.top}px`,
                left: `${pulse.left}px`,
                width: `${pulse.width}px`,
                height: `${pulse.height}px`,
                '--tour-pulse-radius': pulse.corner,
            }"
            aria-hidden="true"
        >
            <TourRings :max-spread="ringRoom" />
        </div>

        <AnchoredPopover
            ref="popover"
            :anchor="placeBox ? PLACE_ANCHOR : ANCHOR"
            class="tw-tour-popover border-brand-500! border-2! outline-none"
            :class="placeBox && cardPlace ? `tw-tour-popover--${cardPlace}` : undefined"
            tabindex="-1"
            manual
            role="dialog"
            aria-labelledby="tour-step-title"
            @keydown="onStepKeydown"
            @mouseup.stop
        >
            <div v-if="tour.step.value" class="flex w-[300px] max-w-full flex-col gap-1.5">
                <div class="flex items-center justify-between">
                    <span class="text-ink-faint text-xs">
                        {{
                            $t('tour.tourLayer.progress', {
                                index: tour.index.value + 1,
                                count: tour.count.value,
                            })
                        }}
                    </span>
                    <button
                        type="button"
                        class="text-ink-soft hover:text-ink -me-1 cursor-pointer rounded-md border-0 bg-transparent p-1"
                        :aria-label="$t('tour.tourLayer.end')"
                        :title="$t('tour.tourLayer.end')"
                        @click="tour.end()"
                    >
                        <IconXmark class="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                </div>
                <h2 id="tour-step-title" class="text-sm font-semibold">
                    {{ tour.step.value.title }}
                </h2>
                <p class="text-ink-soft text-sm">{{ tour.step.value.body }}</p>
                <div class="mt-2 flex justify-end gap-2">
                    <AppButton
                        v-if="tour.index.value > 0"
                        variant="text"
                        color="secondary"
                        size="small"
                        :disabled="tour.moving.value"
                        @click="tour.back()"
                    >
                        {{ $t('common.back') }}
                    </AppButton>
                    <!-- Ringed like every button the tour asks for: it is how to carry on. -->
                    <span
                        v-if="!tour.step.value.waitsForClick"
                        class="relative inline-flex"
                        :style="{ '--tour-pulse-radius': nextCorner, '--tour-pulse-min': '0px' }"
                    >
                        <AppButton
                            ref="nextButton"
                            variant="flat"
                            color="primary"
                            size="small"
                            :loading="tour.moving.value"
                            @click="tour.next()"
                        >
                            {{ tour.isLast.value ? $t('common.done') : $t('common.next') }}
                        </AppButton>
                        <span class="tw-tour-next-rings" aria-hidden="true">
                            <TourRings />
                        </span>
                    </span>
                </div>
            </div>
        </AnchoredPopover>
    </Teleport>
</template>

<script setup lang="ts">
// The guided tour's overlay (sc-124): the offer, then a spotlight and popover per stop.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import AnchoredPopover from '../ui/AnchoredPopover.vue'
import AppButton from '../ui/AppButton.vue'
import IconXmark from '../../assets/icons/xmark.svg?component'
import { findVisible, tourOffered, useAppTour } from '../../composables/tour/appTour'
import { tourSelector } from '../../composables/tour/steps'
import TourRings from './TourRings.vue'
import { TOUR_RINGS } from './tourRingTiming'

const ANCHOR = '--tour-target'
const PLACE_ANCHOR = '--tour-place'
const SPOTLIGHT_PAD = 6
/** Keeps the lit box's edge, and so the popover, this far inside the window. */
const EDGE = 8
/** Keeps a full-grown ring this far inside the window, whose edge would cut its line off. */
const RING_EDGE = 2

const tour = useAppTour(useRouter())
const offer = useTemplateRef<HTMLElement>('offer')
const offerAccept = useTemplateRef<{ $el: HTMLElement }>('offerAccept')
const popover = useTemplateRef<InstanceType<typeof AnchoredPopover>>('popover')
const nextButton = useTemplateRef<{ $el: HTMLElement }>('nextButton')
/** Next's corner radius, for its rings' shape. */
const nextCorner = ref('0px')

/** Drives the click blocker too, so a click behind the offer can't take focus out of it. */
const offering = ref(false)

// Offered once, the first time the layout mounts after Finish.
onMounted(() => {
    if (!tourOffered.value) return
    tourOffered.value = false
    offering.value = true
    offer.value?.showPopover()
    void nextTick(() => offerAccept.value?.$el.focus())
})

function declineOffer() {
    offering.value = false
    offer.value?.hidePopover()
}

function acceptOffer() {
    declineOffer()
    void tour.start()
}

function onOfferKeydown(event: KeyboardEvent) {
    event.stopPropagation()
    if (event.key === 'Escape') declineOffer()
    else if (event.key === 'Tab') trapFocus(event, offer.value)
}

watch(
    () => [tour.target.value, tour.moving.value] as const,
    async ([el, moving]) => {
        if (!el || moving) {
            popover.value?.hide()
            return
        }
        // Measured now, so the anchor box exists before the popover looks for it.
        measure()
        await nextTick()
        popover.value?.show()
        // Again now the card has a size, so a centered one is moved clear before it paints.
        measure()
        if (nextButton.value) nextCorner.value = radiusOf(nextButton.value.$el)
        // A stop that waits has no Next; the popover itself takes Enter, which does the click.
        ;(nextButton.value?.$el ?? popover.value?.$el)?.focus()
    },
)

/** What the user is asked to click on a stop that waits, else null. */
function clickTarget(): HTMLElement | null {
    const waits = tour.step.value?.waitsForClick
    return waits ? findVisible(tourSelector(waits)) : null
}

/** The click a stop waits for, from the keyboard: the element's own, or its first button's. */
function clickForUser() {
    const el = clickTarget()
    ;(el?.matches('button') ? el : el?.querySelector<HTMLElement>('button'))?.click()
}

/** What the rings go round on a waiting stop: the button itself, or what the stop suggests in a list. */
function ringTarget(): Element | null {
    const el = clickTarget()
    const suggests = tour.step.value?.suggests
    if (suggests) return el?.querySelector(suggests) ?? null
    return el?.matches('button') ? el : null
}

interface Box {
    top: number
    left: number
    width: number
    height: number
    /** A cutout's corner radius, when it follows its element's own rather than the spotlight's. */
    radius?: number
}

/** Cut to the window, so the popover anchored to it stays on screen for a stop taller than the window. */
function boxFor(rect: DOMRect): Box {
    const top = Math.max(rect.top - SPOTLIGHT_PAD, EDGE)
    const left = Math.max(rect.left - SPOTLIGHT_PAD, EDGE)
    const bottom = Math.min(rect.bottom + SPOTLIGHT_PAD, window.innerHeight - EDGE)
    const right = Math.min(rect.right + SPOTLIGHT_PAD, window.innerWidth - EDGE)
    return { top, left, width: Math.max(right - left, 0), height: Math.max(bottom - top, 0) }
}

const sameBox = (a: Box | null, b: Box | null) =>
    !!a &&
    !!b &&
    a.top === b.top &&
    a.left === b.left &&
    a.width === b.width &&
    a.height === b.height

const box = ref<Box | null>(null)
/** Where clicks reach the page, on a stop that waits for one. */
const hole = ref<Box | null>(null)

/** The window, less the hole; evenodd makes the inner rectangle a cutout. */
const holePath = (b: Box) =>
    `path(evenodd, "M0 0H99999V99999H0Z M${b.left} ${b.top}h${b.width}v${b.height}h${-b.width}Z")`

/** The other lit boxes (`also`), and the box the card sits inside (`card`). */
const extraBoxes = ref<Box[]>([])
const placeBox = ref<Box | null>(null)
const cardPlace = computed(() => tour.step.value?.card?.at ?? null)
/** The button a waiting stop asks for, unpadded, with its corner radius for the rings' shape. */
const pulse = ref<(Box & { corner: string }) | null>(null)
/** How far the rings can grow before the nearest window edge: Applications' "Add" is only a page gap from it. */
const ringRoom = ref(0)
const radii = new WeakMap<Element, string>()

/** An element's corner radius, read once per element rather than every frame. */
function radiusOf(el: Element) {
    let radius = radii.get(el)
    if (radius === undefined) {
        radius = getComputedStyle(el).borderTopLeftRadius || '0px'
        radii.set(el, radius)
    }
    return radius
}

const HOLE_RADIUS = 10

/** A rounded rectangle, drawn clockwise from its top-left corner's end. */
function roundedRect({ top, left, width, height, radius = HOLE_RADIUS }: Box) {
    const r = Math.max(0, Math.min(radius, width / 2, height / 2))
    const arc = (dx: number, dy: number) => `a${r} ${r} 0 0 1 ${dx} ${dy}`
    return (
        `M${left + r} ${top}h${width - 2 * r}${arc(r, r)}v${height - 2 * r}${arc(-r, r)}` +
        `h${-(width - 2 * r)}${arc(-r, -r)}v${-(height - 2 * r)}${arc(r, -r)}Z`
    )
}

/** The window, less a rounded cutout per lit box. */
const dimPath = (boxes: Box[]) =>
    `path(evenodd, "M0 0H99999V99999H0Z ${boxes.map(roundedRect).join(' ')}")`

const dialogHost = computed(() => tour.target.value?.closest('dialog') ?? null)

const boxOf = (anchor: string) => {
    const rect = findVisible(tourSelector(anchor))?.getBoundingClientRect()
    return rect ? boxFor(rect) : null
}

/** Lit exactly as drawn, corners and all, with no padding: a sidebar item beside the page. */
const tightBoxOf = (anchor: string): Box | null => {
    const el = findVisible(tourSelector(anchor))
    if (!el) return null
    const { top, left, width, height } = el.getBoundingClientRect()
    return { top, left, width, height, radius: parseFloat(radiusOf(el)) || 0 }
}

/** The target's lit box, reshaped by the stop's `lit`. */
function targetBox(): Box | null {
    const rect = tour.target.value?.getBoundingClientRect()
    if (!rect) return null
    const lit = tour.step.value?.lit
    const end = lit?.widthOf ? findVisible(tourSelector(lit.widthOf)) : null
    const right = end ? end.getBoundingClientRect().right : rect.right
    const b = boxFor(new DOMRect(rect.left, rect.top, right - rect.left, rect.height))
    // Past the bottom edge by its corner's radius, so no rounded corner shows there.
    if (lit?.toBottom) b.height = window.innerHeight + HOLE_RADIUS - b.top
    if (lit?.widen) {
        const left = Math.max(b.left - lit.widen, EDGE)
        const right = Math.min(b.left + b.width + lit.widen, window.innerWidth - EDGE)
        b.left = left
        b.width = right - left
    }
    return b
}

/** Kept between a centered card and the button it asks for, past how far the button's rings grow. */
const PRESS_GAP = TOUR_RINGS.spreadPx + 8

/**
 * A `center` card's box, moved so the card centered on it is inside the window and off `press`. In a
 * narrow window what it goes over is a sliver, or runs under the button the card asks for. Over a sliver
 * it spreads away from `lit`, the box the stop is about, and above it where that isn't enough.
 */
function keepCardClear(b: Box, press: DOMRect | undefined, lit: Box | null): Box {
    const card = popover.value?.$el as HTMLElement | undefined
    const width = card?.offsetWidth ?? 0
    const height = card?.offsetHeight ?? 0
    const maxLeft = window.innerWidth - EDGE - width
    const maxTop = window.innerHeight - EDGE - height
    let wanted = b.left + (b.width - width) / 2
    if (lit && width > b.width) wanted = lit.left > b.left ? b.left + b.width - width : b.left
    // The card's own corner, from here on.
    const left = Math.max(EDGE, Math.min(wanted, maxLeft))
    let top = Math.max(EDGE, Math.min(b.top + (b.height - height) / 2, maxTop))
    // Still over what the stop is about, so above it with room there.
    if (lit && width > b.width && left < lit.left + lit.width && left + width > lit.left) {
        const aboveLit = lit.top - EDGE - height
        if (aboveLit >= EDGE) top = Math.min(top, aboveLit)
    }
    let to = { left, top }
    if (
        press &&
        left < press.right + PRESS_GAP &&
        left + width > press.left - PRESS_GAP &&
        top < press.bottom + PRESS_GAP &&
        top + height > press.top - PRESS_GAP
    ) {
        const moves = [
            { left: press.left - PRESS_GAP - width, top },
            { left: press.right + PRESS_GAP, top },
            { left, top: press.top - PRESS_GAP - height },
            { left, top: press.bottom + PRESS_GAP },
        ].filter((m) => m.left >= EDGE && m.left <= maxLeft && m.top >= EDGE && m.top <= maxTop)
        const distance = (m: typeof to) => Math.abs(m.left - left) + Math.abs(m.top - top)
        // With no room on any side it stays over the button: Enter still presses it.
        to = moves.sort((x, y) => distance(x) - distance(y))[0] ?? to
    }
    return { ...b, left: to.left - (b.width - width) / 2, top: to.top - (b.height - height) / 2 }
}

function measure() {
    const next = targetBox()
    // Only a real move re-renders, so a still page costs a rect read per frame and nothing more.
    if (!sameBox(next, box.value)) box.value = next
    const clickRect = clickTarget()?.getBoundingClientRect()
    const nextHole = clickRect ? boxFor(clickRect) : null
    if (!sameBox(nextHole, hole.value)) hole.value = nextHole
    const extras = (tour.step.value?.also ?? []).map(tightBoxOf).filter((b) => b !== null)
    if (
        extras.length !== extraBoxes.value.length ||
        extras.some((b, i) => !sameBox(b, extraBoxes.value[i]))
    )
        extraBoxes.value = extras
    const press = ringTarget()
    const pressRect = press?.getBoundingClientRect()
    const nextPulse =
        press && pressRect
            ? {
                  top: pressRect.top,
                  left: pressRect.left,
                  width: pressRect.width,
                  height: pressRect.height,
                  corner: radiusOf(press),
              }
            : null
    if (!sameBox(nextPulse, pulse.value) || nextPulse?.corner !== pulse.value?.corner)
        pulse.value = nextPulse
    if (pressRect)
        ringRoom.value = Math.max(
            0,
            Math.min(
                pressRect.top,
                pressRect.left,
                window.innerWidth - pressRect.right,
                window.innerHeight - pressRect.bottom,
            ) - RING_EDGE,
        )
    const card = tour.step.value?.card
    const over = card ? (card.over ? boxOf(card.over) : next) : null
    const nextPlace = over && card?.at === 'center' ? keepCardClear(over, pressRect, next) : over
    if (!sameBox(nextPlace, placeBox.value)) placeBox.value = nextPlace
}

// Followed every frame while a stop shows: pages scroll, resize and reflow under it.
let frame = 0
function track() {
    measure()
    frame = requestAnimationFrame(track)
}
watch(
    () => tour.active.value,
    (active) => {
        cancelAnimationFrame(frame)
        if (active) track()
        else {
            box.value = hole.value = placeBox.value = pulse.value = null
            extraBoxes.value = []
        }
    },
)

function onStepKeydown(event: KeyboardEvent) {
    // Keeps app shortcuts (back, undo, new application) from acting behind the tour.
    event.stopPropagation()
    if (tour.moving.value && event.key !== 'Escape') return
    switch (event.key) {
        case 'Escape':
            tour.end()
            break
        case 'ArrowRight':
            if (tour.step.value?.waitsForClick) clickForUser()
            else void tour.next()
            break
        case 'ArrowLeft':
            void tour.back()
            break
        case 'Enter':
            // Left to a focused button: cancelling the keydown would stop Enter clicking it.
            if (event.target instanceof HTMLButtonElement) return
            if (tour.step.value?.waitsForClick) clickForUser()
            else void tour.next()
            break
        case 'Tab':
            trapFocus(event, popover.value?.$el as HTMLElement | undefined)
            break
        default:
            return
    }
    if (event.key !== 'Tab') event.preventDefault()
}

function trapFocus(event: KeyboardEvent, root: HTMLElement | null | undefined) {
    const focusable = [...(root?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? [])]
    if (!focusable.length) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
    }
}

onBeforeUnmount(() => {
    cancelAnimationFrame(frame)
    tour.end()
})
</script>

<style scoped>
/* The dim layer cuts out each lit box; the spotlight is the target's box, which the popover anchors to. */
.tw-tour-dim {
    position: fixed;
    inset: 0;
    z-index: 2401;
    pointer-events: none;
    background: rgb(0 0 0 / 0.45);
    transition: clip-path 200ms ease;
}

.tw-tour-place {
    position: fixed;
    anchor-name: --tour-place;
    pointer-events: none;
}

.tw-tour-spotlight {
    position: fixed;
    anchor-name: --tour-target;
    z-index: 2401;
    pointer-events: none;
    border-radius: 10px;
    transition:
        top 200ms ease,
        left 200ms ease,
        width 200ms ease,
        height 200ms ease;
}

/* Beside the box when there is room, else inside its bottom-left corner: a stop taller than
   the window has no room above or below, and the base placement would land off screen. */
/* Visible, so Next's rings can grow past the card's edge rather than scroll it. */
.tw-anchored-popover.tw-tour-popover {
    overflow: visible;
    position-try-fallbacks:
        flip-block,
        flip-inline,
        flip-block flip-inline,
        --tour-inside;
}

@position-try --tour-inside {
    top: auto;
    bottom: anchor(bottom);
    left: anchor(left);
    right: auto;
    margin: 0 0 12px 12px;
}

/* A card placed over part of the page (a stop's `card`) sits inside that box, never beside it. */
.tw-anchored-popover.tw-tour-popover--top-start {
    top: anchor(top);
    left: anchor(left);
    margin: 16px;
    position-try-fallbacks: none;
}

.tw-anchored-popover.tw-tour-popover--center {
    top: anchor(center);
    left: anchor(center);
    translate: -50% -50%;
    margin: 0;
    position-try-fallbacks: none;
}

/* Above the box, lined up with its right edge so a button near the window's right side keeps the card on
   screen. Lifted by its own height from the box's top, like the centered places, rather than set by
   bottom: anchor(top) with a flip-block fallback, which crashed Electron's renderer on the "Interview me" stop. */
.tw-anchored-popover.tw-tour-popover--above {
    top: anchor(top);
    left: anchor(right);
    translate: -100% calc(-100% - 12px);
    margin: 0;
    position-try-fallbacks: none;
}

/* Beside the box on its left, centered on it; the other side when the left has no room. */
.tw-anchored-popover.tw-tour-popover--before {
    top: anchor(center);
    left: auto;
    right: anchor(left);
    translate: 0 -50%;
    margin: 0 12px;
    position-try-fallbacks: flip-inline;
}

.tw-anchored-popover.tw-tour-popover--end-center {
    top: anchor(center);
    left: auto;
    right: anchor(right);
    translate: 0 -50%;
    margin: 0 16px 0 0;
    position-try-fallbacks: none;
}

.tw-anchored-popover.tw-tour-popover--bottom-end {
    top: auto;
    left: auto;
    bottom: anchor(bottom);
    right: anchor(right);
    margin: 16px;
    position-try-fallbacks: none;
}

.tw-tour-pulse {
    position: fixed;
    z-index: 2402;
    pointer-events: none;
}

.tw-tour-next-rings {
    position: absolute;
    inset: 0;
    pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
    .tw-tour-dim,
    .tw-tour-spotlight {
        transition: none;
    }
}

.tw-tour-offer {
    width: min(360px, calc(100vw - 32px));
    box-shadow: var(--shadow-card);
}

.tw-tour-offer::backdrop {
    background: rgb(0 0 0 / 0.3);
}
</style>
