<template>
    <!-- Native <dialog> for the same reasons as NewCompanyModal. -->
    <dialog
        ref="dialog"
        class="bg-raised text-ink m-auto w-[min(30rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        aria-labelledby="restore-deleted-title"
    >
        <div class="flex flex-col gap-4 p-5">
            <h2 id="restore-deleted-title" class="text-lg font-semibold">
                {{ $t('resume.restoreDeletedDialog.title') }}
            </h2>
            <p v-if="error" role="alert" class="text-danger m-0 text-sm">{{ error }}</p>
            <p v-if="deleted === null" class="text-ink-faint m-0 text-sm">
                {{ $t('common.loading') }}
            </p>
            <p v-else-if="!deleted.length" class="text-ink-soft m-0 text-sm">
                {{ $t('resume.restoreDeletedDialog.empty') }}
            </p>
            <ul v-else class="m-0 flex max-h-80 list-none flex-col gap-1 overflow-y-auto p-0">
                <li
                    v-for="doc in deleted"
                    :key="doc.path"
                    class="flex items-center gap-2 rounded-md px-2 py-1"
                >
                    <span class="flex min-w-0 flex-1 flex-col">
                        <span class="truncate text-sm" :title="doc.path">{{ doc.path }}</span>
                        <span class="text-ink-faint text-xs">
                            {{
                                $t('resume.restoreDeletedDialog.deletedAt', {
                                    time: deletedAt(doc.deleted),
                                })
                            }}
                        </span>
                    </span>
                    <AppButton
                        color="primary"
                        variant="tonal"
                        size="small"
                        :disabled="busy"
                        @click="restore(doc)"
                    >
                        {{ $t('resume.restoreDeletedDialog.restore') }}
                    </AppButton>
                </li>
            </ul>
            <div class="flex justify-end">
                <AppButton variant="text" size="small" @click="dialog?.close()">{{
                    $t('common.close')
                }}</AppButton>
            </div>
        </div>
    </dialog>
</template>

<script setup lang="ts">
// Documents deleted in recent history, each brought back whole at its old path (sc-156).
import { ref, useTemplateRef } from 'vue'
import { ipcErrorMessage } from '../../composables/ipcError'
import { formatDate } from '../../i18n'
import type { DeletedDocument, DocumentFile } from '../../shared/documents'
import AppButton from '../ui/AppButton.vue'

const props = withDefaults(
    defineProps<{
        api?: Pick<Window['api'], 'deletedDocuments' | 'restoreDeletedDocument'>
    }>(),
    { api: () => window.api },
)
const emit = defineEmits<{ restored: [file: DocumentFile] }>()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const deleted = ref<DeletedDocument[] | null>(null)
const error = ref<string | null>(null)
const busy = ref(false)

const deletedAt = (date: Date) =>
    formatDate(new Date(date), {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    })

async function open() {
    deleted.value = null
    error.value = null
    dialog.value?.showModal()
    try {
        deleted.value = await props.api.deletedDocuments()
    } catch (err) {
        deleted.value = []
        error.value = ipcErrorMessage(err)
    }
}

async function restore(doc: DeletedDocument) {
    busy.value = true
    error.value = null
    try {
        const file = await props.api.restoreDeletedDocument(doc.path, doc.oid)
        dialog.value?.close()
        emit('restored', file)
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        busy.value = false
    }
}

defineExpose({ open })
</script>
