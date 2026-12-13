<template>
    <div class="flex h-full min-h-0 flex-col">
        <div class="text-ink-soft flex flex-none text-xs">
            <span class="flex-1 px-3 py-1">{{ labels[0] }}</span>
            <span class="flex-1 px-3 py-1">{{ labels[1] }}</span>
        </div>
        <div ref="host" class="min-h-0 flex-1"></div>
    </div>
</template>

<script setup lang="ts">
// Older text beside a buffer, read-only: the file on disk for a conflict (sc-146),
// or an old version from history (sc-156).
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { applyEditorTheme, diffEditorOptions, monaco } from '../../composables/monaco'
import { t } from '../../i18n'

const props = withDefaults(
    defineProps<{
        original: string
        model: monaco.editor.ITextModel
        labels?: [original: string, modified: string]
    }>(),
    { labels: () => [t('resume.documentDiff.onDisk'), t('resume.documentDiff.yourEdits')] },
)

const host = useTemplateRef<HTMLDivElement>('host')
let editor: monaco.editor.IStandaloneDiffEditor | null = null
let originalModel: monaco.editor.ITextModel | null = null

onMounted(() => {
    applyEditorTheme()
    originalModel = monaco.editor.createModel(props.original, 'markdown')
    editor = monaco.editor.createDiffEditor(host.value!, diffEditorOptions())
    editor.setModel({ original: originalModel, modified: props.model })
})

watch(
    () => props.original,
    (text) => originalModel?.setValue(text),
)

onBeforeUnmount(() => {
    editor?.dispose()
    originalModel?.dispose()
})
</script>
