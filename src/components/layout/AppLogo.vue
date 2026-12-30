<template>
    <div class="inline-flex items-center">
        <div
            class="logo-mark relative shrink-0"
            :class="{ 'logo-mark--enter': animated }"
            :style="{
                width: `${size}px`,
                height: `${size}px`,
                '--logo-square-ms': `${entrance.squareMs}ms`,
                '--logo-spin-delay': `${entrance.spinDelayMs}ms`,
                '--logo-spin-ms': `${entrance.spinMs}ms`,
                '--logo-spin-from': `${-entrance.spinDeg}deg`,
            }"
        >
            <!-- Before the (positioned) SVG so the rings paint under both squares. -->
            <span
                v-if="animated && pulse"
                class="logo-pulse"
                :style="{
                    '--logo-pulse-radius': `${size * 0.04}px`,
                    '--logo-pulse-grow': `${size * ring.spread}px`,
                    '--logo-ring-grow-ms': `${ring.growMs}ms`,
                    '--logo-ring-fade-ms': `${ring.growMs + ring.fadeMs}ms`,
                    '--logo-ring-delay': `${markMs}ms`,
                    '--logo-ring-gap': `${ring.gapMs}ms`,
                }"
                aria-hidden="true"
            >
                <span class="logo-pulse__ring" />
                <span class="logo-pulse__ring" />
            </span>
            <LogoDark v-if="isDark" class="relative h-full w-full" aria-hidden="true" />
            <LogoLight v-else class="relative h-full w-full" aria-hidden="true" />
        </div>
        <div class="logo-text-wrap" :class="{ 'logo-text-wrap--open': revealed && wordmark }">
            <!-- The gap is padding on a child of the clipped box: padding on the box itself
                 would keep it from folding to zero and push a lone mark off center. -->
            <span
                class="text-ink logo-text-inner whitespace-nowrap lowercase"
                :style="{ fontSize: `${size * 0.42}px` }"
            >
                <span class="block" :style="{ paddingInlineStart: `${size * 0.16}px` }">{{
                    $t('layout.appLogo.wordmark')
                }}</span>
            </span>
        </div>
    </div>
</template>

<script setup lang="ts">
// Displays the "pivot" mark (two squares, one rotated) in the theme-correct
// variant, optionally followed by the "two weeks" wordmark. The entrance moves
// the two rects by class, so the SVGs skip svgo, which would drop those and
// bake the teal square's rotation into its path.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { prefersReducedMotion } from '../../composables/reducedMotion'
import { useEffectiveDark } from '../../composables/theme'
import LogoLight from '../../assets/logo/logo-light.svg?skipsvgo'
import LogoDark from '../../assets/logo/logo-dark.svg?skipsvgo'
import {
    LOGO_ENTRANCE,
    LOGO_PULSE,
    WORDMARK_DELAY_MS,
    type LogoEntrance,
    type LogoPulse,
} from './logoPulse'
import '@fontsource-variable/figtree'

const props = withDefaults(
    defineProps<{
        /** Plays the mark-then-wordmark reveal on mount instead of showing the
         *  static mark. */
        animated?: boolean
        /** Pixel size of the mark; the wordmark and gap scale off of it. */
        size?: number
        /** Pause between the mark landing and the wordmark sliding out. */
        textDelayMs?: number
        /** False folds the wordmark away (with the reveal's slide), leaving just the mark. */
        wordmark?: boolean
        /** With `animated`, the teal square sends out the onboarding tour's double ripple once
         *  it lands, and the wordmark waits for it. */
        pulse?: boolean
        /** Dev preview only; LOGO_PULSE otherwise. */
        pulseTiming?: Partial<LogoPulse>
        /** Dev preview only; LOGO_ENTRANCE otherwise. */
        entranceTiming?: Partial<LogoEntrance>
    }>(),
    {
        animated: false,
        size: 56,
        textDelayMs: WORDMARK_DELAY_MS,
        wordmark: true,
        pulse: false,
        pulseTiming: undefined,
        entranceTiming: undefined,
    },
)

const emit = defineEmits<{ done: [] }>()

const isDark = useEffectiveDark()
// Non-animated usage shows the wordmark already revealed — there is no
// entrance to wait for.
const revealed = ref(!props.animated)

const entrance = { ...LOGO_ENTRANCE, ...props.entranceTiming }
/** Until both squares have landed and settled. */
const markMs =
    Math.max(entrance.squareMs, entrance.spinDelayMs + entrance.spinMs) + entrance.settleMs
