<template>
    <div class="h-full w-full overflow-y-auto">
        <div class="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6">
            <div class="flex items-center gap-3">
                <h1 class="text-xl font-semibold">{{ $t('pages.devAnimationTester.heading') }}</h1>
                <span class="text-ink-soft text-sm">{{ $t('pages.devAnimationTester.hint') }}</span>
                <AppButton class="ms-auto" variant="text" to="/dev">
                    {{ $t('common.back') }}
                </AppButton>
            </div>

            <section class="tw-tester-panel">
                <!-- :key remounts SplashScreen, replaying the reveal. -->
                <!-- pt-16 cancels SplashScreen's -mt-16 lift (32px up on a centered logo), so the
                     logo sits in the middle of this box. -->
                <div class="tw-tester-stage h-72 pt-16">
                    <SplashScreen
                        :key="playKey"
                        :ready="!showLoader"
                        :text-delay-ms="splash.textDelayMs"
                        :pulse-timing="pulseTiming"
                        :entrance-timing="splash"
                        :loader="loader"
                        @finished="onSplashFinished"
                    />
                </div>
                <div class="flex flex-col gap-3">
                    <div class="flex items-center gap-3">
                        <h2 class="text-base font-semibold">
                            {{ $t('pages.devAnimationTester.splash') }}
                        </h2>
                        <AppButton class="ms-auto" size="small" @click="playCount++">
                            <IconPlay class="me-1.5 h-3 w-3" aria-hidden="true" />
                            {{ $t('pages.devAnimationTester.replay') }}
                        </AppButton>
                        <AppButton size="small" variant="tonal" @click="resetSplash">
                            {{ $t('pages.devAnimationTester.resetAll') }}
                        </AppButton>
                    </div>
                    <div class="flex items-center gap-6">
                        <ToggleSwitch
                            v-model="loop"
                            :label="$t('pages.devAnimationTester.loop')"
                            label-side="end"
                        />
                        <ToggleSwitch
                            v-model="showLoader"
                            :label="$t('pages.devAnimationTester.showLoader')"
                            label-side="end"
                        />
                    </div>
                    <div class="tw-tester-rows">
                        <DevSlider
                            v-for="row in splashRows"
                            :key="row.key"
                            v-model="splash[row.key]"
                            :label="$t(row.label)"
                            :min="row.min"
                            :max="row.max"
                            :step="row.step"
                            :unit="$t(row.unit)"
                            :default-value="SPLASH[row.key]"
                        />
                    </div>
                    <!-- Outside the replay key: the bar only shows once the reveal is over, so a
                         change applies to the bar on screen instead of replaying. -->
                    <h3 class="text-ink-soft mt-2 text-sm font-semibold">
                        {{ $t('pages.devAnimationTester.loader') }}
                    </h3>
                    <div class="tw-tester-rows">
                        <DevSlider
                            v-for="row in loaderRows"
                            :key="row.key"
                            v-model="loader[row.key]"
                            :label="$t(row.label)"
                            :min="row.min"
                            :max="row.max"
                            :step="row.step"
                            :unit="$t(row.unit)"
                            :default-value="SPLASH_LOADER[row.key]"
                        />
                        <span class="text-ink text-sm">
                            {{ $t('pages.devAnimationTester.loaderEasing') }}
                        </span>
                        <SelectField
                            id="tester-loader-easing"
                            v-model="loader.easing"
                            class="col-span-2"
                            dense
                            :aria-label="$t('pages.devAnimationTester.loaderEasing')"
                            :options="easingOptions"
                        />
                        <span />
                    </div>
                </div>
            </section>

            <section class="tw-tester-panel">
                <!-- Stand-ins for what the tour asks for: the Applications page's Add, and Next in
                     its teal-bordered popover, whose border the rings mustn't reach. -->
                <div class="tw-tester-stage flex h-72 items-center justify-center gap-10">
                    <span
                        class="relative inline-flex"
                        :style="{ '--tour-pulse-radius': 'var(--radius-card)' }"
                    >
                        <span
                            class="bg-brand-500 text-card rounded-card shadow-card flex h-[50px] w-40 items-center justify-center font-semibold"
                        >
                            {{ $t('common.add') }}
                        </span>
                        <TourRings :timing="tourRings" />
                    </span>
                    <div
                        class="bg-paper border-brand-500 flex items-center gap-2 rounded-lg border-2 p-4"
                    >
                        <AppButton variant="text" size="small" tabindex="-1">
                            {{ $t('common.back') }}
                        </AppButton>
                        <span
                            class="relative inline-flex"
                            :style="{
                                '--tour-pulse-radius': nextCorner,
                                '--tour-pulse-min': '0px',
                            }"
                        >
                            <AppButton
                                ref="nextButton"
                                variant="flat"
                                color="primary"
                                size="small"
                                tabindex="-1"
                            >
                                {{ $t('common.next') }}
                            </AppButton>
                            <TourRings :timing="tourRings" />
                        </span>
                    </div>
                </div>
                <div class="flex flex-col gap-3">
                    <div class="flex items-center gap-3">
                        <h2 class="text-base font-semibold">
                            {{ $t('pages.devAnimationTester.tourRings') }}
                        </h2>
                        <AppButton
                            class="ms-auto"
                            size="small"
                            variant="tonal"
                            @click="reset(tourRings, TOUR_RINGS)"
                        >
                            {{ $t('pages.devAnimationTester.resetAll') }}
                        </AppButton>
                    </div>
                    <div class="tw-tester-rows">
                        <DevSlider
                            v-for="row in tourRows"
                            :key="row.key"
                            v-model="tourRings[row.key]"
                            :label="$t(row.label)"
                            :min="row.min"
                            :max="row.max"
                            :step="row.step"
                            :unit="$t(row.unit)"
                            :default-value="TOUR_RINGS[row.key]"
                        />
                    </div>
                </div>
            </section>

            <section class="tw-tester-panel">
                <!-- The real step, over made-up tools and a made-up wait. -->
                <div class="tw-tester-stage min-h-104 p-7">
                    <AiFeaturesStep
                        v-model:ai-enabled="scanAiOn"
                        v-model:ai-provider="scanPick"
                        :providers="scanFound"
                        :timing="scan"
                        @refresh="playScan"
                    />
                </div>
                <div class="flex flex-col gap-3">
                    <div class="flex items-center gap-3">
                        <h2 class="text-base font-semibold">
                            {{ $t('pages.devAnimationTester.aiScan') }}
                        </h2>
                        <AppButton class="ms-auto" size="small" @click="playScan">
                            <IconPlay class="me-1.5 h-3 w-3" aria-hidden="true" />
                            {{ $t('pages.devAnimationTester.replay') }}
                        </AppButton>
                        <AppButton size="small" variant="text" @click="reset(scan, SCAN)">
                            {{ $t('pages.devAnimationTester.resetAll') }}
                        </AppButton>
                    </div>
                    <ToggleSwitch
                        v-model="scanHold"
                        :label="$t('pages.devAnimationTester.scanHold')"
                        label-side="end"
                    />
                    <div class="tw-tester-rows">
                        <DevSlider
                            v-for="row in scanRows"
                            :key="row.key"
                            v-model="scan[row.key]"
                            :label="$t(row.label)"
                            :min="row.min"
                            :max="row.max"
                            :step="row.step"
                            :unit="$t(row.unit)"
                            :default-value="SCAN[row.key]"
                        />
                    </div>
                </div>
            </section>
        </div>
    </div>
