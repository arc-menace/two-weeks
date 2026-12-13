<template>
    <!-- No wrapping by default: a row that reflows to two lines in the settings
         list drags the whole row taller than its neighbours. A narrow column
         (the event editor) opts in with `wrap`. -->
    <div
        role="radiogroup"
        :aria-label="label ?? $t('ui.colorSwatches.label')"
        class="flex shrink-0 gap-1"
        :class="wrap ? 'flex-wrap' : 'flex-nowrap'"
    >
        <button
            v-for="({ hex: color, name }, i) in STATUS_PALETTE"
            :key="color"
            type="button"
            role="radio"
            :aria-checked="modelValue === color"
            :aria-label="name"
            :tabindex="tabStop === i ? 0 : -1"
            class="h-5 w-5 shrink-0 cursor-pointer rounded-full border-[2px] border-solid"
            :style="{
                background: statusShade(color),
                borderColor: modelValue === color ? 'var(--color-ink)' : 'transparent',
            }"
            :title="name"
            @click="emit('update:modelValue', color)"
            @keydown="onKey"
        />
        <!-- No colour is a real choice, not the absence of one: the step then
             follows the timeline's own accent instead of a fixed hue. -->
        <button
            type="button"
            role="radio"
            :aria-checked="modelValue === null"
            :aria-label="$t('ui.colorSwatches.noColor')"
            :tabindex="tabStop === STATUS_PALETTE.length ? 0 : -1"
            class="h-5 w-5 shrink-0 cursor-pointer rounded-full border-[2px] border-dashed bg-transparent"
            :style="{
                borderColor: modelValue === null ? 'var(--color-ink)' : 'var(--color-line-strong)',
            }"
            :title="$t('ui.colorSwatches.noColor')"
            @click="emit('update:modelValue', null)"
            @keydown="onKey"
        />
    </div>
</template>

<script setup lang="ts">
// The status palette as a row of swatches. Shared by the timeline's event
// popup and the settings list so a status looks the same wherever it is
// chosen — and so the palette has one definition, in shared/applicationStatus.
import { useRovingRadio } from '../../composables/rovingFocus'
import { statusShade } from '../../composables/statusColor'
import { STATUS_COLORS, STATUS_PALETTE } from '../../shared/applicationStatus'

const props = withDefaults(
    defineProps<{ modelValue: string | null; label?: string; wrap?: boolean }>(),
    { label: undefined, wrap: false },
)
const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>()

const CHOICES: readonly (string | null)[] = [...STATUS_COLORS, null]

// A stored color off the palette checks nothing, so the first swatch takes the Tab stop.
const { tabStop, onKey } = useRovingRadio(
    () => CHOICES,
    () => props.modelValue,
    (color) => emit('update:modelValue', color),
)
</script>
