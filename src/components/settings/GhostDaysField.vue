<template>
    <!-- The presets ride in the field's trailing slot so they stay on the
         input's own row. Sitting beside the whole field, they slid down with
         it every time the error message appeared. -->
    <TextField
        :id="`${idPrefix}-ghost-days`"
        v-model="days"
        type="number"
        :label="$t('settings.ghostDaysField.label')"
        :suffix="$t('settings.ghostDaysField.suffix')"
        input-class="w-20"
        min="1"
        :max="MAX_GHOSTED_AFTER_DAYS"
        :error="error"
    >
        <template #trailing>
            <div class="flex flex-wrap gap-2">
                <button
                    v-for="preset in DAY_PRESETS"
                    :key="preset"
                    type="button"
                    class="border-line text-ink-soft hover:border-brand-500 hover:text-brand-700 cursor-pointer rounded-full border-[1px] border-solid px-3 py-1 text-xs font-medium transition-colors"
                    :class="
                        Number(days) === preset
                            ? 'border-brand-500 bg-brand-50 text-brand-700'
                            : 'bg-card'
                    "
                    @click="days = preset"
                >
                    {{ preset }}
                </button>
            </div>
        </template>
    </TextField>
</template>

<script setup lang="ts">
// The ghosting delay, shared by onboarding and Settings.
import { computed } from 'vue'

import TextField from '../ui/TextField.vue'
import { formatNumber, t } from '../../i18n'
import { MAX_GHOSTED_AFTER_DAYS, isValidGhostDays } from '../../shared/userSettings'

const DAY_PRESETS = [14, 30, 60]

defineProps<{ idPrefix: string }>()

// The number input hands back a string; callers coerce on save.
const days = defineModel<string | number | null>('days', { required: true })

// Ungrouped, like the number the field takes
const error = computed(() =>
    isValidGhostDays(days.value)
        ? undefined
        : t('settings.ghostDaysField.error', {
              max: formatNumber(MAX_GHOSTED_AFTER_DAYS, { useGrouping: false }),
          }),
)
</script>