</template>

<script setup lang="ts">
// Dev-only page for tuning the app's animations without restarting it: the splash reveal, which ignores
// SplashScreen's `finished` so it stays on screen to replay, the onboarding tour's rings, and
// onboarding's AI tools check.
import { computed, onBeforeUnmount, onMounted, reactive, ref, useTemplateRef, watch } from 'vue'
import IconPlay from '../assets/icons/play.svg?component'
import DevSlider from '../components/dev/DevSlider.vue'
import SplashScreen from '../components/layout/SplashScreen.vue'
import {
    LOADER_EASINGS,
    LOGO_ENTRANCE,
    LOGO_PULSE,
    SPLASH_LOADER,
    WORDMARK_DELAY_MS,
    type SplashLoader,
} from '../components/layout/logoPulse'
import AiFeaturesStep from '../components/onboarding/AiFeaturesStep.vue'
import { AI_SCAN } from '../components/onboarding/aiScanTiming'
import TourRings from '../components/tour/TourRings.vue'
import { TOUR_RINGS, type TourRingTiming } from '../components/tour/tourRingTiming'
import AppButton from '../components/ui/AppButton.vue'
import SelectField from '../components/ui/SelectField.vue'
import ToggleSwitch from '../components/ui/ToggleSwitch.vue'
import type { MessageKey } from '../i18n'
import type { AiProviderInfo } from '../shared/ai'

