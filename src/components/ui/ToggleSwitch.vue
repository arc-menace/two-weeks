<template>
    <!-- A <label> around the switch, so a click on its text flips it too. -->
    <label v-if="labelSide" class="flex cursor-pointer items-center gap-2 text-sm">
        <span v-if="labelSide === 'start'" class="min-w-0"
            ><slot>{{ label }}</slot></span
        >
        <ToggleSwitch v-model="modelValue" :label="label" :disabled="disabled" />
        <span v-if="labelSide === 'end'" class="min-w-0"
            ><slot>{{ label }}</slot></span
        >
    </label>
    <button
        v-else
        type="button"
        role="switch"
        :aria-checked="modelValue"
        :aria-label="label"
        :disabled="disabled"
        class="relative h-6 w-11 flex-none cursor-pointer rounded-full border-0 p-0 transition-colors disabled:cursor-default disabled:opacity-50"
        :class="modelValue ? 'bg-primary' : 'bg-line-strong'"
        @click="modelValue = !modelValue"
    >
        <!-- Primary when on: a white knob on dark mode's light brand-500 is 2.3:1. -->
        <span
            class="absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform"
            :class="modelValue ? 'translate-x-5' : 'translate-x-0'"
        />
    </button>
</template>

<script setup lang="ts">
// The app's switch, in the same shape as the terms checkbox. Lived
// under Onboarding/ until the status editor needed it; nothing about it was
// ever wizard-specific — same move TextField made.
withDefaults(
    defineProps<{
        label: string
        /** Shows the label on that side of the switch; without it the label only names it for screen readers. */
        labelSide?: 'start' | 'end'
        disabled?: boolean
    }>(),
    { labelSide: undefined },
)

// A slot replaces the shown text (a title with a hint under it); `label` still names the switch.
defineSlots<{ default?: () => unknown }>()

const modelValue = defineModel<boolean>({ required: true })
</script>
