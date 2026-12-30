<template>
    <!-- Native <dialog> for the same reasons as NewCompanyModal: focus trap,
         inert backdrop and Escape come with showModal(). -->
    <dialog
        ref="dialog"
        :aria-labelledby="titleId"
        :aria-describedby="`${titleId}-message`"
        class="bg-raised text-ink m-auto w-[min(26rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        @close="settle(false)"
    >
        <div class="flex flex-col gap-4 p-5">
            <h2 :id="titleId" class="text-lg font-semibold">{{ request.title }}</h2>
            <p :id="`${titleId}-message`" class="text-ink-soft text-sm">{{ request.message }}</p>

            <div class="flex justify-end gap-2">
                <AppButton variant="text" size="small" @click="choose(false)">
                    {{ request.cancel ?? $t('common.cancel') }}
                </AppButton>
                <AppButton
                    :variant="request.danger ? 'tonal' : 'flat'"
                    :color="request.danger ? 'error' : 'primary'"
                    size="small"
                    @click="choose(true)"
                >
                    {{ request.confirm }}
                </AppButton>
            </div>
        </div>
    </dialog>
</template>

<script setup lang="ts">
// A yes/no question, awaited by the caller. Cancel, Escape and a second ask all answer no.
import { ref, useId, useTemplateRef } from 'vue'
import AppButton from './AppButton.vue'
import type { ConfirmRequest } from './confirmRequest'

// Names the dialog by its heading; useId since a page can mount more than one.
const titleId = useId()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const request = ref<ConfirmRequest>({ title: '', message: '', confirm: '' })

let resolve: ((yes: boolean) => void) | null = null

function settle(yes: boolean) {
    resolve?.(yes)
    resolve = null
}

function choose(yes: boolean) {
    settle(yes)
    dialog.value?.close() // its @close then finds nothing left to settle
}

function ask(next: ConfirmRequest): Promise<boolean> {
    settle(false)
    request.value = next
    dialog.value?.showModal()
    return new Promise((r) => (resolve = r))
}

defineExpose({ ask })
</script>
