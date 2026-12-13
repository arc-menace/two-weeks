// Formatting and snippets for the resume editor's header, in pandoc markdown
// that the typst templates render (docs/rendering.md, "Resume markdown").
import { frontMatterLines, parseFrontMatter } from '../shared/documents'
import { snippetsFor, snippetText } from '../shared/resumeSnippets'
import { monaco } from './monaco'
import { t } from '../i18n'

export type MarkdownFormat = { label: string; before: string; after: string }

// `label` is a getter, so it is read in the UI's language when the header renders, not at import
export const MARKDOWN_FORMATS = {
    bold: {
        get label() {
            return t('composables.markdownFormat.bold')
        },
        before: '**',
        after: '**',
    },
    italic: {
        get label() {
            return t('composables.markdownFormat.italic')
        },
        before: '*',
        after: '*',
    },
    underline: {
        get label() {
            return t('composables.markdownFormat.underline')
        },
        before: '[',
        after: ']{.underline}',
    },
    strikethrough: {
        get label() {
            return t('composables.markdownFormat.strikethrough')
        },
        before: '~~',
        after: '~~',
    },
    subscript: {
        get label() {
            return t('composables.markdownFormat.subscript')
        },
        before: '~',
        after: '~',
    },
    superscript: {
        get label() {
            return t('composables.markdownFormat.superscript')
        },
        before: '^',
        after: '^',
    },
    smallCaps: {
        get label() {
            return t('composables.markdownFormat.smallCaps')
        },
        before: '[',
        after: ']{.smallcaps}',
    },
} satisfies Record<string, MarkdownFormat>

/** The text just outside `range`, `before` characters to its left and `after` to its right. */
function around(
    model: monaco.editor.ITextModel,
    range: monaco.IRange,
    before: number,
    after: number,
) {
    const start = model.modifyPosition(
        { lineNumber: range.startLineNumber, column: range.startColumn },
        -before,
    )
    const end = model.modifyPosition(
        { lineNumber: range.endLineNumber, column: range.endColumn },
        after,
    )
    return monaco.Range.fromPositions(start, end)
}

/**
 * Wraps each selection in the format's markers, or unwraps it when they already
 * surround it. The selections end on the same text, without the markers.
 */
export function applyMarkdownFormat(
    model: monaco.editor.ITextModel,
    selections: monaco.Selection[],
    format: MarkdownFormat,
) {
    const { before, after } = format
    const edits = selections.map((selection) => {
        const text = model.getValueInRange(selection)
        const outer = around(model, selection, before.length, after.length)
        const wrapped = model.getValueInRange(outer) === before + text + after
        return wrapped
            ? { range: outer, text, unwrap: true }
            : { range: selection, text: before + text + after, unwrap: false }
    })
    return model.pushEditOperations(
        selections,
        edits.map(({ range, text }) => ({ range, text })),
        (inverse) =>
            inverse.map(({ range }, i) => {
                if (edits[i].unwrap) return monaco.Selection.fromRange(monaco.Range.lift(range), 0)
                const start = model.modifyPosition(range.getStartPosition(), before.length)
                const end = model.modifyPosition(range.getEndPosition(), -after.length)
                return monaco.Selection.fromPositions(start, end)
            }),
    )
}

export type LineFormat = { label: string; prefix: string; existing: RegExp }

/** Prefixes for whole lines. `existing` is any marker the prefix replaces. */
export const LINE_FORMATS = {
    heading: {
        get label() {
            return t('composables.markdownFormat.heading')
        },
        prefix: '## ',
        existing: /^#{1,6}[ \t]+/,
    },
    bulletList: {
        get label() {
            return t('composables.markdownFormat.bulletList')
        },
        prefix: '- ',
        existing: /^(?:[-*+]|\d+[.)])[ \t]+/,
    },
} satisfies Record<string, LineFormat>

/** The lines each selection covers, leaving out a last line it only reaches the start of. */
function selectedLines(selections: monaco.Selection[]) {
    const lines = new Set<number>()
    for (const s of selections) {
        const last =
            s.endLineNumber > s.startLineNumber && s.endColumn === 1
                ? s.endLineNumber - 1
                : s.endLineNumber
        for (let line = s.startLineNumber; line <= last; line++) lines.add(line)
    }
    return [...lines].sort((a, b) => a - b)
}

/**
 * Starts every non-blank selected line with the format's prefix, replacing any
 * other marker of its kind, or removes it when every line already has it.
 * Indentation stays.
 */
export function applyLineFormat(
    model: monaco.editor.ITextModel,
    selections: monaco.Selection[],
    format: LineFormat,
) {
    const lines = selectedLines(selections).flatMap((lineNumber) => {
        const text = model.getLineContent(lineNumber)
        if (!text.trim()) return []
        const indent = /^[ \t]*/.exec(text)![0].length
        const marker = format.existing.exec(text.slice(indent))?.[0] ?? ''
        return [{ lineNumber, indent, marker }]
    })
    if (!lines.length) {
        // A blank line just takes the prefix.
        const at = selections[0].getPosition()
        return model.pushEditOperations(
            selections,
            [{ range: monaco.Range.fromPositions(at), text: format.prefix }],
            () => null,
        )
    }
    const remove = lines.every((l) => l.marker === format.prefix)
    return model.pushEditOperations(
        selections,
        lines.map(({ lineNumber, indent, marker }) => ({
            range: new monaco.Range(lineNumber, indent + 1, lineNumber, indent + 1 + marker.length),
            text: remove ? '' : format.prefix,
        })),
        () => null,
    )
}

/** A link around each selection, its text the selection; the url is selected next. */
export const LINK_SNIPPET = '[${1:${TM_SELECTED_TEXT:link text}}](${2:https://})$0'

/**
 * A block snippet padded onto lines of its own, with a blank line from the text
 * before it. Pandoc needs one before a heading, and a line right after a list
 * item would join it.
 */
export function blockSnippet(
    body: string,
    model: monaco.editor.ITextModel,
    start: monaco.IPosition,
    end: monaco.IPosition = start,
) {
    const before = model.getLineContent(start.lineNumber).slice(0, start.column - 1)
    const after = model.getLineContent(end.lineNumber).slice(end.column - 1)
    const above = start.lineNumber > 1 ? model.getLineContent(start.lineNumber - 1) : ''
    const below =
        end.lineNumber < model.getLineCount() ? model.getLineContent(end.lineNumber + 1) : ''
    const lead = before.trim() ? '\n\n' : above.trim() ? '\n' : ''
    const trail = after.trim() ? '\n\n' : below.trim() ? '\n' : ''
    return lead + body + trail
}

// Snippets as completions: typed at the start of a line below the front matter.
monaco.languages.registerCompletionItemProvider('markdown', {
    provideCompletionItems(model, position) {
        const word = model.getWordUntilPosition(position)
        const before = model.getLineContent(position.lineNumber).slice(0, word.startColumn - 1)
        const content = model.getValue()
        const front = frontMatterLines(content)
        if (before.trim() || (front && position.lineNumber <= front.end)) return { suggestions: [] }
        const start = { lineNumber: position.lineNumber, column: word.startColumn }
        const end = { lineNumber: position.lineNumber, column: word.endColumn }
        return {
            suggestions: snippetsFor(parseFrontMatter(content).kind).map((snippet) => ({
                label: snippet.prefix,
                kind: monaco.languages.CompletionItemKind.Snippet,
                detail: snippet.label,
                documentation: snippetText(snippet.body),
                insertText: blockSnippet(snippet.body, model, start, end),
                insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                range: monaco.Range.fromPositions(start, end),
            })),
        }
    },
})
