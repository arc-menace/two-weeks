<template>
    <span v-for="i in 2" :key="i" ref="ring" class="tw-tour-pulse__ring" />
</template>

<script setup lang="ts">
// The two rings the tour puts round a button it asks for: they fill the positioned box they're placed in
// and keep growing out of it and fading. Script-driven rather than CSS keyframes, since the timing is
// adjustable and keyframe offsets can't come from a variable.
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { prefersReducedMotion } from '../../composables/reducedMotion'
import { TOUR_RINGS, type TourRingTiming } from './tourRingTiming'

const props = defineProps<{
    /** Dev preview only; TOUR_RINGS otherwise. */
    timing?: Partial<TourRingTiming>
    /** Caps how far the rings grow, in px, for a button too near the window's edge for the full spread. */
    maxSpread?: number
}>()

const rings = useTemplateRef<HTMLElement[]>('ring')
let animations: Animation[] = []

// At least --tour-pulse-min, a card's corners unless set: a square page button (the timeline's
// "Add event") still gets soft rings. Next sets 0, so its rings follow its own corners.
const CORNER = 'max(var(--tour-pulse-radius), var(--tour-pulse-min, var(--radius-card)))'

/** Capped here, so a cap that moves without changing it doesn't restart the rings. */
const spread = computed(() =>
    Math.min(props.timing?.spreadPx ?? TOUR_RINGS.spreadPx, props.maxSpread ?? Infinity),
)

function play() {
    animations.forEach((a) => a.cancel())
    animations = []
    // jsdom has no Web Animations; reduced motion gets the CSS's one still ring.
    if (typeof HTMLElement.prototype.animate !== 'function' || prefersReducedMotion()) return
    const t = { ...TOUR_RINGS, ...props.timing }
    const cycle = Math.max(t.cycleMs, t.gapMs + t.growMs + t.fadeMs)
    const grown = {
        inset: `-${spread.value}px`,
        borderRadius: `calc(${CORNER} + ${spread.value}px)`,
    }
    rings.value?.forEach((ring, i) => {
        const timing = { duration: cycle, iterations: Infinity, delay: i * t.gapMs }
        animations.push(
            ring.animate(
                [
                    { offset: 0, inset: '0px', borderRadius: CORNER, easing: 'ease-out' },
                    { offset: t.growMs / cycle, ...grown },
                    { offset: 1, ...grown },
                ],
                timing,
            ),
            ring.animate(
                [
                    { offset: 0, opacity: 0.9, easing: 'ease-out' },
                    { offset: (t.growMs + t.fadeMs) / cycle, opacity: 0 },
                    { offset: 1, opacity: 0 },
                ],
                timing,
            ),
        )
    })
}

onMounted(play)
watch(() => ({ ...props.timing, spread: spread.value }), play, { deep: true })
onBeforeUnmount(() => animations.forEach((a) => a.cancel()))
</script>

<style scoped>
.tw-tour-pulse__ring {
    position: absolute;
    inset: 0;
    border: 2px solid var(--color-brand-500);
    border-radius: max(var(--tour-pulse-radius), var(--tour-pulse-min, var(--radius-card)));
    opacity: 0;
    pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
    /* One still ring marks the button instead. */
    .tw-tour-pulse__ring {
        inset: -4px;
        opacity: 1;
    }

    .tw-tour-pulse__ring + .tw-tour-pulse__ring {
        display: none;
    }
}
</style>
