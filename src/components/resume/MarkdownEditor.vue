<template>
    <div class="relative h-full w-full">
        <div ref="host" class="h-full w-full"></div>
        <EditorTabHint v-if="tabHint.focused.value" :tab-moves="tabHint.tabMoves.value" />
    </div>
</template>

<script setup lang="ts">
// One Monaco editor that shows whichever document's model it is given. Each
// model's cursor, scroll and folds are kept here while the editor lives.
import { nextTick, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import {
    applyEditorTheme,
    EDITOR_THEME,
    editorOverflowLayer,
    monaco,
} from '../../composables/monaco'
import EditorTabHint from './EditorTabHint.vue'
import {
    applyLineFormat,
    applyMarkdownFormat,
    blockSnippet,
    LINK_SNIPPET,
    MARKDOWN_FORMATS,
    type LineFormat,
    type MarkdownFormat,
} from '../../composables/markdownFormat'
import { bindingFromEvent } from '../../composables/shortcuts'
import { FRONT_MATTER_MARKERS } from '../../composables/openDocuments'
import { spellcheckEditor } from '../../composables/spellcheck'
import { useTabFocusHint } from '../../composables/tabFocusHint'
import { useEffectiveDark } from '../../composables/theme'
import { t } from '../../i18n'
import { useDeviceSettingsStore } from '../../store/deviceSettings'

const props = defineProps<{
    model: monaco.editor.ITextModel | null
    /** The AI chat is replying: its edits land on the text it was sent (sc-292). */
    readOnly?: boolean
}>()

const host = useTemplateRef<HTMLDivElement>('host')
const deviceStore = useDeviceSettingsStore()
const tabHint = useTabFocusHint()
let editor: monaco.editor.IStandaloneCodeEditor | null = null
let spellcheck: monaco.IDisposable | null = null
const viewStates = new WeakMap<monaco.editor.ITextModel, monaco.editor.ICodeEditorViewState>()

function show(next: monaco.editor.ITextModel | null, previous?: monaco.editor.ITextModel | null) {
    if (!editor) return
    if (previous && !previous.isDisposed()) {
        const state = editor.saveViewState()
        if (state) viewStates.set(previous, state)
    }
    editor.setModel(next)
    if (!next) return
    const state = viewStates.get(next)
    if (state) editor.restoreViewState(state)
    // Front matter starts folded the first time a document is shown, unless its error would hide.
    else if (
        !monaco.editor.getModelMarkers({ resource: next.uri, owner: FRONT_MATTER_MARKERS }).length
    )
        void foldWhenReady(next)
    editor.focus()
}

type FoldingController = { getFoldingModel(): Promise<unknown> | null }

// Ranges arrive async (the markdown grammar loads lazily too); a fold run early
// lands on whatever model is showing by then.
async function foldWhenReady(model: monaco.editor.ITextModel) {
    const folding = editor?.getContribution<FoldingController & monaco.editor.IEditorContribution>(
        'editor.contrib.folding',
    )
    await folding?.getFoldingModel()
    if (editor?.getModel() === model) await editor.getAction('editor.foldAll')?.run()
}

onMounted(() => {
    applyEditorTheme()
    editor = monaco.editor.create(host.value!, {
        model: null,
        theme: EDITOR_THEME,
        wordWrap: 'on',
        automaticLayout: true,
        // Hovers and warnings sit above the panes, not clipped at the editor edge.
        fixedOverflowWidgets: true,
        overflowWidgetsDomNode: editorOverflowLayer(),
        // Resumes use en dashes and curly quotes on purpose; invisible characters still show.
        unicodeHighlight: { ambiguousCharacters: false },
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        showFoldingControls: 'always',
        renderLineHighlight: 'line',
        padding: { top: 8 },
        fontSize: 13,
        // Prose would suggest every word; only snippet prefixes are offered.
        wordBasedSuggestions: 'off',
        readOnly: props.readOnly,
        readOnlyMessage: { value: t('resume.markdownEditor.aiReplying') },
    })
    // Capture, so the shortcut wins over Monaco's own use of the key (Ctrl+I, Ctrl+K).
    host.value!.addEventListener('keydown', onKeydown, true)
    spellcheck = spellcheckEditor(editor)
    tabHint.attach(editor)
    show(props.model)
})

const KEY_ACTIONS: Record<string, () => void> = {
    'documents.bold': () => format(MARKDOWN_FORMATS.bold),
    'documents.italic': () => format(MARKDOWN_FORMATS.italic),
    'documents.link': () => insertLink(),
}

function onKeydown(event: KeyboardEvent) {
    if (event.isComposing) return
    const binding = bindingFromEvent(event)
    if (!binding) return
    const bindings = deviceStore.shortcutBindings
    const id = Object.keys(KEY_ACTIONS).find((id) => bindings[id] === binding)
    if (!id) return
    event.preventDefault()
    event.stopPropagation()
    KEY_ACTIONS[id]()
}

/** Runs `edit` as its own undo step, then puts focus back in the editor. */
function edit(fn: (model: monaco.editor.ITextModel, selections: monaco.Selection[]) => void) {
    const model = editor?.getModel()
    const selections = editor?.getSelections()
    if (!editor || !model || !selections) return
    editor.pushUndoStop()
    fn(model, selections)
    editor.pushUndoStop()
    editor.focus()
}

type SnippetController = { insert(template: string): void }

function insertSnippet(template: string) {
    edit(() =>
        editor
            ?.getContribution<SnippetController & monaco.editor.IEditorContribution>(
                'snippetController2',
            )
            ?.insert(template),
    )
}

function format(format: MarkdownFormat) {
    edit((model, selections) => {
        const next = applyMarkdownFormat(model, selections, format)
        if (next) editor!.setSelections(next)
    })
}

function insertLink() {
    insertSnippet(LINK_SNIPPET)
}

watch(
    () => props.model,
    (next, previous) => show(next, previous),
)

watch(
    () => props.readOnly,
    (readOnly) => editor?.updateOptions({ readOnly }),
)

// App.vue flips data-theme first; the editor's colors are read from it.
watch(useEffectiveDark(), () => void nextTick(applyEditorTheme), { flush: 'post' })

onBeforeUnmount(() => {
    host.value?.removeEventListener('keydown', onKeydown, true)
    spellcheck?.dispose()
    editor?.dispose()
    editor = null
})

defineExpose({
    focus: () => editor?.focus(),
    goToLine(line: number) {
        if (!editor) return
        editor.setPosition({ lineNumber: line, column: 1 })
        editor.revealLineInCenter(line)
        editor.focus()
    },
    format,
    formatLines(format: LineFormat) {
        edit((model, selections) => applyLineFormat(model, selections, format))
    },
    insertLink,
    /** A block-level snippet, on lines of its own. */
    insertBlock(body: string) {
        const model = editor?.getModel()
        const position = editor?.getPosition()
        if (model && position) insertSnippet(blockSnippet(body, model, position))
    },
})
</script>
