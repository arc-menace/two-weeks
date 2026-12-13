<template>
    <!-- Shown while developer features are on (Settings). -->
    <div class="h-full w-full overflow-y-auto">
        <div class="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6">
            <h1 class="text-xl font-semibold">{{ $t('pages.dev.heading') }}</h1>
            <div class="flex flex-wrap gap-3">
                <AppButton color="primary" to="/onboarding">
                    {{ $t('pages.dev.onboarding') }}
                </AppButton>
                <AppButton color="primary" to="/dev/animations">
                    {{ $t('pages.dev.animationTester') }}
                </AppButton>
                <AppButton color="primary" @click="openLogs">
                    {{ $t('pages.dev.openLogs') }}
                </AppButton>
            </div>
            <section class="flex items-start justify-between gap-4">
                <div class="min-w-0">
                    <h2 class="text-base font-semibold">
                        {{ $t('pages.dev.pretendNoAi.title') }}
                    </h2>
                    <p class="text-ink-soft mt-0.5 text-sm">
                        {{ $t('pages.dev.pretendNoAi.hint') }}
                    </p>
                </div>
                <ToggleSwitch
                    v-model="pretendNoAi"
                    :label="$t('pages.dev.pretendNoAi.title')"
                    class="mt-1"
                />
            </section>
            <section class="max-w-md">
                <DevUpdatePreview id="dev-page-update-preview" hint />
            </section>
            <section class="flex items-start justify-between gap-4">
                <div class="min-w-0">
                    <h2 class="text-base font-semibold">
                        {{ $t('pages.dev.fullAiMessages.title') }}
                    </h2>
                    <p class="text-ink-soft mt-0.5 text-sm">
                        {{ $t('pages.dev.fullAiMessages.hint') }}
                    </p>
                </div>
                <ToggleSwitch
                    v-model="showFullAiMessages"
                    :label="$t('pages.dev.fullAiMessages.title')"
                    class="mt-1"
                />
            </section>
            <section class="flex flex-col gap-3">
                <div>
                    <h2 class="text-lg font-semibold">{{ $t('pages.dev.slowMachine.title') }}</h2>
                    <p class="text-ink-soft mt-0.5 text-sm">
                        {{ $t('pages.dev.slowMachine.hint') }}
                    </p>
                </div>
                <DevThrottleOptions id-prefix="dev-page-throttle" detailed />
            </section>
            <section class="flex items-start justify-between gap-4">
                <div class="min-w-0">
                    <h2 class="text-base font-semibold">
                        {{ $t('pages.dev.pageTimings.title') }}
                    </h2>
                    <p class="text-ink-soft mt-0.5 text-sm">
                        {{ $t('pages.dev.pageTimings.hint') }}
                    </p>
                </div>
                <AppButton variant="tonal" :disabled="timingsCleared" @click="resetPageTimings">
                    {{
                        timingsCleared
                            ? $t('pages.dev.pageTimings.cleared')
                            : $t('pages.dev.pageTimings.reset')
                    }}
                </AppButton>
            </section>
            <DevColorSwatches />
            <!-- Reads the files from the Vite dev server, which packaged builds don't have. -->
            <DevIconGallery v-if="isDevBuild" />
        </div>
    </div>
</template>

<script setup lang="ts">
import DevColorSwatches from '../components/dev/DevColorSwatches.vue'
import DevIconGallery from '../components/dev/DevIconGallery.vue'
import DevThrottleOptions from '../components/dev/DevThrottleOptions.vue'
import DevUpdatePreview from '../components/dev/DevUpdatePreview.vue'
import ToggleSwitch from '../components/ui/ToggleSwitch.vue'
import { showFullAiMessages } from '../composables/aiTrace'
import { usePretendNoAiProviders } from '../composables/devFeatures'
import { useDeviceSettingsStore } from '../store/deviceSettings'
import AppButton from '../components/ui/AppButton.vue'
import { clearRenderTimes } from '../composables/skeletonReveal'
import { ref } from 'vue'

const isDevBuild = import.meta.env.DEV

// Calls window.api directly: the log window is window plumbing no store shares.
function openLogs() {
    void window.api.openLogWindow()
}

const pretendNoAi = usePretendNoAiProviders(useDeviceSettingsStore())

// Only a page's first render is timed, and pages already shown stay rendered until a reload.
const timingsCleared = ref(false)
function resetPageTimings() {
    clearRenderTimes()
    timingsCleared.value = true
}
</script>
