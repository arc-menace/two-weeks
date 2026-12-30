<template>
    <dialog
        ref="dialog"
        :aria-labelledby="titleId"
        :aria-describedby="`${titleId}-message`"
        class="bg-raised text-ink m-auto w-[min(32rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        @close="settle(null)"
    >
        <div class="flex flex-col gap-4 p-5">
            <div>
                <h2 :id="titleId" class="text-lg font-semibold">
                    {{ $t('resume.unsavedDocumentsDialog.title') }}
                </h2>
                <p :id="`${titleId}-message`" class="text-ink-soft mt-1 text-sm">
                    {{
                        $t(
                            'resume.unsavedDocumentsDialog.message',
                            { count: formatNumber(items.length) },
                            items.length,
                        )
                    }}
                </p>
            </div>

            <div class="flex justify-end gap-2 text-xs">
                <AppButton variant="tonal" size="x-small" @click="setAll('save')">{{
                    $t('resume.unsavedDocumentsDialog.saveAll')
                }}</AppButton>
                <AppButton variant="tonal" size="x-small" @click="setAll('discard')">
                    {{ $t('resume.unsavedDocumentsDialog.discardAll') }}
                </AppButton>
            </div>

            <ul class="m-0 flex max-h-72 list-none flex-col gap-2 overflow-auto p-0">
                <li
                    v-for="item in items"
                    :key="item.key"
                    class="flex items-center justify-between gap-3"
                >
                    <div class="min-w-0">
                        <div class="truncate text-sm font-medium">{{ item.name }}</div>
                        <div v-if="item.detail" class="text-ink-soft truncate text-xs">
                            {{ item.detail }}
                        </div>
                    </div>
                    <div
                        class="border-line flex flex-none rounded-md border-[1px] border-solid p-0.5"
                        role="group"
                        :aria-label="`${item.name}${item.detail ? `, ${item.detail}` : ''}`"
                    >
                        <button
                            v-for="option in options"
                            :key="option.value"
                            type="button"
                            class="cursor-pointer rounded border-0 px-2.5 py-1 text-xs transition-colors"
                            :class="
                                choices[item.key] === option.value
                                    ? option.value === 'save'
                                        ? 'bg-primary font-medium text-white'
                                        : 'bg-danger-fill font-medium text-white'
                                    : 'text-ink-soft hover:text-ink bg-transparent'
                            "
                            :aria-pressed="choices[item.key] === option.value"
                            @click="choices[item.key] = option.value"
                        >
                            {{ option.label }}
                        </button>
                    </div>
                </li>
            </ul>

            <div class="flex justify-end gap-2">
                <AppButton variant="text" size="small" @click="choose(null)">{{
                    $t('common.cancel')
                }}</AppButton>
                <AppButton
                    :variant="saving ? 'flat' : 'tonal'"
                    :color="saving ? 'primary' : 'error'"
                    size="small"
                    @click="choose({ ...choices })"
                >
                    {{ confirmLabel }}
                </AppButton>
            </div>
        </div>
    </dialog>
</template>

<script setup lang="ts">
// Asked before leaving the resume page with several unsaved documents: one
// list, each saved or discarded. Promise-shaped like UnsavedChangesDialog.
import { computed, ref, useId, useTemplateRef } from 'vue'
import type { UnsavedAnswers, UnsavedItem } from '../../composables/documentTabs'
import { formatNumber, t } from '../../i18n'
import AppButton from '../ui/AppButton.vue'

// Names the dialog by its heading; useId since a page can mount more than one.
const titleId = useId()

const options = computed(
    () =>
        [
            { value: 'save', label: t('common.save') },
            { value: 'discard', label: t('common.discard') },
        ] as const,
)

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const items = ref<UnsavedItem[]>([])
const choices = ref<UnsavedAnswers>({})

let resolve: ((answers: UnsavedAnswers | null) => void) | null = null

const saving = computed(() => items.value.filter((i) => choices.value[i.key] === 'save').length)
const confirmLabel = computed(() => {
    const discarding = items.value.length - saving.value
    if (!discarding) return t('resume.unsavedDocumentsDialog.saveAll')
    if (!saving.value) return t('resume.unsavedDocumentsDialog.discardAll')
    return t('resume.unsavedDocumentsDialog.saveSome', {
        save: formatNumber(saving.value),
        discard: formatNumber(discarding),
    })
})

function setAll(choice: 'save' | 'discard') {
    choices.value = Object.fromEntries(items.value.map((i) => [i.key, choice]))
}

function settle(answers: UnsavedAnswers | null) {
    resolve?.(answers)
    resolve = null
}

function choose(answers: UnsavedAnswers | null) {
    settle(answers)
    dialog.value?.close() // its @close then finds nothing left to settle
}

/** Each item's choice by key, every one starting on Save; null when cancelled. */
function ask(unsaved: UnsavedItem[]): Promise<UnsavedAnswers | null> {
    settle(null) // a second ask supersedes the first
    items.value = unsaved
    setAll('save')
    dialog.value?.showModal()
    return new Promise((r) => (resolve = r))
}

defineExpose({ ask })
</script>
