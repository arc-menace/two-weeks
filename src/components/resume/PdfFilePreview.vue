<template>
    <PdfPreview :data="data" :view-key="viewKey" :empty-text="error ? '' : $t('common.loading')">
        <template #status>
            <span v-if="label" class="text-ink-soft truncate">{{ label }}</span>
            <span class="text-ink-soft">{{ $t('resume.pdfFilePreview.readOnly') }}</span>
        </template>
        <template v-if="$slots.actions" #actions>
            <slot name="actions" />
        </template>
        <template #message>
            <p v-if="error" role="alert" class="text-danger m-0 px-3 py-2 text-sm">
                {{ $t('resume.pdfFilePreview.openFailed', { error }) }}
            </p>
        </template>
    </PdfPreview>
</template>

<script setup lang="ts">
// A PDF shown read-only: one in the resume folder, a linked file (sc-300) or a
// version that was sent (sc-259). `load` fetches the bytes.
import { ref, watch } from 'vue'
import { ipcErrorMessage } from '../../composables/ipcError'
import PdfPreview from './PdfPreview.vue'

const props = withDefaults(
    defineProps<{
        viewKey: string
        load: () => Promise<Uint8Array>
        /** A change rereads the file. */
        version?: number
        /** Shown before "Read-only". */
        label?: string
    }>(),
    { version: 0, label: undefined },
)

const data = ref<Uint8Array | null>(null)
const error = ref<string | null>(null)
let loads = 0

// Not on `load`, which is a new function every render.
watch(
    () => [props.viewKey, props.version] as const,
    async ([key], previous) => {
        const load = ++loads
        // A reread keeps the old pages until the new ones arrive.
        if (previous?.[0] !== key) data.value = null
        error.value = null
        try {
            const bytes = await props.load()
            if (load === loads) data.value = bytes
        } catch (err) {
            if (load === loads) error.value = ipcErrorMessage(err)
        }
    },
    { immediate: true },
)
</script>
