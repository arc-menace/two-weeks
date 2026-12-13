// Monaco, loaded once for the markdown and Style editors. Only the editor worker
// is used: neither language has a language service. Every editor feature is
// registered, with markdown and typst the only languages.
import * as monaco from 'monaco-editor/editor/editor.api'
import 'monaco-editor/features/register.all'
import 'monaco-editor/languages/definitions/markdown/register'
import EditorWorker from 'monaco-editor/editor/editor.worker?worker'
import { frontMatterLines } from '../shared/documents'
import { registerTypst } from './typstLanguage'

self.MonacoEnvironment = { getWorker: () => new EditorWorker() }

registerTypst(monaco)

// Any folding provider replaces Monaco's indentation folding for the language,
// so markdown folds the front matter and nothing else.
monaco.languages.registerFoldingRangeProvider('markdown', {
    provideFoldingRanges(model) {
        const lines = frontMatterLines(model.getValue())
        return lines && lines.end > lines.start
            ? [{ ...lines, kind: monaco.languages.FoldingRangeKind.Comment }]
            : []
    },
})

export const EDITOR_THEME = 'twoweeks'

/** Built from index.css's tokens as they stand, so call it after data-theme changes. */
export function applyEditorTheme() {
    const dark = document.documentElement.dataset.theme === 'dark'
    const style = getComputedStyle(document.documentElement)
    const token = (name: string) => style.getPropertyValue(`--color-${name}`).trim()
    monaco.editor.defineTheme(EDITOR_THEME, {
        base: dark ? 'vs-dark' : 'vs',
        inherit: true,
        rules: [],
        colors: {
            'editor.background': token('surface'),
            'editor.foreground': token('ink'),
            'editorLineNumber.foreground': token('ink-faint'),
            'editorLineNumber.activeForeground': token('ink-soft'),
            'editorCursor.foreground': token('brand-500'),
            'editor.selectionBackground': token('brand-100'),
            'editor.inactiveSelectionBackground': token('brand-50'),
            'editor.lineHighlightBorder': token('line'),
            'editorWidget.background': token('raised'),
            'editorWidget.border': token('line'),
            'editorError.foreground': token('danger'),
            // Only spelling uses Info (composables/spellcheck.ts).
            'editorInfo.foreground': token('danger'),
            focusBorder: token('brand-500'),
        },
    })
    monaco.editor.setTheme(EDITOR_THEME)
}

/** What every diff editor here shares: the conflict and history views' and the AI's proposals. */
/** The read-only diff editors' options; a function because the overflow layer needs the DOM. */
export function diffEditorOptions(): monaco.editor.IStandaloneDiffEditorConstructionOptions {
    return {
        theme: EDITOR_THEME,
        readOnly: true,
        originalEditable: false,
        automaticLayout: true,
        // Hovers and warnings sit above the panes, not clipped at the editor edge.
        fixedOverflowWidgets: true,
        overflowWidgetsDomNode: editorOverflowLayer(),
        // Resumes use en dashes and curly quotes on purpose; invisible characters still show.
        unicodeHighlight: { ambiguousCharacters: false },
        wordWrap: 'on',
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        fontSize: 13,
    }
}

export { monaco }

let overflowLayer: HTMLElement | null = null

/**
 * One layer on <body> for every editor's hovers and warnings, so a pane beside the
 * editor (the preview) can't paint over them. Monaco styles it as an editor by class.
 */
export function editorOverflowLayer(): HTMLElement {
    if (!overflowLayer) {
        overflowLayer = document.createElement('div')
        overflowLayer.className = 'monaco-editor'
        overflowLayer.style.cssText = 'position:fixed;inset:0;width:0;height:0;z-index:50'
        document.body.appendChild(overflowLayer)
    }
    return overflowLayer
}
