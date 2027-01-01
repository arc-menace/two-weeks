<template>
    <!-- Unpainted, like App.vue's drag strip: the page background shows
         through so onboarding sits on the same ground as the rest of the app. -->
    <main class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div class="mx-auto flex w-full max-w-[596px] min-h-0 flex-1 flex-col gap-4 px-6 py-7">
            <div class="flex items-baseline justify-between">
                <span class="text-ink text-sm font-semibold tracking-tight">
                    {{ $t('pages.onboarding.brand') }}
                </span>
                <span class="text-ink-faint text-xs">
                    {{ $t('pages.onboarding.step', { step: stepIndex + 1, count: STEP_COUNT }) }}
                </span>
            </div>

            <!-- A filling bar rather than numbered circles: four steps is short
                 enough that the count above carries the detail. -->
            <div class="flex gap-1.5">
                <span
                    v-for="step in STEP_COUNT"
                    :key="step"
                    class="h-1 flex-1 rounded-full transition-colors duration-300"
                    :class="step - 1 <= stepIndex ? 'bg-brand-500' : 'bg-line'"
                />
            </div>

            <div
                class="border-line bg-card flex min-h-0 flex-1 flex-col rounded-2xl border-[1px] border-solid p-7 shadow-sm"
            >
                <!-- overflow-x-hidden: overflow-y:auto forces overflow-x to auto too, and
                     the step transition's 12px slide would otherwise flash a
                     horizontal scrollbar on every step change.
                     -mx-5 stops the scroller a page-gap short of the card border,
                     and px-bar-gap puts the same gap between the bar and the
                     content (plus an overlay bar's width), so the bar sits evenly
                     between them; that padding also leaves a focused field's ring
                     room inside the clip.
                     scrollbar-gutter reserves the scrollbar's width whether or not
                     it is showing. Without it, a validation message tipping the
                     step into overflow narrows the content, re-wraps a paragraph,
                     and shoves everything below it down a line. -->
                <div
                    class="-mx-5 min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-bar-gap [scrollbar-gutter:stable_both-edges]"
                >
                    <Transition
                        :name="direction === 'back' ? 'step-back' : 'step-next'"
                        mode="out-in"
                    >
                        <WelcomeStep v-if="stepIndex === 0" key="welcome" />

                        <TermsAndTelemetryAgreement
                            v-else-if="stepIndex === 1"
                            key="terms"
                            v-model:accepted-tos="draft.acceptedTos"
                            v-model:telemetry-enabled="draft.telemetryEnabled"
                        />

                        <FirstJobSearchStep
                            v-else-if="stepIndex === 2"
                            key="search"
                            v-model:start-date="draft.startDate"
                            v-model:auto-ghost="draft.autoGhost"
                            v-model:ghosted-after-days="draft.ghostedAfterDays"
                            v-model:has-goal="draft.hasGoal"
                            v-model:goal-count="draft.goalCount"
                            v-model:goal-period="draft.goalPeriod"
                        />

                        <AiFeaturesStep
                            v-else
                            key="ai"
                            v-model:ai-enabled="draft.aiEnabled"
                            v-model:ai-provider="draft.aiProvider"
                            :providers="aiProviders"
                            @refresh="loadAiProviders({ fresh: true })"
                        />
                    </Transition>
                </div>

                <p v-if="saveError" class="text-danger mt-4 text-sm" role="alert">
                    {{ saveError }}
                </p>

                <div
                    class="border-line mt-6 flex items-center justify-between gap-3 border-t [border-top-style:solid] pt-5"
                >
                    <!-- Back is absent on the welcome step, not disabled: there is
                         nothing behind it. The theme toggle and language take its place,
                         dense to match a button's height so the line above stays put. -->
                    <AppButton
                        v-if="stepIndex > 0"
                        variant="text"
                        color="secondary"
                        :disabled="saving"
                        @click="goBack"
                    >
                        {{ $t('common.back') }}
                    </AppButton>
                    <div v-else class="flex items-center gap-3">
                        <ThemeToggle />
                        <LanguageSetting dense class="w-48" />
                    </div>

                    <AppButton
                        variant="flat"
                        color="primary"
                        :disabled="!canAdvance"
                        :loading="saving"
                        @click="goNext"
                    >
                        {{ nextLabel }}
                    </AppButton>
                </div>
            </div>
        </div>
    </main>
</template>

<script setup lang="ts">
// The onboarding wizard. Holds the draft for all four steps; the steps
// themselves are presentational and never touch the store.
//
// Writes happen at two points, not on every keystroke: the terms answer lands
// as soon as the user leaves step 2 (so a consent they gave is recorded even if
// they close the window there), and everything else lands on Finish.
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import AiFeaturesStep from '../components/onboarding/AiFeaturesStep.vue'
import { AI_SCAN } from '../components/onboarding/aiScanTiming'
import FirstJobSearchStep from '../components/onboarding/FirstJobSearchStep.vue'
import TermsAndTelemetryAgreement from '../components/onboarding/TermsAndTelemetryAgreement.vue'
import WelcomeStep from '../components/onboarding/WelcomeStep.vue'
import LanguageSetting from '../components/settings/LanguageSetting.vue'
import ThemeToggle from '../components/onboarding/ThemeToggle.vue'
import {
    emptyDraft,
    onboardingDraftOf,
    onboardingFromDraft,
    parseDateInput,
    startDateError,
} from '../drafts/onboardingDraft'
import { isValidGhostDays, isValidGoalCount } from '../shared/userSettings'
import type { AiProviderInfo } from '../shared/ai'
import { DEFAULT_JOB_SEARCH_ICON, defaultJobSearchName } from '../shared/jobSearch'
import { CLEARED_AI_MODELS } from '../shared/aiTaskSettings'
import { useUserStore } from '../store/user'
import { useDeviceSettingsStore } from '../store/deviceSettings'
import { useJobSearchStore } from '../store/jobSearches'
import AppButton from '../components/ui/AppButton.vue'
import { t } from '../i18n'
import { prefersReducedMotion } from '../composables/reducedMotion'
import { tourOffered } from '../composables/tour/appTour'

const STEP_COUNT = 4

const router = useRouter()
const userStore = useUserStore()
const deviceStore = useDeviceSettingsStore()
const jobSearchStore = useJobSearchStore()

const draft = reactive(emptyDraft())
const stepIndex = ref(0)
const direction = ref<'next' | 'back'>('next')
const saving = ref(false)
const saveError = ref('')

onMounted(() => {
    const user = userStore.user
    if (!user) return
    Object.assign(
        draft,
        onboardingDraftOf(
            user,
            deviceStore.settings,
            jobSearchStore.activeJobSearch?.startDate ?? null,
        ),
    )
})

/** null while checking. Checked each time the switch turns on, so a tool
 *  installed mid-wizard shows up. */
const aiProviders = ref<AiProviderInfo[] | null>(null)

let latestCheck = 0

async function loadAiProviders(options?: { fresh: boolean }) {
    const check = ++latestCheck
    aiProviders.value = null
    const shown = new Promise((resolve) =>
        setTimeout(resolve, prefersReducedMotion() ? 0 : AI_SCAN.minMs),
    )
    let found: AiProviderInfo[] = []
    try {
        await deviceStore.loadAiProviders(options)
        found = deviceStore.aiProviders
    } catch (err) {
        console.error('[onboarding] provider check failed:', err)
    }
    await shown
    // A newer check started meanwhile, and it answers.
    if (check !== latestCheck) return
    aiProviders.value = found
    // Keep the pick if it is still installed, else fall to the first that is.
    const installed = found.filter((p) => p.installed)
    if (!installed.some((p) => p.id === draft.aiProvider)) {
        draft.aiProvider = installed[0]?.id ?? null
    }
}

watch(
    () => draft.aiEnabled,
    (on) => {
        if (on) void loadAiProviders()
    },
    { immediate: true },
)

const isLastStep = computed(() => stepIndex.value === STEP_COUNT - 1)

const nextLabel = computed(() => {
    if (stepIndex.value === 0) return t('pages.onboarding.getStarted')
    return isLastStep.value ? t('pages.onboarding.finish') : t('common.next')
})

const canAdvance = computed(() => {
    if (saving.value) return false
    if (stepIndex.value === 1) return draft.acceptedTos
    if (stepIndex.value === 2) {
        if (startDateError(draft.startDate)) return false
        if (draft.hasGoal && !isValidGoalCount(draft.goalCount)) return false
        return !draft.autoGhost || isValidGhostDays(draft.ghostedAfterDays)
    }
    if (isLastStep.value && draft.aiEnabled) {
        return aiProviders.value?.some((p) => p.installed && p.id === draft.aiProvider) ?? false
    }
    return true
})

function goBack() {
    if (stepIndex.value === 0) return
    direction.value = 'back'
    saveError.value = ''
    stepIndex.value -= 1
}

async function goNext() {
    if (!canAdvance.value) return
    saveError.value = ''

    // Terms are committed on the way out of step 2 rather than on Finish, so
    // backtracking through them later doesn't rewrite the timestamp.
    if (stepIndex.value === 1) {
        if (!(await runSave(saveTerms))) return
    }

    if (isLastStep.value) {
        if (!(await runSave(finish))) return
        tourOffered.value = true
        await router.replace('/')
        return
    }

    direction.value = 'next'
    stepIndex.value += 1
}

async function runSave(action: () => Promise<void>) {
    saving.value = true
    try {
        await action()
        return true
    } catch (err) {
        console.error('[onboarding] save failed:', err)
        saveError.value = t('pages.onboarding.saveFailed')
        return false
    } finally {
        saving.value = false
    }
}

async function saveTerms() {
    const user = userStore.loadedUser

    // Telemetry first, so the terms are only stamped once both are saved.
    await deviceStore.updateDeviceSettings({ telemetryEnabled: draft.telemetryEnabled })
    await userStore.updateUser({
        // First acceptance wins — re-running onboarding must not move the date
        // the user originally agreed on.
        acceptedTosTimeStamp: user.acceptedTosTimeStamp ?? new Date(),
    })
}

async function finish() {
    await userStore.updateUser(onboardingFromDraft(draft))
    await deviceStore.updateDeviceSettings({
        aiFeaturesEnabled: draft.aiEnabled,
        // A new provider's models are different ids, so the model picks reset.
        ...(draft.aiEnabled &&
        draft.aiProvider &&
        draft.aiProvider !== deviceStore.settings?.aiProvider
            ? { aiProvider: draft.aiProvider, ...CLEARED_AI_MODELS }
            : {}),
    })

    // A re-run, or a retry after a failed Finish, edits the search that is
    // already there rather than starting a second one.
    const startDate = parseDateInput(draft.startDate)
    const existing = jobSearchStore.activeJobSearch
    if (existing) {
        if (existing.startDate?.getTime() !== startDate?.getTime()) {
            await jobSearchStore.updateJobSearch({ ...existing, startDate })
        }
        await jobSearchStore.setActiveJobSearch(existing.id)
    } else {
        const jobSearchId = await jobSearchStore.createJobSearch({
            name: defaultJobSearchName(startDate),
            icon: DEFAULT_JOB_SEARCH_ICON,
            startDate,
            endDate: null,
        })
        await jobSearchStore.setActiveJobSearch(jobSearchId)
    }

    // Last, so quitting or failing before here brings onboarding back.
    await userStore.updateUser({
        onboardingCompletedAt: userStore.user?.onboardingCompletedAt ?? new Date(),
    })
}
</script>

<style scoped>
/* Steps slide the way the user is travelling, so Back reads as going back. */
.step-next-enter-active,
.step-next-leave-active,
.step-back-enter-active,
.step-back-leave-active {
    transition:
        opacity 140ms ease,
        transform 140ms ease;
}

.step-next-enter-from,
.step-back-leave-to {
    opacity: 0;
    transform: translateX(12px);
}

.step-next-leave-to,
.step-back-enter-from {
    opacity: 0;
    transform: translateX(-12px);
}
</style>
