<template>
    <!-- No gap on the sections: the revealed field's top margin animates with it instead. -->
    <section class="flex flex-col">
        <div class="tw-setting-row flex items-center justify-between gap-4">
            <div class="min-w-0">
                <h3 class="text-base font-semibold">
                    {{ $t('settings.goalAndGhostSettings.goalTitle') }}
                </h3>
            </div>
            <ToggleSwitch
                v-model="hasGoal"
                :label="$t('settings.goalAndGhostSettings.goalToggle')"
            />
        </div>
        <Transition name="tw-reveal">
            <div v-if="hasGoal" class="mt-3">
                <GoalCountField
                    v-model:count="goalCount"
                    v-model:period="goalPeriod"
                    id-prefix="settings"
                />
            </div>
        </Transition>
        <ChangedOutsideBar v-if="goalChanged" class="mt-3" @reload="reloadGoal" />
    </section>

    <section class="flex flex-col">
        <div class="tw-setting-row flex items-center justify-between gap-4">
            <div class="min-w-0">
                <h3 class="text-base font-semibold">
                    {{ $t('settings.goalAndGhostSettings.ghost') }}
                </h3>
            </div>
            <ToggleSwitch v-model="autoGhost" :label="$t('settings.goalAndGhostSettings.ghost')" />
        </div>
        <Transition name="tw-reveal">
            <div v-if="autoGhost" class="mt-3">
                <GhostDaysField v-model:days="ghostedAfterDays" id-prefix="settings" />
            </div>
        </Transition>
        <ChangedOutsideBar v-if="ghostChanged" class="mt-3" @reload="reloadGhost" />
    </section>
</template>

<script setup lang="ts">
// Written straight through like the page's other switches. The inputs keep
// their own copy so an invalid value can sit in the field without being saved.
import { ref } from 'vue'

import GhostDaysField from './GhostDaysField.vue'
import GoalCountField from './GoalCountField.vue'
import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import ToggleSwitch from '../ui/ToggleSwitch.vue'
import { useWrittenFields } from '../../composables/outsideChange'
import {
    DEFAULT_GHOSTED_AFTER_DAYS,
    DEFAULT_GOAL_COUNT,
    DEFAULT_GOAL_PERIOD,
} from '../../drafts/onboardingDraft'
import { isValidGhostDays, isValidGoalCount } from '../../shared/userSettings'
import type { GoalPeriod } from '../../models'
import { useUserStore } from '../../store/user'

const userStore = useUserStore()
const user = userStore.user

const hasGoal = ref(user ? user.applicationGoalCount !== null : false)
const goalCount = ref<string | number | null>(user?.applicationGoalCount ?? DEFAULT_GOAL_COUNT)
const goalPeriod = ref<GoalPeriod>(user?.applicationGoalPeriod ?? DEFAULT_GOAL_PERIOD)

const autoGhost = ref(user ? user.ghostedAfterDays !== null : false)
const ghostedAfterDays = ref<string | number | null>(
    user?.ghostedAfterDays ?? DEFAULT_GHOSTED_AFTER_DAYS,
)

// Turning the goal back on with an invalid count saves nothing until it is fixed.
const { changedOutside: goalChanged, reload: reloadGoal } = useWrittenFields({
    row: () => ({
        count: userStore.user?.applicationGoalCount ?? null,
        period: userStore.user?.applicationGoalPeriod ?? DEFAULT_GOAL_PERIOD,
    }),
    local: () => {
        if (hasGoal.value && !isValidGoalCount(goalCount.value)) return undefined
        return { count: hasGoal.value ? Number(goalCount.value) : null, period: goalPeriod.value }
    },
    apply: ({ count, period }) => {
        hasGoal.value = count !== null
        if (count !== null) goalCount.value = count
        goalPeriod.value = period
    },
    write: ({ count, period }) =>
        userStore.updateUser({ applicationGoalCount: count, applicationGoalPeriod: period }),
})

const { changedOutside: ghostChanged, reload: reloadGhost } = useWrittenFields({
    row: () => userStore.user?.ghostedAfterDays ?? null,
    local: () => {
        if (autoGhost.value && !isValidGhostDays(ghostedAfterDays.value)) return undefined
        return autoGhost.value ? Number(ghostedAfterDays.value) : null
    },
    apply: (days) => {
        autoGhost.value = days !== null
        if (days !== null) ghostedAfterDays.value = days
    },
    write: (days) => userStore.updateUser({ ghostedAfterDays: days }),
})
</script>
