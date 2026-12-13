<template>
    <!-- field-sizing grows the box with its content, no resize observer needed. -->
    <textarea
        ref="input"
        v-model="text"
        class="tw-field tw-accent-ai text-ink placeholder:text-ink-faint bg-card resize-none rounded-lg border-[1px] border-solid px-3 text-sm transition-colors"
        :class="compact ? 'max-h-32 py-1.5' : 'max-h-48 py-2'"
        :style="{ fieldSizing: 'content', minHeight: compact ? '2.25rem' : '2.5rem' }"
        @keydown.enter="onEnter"
    ></textarea>
</template>

<script setup lang="ts">
// An AI chat's message box, focused in the AI's cobalt: grows with its text, Enter sends, Shift+Enter is a new line.
// id, placeholder, maxlength and the rest go on the textarea as attributes.
import { useTemplateRef } from 'vue'

defineProps<{
    /** The smaller box of a chat panel, rather than a dialog's. */
    compact?: boolean
}>()
const emit = defineEmits<{ send: [] }>()
const text = defineModel<string>({ required: true })

function onEnter(event: KeyboardEvent) {
    // Composing: Enter picks the IME's candidate.
    if (event.shiftKey || event.isComposing) return
    event.preventDefault()
    emit('send')
}

const input = useTemplateRef<HTMLTextAreaElement>('input')
defineExpose({ focus: () => input.value?.focus() })
</script>