// Matches the CSS transition below.
const TEXT_REVEAL_MS = 700
// The wordmark waits until both rings have faded.
const ring = { ...LOGO_PULSE, ...props.pulseTiming }
const pulseMs = props.pulse ? ring.gapMs + ring.growMs + ring.fadeMs : 0

let revealTimer: ReturnType<typeof setTimeout> | undefined
let doneTimer: ReturnType<typeof setTimeout> | undefined

onMounted(() => {
    if (!props.animated) return

    if (prefersReducedMotion()) {
        revealed.value = true
        emit('done')
        return
    }

    revealTimer = setTimeout(
        () => {
            revealed.value = true
        },
        markMs + pulseMs + props.textDelayMs,
    )

    doneTimer = setTimeout(
        () => {
            emit('done')
        },
        markMs + pulseMs + props.textDelayMs + TEXT_REVEAL_MS,
    )
})

onBeforeUnmount(() => {
    clearTimeout(revealTimer)
    clearTimeout(doneTimer)
})
</script>

<style scoped>
/* Scale only, no opacity fade — a partially-transparent icon over a light
   background reads as washed-out/grey rather than as an entrance. The overshoot
   curve runs a little past full size and turn, then settles. */
.logo-mark--enter :deep(rect) {
    --logo-overshoot: cubic-bezier(0.333, 1.467, 0.667, 1);
    transform-box: fill-box;
    transform-origin: center;
}

.logo-mark--enter :deep(.logo-square) {
    animation: logo-grow var(--logo-square-ms) var(--logo-overshoot) backwards;
}

/* The SVG's own transform again, as its center would be off with the origin above. The spin is a
   `rotate` on top; a resting `rotate` here would be merged into the transform once packaged. */
.logo-mark--enter :deep(.logo-pivot) {
    transform: rotate(45deg);
    animation:
        logo-grow var(--logo-spin-ms) cubic-bezier(0.25, 1, 0.5, 1) var(--logo-spin-delay) backwards,
        logo-spin var(--logo-spin-ms) var(--logo-overshoot) var(--logo-spin-delay) backwards;
}

@keyframes logo-grow {
    from {
        scale: 0;
    }
}

@keyframes logo-spin {
    from {
        rotate: var(--logo-spin-from);
    }
}

/* Animates the wordmark's box from zero width to its content width via a
   fr-unit grid track — the standard way to transition to an "auto" width.
   Growth reads from the mark (glued to its left edge) outward to the right,
   so the text appears to slide out from the right side of the mark. */
.logo-text-wrap {
    display: grid;
    grid-template-columns: 0fr;
    transition: grid-template-columns 700ms cubic-bezier(0.65, 0, 0.35, 1);
}

.logo-text-wrap--open {
    grid-template-columns: 1fr;
}

.logo-text-inner {
    display: block;
    overflow: hidden;
    min-width: 0;
    /* The site header's wordmark (site/.vitepress/theme/style.css .brand), bundled so nothing is fetched. */
    font-family: 'Figtree Variable', var(--font-ui);
    font-weight: 800;
    letter-spacing: -0.01em;
}

/* Sits on the SVG's #logo-pivot rect (x 51, y 33, 34 square, turned 45° about its center). */
.logo-pulse {
    position: absolute;
    left: 51%;
    top: 33%;
    width: 34%;
    height: 34%;
    transform: rotate(45deg);
    pointer-events: none;
}

/* The tour's ring (TourLayer.vue), played once, starting as the mark lands. */
.logo-pulse__ring {
    position: absolute;
    inset: 0;
    border: 2px solid var(--color-brand-500);
    border-radius: var(--logo-pulse-radius);
    opacity: 0;
    /* Separate so the fade can outlast the growth. */
    animation:
        logo-pulse-grow var(--logo-ring-grow-ms) ease-out var(--logo-ring-delay) forwards,
        logo-pulse-fade var(--logo-ring-fade-ms) ease-out var(--logo-ring-delay);
}

.logo-pulse__ring + .logo-pulse__ring {
    animation-delay: calc(var(--logo-ring-delay) + var(--logo-ring-gap));
}

@keyframes logo-pulse-grow {
    to {
        inset: calc(-1 * var(--logo-pulse-grow));
        border-radius: calc(var(--logo-pulse-radius) + var(--logo-pulse-grow));
    }
}

@keyframes logo-pulse-fade {
    from {
        opacity: 0.9;
    }
    to {
        opacity: 0;
    }
}

@media (prefers-reduced-motion: reduce) {
    .logo-mark--enter :deep(.logo-square),
    .logo-mark--enter :deep(.logo-pivot) {
        animation: none;
    }

    .logo-pulse {
        display: none;
    }

    .logo-text-wrap {
        transition: none;
    }
}
</style>
