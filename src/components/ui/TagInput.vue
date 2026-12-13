<template>
    <div class="flex flex-col">
        <label v-if="label" :for="id" class="text-ink text-sm font-medium">{{ label }}</label>
        <div
            class="tw-field bg-card flex min-h-11 flex-wrap items-center gap-1.5 rounded-lg border-[1px] border-solid px-2 py-1.5 transition-colors"
            :class="label ? 'mt-1.5' : ''"
            @click="input?.focus()"
        >
            <SkillChip
                v-for="tag in model"
                :key="tag"
                :name="tag"
                :years="yearsOf?.(tag) ?? null"
                :at-least="atLeast"
                :tone="toneOf?.(tag) ?? 'brand'"
                :hint="hintOf?.(tag)"
                :years-label="yearsLabel"
                removable
                @remove="remove(tag)"
                @update:years="(years) => emit('setYears', tag, years)"
            />
            <input
                :id="id"
                ref="input"
                v-model="pending"
                class="text-ink placeholder:text-ink-faint min-w-24 flex-1 border-0 bg-transparent px-1 text-sm outline-none"
                :placeholder="
                    model.length === 0 ? (placeholder ?? $t('ui.tagInput.placeholder')) : undefined
                "
                @keydown="onKeydown"
                @blur="commit"
            />
        </div>
    </div>
</template>

<script setup lang="ts">
// Enter or a comma turns the typed text into a chip; Backspace on an empty box
// takes the last one back. Text left in the box is committed on blur, so
// clicking Save straight after typing does not lose it. The years props make
// the chips skills; the caller owns where the years live.
import { ref, useTemplateRef } from 'vue'

import SkillChip from './SkillChip.vue'
import { normalizeTags } from '../../shared/journal'
import type { SkillTone } from '../../shared/skills'

withDefaults(
    defineProps<{
        id: string
        label?: string
        placeholder?: string
        yearsOf?: (tag: string) => number | null
        /** The chip popover's label; without it years can't be edited. */
        yearsLabel?: string
        atLeast?: boolean
        toneOf?: (tag: string) => SkillTone
        hintOf?: (tag: string) => string | undefined
    }>(),
    {
        label: undefined,
        placeholder: undefined,
        yearsOf: undefined,
        yearsLabel: undefined,
        atLeast: false,
        toneOf: undefined,
        hintOf: undefined,
    },
)

const emit = defineEmits<{ setYears: [tag: string, years: number | null] }>()

const model = defineModel<string[]>({ required: true })
const input = useTemplateRef<HTMLInputElement>('input')
const pending = ref('')

function commit() {
    const text = pending.value.replace(/,/g, ' ').trim()
    pending.value = ''
    if (text) model.value = normalizeTags([...model.value, text]) ?? model.value
}

function remove(tag: string) {
    model.value = model.value.filter((t) => t !== tag)
    // The chip's remove button goes with it; the box keeps the focus instead of <body>.
    input.value?.focus()
}

function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter' || event.key === ',') {
        event.preventDefault()
        commit()
    } else if (event.key === 'Backspace' && !pending.value && model.value.length > 0) {
        model.value = model.value.slice(0, -1)
    }
}
</script>