type Row<K extends string> = {
    key: K
    label: MessageKey
    min: number
    max: number
    step: number
    unit: MessageKey
}

const playCount = ref(0)
// Forces `ready` false so SplashScreen falls into its "startup outlasted the
// animation" branch and shows the indefinite loading bar.
const showLoader = ref(false)
// One sweep of that bar.
const loader = reactive<SplashLoader>({ ...SPLASH_LOADER })
type LoaderNumber = Exclude<keyof SplashLoader, 'easing'>
const loaderRows: Row<LoaderNumber>[] = [
    {
        key: 'sweepMs',
        label: 'pages.devAnimationTester.loaderSweep',
        min: 300,
        max: 3000,
        step: 50,
        unit: 'pages.devAnimationTester.unitMs',
    },
    {
        key: 'trackWidthPx',
        label: 'pages.devAnimationTester.loaderWidth',
        min: 40,
        max: 400,
        step: 4,
        unit: 'pages.devAnimationTester.unitPx',
    },
    {
        key: 'thicknessPx',
        label: 'pages.devAnimationTester.loaderThickness',
        min: 1,
        max: 16,
        step: 1,
        unit: 'pages.devAnimationTester.unitPx',
    },
    {
        key: 'fillPct',
        label: 'pages.devAnimationTester.loaderFill',
        min: 5,
        max: 90,
        step: 1,
        unit: 'pages.devAnimationTester.unitPercent',
    },
    {
        key: 'gapPx',
        label: 'pages.devAnimationTester.loaderGap',
        min: 0,
        max: 120,
        step: 2,
        unit: 'pages.devAnimationTester.unitPx',
    },
]
// CSS keywords, shown as written.
const easingOptions = LOADER_EASINGS.map((e) => ({ value: e, label: e }))

// SplashScreen's `finished` comes after the finished logo's one-second hold, so a short pause more
// reads as the end before it plays again. Never fires while "Show loader" holds it.
const LOOP_PAUSE_MS = 400
const loop = ref(false)
let loopTimer: ReturnType<typeof setTimeout> | undefined

function onSplashFinished() {
    clearTimeout(loopTimer)
    if (loop.value) loopTimer = setTimeout(() => playCount.value++, LOOP_PAUSE_MS)
}

watch(loop, (on) => {
    // Turning it on starts a play to loop, since the one on screen has already finished.
    if (on) playCount.value++
    else clearTimeout(loopTimer)
})
onBeforeUnmount(() => clearTimeout(loopTimer))

// The splash's spread as a whole percent, which reads better on a slider than a fraction.
const SPLASH = {
    ...LOGO_ENTRANCE,
    textDelayMs: WORDMARK_DELAY_MS,
    growMs: LOGO_PULSE.growMs,
    fadeMs: LOGO_PULSE.fadeMs,
    gapMs: LOGO_PULSE.gapMs,
    spreadPct: Math.round(LOGO_PULSE.spread * 100),
}
type SplashKey = keyof typeof SPLASH
const splash = reactive({ ...SPLASH })
const pulseTiming = computed(() => ({
    growMs: splash.growMs,
    fadeMs: splash.fadeMs,
    gapMs: splash.gapMs,
    spread: splash.spreadPct / 100,
}))

