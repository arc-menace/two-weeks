<template>
    <!-- Native <dialog> for the same reasons as NewCompanyModal: focus trap,
         inert backdrop and Escape come with showModal(). -->
    <dialog
        ref="dialog"
        :aria-labelledby="titleId"
        :aria-describedby="`${titleId}-message`"
        class="bg-raised text-ink m-auto w-[min(26rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        @close="settle('cancel')"
    >
        <div class="flex flex-col gap-4 p-5">
            <h2 :id="titleId" class="text-lg font-semibold">
                {{ $t('ui.unsavedChangesDialog.title') }}
            </h2>
            <p :id="`${titleId}-message`" class="text-ink-soft text-sm">{{ message }}</p>

            <label v-if="offerAlways" class="flex cursor-pointer items-center gap-2 text-sm">
                <input v-model="always" type="checkbox" class="accent-brand-500" />
                {{ $t('ui.unsavedChangesDialog.always') }}
            </label>

            <div class="flex justify-end gap-2">
                <AppButton variant="text" size="small" @click="choose('cancel')">
                    {{ $t('common.cancel') }}
                </AppButton>
                <AppButton
                    variant="text"
                    size="small"
                    color="error"
                    :disabled="always"
                    @click="choose('discard')"
                >
                    {{ $t('common.discard') }}
                </AppButton>
                <AppButton
                    variant="tonal"
                    size="small"
                    color="primary"
                    @click="choose(always ? 'alwaysSave' : 'save')"
                >
                    {{ $t('common.save') }}
                </AppButton>
            </div>
        </div>
    </dialog>
</template>

<script setup lang="ts">
// Asked before leaving an application with unsaved edits. Promise-shaped so the
// caller can await the answer in the middle of a navigation guard.
import { ref, useId, useTemplateRef } from 'vue'
import AppButton from './AppButton.vue'

// Names the dialog by its heading; useId since a page can mount more than one.
const titleId = useId()

/** `alwaysSave` is Save with "don't ask again" ticked; the caller stores that. */
export type UnsavedChoice = 'save' | 'alwaysSave' | 'discard' | 'cancel'

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const message = ref('')
const always = ref(false)
const offerAlways = ref(true)

let resolve: ((choice: UnsavedChoice) => void) | null = null

function settle(choice: UnsavedChoice) {
    resolve?.(choice)
    resolve = null
}

function choose(choice: UnsavedChoice) {
    settle(choice)
    dialog.value?.close() // its @close then finds nothing left to settle
}

/** `offerAlways: false` hides "Don't ask again", for prompts no setting covers. */
function ask(text: string, { offerAlways: offer = true } = {}): Promise<UnsavedChoice> {
    settle('cancel') // a second ask supersedes the first
    message.value = text
    always.value = false
    offerAlways.value = offer
    dialog.value?.showModal()
    return new Promise((r) => (resolve = r))
}

defineExpose({ ask })
</script>
