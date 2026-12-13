// The Style tab's typst highlighting, through Monaco's own tokenizer.
import { describe, expect, it, vi } from 'vitest'

// Monaco's theme service reads matchMedia when it starts.
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }))
const { monaco } = await import('../../../src/composables/monaco')
const { TYPST_LANGUAGE } = await import('../../../src/composables/typstLanguage')

/**
 * The token type (without the `.typst` postfix) at the `nth` occurrence of
 * `needle` in `source`. Monaco merges neighbors of one type, so pieces are
 * looked up by position rather than compared as a list.
 */
function typeAt(source: string, needle: string, nth = 0): string {
    let index = -1
    for (let i = 0; i <= nth; i++) index = source.indexOf(needle, index + 1)
    if (index === -1) throw new Error(`"${needle}" not in source`)
    const before = source.slice(0, index).split('\n')
    const line = monaco.editor.tokenize(source, TYPST_LANGUAGE)[before.length - 1]
    const column = before.at(-1)!.length
    const token = line.findLast((t) => t.offset <= column)!
    return token.type.replace(/\.typst$/, '')
}

describe('typst highlighting', () => {
    it('colors line and block comments, across lines', () => {
        expect(typeAt('text // a note', 'a note')).toBe('comment')
        const block = '/* one\ntwo */ text'
        expect(typeAt(block, 'two')).toBe('comment')
        expect(typeAt(block, 'text')).toBe('')
    })

    it('colors strings and their escapes', () => {
        const source = '#let s = "a\\"b"'
        expect(typeAt(source, 'a')).toBe('string')
        expect(typeAt(source, '\\"')).toBe('string.escape')
        expect(typeAt(source, 'b')).toBe('string')
    })

    it('colors keywords and constants in code, not in markup', () => {
        expect(typeAt('#set text(size: 10pt) if true', 'set')).toBe('keyword')
        expect(typeAt('#show heading: it => it', 'it =>')).toBe('')
        expect(typeAt('#let x = none', 'none')).toBe('constant')
        expect(typeAt('Show me if you can', 'if')).toBe('')
    })

    it('colors numbers with their units', () => {
        expect(typeAt('#set page(margin: 1.5cm)', '1.5cm')).toBe('number')
        expect(typeAt('#let w = 50%', '%')).toBe('number')
    })

    it('colors a # call and its content block, then returns to markup', () => {
        const source = '#strong[Hi] there'
        expect(typeAt(source, '#strong')).toBe('variable')
        expect(typeAt(source, '[')).toBe('delimiter.bracket')
        expect(typeAt(source, 'Hi')).toBe('')
        expect(typeAt(source, ']')).toBe('delimiter.bracket')
        expect(typeAt(source, 'there')).toBe('')
        expect(typeAt('#text(fill: rgb("#333"))', 'rgb')).toBe('variable')
        expect(typeAt('#text(fill: red)', 'fill')).toBe('')
    })

    it('ends a statement at the end of its line, but not inside brackets', () => {
        const source = '#let f(x) = {\n  let y = x\n}\nlet me'
        expect(typeAt(source, 'let', 1)).toBe('keyword')
        expect(typeAt(source, '}')).toBe('delimiter.curly')
        expect(typeAt(source, 'let', 2)).toBe('')
        expect(typeAt('#set text(size: 10pt)\nlet me', 'let')).toBe('')
    })

    it('colors $ math in markup and code', () => {
        const source = 'area $pi r^2$ here'
        expect(typeAt(source, '$')).toBe('type.math')
        expect(typeAt(source, 'r^2')).toBe('type.math')
        expect(typeAt(source, 'here')).toBe('')
        expect(typeAt('#let m = $x$', 'x')).toBe('type.math')
    })

    it('colors headings, labels, references and raw text', () => {
        expect(typeAt('== Experience', '==')).toBe('keyword')
        expect(typeAt('See @intro', '@intro')).toBe('tag')
        expect(typeAt('= Intro <intro>', '<intro>')).toBe('tag')
        expect(typeAt('Run `npm ci` first', 'npm')).toBe('string')
        expect(typeAt('Run `npm ci` first', 'first')).toBe('')
    })

    it('reads a pandoc template variable as math, as typst would', () => {
        expect(typeAt('#let title = [$title$]', 'title', 1)).toBe('type.math')
    })

    it('is the language of a .typ file', () => {
        const uri = monaco.Uri.file('/style.typ')
        const model = monaco.editor.createModel('', undefined, uri)
        expect(model.getLanguageId()).toBe(TYPST_LANGUAGE)
        model.dispose()
    })
})