const splashRows: Row<SplashKey>[] = [
    {
        key: 'squareMs',
        label: 'pages.devAnimationTester.squarePop',
        min: 100,
        max: 1500,
        step: 25,
        unit: 'pages.devAnimationTester.unitMs',
    },
    {
        key: 'spinDelayMs',
        label: 'pages.devAnimationTester.spinDelay',
        min: 0,
        max: 1000,
        step: 10,
        unit: 'pages.devAnimationTester.unitMs',
    },
    {
        key: 'spinMs',
        label: 'pages.devAnimationTester.spinLength',
        min: 100,
        max: 2000,
        step: 25,
        unit: 'pages.devAnimationTester.unitMs',
    },
    {
        key: 'spinDeg',
        label: 'pages.devAnimationTester.spinTurn',
        min: 0,
        max: 720,
        step: 45,
        unit: 'pages.devAnimationTester.unitDeg',
    },
    {
        key: 'settleMs',
        label: 'pages.devAnimationTester.rippleDelay',
        min: 0,
        max: 1000,
        step: 10,
        unit: 'pages.devAnimationTester.unitMs',
    },
    {
        key: 'growMs',
        label: 'pages.devAnimationTester.rippleGrow',
        min: 100,
        max: 1500,
        step: 25,
        unit: 'pages.devAnimationTester.unitMs',
    },
    {
        key: 'fadeMs',
        label: 'pages.devAnimationTester.rippleLinger',
        min: 0,
        max: 1000,
        step: 25,
        unit: 'pages.devAnimationTester.unitMs',
    },
    {
        key: 'gapMs',
        label: 'pages.devAnimationTester.rippleGap',
        min: 0,
        max: 600,
        step: 10,
        unit: 'pages.devAnimationTester.unitMs',
    },
    {
        key: 'spreadPct',
        label: 'pages.devAnimationTester.rippleSpread',
        min: 5,
        max: 60,
        step: 1,
        unit: 'pages.devAnimationTester.unitPercent',
    },
    {
        key: 'textDelayMs',
        label: 'pages.devAnimationTester.wordmarkDelay',
        min: 0,
        max: 2000,
        step: 50,
        unit: 'pages.devAnimationTester.unitMs',
    },
]

// Every value in the key, so changing one replays the reveal.
const playKey = computed(() => `${playCount.value}-${Object.values(splash).join('-')}`)

const tourRings = reactive<TourRingTiming>({ ...TOUR_RINGS })

const tourRows: Row<keyof TourRingTiming>[] = [
    {
        key: 'growMs',
        label: 'pages.devAnimationTester.ringGrow',
        min: 100,
        max: 1500,
        step: 25,
        unit: 'pages.devAnimationTester.unitMs',
    },
    {
        key: 'fadeMs',
        label: 'pages.devAnimationTester.ringLinger',
        min: 0,
        max: 1000,
        step: 25,
        unit: 'pages.devAnimationTester.unitMs',
    },
    {
        key: 'gapMs',
        label: 'pages.devAnimationTester.ringGap',
        min: 0,
        max: 800,
        step: 10,
        unit: 'pages.devAnimationTester.unitMs',
    },
    {
        key: 'spreadPx',
        label: 'pages.devAnimationTester.ringSpread',
        min: 2,
        max: 30,
        step: 1,
        unit: 'pages.devAnimationTester.unitPx',
    },
    {
        key: 'cycleMs',
        label: 'pages.devAnimationTester.ringRepeat',
        min: 500,
        max: 4000,
        step: 100,
        unit: 'pages.devAnimationTester.unitMs',
    },
]

