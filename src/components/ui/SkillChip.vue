<template>
    <span
        class="flex items-center gap-1 rounded-full py-0.5 text-xs font-medium"
        :class="[TONES[tone], removable || yearsLabel ? 'pe-1 ps-2.5' : 'px-2.5']"
        :style="{ anchorName }"
        :title="hint"
    >
        {{ name
        }}<span v-if="yearsText" :class="{ 'text-danger': tone === 'short' }">
            · {{ yearsText }}</span
        >
        <button
            v-if="yearsLabel"
            type="button"
            class="tw-skill-action flex h-4 w-4 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0"
            :popovertarget="popoverId"
            :aria-label="$t('ui.skillChip.editYears', { name, label: yearsLabel.toLowerCase() })"
            :title="yearsLabel"
            @click.stop
        >
            <IconPen class="h-2.5 w-2.5" aria-hidden="true" />
        </button>
        <button
            v-if="removable"
            type="button"
            class="tw-skill-action flex h-4 w-4 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0"
            :aria-label="$t('ui.skillChip.remove', { name })"
            @click.stop="emit('remove')"
        >
            <IconXmark class="h-2.5 w-2.5" aria-hidden="true" />
        </button>
    </span>
    <AnchoredPopover
        v-if="yearsLabel"
        :id="popoverId"
        ref="popover"
        :anchor="anchorName"
        class="w-56"
        @opening="onOpening"
        @closed="open = false"
        @toggle="onToggle"
    >
        <!-- Built while open: a skills list has one of these per chip, nearly always closed. -->
        <template v-if="open">
            <TextField
                :id="`${popoverId}-input`"
                v-model="pending"
                type="number"
                :label="yearsLabel"
                :suffix="$t('ui.skillChip.yearsSuffix')"
                input-class="w-20"
                min="0"
                :max="MAX_SKILL_YEARS"
                :error="problem ?? undefined"
                @keydown.enter.prevent="save"
            />
            <div class="mt-3 flex justify-end gap-2">
                <AppButton variant="text" size="small" @click="popover?.hide()">
                    {{ $t('common.cancel') }}
                </AppButton>
                <AppButton color="primary" size="small" :disabled="problem !== null" @click="save">
                    {{ $t('common.save') }}
                </AppButton>
            </div>
        </template>
    </AnchoredPopover>
</template>

<script setup lang="ts">
// A skill as a chip: its name, its years if any, and a tone for how it matches
// the journal. With a `yearsLabel` an edit button opens a small popover to set the
// years; the parent decides what they mean (required, or the user's own).
import { computed, nextTick, ref, useId, useTemplateRef } from 'vue'

import AnchoredPopover from './AnchoredPopover.vue'
import TextField from './TextField.vue'
import IconPen from '../../assets/icons/pen-to-square.svg?component'
import IconXmark from '../../assets/icons/xmark.svg?component'
import {
    formatSkillYears,
    isValidSkillYears,
    MAX_SKILL_YEARS,
    type SkillTone,
} from '../../shared/skills'
import AppButton from './AppButton.vue'
import { t } from '../../i18n'

const props = withDefaults(
    defineProps<{
        name: string
        years?: number | null
        /** Shows years as a minimum ("5+ yrs"), for what a listing asks. */
        atLeast?: boolean
        tone?: SkillTone
        /** The popover's field label; without it the years aren't editable. */
        yearsLabel?: string
        removable?: boolean
        hint?: string
    }>(),
    {
        years: null,
        atLeast: false,
        tone: 'brand',
        yearsLabel: undefined,
        removable: false,
        hint: undefined,
    },
)

const emit = defineEmits<{ remove: []; 'update:years': [years: number | null] }>()

const TONES: Record<SkillTone, string> = {
    brand: 'bg-brand-50 text-brand-700',
    neutral: 'bg-card text-ink-soft',
    unmatched: 'bg-card text-ink-soft tw-skill-unmatched',
    match: 'bg-brand-50 text-brand-700 tw-skill-match',
    short: 'bg-brand-50 text-brand-700 tw-skill-match',
}

const id = useId()
const popoverId = `skill-${id}`
const anchorName = `--skill-${id}`
const popover = useTemplateRef<InstanceType<typeof AnchoredPopover>>('popover')
const open = ref(false)
const pending = ref<string | number | null>('')

const yearsText = computed(() => formatSkillYears(props.years, props.atLeast))

const problem = computed(() => {
    const value = String(pending.value ?? '').trim()
    if (!value || isValidSkillYears(Number(value))) return null
    return t('ui.skillChip.yearsInvalid', { max: MAX_SKILL_YEARS })
})

// Filled before the field is built, so it never shows the last visit's text.
function onOpening() {
    pending.value = props.years?.toString() ?? ''
    open.value = true
}

async function onToggle(event: Event) {
    if ((event as ToggleEvent).newState !== 'open') return
    await nextTick()
    document.getElementById(`${popoverId}-input`)?.focus()
}

function save() {
    if (problem.value !== null) return
    const value = String(pending.value ?? '').trim()
    // A requirement of 0 years is no requirement, as the save path stores it.
    const years = value && !(props.atLeast && Number(value) === 0) ? Number(value) : null
    if (years !== props.years) emit('update:years', years)
    popover.value?.hide()
}
</script>

<style scoped>
.tw-skill-action {
    color: inherit;
}

.tw-skill-action:hover {
    background-color: color-mix(in srgb, currentColor 15%, transparent);
}

.tw-skill-unmatched {
    box-shadow: inset 0 0 0 1px var(--color-line);
}

.tw-skill-match {
    box-shadow: inset 0 0 0 1px var(--color-brand-500);
}
</style>
