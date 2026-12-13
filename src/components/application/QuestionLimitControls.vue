<template>
    <!-- Top-aligned so an error under the number box doesn't drag the switch and picker down. -->
    <div class="flex flex-wrap items-start gap-x-3 gap-y-2">
        <ToggleSwitch
            v-model="on"
            :label="$t('application.questionLimitControls.characterLimit')"
            label-side="end"
            class="text-ink h-9"
        />
        <template v-if="limit !== null">
            <TextField
                :id="`${id}-limit`"
                v-model="limitText"
                type="number"
                :min="1"
                :max="MAX_CHARACTER_LIMIT"
                :aria-label="$t('application.questionLimitControls.charactersAllowed')"
                :error="limitError ?? undefined"
                input-class="w-28"
                dense
            />
            <SelectField
                :id="`${id}-mode`"
                v-model="mode"
                :aria-label="$t('application.questionLimitControls.pastTheLimit')"
                dense
                class="w-60"
                :options="modeOptions"
            />
        </template>
    </div>
</template>

<script setup lang="ts">
// The character limit on an application question (sc-429): off by default; on,
// a number and whether typing stops at it or carries on highlighted.
import { computed, ref, watch } from 'vue'
import { isValidCharacterLimit, MAX_CHARACTER_LIMIT } from '../../shared/applicationQuestion'
import SelectField from '../ui/SelectField.vue'
import TextField from '../ui/TextField.vue'
import ToggleSwitch from '../ui/ToggleSwitch.vue'
import { formatNumber, t } from '../../i18n'

defineProps<{ id: string }>()

const limit = defineModel<number | null>('limit', { required: true })
const block = defineModel<boolean>('block', { required: true })

/** What a new limit starts at; a common short-answer size. */
const DEFAULT_LIMIT = 500

const modeOptions = computed(() => [
    { value: 'highlight', label: t('application.questionLimitControls.highlight') },
    { value: 'block', label: t('application.questionLimitControls.block') },
])

const on = computed({
    get: () => limit.value !== null,
    set: (value: boolean) => (limit.value = value ? DEFAULT_LIMIT : null),
})

const mode = computed({
    get: () => (block.value ? 'block' : 'highlight'),
    set: (value: string) => (block.value = value === 'block'),
})

// The typed text, so a half-typed or blank number doesn't snap back while editing.
const limitText = ref<string | number | null>(limit.value)
watch(limit, (value) => {
    if (value !== null && Number(limitText.value) !== value) limitText.value = value
})
watch(limitText, (text) => {
    const value = Number(text)
    if (text !== '' && text !== null && isValidCharacterLimit(value)) limit.value = value
})

const limitError = computed(() => {
    const text = limitText.value
    if (limit.value === null || isValidCharacterLimit(Number(text))) return null
    return t('application.questionLimitControls.limitError', {
        max: formatNumber(MAX_CHARACTER_LIMIT),
    })
})
</script>