// `checkMs` stands in for how long the real check takes on a machine.
const SCAN = { ...AI_SCAN, checkMs: 1500 }
const scan = reactive({ ...SCAN })
const scanRows: Row<keyof typeof SCAN>[] = [
    {
        key: 'checkMs',
        label: 'pages.devAnimationTester.scanCheck',
        min: 0,
        max: 6000,
        step: 100,
        unit: 'pages.devAnimationTester.unitMs',
    },
    {
        key: 'minMs',
        label: 'pages.devAnimationTester.scanMin',
        min: 0,
        max: 4000,
        step: 100,
        unit: 'pages.devAnimationTester.unitMs',
    },
    {
        key: 'rippleMs',
        label: 'pages.devAnimationTester.scanRipple',
        min: 500,
        max: 5000,
        step: 100,
        unit: 'pages.devAnimationTester.unitMs',
    },
    {
        key: 'ripplePx',
        label: 'pages.devAnimationTester.scanRippleSize',
        min: 100,
        max: 240,
        step: 5,
        unit: 'pages.devAnimationTester.unitPx',
    },
    {
        key: 'staggerMs',
        label: 'pages.devAnimationTester.scanStagger',
        min: 0,
        max: 500,
        step: 10,
        unit: 'pages.devAnimationTester.unitMs',
    },
]

const fakeTool = (id: string, label: string, version: string): AiProviderInfo => ({
    id,
    label,
    version,
    installUrl: '',
    installed: true,
    signedIn: true,
    canSignIn: false,
    capabilities: {
        effort: false,
        webTools: false,
        webToolsOnly: false,
        folderTools: false,
        toolFreeRun: false,
        maxContextTokens: 0,
    },
    models: [],
    modelsError: null,
    defaultModel: '',
    smallModel: '',
    writingModel: '',
})
const FAKE_TOOLS = [
    fakeTool('claude', 'Claude Code', '2.0.0'),
    fakeTool('codex', 'Codex', '1.4.2'),
    fakeTool('copilot', 'GitHub Copilot', '1.0.8'),
]

const scanAiOn = ref(true)
const scanPick = ref<string | null>('claude')
const scanFound = ref<AiProviderInfo[] | null>(null)
const scanHold = ref(false)
let scanTimer: ReturnType<typeof setTimeout> | undefined

function playScan() {
    clearTimeout(scanTimer)
    scanFound.value = null
    if (scanHold.value) return
    scanTimer = setTimeout(() => (scanFound.value = FAKE_TOOLS), Math.max(scan.checkMs, scan.minMs))
}

// The other sliders change the scan on screen; these only show in a fresh play.
watch([scanHold, () => scan.checkMs, () => scan.minMs, () => scan.staggerMs], playScan)
watch(scanAiOn, (on) => {
    if (on) playScan()
})
onMounted(playScan)
onBeforeUnmount(() => clearTimeout(scanTimer))

function reset<T extends object>(values: T, defaults: T) {
    Object.assign(values, defaults)
}

function resetSplash() {
    reset(splash, SPLASH)
    reset(loader, SPLASH_LOADER)
}

// Next's rings follow its own corners, read off it as the tour does.
const nextButton = useTemplateRef<{ $el: Element }>('nextButton')
const nextCorner = ref('0px')
onMounted(() => {
    if (nextButton.value)
        nextCorner.value = getComputedStyle(nextButton.value.$el).borderTopLeftRadius || '0px'
})

// Space replays, except on a control Space already presses (a button, the switch) or a box being typed
// in; a slider counts as nothing to press, so Space still replays after dragging one.
function onKeydown(event: KeyboardEvent) {
    if (event.code !== 'Space' || event.repeat) return
    const target = event.target as HTMLElement
    if (
        target.closest('button, a') ||
        (target instanceof HTMLInputElement && target.type !== 'range')
    )
        return
    event.preventDefault()
    playCount.value++
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<style scoped>
/* The controls, then the stage to their right; stacked when the window is narrow. */
.tw-tester-panel {
    display: grid;
    grid-template-columns: minmax(0, 26rem) minmax(0, 1fr);
    gap: 1.5rem;
    align-items: start;
}

@media (max-width: 900px) {
    .tw-tester-panel {
        grid-template-columns: minmax(0, 1fr);
    }
}

/* After the controls in the grid; first in the markup only so each panel reads stage-first in code. */
.tw-tester-stage {
    order: 1;
    position: relative;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-card);
}

/* DevSlider's four columns: label, slider, value, reset. */
.tw-tester-rows {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto auto;
    align-items: center;
    column-gap: 0.75rem;
    row-gap: 0.5rem;
}
</style>
