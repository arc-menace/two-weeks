<template>
    <section class="flex items-start justify-between gap-4">
        <div class="min-w-0">
            <h3 class="text-base font-semibold">{{ title }}</h3>
            <p class="text-ink-soft mt-0.5 text-sm">{{ hint }}</p>
            <LimitedModelNote class="mt-0.5" :model="taskModel" />
        </div>
        <TaskModelControls :supports-effort="supportsEffort">
            <template #model>
                <SelectField
                    :id="`${idPrefix}-model`"
                    v-model="model"
                    :aria-label="$t('pages.settings.ai.taskModel', { task: title })"
                    :options="modelOptions"
                />
            </template>
            <template #effort>
                <SelectField
                    :id="`${idPrefix}-effort`"
                    v-model="effort"
                    :aria-label="$t('pages.settings.ai.taskEffort', { task: title })"
                    :options="effortOptions"
                />
            </template>
        </TaskModelControls>
    </section>
</template>

<script setup lang="ts">
// A task's saved model and thinking level, the same pair its own dialog or panel picks.
import { computed } from 'vue'

import LimitedModelNote from '../ui/LimitedModelNote.vue'
import SelectField from '../ui/SelectField.vue'
import TaskModelControls from './TaskModelControls.vue'
import { t } from '../../i18n'
import { AI_EFFORTS } from '../../shared/ai'
import type { AiPromptTaskId } from '../../shared/aiPrompts'
import { useTaskModelPicker } from '../../composables/taskModelPicker'

const props = defineProps<{
    /** A task whose model and thinking level are both device settings. */
    task: AiPromptTaskId
    title: string
    hint: string
    idPrefix: string
}>()

const { taskModel, modelOptions, model, effort, supportsEffort } = useTaskModelPicker(
    () => props.task,
)
const effortOptions = computed(() =>
    AI_EFFORTS.map((e) => ({ value: e, label: t(`pages.settings.ai.effort.${e}`) })),
)
</script>
