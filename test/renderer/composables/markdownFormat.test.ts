// The resume editor's formatting buttons over a real Monaco model.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as Monaco from 'monaco-editor/editor/editor.api'

// Monaco's theme service reads matchMedia when it starts.
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }))
const { monaco } = await import('../../../src/composables/monaco')
const { applyLineFormat, applyMarkdownFormat, blockSnippet, LINE_FORMATS, MARKDOWN_FORMATS } =
    await import('../../../src/composables/markdownFormat')

const { bold, italic, underline, superscript } = MARKDOWN_FORMATS
const { heading, bulletList } = LINE_FORMATS

let model: Monaco.editor.ITextModel

beforeEach(() => {
    model = monaco.editor.createModel('', 'markdown')
})

afterEach(() => model.dispose())

const select = (line: number, start: number, endLine: number, end: number) =>
    new monaco.Selection(line, start, endLine, end)

const selected = (selections: Monaco.Selection[] | null) =>
    selections!.map((s) => model.getValueInRange(s))

describe('wrapping', () => {
    it('wraps the selection and keeps the text selected', () => {
        model.setValue('hello world')

        const after = applyMarkdownFormat(model, [select(1, 1, 1, 6)], bold)

        expect(model.getValue()).toBe('**hello** world')
        expect(selected(after)).toEqual(['hello'])
    })

    it('inserts the pair with the cursor between when nothing is selected', () => {
        model.setValue('hello')

        const after = applyMarkdownFormat(model, [select(1, 6, 1, 6)], underline)

        expect(model.getValue()).toBe('hello[]{.underline}')
        expect(after![0].isEmpty()).toBe(true)
        expect(after![0].getStartPosition()).toEqual(new monaco.Position(1, 7))
    })

    it('wraps a selection across lines', () => {
        model.setValue('ab\ncd')

        const after = applyMarkdownFormat(model, [select(1, 2, 2, 2)], superscript)

        expect(model.getValue()).toBe('a^b\nc^d')
        expect(selected(after)).toEqual(['b\nc'])
    })

    it('wraps every selection', () => {
        model.setValue('abc')

        const after = applyMarkdownFormat(model, [select(1, 1, 1, 2), select(1, 3, 1, 4)], italic)

        expect(model.getValue()).toBe('*a*b*c*')
        expect(selected(after)).toEqual(['a', 'c'])
    })
})

describe('unwrapping', () => {
    it('removes the markers from text already wrapped in them', () => {
        model.setValue('**hello** world')

        const after = applyMarkdownFormat(model, [select(1, 3, 1, 8)], bold)

        expect(model.getValue()).toBe('hello world')
        expect(selected(after)).toEqual(['hello'])
    })

    it('wraps text at the start of the document rather than reading it as wrapped', () => {
        model.setValue('hello**')

        applyMarkdownFormat(model, [select(1, 1, 1, 6)], bold)

        expect(model.getValue()).toBe('**hello****')
    })

    it('is one undo step', () => {
        model.setValue('hello')

        applyMarkdownFormat(model, [select(1, 1, 1, 6)], bold)
        void model.undo()

        expect(model.getValue()).toBe('hello')
    })
})

describe('line formats', () => {
    it('prefixes every non-blank selected line, keeping indentation', () => {
        model.setValue('a\n\n  b\nc')

        applyLineFormat(model, [select(1, 1, 3, 2)], bulletList)

        expect(model.getValue()).toBe('- a\n\n  - b\nc')
    })

    it('leaves out a last line the selection only reaches the start of', () => {
        model.setValue('a\nb')

        applyLineFormat(model, [select(1, 1, 2, 1)], heading)

        expect(model.getValue()).toBe('## a\nb')
    })

    it('replaces another marker of its kind', () => {
        model.setValue('### a\n* b\n1. c')

        applyLineFormat(model, [select(1, 1, 1, 1)], heading)
        applyLineFormat(model, [select(2, 1, 3, 1), select(3, 1, 3, 1)], bulletList)

        expect(model.getValue()).toBe('## a\n- b\n- c')
    })

    it('removes the prefix when every line has it', () => {
        model.setValue('- a\n- b')

        applyLineFormat(model, [select(1, 1, 2, 4)], bulletList)

        expect(model.getValue()).toBe('a\nb')
    })

    it('adds it to every line when only some have it', () => {
        model.setValue('- a\nb')

        applyLineFormat(model, [select(1, 1, 2, 2)], bulletList)

        expect(model.getValue()).toBe('- a\n- b')
    })

    it('puts it at the cursor on a blank line', () => {
        model.setValue('')

        applyLineFormat(model, [select(1, 1, 1, 1)], heading)

        expect(model.getValue()).toBe('## ')
    })
})

describe('blockSnippet', () => {
    const at = (line: number, column: number) => ({ lineNumber: line, column })

    it('adds nothing on an empty line between blank ones', () => {
        model.setValue('\n\n')

        expect(blockSnippet('X', model, at(2, 1))).toBe('X')
    })

    it('leaves a blank line after text above and before text below', () => {
        model.setValue('- item\n\nnext')

        expect(blockSnippet('X', model, at(2, 1))).toBe('\nX\n')
    })

    it('starts new lines mid-line', () => {
        model.setValue('ab')

        expect(blockSnippet('X', model, at(1, 2))).toBe('\n\nX\n\n')
    })
})
