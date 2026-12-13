<template>
    <!-- Native <dialog> for the same reasons as NewCompanyModal. -->
    <dialog
        ref="dialog"
        class="bg-raised text-ink m-auto w-[min(32rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        aria-labelledby="new-question-title"
        @close="settle(null)"
    >
        <form class="flex flex-col gap-4 p-5" @submit.prevent="choose(text.trim() || null)">
            <h2 id="new-question-title" class="text-lg font-semibold">
                {{ $t('resume.newQuestionDialog.title') }}
            </h2>
            <div class="flex flex-col">
                <label for="new-question-text" class="text-ink text-sm font-medium">
                    {{ $t('resume.newQuestionDialog.question') }}
                </label>
                <textarea
                    id="new-question-text"
                    v-model="text"
                    class="tw-field text-ink placeholder:text-ink-faint bg-card mt-1.5 max-h-64 resize-none rounded-lg border-[1px] border-solid px-3 py-2 text-sm transition-colors"
                    style="field-sizing: content; min-height: 4rem"
                    :placeholder="$t('resume.newQuestionDialog.placeholder')"
                    :maxlength="MAX_QUESTION_LENGTH"
                    @keydown.enter.exact.prevent="choose(text.trim() || null)"
                ></textarea>
            </div>
            <div class="flex justify-end gap-2">
                <AppButton variant="text" size="small" type="button" @click="choose(null)">
                    {{ $t('common.cancel') }}
                </AppButton>
                <AppButton color="primary" size="small" type="submit" :disabled="!text.trim()">
                    {{ $t('common.add') }}
                </AppButton>
            </div>
        </form>
    </dialog>
</template>

<script setup lang="ts">
// The question text for a new application question from the navigator (sc-429).
// Resolves to the text, or null for Cancel, Escape or a second ask.
import { ref, useTemplateRef } from 'vue'
import { MAX_QUESTION_LENGTH } from '../../shared/applicationQuestion'
import AppButton from '../ui/AppButton.vue'

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const text = ref('')

let resolve: ((value: string | null) => void) | null = null

function settle(value: string | null) {
    resolve?.(value)
    resolve = null
}

function choose(value: string | null) {
    settle(value)
    dialog.value?.close()
}

function ask(): Promise<string | null> {
    settle(null)
    text.value = ''
    dialog.value?.showModal()
    return new Promise((r) => (resolve = r))
}

defineExpose({ ask })
</script>
