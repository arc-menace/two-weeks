<template>
    <section class="flex flex-col">
        <div class="flex items-center gap-2">
            <label :for="id" class="text-ink" :class="labelClass">{{ label }}</label>
            <!-- Always there, so typing the first character doesn't grow the row; empty has nothing to preview. -->
            <AppButton
                variant="tonal"
                size="small"
                class="ms-auto"
                :disabled="!model.trim()"
                @click="editing = !editing"
            >
                {{ editing ? $t('ui.markdownField.preview') : $t('common.edit') }}
            </AppButton>
        </div>
        <MarkdownView
            v-if="!editing"
            :source="model"
            class="border-line mt-3 rounded-lg border-[1px] border-solid px-3 py-2"
            :class="viewClass"
        />
        <textarea
            v-else
            :id="id"
            v-model="model"
            :rows="rows"
            class="tw-field text-ink placeholder:text-ink-faint bg-card mt-3 max-h-[60vh] resize-y rounded-lg border-[1px] border-solid px-3 py-2 text-sm transition-colors"
            :placeholder="placeholder"
        ></textarea>
    </section>
</template>

<script setup lang="ts">
// Markdown shown rendered, with an Edit toggle for the raw text.
import { ref, watch } from 'vue'

import MarkdownView from './MarkdownView.vue'
import AppButton from './AppButton.vue'

const props = withDefaults(
    defineProps<{
        id: string
        label: string
        placeholder?: string
        rows?: number
        /** Changes for each new draft, which shows rendered again. */
        revision?: unknown
        labelClass?: string
        /** On the rendered view, e.g. a max height for a long text. */
        viewClass?: string
    }>(),
    {
        placeholder: '',
        rows: 10,
        revision: undefined,
        labelClass: 'text-base font-semibold',
        viewClass: undefined,
    },
)

const model = defineModel<string>({ required: true })

// An empty value has nothing to render, so it is always the textarea.
const editing = ref(false)
watch(
    () => props.revision,
    () => (editing.value = !model.value.trim()),
    { immediate: true },
)
watch(
    () => model.value.trim(),
    (text) => {
        if (!text) editing.value = true
    },
)
</script>
