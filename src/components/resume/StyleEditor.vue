<template>
    <div class="relative h-full w-full">
        <div ref="host" class="h-full w-full"></div>
        <EditorTabHint v-if="tabHint.focused.value" :tab-moves="tabHint.tabMoves.value" />
    </div>
</template>

<script setup lang="ts">
// A Style tab's editor (sc-318): Monaco on a look file's model, as code. No
// spell check, wrapping or markdown shortcuts.
import { nextTick, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import {
    applyEditorTheme,
    EDITOR_THEME,
    editorOverflowLayer,
    monaco,
} from '../../composables/monaco'
import EditorTabHint from './EditorTabHint.vue'
import { useTabFocusHint } from '../../composables/tabFocusHint'
import { useEffectiveDark } from '../../composables/theme'
import { t } from '../../i18n'

const props = defineProps<{
    model: monaco.editor.ITextModel
    /** The AI chat is replying: its style edits land on the text it was sent. */
    readOnly?: boolean
}>()

const host = useTemplateRef<HTMLDivElement>('host')
const tabHint = useTabFocusHint()
let editor: monaco.editor.IStandaloneCodeEditor | null = null

onMounted(() => {
    applyEditorTheme()
    editor = monaco.editor.create(host.value!, {
        model: props.model,
        theme: EDITOR_THEME,
        automaticLayout: true,
        // Hovers and warnings sit above the panes, not clipped at the editor edge.
        fixedOverflowWidgets: true,
        overflowWidgetsDomNode: editorOverflowLayer(),
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        renderLineHighlight: 'line',
        padding: { top: 8 },
        fontSize: 13,
        tabSize: 2,
        readOnly: props.readOnly,
        readOnlyMessage: { value: t('resume.markdownEditor.aiReplying') },
    })
    tabHint.attach(editor)
    editor.focus()
})

watch(
    () => props.model,
    (next) => editor?.setModel(next),
)

watch(
    () => props.readOnly,
    (readOnly) => editor?.updateOptions({ readOnly }),
)

watch(useEffectiveDark(), () => void nextTick(applyEditorTheme), { flush: 'post' })

onBeforeUnmount(() => {
    editor?.dispose()
    editor = null
})

defineExpose({
    goToLine(line: number) {
        if (!editor) return
        editor.setPosition({ lineNumber: line, column: 1 })
        editor.revealLineInCenter(line)
        editor.focus()
    },
})
</script>
