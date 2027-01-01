// A task's model and thinking level as its pickers read and save them. Settings and the
// interview dialog both edit the interview's pair, so they share how it is done.
import { computed, toValue, type MaybeRefOrGetter } from 'vue'

import { isAiEffort } from '../shared/ai'
import type { AiPromptTaskId } from '../shared/aiPrompts'
import { AI_TASK_SETTINGS } from '../shared/aiTaskSettings'
import { showIfFailed } from './failureNotice'
import { useDeviceSettingsStore } from '../store/deviceSettings'

/** Call during setup. Setting `model` or `effort` saves it unless the task has no setting for it. */
export function useTaskModelPicker(task: MaybeRefOrGetter<AiPromptTaskId>) {
    const deviceStore = useDeviceSettingsStore()
    const settings = computed(() => AI_TASK_SETTINGS[toValue(task)])
    /** The model the task runs on; null when the provider lists none. */
    const taskModel = computed(() => deviceStore.taskModel(toValue(task)))

    const modelOptions = computed(() =>
        (deviceStore.aiProvider?.models ?? []).map((m) => ({ value: m.id, label: m.label })),
    )
    const model = computed({
        get: () => taskModel.value?.id ?? '',
        set: (value: string) => {
            const field = settings.value.model
            if (field && modelOptions.value.some((m) => m.value === value)) {
                showIfFailed(deviceStore.updateDeviceSettings({ [field]: value }))
            }
        },
    })
    const effort = computed({
        get: () => deviceStore.taskEffort(toValue(task)),
        set: (value: string) => {
            const field = settings.value.effort
            if (typeof field === 'string' && isAiEffort(value)) {
                showIfFailed(deviceStore.updateDeviceSettings({ [field]: value }))
            }
        },
    })
    /** Whether the user can pick a thinking level: the task saves one and the model takes it. */
    const supportsEffort = computed(
        () =>
            typeof settings.value.effort === 'string' &&
            !!deviceStore.aiProvider?.capabilities.effort &&
            !!taskModel.value?.supportsEffort,
    )

    return { taskModel, modelOptions, model, effort, supportsEffort }
}
