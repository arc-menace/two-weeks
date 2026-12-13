<template>
    <!-- Native <dialog> for the same reasons as NewCompanyModal. -->
    <dialog
        ref="dialog"
        class="bg-raised text-ink m-auto w-[min(36rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        aria-labelledby="replace-style-title"
        @close="settle(null)"
    >
        <form class="flex flex-col gap-4 p-5" @submit.prevent="choose(picked)">
            <h2 id="replace-style-title" class="text-lg font-semibold">
                {{ $t('resume.replaceStyleDialog.title') }}
            </h2>
            <template v-if="templates.length">
                <TemplatePicker
                    id="replace-style-source"
                    :key="asks"
                    v-model="picked"
                    :label="$t('resume.replaceStyleDialog.template')"
                    :templates="templates"
                    :preview-of="request.path"
                />
                <p class="text-ink-soft m-0 text-sm break-words">
                    {{
                        $t('resume.replaceStyleDialog.explanation', {
                            name,
                            template: picked,
                            styleName: request.styleName,
                        })
                    }}
                </p>
                <!-- Front matter overrides outlive the style they were set for (sc-413). -->
                <label class="text-ink flex items-start gap-2 text-sm">
                    <input v-model="clear" type="checkbox" class="accent-brand-500 mt-0.5" />
                    {{ $t('resume.replaceStyleDialog.clear') }}
                </label>
            </template>
            <p v-else class="m-0 text-sm">{{ noOther }}</p>

            <div class="flex justify-end gap-2">
                <AppButton variant="text" size="small" type="button" @click="choose(null)">
                    {{ $t('common.cancel') }}
                </AppButton>
                <AppButton
                    variant="flat"
                    color="primary"
                    size="small"
                    type="submit"
                    :disabled="!picked"
                >
                    {{ $t('resume.replaceStyleDialog.replace') }}
                </AppButton>
            </div>
        </form>
    </dialog>
</template>

<script setup lang="ts">
// "Copy style from…" (sc-318, sc-413): picks a template of the document's kind whose
// look file is copied over the document's, each shown with the document's own
// text. Resolves to the template's path and whether to clear the style settings,
// or null for Cancel, Escape or a second ask.
import { computed, ref, useTemplateRef } from 'vue'
import { t } from '../../i18n'
import { templatesOf } from '../../shared/documents'
import { useDocumentStore } from '../../store/documents'
import TemplatePicker from './TemplatePicker.vue'
import AppButton from '../ui/AppButton.vue'
import type { ReplaceStyleAnswer, ReplaceStyleRequest } from './replaceStyleRequest'

const documentStore = useDocumentStore()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const request = ref<ReplaceStyleRequest>({ path: '', kind: 'resume', styleName: '' })
const picked = ref('')
const clear = ref(false)
/** Bumped per ask to remount the picker, so its thumbnails show the document as saved now. */
const asks = ref(0)

const templates = computed(() =>
    templatesOf(documentStore.entries ?? [], request.value.kind).filter(
        (t) => t.path !== request.value.path,
    ),
)
const name = computed(() => request.value.path.split('/').pop())
const noOther = computed(() =>
    request.value.kind === 'resume'
        ? t('resume.replaceStyleDialog.noOther.resume')
        : t('resume.replaceStyleDialog.noOther.coverLetter'),
)

let resolve: ((value: ReplaceStyleAnswer | null) => void) | null = null

function settle(value: ReplaceStyleAnswer | null) {
    resolve?.(value)
    resolve = null
}

function choose(source: string | null) {
    settle(source ? { source, clear: clear.value } : null)
    dialog.value?.close()
}

function ask(next: ReplaceStyleRequest): Promise<ReplaceStyleAnswer | null> {
    settle(null)
    request.value = next
    picked.value = templates.value[0]?.path ?? ''
    clear.value = false
    asks.value++
    dialog.value?.showModal()
    return new Promise((r) => (resolve = r))
}

defineExpose({ ask })
</script>
