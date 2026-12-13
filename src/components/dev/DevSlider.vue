<template>
    <div class="contents text-sm">
        <span class="text-ink">{{ label }}</span>
        <!-- The readout follows the drag; the value only commits on release, so a replay runs once. -->
        <input
            v-model.number="draft"
            type="range"
            class="accent-brand-500 w-full min-w-0"
            :min="min"
            :max="max"
            :step="step"
            :aria-label="label"
            @change="commit(draft)"
        />
        <span class="flex items-center gap-1">
            <input
                :value="draft"
                type="number"
                class="tw-field bg-card w-16 rounded-md border px-1.5 py-0.5 text-end tabular-nums"
                :min="min"
                :max="max"
                :step="step"
                :aria-label="label"
                @change="commitTyped"
            />
            <span class="text-ink-soft w-5">{{ unit }}</span>
        </span>
        <button
            type="button"
            class="text-ink-soft hover:text-ink flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent p-0"
            :class="{ invisible: modelValue === defaultValue }"
            :aria-label="$t('pages.devAnimationTester.resetTo', { value: defaultValue })"
            :title="$t('pages.devAnimationTester.resetTo', { value: defaultValue })"
            @click="commit(defaultValue)"
        >
            <IconRotateLeft class="h-3 w-3" aria-hidden="true" />
        </button>
    </div>
</template>

<script setup lang="ts">
// One row of the Animation tester's controls, laid into its parent's four-column grid: label, slider,
// an exact value to type, and a reset to the shipped default that shows once it's been moved.
import { ref, watch } from 'vue'
import IconRotateLeft from '../../assets/icons/rotate-left.svg?component'

const props = defineProps<{
    label: string
    min: number
    max: number
    step: number
    unit: string
    defaultValue: number
}>()

const modelValue = defineModel<number>({ required: true })
const draft = ref(modelValue.value)
watch(modelValue, (v) => (draft.value = v))

function commit(value: number) {
    const clamped = Math.min(props.max, Math.max(props.min, value))
    draft.value = clamped
    modelValue.value = clamped
}

function commitTyped(event: Event) {
    const value = (event.target as HTMLInputElement).valueAsNumber
    if (Number.isNaN(value)) draft.value = modelValue.value
    else commit(value)
}
</script>
