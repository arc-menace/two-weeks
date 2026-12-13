<template>
    <!-- The period select rides in the field's trailing slot, so count and
         period read as one sentence and stay on one row. -->
    <TextField
        :id="`${idPrefix}-goal-count`"
        v-model="count"
        type="number"
        :label="$t('settings.goalCountField.label')"
        :suffix="$t('settings.goalCountField.suffix')"
        input-class="w-20"
        min="1"
        :max="MAX_GOAL_COUNT"
        :error="error"
    >
        <template #trailing>
            <SelectField
                :id="`${idPrefix}-goal-period`"
                v-model="period"
                :aria-label="$t('settings.goalCountField.period')"
                :options="GOAL_PERIOD_OPTIONS"
                class="w-32 flex-none"
            />
        </template>
    </TextField>
</template>

<script setup lang="ts">
// The goal's count and period, shared by onboarding and Settings.
import { computed } from 'vue'

import SelectField from '../ui/SelectField.vue'
import TextField from '../ui/TextField.vue'
import { formatNumber, t } from '../../i18n'
import { GOAL_PERIOD_OPTIONS } from '../../drafts/onboardingDraft'
import { MAX_GOAL_COUNT, isValidGoalCount } from '../../shared/userSettings'
import type { GoalPeriod } from '../../models'

defineProps<{ idPrefix: string }>()

// The number input hands back a string; callers coerce on save.
const count = defineModel<string | number | null>('count', { required: true })
const period = defineModel<GoalPeriod>('period', { required: true })

// Ungrouped, like the number the field takes
const error = computed(() =>
    isValidGoalCount(count.value)
        ? undefined
        : t('settings.goalCountField.error', {
              max: formatNumber(MAX_GOAL_COUNT, { useGrouping: false }),
          }),
)
</script>
