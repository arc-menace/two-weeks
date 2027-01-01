<template>
    <div class="flex flex-col">
        <!-- A field in a dense row (the settings status list) carries its
             meaning from the row it is in, so the label is optional rather than
             rendered empty and taking the space anyway. -->
        <label v-if="label" :for="id" class="text-ink text-sm font-medium">{{ label }}</label>
        <div class="flex items-center gap-2" :class="label ? 'mt-1.5' : ''">
            <input
                :id="id"
                v-model="model"
                :type="type === 'url' ? 'text' : type"
                :inputmode="type === 'number' ? 'numeric' : type === 'url' ? 'url' : undefined"
                :min="min"
                :max="max"
                :maxlength="maxlength"
                :autocomplete="autocomplete"
                :list="list"
                :disabled="disabled"
                :aria-label="label ? undefined : ariaLabel"
                :aria-invalid="error ? true : undefined"
                :aria-describedby="error ? `${id}-error` : undefined"
                class="tw-field text-ink placeholder:text-ink-faint bg-card rounded-lg border-[1px] border-solid px-3 text-sm transition-colors disabled:opacity-50"
                :class="[dense ? 'h-9' : 'h-11', inputClass, error ? 'tw-field--error' : '']"
                :placeholder="placeholder"
                @blur="onBlur"
            />
            <span v-if="suffix" class="text-ink-soft flex-none text-sm">{{ suffix }}</span>
            <!-- Anything trailing belongs on the input's own row. Sitting it
                 beside the whole field instead means an error message appearing
                 below the input drags it down with the field's growing box. -->
            <slot name="trailing" />
            <span
                v-if="error && inlineError"
                :id="`${id}-error`"
                class="text-danger flex-none text-xs"
                >{{ error }}</span
            >
        </div>
        <p v-if="error && !inlineError" :id="`${id}-error`" class="text-danger mt-1 text-xs">
            {{ error }}
        </p>
    </div>
</template>

<script setup lang="ts">
// The app's text input. Lived under Onboarding/ until the company form
// needed it too; nothing about it was ever wizard-specific.
import { formatPhone } from '../../shared/phone'

const props = withDefaults(
    defineProps<{
        id: string
        label?: string
        /** Names the input when it has no visible label. */
        ariaLabel?: string
        /** `url` is a text input with a url keyboard: a real url input makes the form's submit
         *  refuse anything without a scheme ("google.com"), which the app's own checks
         *  (toSiteUrl) accept. */
        type?: 'text' | 'email' | 'date' | 'time' | 'month' | 'number' | 'tel' | 'url'
        /** Width of the input itself, so a trailing slot has room beside it. */
        inputClass?: string
        placeholder?: string
        suffix?: string
        error?: string
        /** Puts the error beside the input, where a line under it would make the row taller. */
        inlineError?: boolean
        min?: string | number
        max?: string | number
        maxlength?: number
        autocomplete?: string
        /** Id of a <datalist> to suggest from. */
        list?: string
        disabled?: boolean
        /** SelectField's dense height, for a field in a row of compact controls. */
        dense?: boolean
    }>(),
    {
        label: undefined,
        ariaLabel: undefined,
        type: 'text',
        autocomplete: 'off',
        inputClass: 'w-full',
        placeholder: undefined,
        suffix: undefined,
        error: undefined,
        inlineError: false,
        min: undefined,
        max: undefined,
        maxlength: undefined,
        list: undefined,
        disabled: false,
        dense: false,
    },
)

// Numbers arrive as strings from the DOM; the caller decides what a blank means.
const model = defineModel<string | number | null>({ required: true })

function onBlur() {
    if (props.type === 'tel' && typeof model.value === 'string') {
        model.value = formatPhone(model.value)
    }
}
</script>
