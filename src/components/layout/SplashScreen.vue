<template>
    <!-- Unpainted, like App.vue's drag strip and OnboardingPage: the page
         background shows through so this matches the title-bar strip
         instead of hardcoding a Tailwind color that maps to a different one
         in dark mode. -->
    <div class="flex h-full w-full flex-1 flex-col items-center justify-center">
        <!-- relative/absolute rather than a second flex-col child: the loading
             bar is positioned off the logo's own box, so its arrival never
             changes the height being centered and the logo doesn't shift. -->
        <div class="relative -mt-16">
            <AppLogo
                animated
                pulse
                :size="72"
                :text-delay-ms="textDelayMs"
                :pulse-timing="pulseTiming"
                :entrance-timing="entranceTiming"
                @done="onAnimationDone"
            />
            <!-- Only shown when startup outlasts the reveal animation, so the
                 common case (startup already done) goes straight to `finished`
                 without this ever flashing on screen. -->
            <div
                v-if="showProgress"
                class="bg-line absolute top-full left-1/2 -translate-x-1/2 overflow-hidden rounded-full"
                :style="{
                    marginTop: `${bar.gapPx}px`,
                    width: `${bar.trackWidthPx}px`,
                    height: `${bar.thicknessPx}px`,
                }"
            >
                <div
                    class="loading-bar-fill bg-brand-500 h-full rounded-full"
                    :style="{
                        width: `${bar.fillPct}%`,
                        animationDuration: `${bar.sweepMs}ms`,
                        animationTimingFunction: bar.easing,
                        '--loader-end': `${10000 / bar.fillPct}%`,
                    }"
                ></div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
// Shown while the app starts up: plays the logo reveal, then — if `ready`
// hasn't flipped true by the time that finishes — an indefinite progress bar
// until it does. Emits `finished` once the reveal, a minimum settle delay,
// and `ready` are all satisfied, which is the caller's cue to swap this out
// for the real UI.
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import AppLogo from './AppLogo.vue'
import { SPLASH_LOADER, type LogoEntrance, type LogoPulse, type SplashLoader } from './logoPulse'

const props = defineProps<{
    ready: boolean
    /** Dev preview only, like pulseTiming; AppLogo's default otherwise. */
    textDelayMs?: number
    pulseTiming?: Partial<LogoPulse>
    entranceTiming?: Partial<LogoEntrance>
    loader?: Partial<SplashLoader>
}>()
const emit = defineEmits<{ finished: []; revealed: [] }>()

const bar = computed(() => ({ ...SPLASH_LOADER, ...props.loader }))

// However quickly startup finishes, the reveal gets at least this long to
// sit fully assembled before it's swapped out.
const MIN_SETTLE_MS = 1000

const animationDone = ref(false)
const settled = ref(false)
let settleTimer: ReturnType<typeof setTimeout> | undefined

// A computed, not a one-time flag set inside onAnimationDone: `ready` can
// flip after the reveal has already finished (the normal case is it flips
// well before), and this has to track that instead of freezing whatever
// `ready` was at the moment the animation completed.
const showProgress = computed(() => animationDone.value && !props.ready)

function maybeFinish() {
    if (animationDone.value && settled.value && props.ready) emit('finished')
}

function onAnimationDone() {
    animationDone.value = true
    // The logo only holds still from here, so the caller's background work can't stutter it
    emit('revealed')
    settleTimer = setTimeout(() => {
        settled.value = true
        maybeFinish()
    }, MIN_SETTLE_MS)
    maybeFinish()
}

watch(() => props.ready, maybeFinish)

onBeforeUnmount(() => clearTimeout(settleTimer))
</script>

<style scoped>
.loading-bar-fill {
    /* Duration and easing are inline: SPLASH_LOADER, or the Animation tester's. */
    animation: loading-bar-slide infinite;
}

@keyframes loading-bar-slide {
    from {
        transform: translateX(-100%);
    }
    /* Just past the track's far end, however long the fill is (inline, from its percent). */
    to {
        transform: translateX(var(--loader-end));
    }
}

@media (prefers-reduced-motion: reduce) {
    .loading-bar-fill {
        animation: none;
    }
}
</style>
