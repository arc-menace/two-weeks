<template>
    <span
        draggable="true"
        role="button"
        tabindex="0"
        class="text-ink-faint hover:text-ink inline-flex flex-none cursor-grab items-center gap-1 rounded-md px-1.5 py-1 text-xs"
        :class="{ 'text-danger': error }"
        :aria-label="title"
        aria-keyshortcuts="Enter Space"
        :title="error ?? title"
        @pointerenter="prepare"
        @focus="prepare"
        @dragstart="start"
        @keydown.enter.prevent="saveAs"
        @keydown.space.prevent="saveAs"
    >
        <IconGrip class="h-3 w-3" aria-hidden="true" />
    </span>
</template>

<script setup lang="ts">
// Drags the document's saved PDF, named "Jane Doe - Acme - Resume.pdf", into a
// browser upload field or a folder (sc-259); a keyboard can't drag, so Enter asks for "Save PDF as…" (sc-323).
import { computed, ref } from 'vue'
import IconGrip from '../../assets/icons/grip-vertical.svg?component'
import { ipcErrorMessage } from '../../composables/ipcError'
import { pdfDrag, type PdfDragApi } from '../../composables/pdfExport'
import { t } from '../../i18n'

const props = withDefaults(
    defineProps<{
        path: string
        trackerId?: string | null
        /** Unsaved edits, which the drag leaves out. */
        dirty?: boolean
        api?: PdfDragApi
    }>(),
    { trackerId: null, dirty: false, api: () => window.api },
)

const emit = defineEmits<{ savePdf: [] }>()

const title = computed(() =>
    props.dirty ? t('resume.pdfDragHandle.titleDirty') : t('resume.pdfDragHandle.title'),
)

const error = ref<string | null>(null)
const drag = pdfDrag(
    props.api,
    () => props.path,
    () => props.trackerId,
)

function prepare() {
    error.value = null
    drag.prepare().catch((err: unknown) => (error.value = ipcErrorMessage(err)))
}

function saveAs(event: KeyboardEvent) {
    // Holding the key down would otherwise open one dialog per repeat.
    if (!event.repeat) emit('savePdf')
}

function start(event: DragEvent) {
    drag.start(event).catch((err: unknown) => (error.value = ipcErrorMessage(err)))
}
</script>
