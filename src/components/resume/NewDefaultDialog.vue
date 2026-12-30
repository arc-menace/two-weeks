<template>
    <!-- Native <dialog> for the same reasons as NewCompanyModal. -->
    <dialog
        ref="dialog"
        class="bg-raised text-ink m-auto w-[min(26rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        aria-labelledby="new-default-title"
        @close="settle(null)"
    >
        <form class="flex flex-col gap-4 p-5" @submit.prevent="choose(picked)">
            <h2 id="new-default-title" class="text-lg font-semibold">{{ request.title }}</h2>
            <p class="text-ink-soft m-0 text-sm">{{ request.message }}</p>
            <SelectField
                id="new-default-pick"
                v-model="picked"
                :label="$t('resume.newDefaultDialog.newDefault')"
                :options="request.options"
            />

            <div class="flex justify-end gap-2">
                <AppButton variant="text" size="small" type="button" @click="choose(null)">
                    {{ $t('common.cancel') }}
                </AppButton>
                <AppButton
                    variant="tonal"
                    color="error"
                    size="small"
                    type="submit"
                    :disabled="!picked"
                >
                    {{ request.confirm }}
                </AppButton>
            </div>
        </form>
    </dialog>
</template>

<script setup lang="ts">
// Like ConfirmDialog, but the yes picks which template becomes the default
// (sc-269). Resolves to the picked value, or null for Cancel, Escape or a second ask.
import { ref, useTemplateRef } from 'vue'
import SelectField from '../ui/SelectField.vue'
import AppButton from '../ui/AppButton.vue'

export type NewDefaultRequest = {
    title: string
    message: string
    confirm: string
    options: { value: string; label: string }[]
}

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const request = ref<NewDefaultRequest>({ title: '', message: '', confirm: '', options: [] })
const picked = ref('')

let resolve: ((value: string | null) => void) | null = null

function settle(value: string | null) {
    resolve?.(value)
    resolve = null
}

function choose(value: string | null) {
    settle(value)
    dialog.value?.close()
}

function ask(next: NewDefaultRequest): Promise<string | null> {
    settle(null)
    request.value = next
    picked.value = next.options[0]?.value ?? ''
    dialog.value?.showModal()
    return new Promise((r) => (resolve = r))
}

defineExpose({ ask })
</script>
