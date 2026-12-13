<template>
    <div
        role="radiogroup"
        :aria-label="label"
        :aria-labelledby="labelledby"
        class="border-line-strong inline-flex overflow-hidden rounded-lg border-[1px] border-solid"
    >
        <button
            v-for="(option, i) in options"
            :key="i"
            type="button"
            role="radio"
            :aria-checked="model === option.value"
            :tabindex="tabStop === i ? 0 : -1"
            class="tw-seg"
            :class="[segmentClass, { 'tw-seg--on': model === option.value }]"
            :title="option.title"
            @click="model = option.value"
            @keydown="onKey"
        >
            <!-- The slot is for extras beside the label, like an icon or a count. -->
            <slot :option="option">{{ option.label }}</slot>
        </button>
    </div>
</template>

<script setup lang="ts" generic="T, O extends SegmentedOption<T> = SegmentedOption<T>">
// One choice from a few, each always visible. Size comes from the caller since the copies it replaced all differ.
import { useRovingRadio } from '../../composables/rovingFocus'
import type { SegmentedOption } from './segmentedOption'

const props = defineProps<{
    options: readonly O[]
    /** Classes for each segment, usually padding or width. */
    segmentClass?: string
    label?: string
    labelledby?: string
}>()

defineSlots<{ default?: (props: { option: O }) => unknown }>()

const model = defineModel<T>({ required: true })

const { tabStop, onKey } = useRovingRadio(
    () => props.options.map((o) => o.value),
    () => model.value,
    (value) => (model.value = value),
)
</script>
