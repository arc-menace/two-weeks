<template>
    <OnboardingStepShell :title="$t('onboarding.firstJobSearchStep.title')">
        <TextField
            id="onboarding-start-date"
            v-model="startDate"
            type="date"
            :label="$t('onboarding.firstJobSearchStep.startDate')"
            :max="TODAY"
            :error="dateError"
            class="max-w-56"
        />

        <div class="border-line mt-6 rounded-xl border-[1px] border-solid p-4">
            <div class="flex items-start justify-between gap-4">
                <p class="text-ink min-w-0 text-sm font-semibold">
                    {{ $t('onboarding.firstJobSearchStep.setGoal') }}
                </p>
                <ToggleSwitch
                    v-model="hasGoal"
                    :label="$t('onboarding.firstJobSearchStep.setGoal')"
                />
            </div>

            <div v-if="hasGoal" class="border-line mt-4 border-t [border-top-style:solid] pt-4">
                <GoalCountField
                    v-model:count="goalCount"
                    v-model:period="goalPeriod"
                    id-prefix="onboarding"
                />
            </div>
        </div>

        <div class="border-line mt-6 rounded-xl border-[1px] border-solid p-4">
            <div class="flex items-start justify-between gap-4">
                <div class="min-w-0">
                    <p class="text-ink text-sm font-semibold">
                        {{ $t('onboarding.firstJobSearchStep.ghostTitle') }}
                    </p>
                    <p class="text-ink-soft mt-1 text-sm leading-relaxed">
                        {{ $t('onboarding.firstJobSearchStep.ghostHint') }}
                    </p>
                </div>
                <ToggleSwitch
                    v-model="autoGhost"
                    :label="$t('onboarding.firstJobSearchStep.ghostToggle')"
                />
            </div>

            <div v-if="autoGhost" class="border-line mt-4 border-t [border-top-style:solid] pt-4">
                <GhostDaysField v-model:days="ghostedAfterDays" id-prefix="onboarding" />
            </div>
        </div>
    </OnboardingStepShell>
</template>

<script setup lang="ts">
// Step 3. The start date belongs to the job search being created; the goal and
// the ghost setting belong to the user and outlive this search.
import { computed } from 'vue'

import OnboardingStepShell from './OnboardingStepShell.vue'
import GhostDaysField from '../settings/GhostDaysField.vue'
import GoalCountField from '../settings/GoalCountField.vue'
import TextField from '../ui/TextField.vue'
import ToggleSwitch from '../ui/ToggleSwitch.vue'
import { startDateError, todayInput } from '../../drafts/onboardingDraft'
import type { GoalPeriod } from '../../models'

// `max` so the native picker greys out later days. The validator still runs
// behind it, because a date input can also be typed into.
const TODAY = todayInput()

const startDate = defineModel<string>('startDate', { required: true })
const autoGhost = defineModel<boolean>('autoGhost', { required: true })
// The number inputs hand back strings; the page coerces them on save.
const ghostedAfterDays = defineModel<string | number | null>('ghostedAfterDays', { required: true })
const hasGoal = defineModel<boolean>('hasGoal', { required: true })
const goalCount = defineModel<string | number | null>('goalCount', { required: true })
const goalPeriod = defineModel<GoalPeriod>('goalPeriod', { required: true })

const dateError = computed(() => startDateError(startDate.value))
</script>
