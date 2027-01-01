<template>
    <!-- Native <dialog> for the same reasons as NewCompanyModal. -->
    <dialog
        ref="dialog"
        class="bg-raised text-ink m-auto w-[min(40rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        aria-labelledby="import-template-title"
        @close="onClose"
    >
        <form v-if="pending" class="flex flex-col gap-4 p-5" @submit.prevent="install">
            <h2 id="import-template-title" class="text-lg font-semibold">
                {{ $t('resume.importTemplateDialog.title', { name: pending.name }) }}
            </h2>
            <dl class="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt class="text-ink-soft">{{ $t('resume.importTemplateDialog.kind') }}</dt>
                <dd class="m-0">
                    {{
                        pending.kind === 'resume'
                            ? $t('resume.importTemplateDialog.resume')
                            : $t('resume.importTemplateDialog.coverLetter')
                    }}
                </dd>
                <dt class="text-ink-soft">{{ $t('resume.importTemplateDialog.fonts') }}</dt>
                <dd class="m-0 break-words">
                    {{
                        formatList(pending.fonts, 'unit') ||
                        $t('resume.importTemplateDialog.noFonts')
                    }}
                </dd>
                <template v-if="pending.localFonts.length">
                    <dt class="text-ink-soft">
                        {{ $t('resume.importTemplateDialog.localFonts') }}
                    </dt>
                    <dd class="m-0 break-words">{{ formatList(pending.localFonts, 'unit') }}</dd>
                </template>
            </dl>
            <p
                v-if="pending.fonts.length || pending.localFonts.length"
                class="text-ink-soft m-0 text-sm"
            >
                {{ $t('resume.importTemplateDialog.fontsHint') }}
            </p>
            <p v-if="renamedNote" class="text-ink-soft m-0 text-sm break-words" role="note">
                {{ renamedNote }}
            </p>

            <div class="border-line h-[22rem] overflow-hidden rounded-md border-[1px] border-solid">
                <PdfView
                    v-if="pdf && !previewError"
                    :data="pdf"
                    :view-key="pending.token"
                    zoom="width"
                    @failed="previewError = $event"
                />
                <p v-else-if="previewError" role="alert" class="text-danger m-0 p-3 text-sm">
                    {{ $t('resume.importTemplateDialog.previewFailed', { error: previewError }) }}
                </p>
                <p v-else class="text-ink-soft m-0 p-3 text-sm">
                    {{ $t('resume.importTemplateDialog.loadingPreview') }}
                </p>
            </div>

            <p v-if="error" role="alert" class="text-danger m-0 text-sm break-words">
                {{ error }}
            </p>

            <div class="flex justify-end gap-2">
                <AppButton variant="text" size="small" type="button" @click="close">{{
                    $t('common.cancel')
                }}</AppButton>
                <AppButton
                    variant="flat"
                    color="primary"
                    size="small"
                    type="submit"
                    :loading="busy"
                    :disabled="busy"
                >
                    {{ $t('resume.importTemplateDialog.install') }}
                </AppButton>
            </div>
        </form>
    </dialog>
</template>

<script setup lang="ts">
// Template import (sc-302, sc-316): main opens and checks the package and
// renders a preview; this shows what's in it and installs only on Install.
import { computed, ref, useTemplateRef } from 'vue'
import { afterFade } from '../../composables/afterFade'
import { ipcErrorMessage } from '../../composables/ipcError'
import { formatList } from '../../i18n'
import type { DocumentImport } from '../../shared/documentPackages'
import type { DocumentFile } from '../../shared/documents'
import { renamedFontsNote } from '../../shared/styleSettings'
import { useDocumentStore } from '../../store/documents'
import PdfView from './PdfView.vue'
import AppButton from '../ui/AppButton.vue'

const emit = defineEmits<{ installed: [file: DocumentFile] }>()

const documentStore = useDocumentStore()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const pending = ref<DocumentImport | null>(null)
const pdf = ref<Uint8Array | null>(null)
const previewError = ref<string | null>(null)
const busy = ref(false)
const error = ref<string | null>(null)
const renamedNote = computed(() => renamedFontsNote(pending.value?.renamedFonts ?? [], false))
/** Set once installed, so closing doesn't discard what is no longer staged. */
let installed = false

/** Opens the file dialog; shows the package when one is picked. Rejects with why it can't be used. */
async function start() {
    const opened = await window.api.openDocumentPackage()
    if (!opened) return
    pending.value = opened
    installed = false
    error.value = null
    pdf.value = null
    previewError.value = opened.preview.ok ? null : opened.preview.message
    dialog.value?.showModal()
    if (opened.preview.ok) {
        try {
            pdf.value = await window.api.readRenderedPdf(opened.preview.pdfPath)
        } catch (err) {
            previewError.value = ipcErrorMessage(err)
        }
    }
}

function close() {
    dialog.value?.close()
}

function onClose() {
    const token = pending.value?.token
    if (token && !installed) void window.api.discardDocumentPackage(token).catch(() => undefined)
    afterFade(dialog.value, () => {
        pending.value = null
        pdf.value = null
    })
}

async function install() {
    if (!pending.value || busy.value) return
    busy.value = true
    error.value = null
    try {
        const file = await documentStore.installPackage(pending.value.token)
        installed = true
        emit('installed', file)
        close()
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        busy.value = false
    }
}

defineExpose({ start })
</script>
