// Which words the resume editor spell checks, and where their underlines go.
import { describe, expect, it } from 'vitest'
import { wordsToCheck } from '../../src/shared/spellcheck'

const words = (content: string) => wordsToCheck(content).map((w) => w.word)

describe('blocks that are skipped', () => {
    it('skips the front matter', () => {
        expect(words('---\nname: Jane Dooe\n---\n\nbody')).toEqual(['body'])
    })

    it('checks a document without front matter from the first line', () => {
        expect(words('Jane Dooe')).toEqual(['Jane', 'Dooe'])
    })

    it('skips backtick and tilde fences', () => {
        expect(words('```ts\ncnost x\n```\nafter\n~~~\nwrods\n~~~\nend')).toEqual(['after', 'end'])
    })

    it('only closes a fence on the same marker, at least as long', () => {
        expect(words('````\n~~~\n```\ninside\n````\nafter')).toEqual(['after'])
    })
})

describe('text that is skipped within a line', () => {
    it('skips inline code', () => {
        expect(words('use `node_modules` and ``a `b` c`` here')).toEqual(['use', 'and', 'here'])
    })

    it('skips urls and emails', () => {
        expect(words('see https://acme.com/jobs www.acme.io jane@example.com ok')).toEqual([
            'see',
            'ok',
        ])
    })

    it('checks link text but not the target', () => {
        expect(words('[my site](https://exmple.com/pathh)')).toEqual(['my', 'site'])
    })

    it('skips pandoc attributes, commands, html tags and entities', () => {
        expect(words('[word]{.underline} \\newpage <br> <span class="x">hi</span> &amp;')).toEqual([
            'word',
            'hi',
        ])
    })
})

describe('words that are skipped', () => {
    it('skips acronyms and words with a capital after the first letter', () => {
        expect(words('Built AWS and TypeScript on iOS with Postgres')).toEqual([
            'Built',
            'and',
            'on',
            'with',
            'Postgres',
        ])
    })

    it('skips words with digits or underscores, without checking their letters', () => {
        expect(words('3rd place k8s snake_case done')).toEqual(['place', 'done'])
    })

    it('skips single letters', () => {
        expect(words('a b led I')).toEqual(['led'])
    })

    it('keeps apostrophes inside a word, straight or curly', () => {
        expect(words("don't won’t 'quoted'")).toEqual(["don't", 'won’t', 'quoted'])
    })
})

describe('positions', () => {
    it('gives 1-based lines and columns, end exclusive', () => {
        expect(wordsToCheck('one\n\n  two')).toEqual([
            { word: 'one', line: 1, column: 1, endColumn: 4 },
            { word: 'two', line: 3, column: 3, endColumn: 6 },
        ])
    })

    it('keeps columns after skipped text', () => {
        expect(wordsToCheck('`code` [x](https://a.io) teh')).toEqual([
            { word: 'teh', line: 1, column: 26, endColumn: 29 },
        ])
    })

    it('counts lines after front matter and CRLF endings', () => {
        expect(wordsToCheck('---\r\nid: x\r\n---\r\n\r\nteh')).toEqual([
            { word: 'teh', line: 5, column: 1, endColumn: 4 },
        ])
    })
})
