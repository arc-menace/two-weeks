<template>
    <SegmentedControl
        v-model="model"
        :options="WEIGHTS"
        :label="label ?? $t('ui.weightPicker.label')"
        segment-class="w-9 text-sm tabular-nums"
        class="h-11"
    />
</template>

<script setup lang="ts">
// A pro or con's weight, 1 to 5.
import { MAX_WEIGHT, MIN_WEIGHT } from '../../shared/prosCons'
import SegmentedControl from './SegmentedControl.vue'

defineProps<{ label?: string }>()

const model = defineModel<number>({ required: true })

const WEIGHTS = Array.from({ length: MAX_WEIGHT - MIN_WEIGHT + 1 }, (_, i) => {
    const n = MIN_WEIGHT + i
    return { value: n, label: String(n) }
})
</script>
