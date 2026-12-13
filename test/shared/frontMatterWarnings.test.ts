// Front matter keys that do nothing, and taking a style's settings out (sc-416).
import { describe, expect, it } from 'vitest'
import {
    frontMatterWarnings,
    styleSettingKeys,
    withoutSettings,
} from '../../src/shared/frontMatterWarnings'
import { starterContent, starterProfile } from '../../src/shared/documentStarters'
import { STYLE_SETTINGS, type StyleSchema } from '../../src/shared/styleSettings'

const doc = (...lines: string[]) => ['---', ...lines, '---', '', '# Jane', ''].join('\n')

const DECLARED: StyleSchema = {
    kind: 'declared',
    settings: [{ key: 'gap', group: 'Settings', label: 'Gap', type: 'length' }],
    skipped: [],
}

describe('frontMatterWarnings', () => {
    it('warns on a key no style reads, at its line', () => {
        const text = doc('kind: resume', 'acccent: "#336699"')
        expect(frontMatterWarnings(text, { kind: 'fixed' })).toEqual([
            { key: 'acccent', line: 3, message: "acccent isn't a setting this style uses" },
        ])
    })

    it('finds a quoted key at its line', () => {
        const text = doc('kind: resume', "'margin':", '"acccent": x')
        expect(frontMatterWarnings(text, { kind: 'fixed' })).toMatchObject([
            { key: 'margin', line: 3 },
            { key: 'acccent', line: 4 },
        ])
    })

    it('takes app keys, built-in keys and the declared ones', () => {
        const text = doc(
            'id: x',
            'kind: cover-letter',
            'name: Jane',
            'job-title: Engineer',
            'forkedFrom: abc',
            'max-pages: 2',
            'accent: "#336699"',
            'gap: 0.2in',
        )
        expect(frontMatterWarnings(text, DECLARED)).toEqual([])
    })

    it("warns on a key the previous style declared and this one doesn't", () => {
        expect(frontMatterWarnings(doc('gap: 0.2in'), { kind: 'fixed' })).toMatchObject([
            { key: 'gap' },
        ])
    })

    it("doesn't call keys unknown until the schema is known", () => {
        const text = doc('gap: 0.2in')
        expect(frontMatterWarnings(text, null)).toEqual([])
        expect(frontMatterWarnings(text, { kind: 'error', message: 'nope' })).toEqual([])
    })

    it('warns on an unquoted color, which YAML reads as a comment, with the quoting hint', () => {
        expect(frontMatterWarnings(doc('kind: resume', 'accent: #1f4e79'), null)).toEqual([
            {
                key: 'accent',
                line: 3,
                message:
                    'accent has no value, so it does nothing. Put quotes around a color, like accent: "#1f4e79"',
            },
        ])
    })

    it('warns on another empty setting without the color hint', () => {
        expect(frontMatterWarnings(doc('margin:', 'gap: ""'), DECLARED)).toEqual([
            { key: 'margin', line: 2, message: 'margin has no value, so it does nothing' },
            { key: 'gap', line: 3, message: 'gap has no value, so it does nothing' },
        ])
    })

    it('has nothing to say about a block that does not parse, or none', () => {
        expect(frontMatterWarnings(doc('title: [open'), { kind: 'fixed' })).toEqual([])
        expect(frontMatterWarnings('# Jane\n', { kind: 'fixed' })).toEqual([])
    })

    it('finds nothing in the starters', () => {
        for (const kind of ['resume', 'cover-letter'] as const)
            expect(
                frontMatterWarnings(starterContent(kind, 'x', starterProfile(null)), {
                    kind: 'fixed',
                }),
            ).toEqual([])
    })
})

describe('the starters', () => {
    it('have no commented settings block', () => {
        for (const kind of ['resume', 'cover-letter'] as const) {
            const text = starterContent(kind, 'x', starterProfile(null))
            expect(text).not.toMatch(/^# (paper|margin|font-size|accent):/m)
        }
    })
})

describe('styleSettingKeys', () => {
    it("is the form's keys without the page limit", () => {
        expect(styleSettingKeys({ kind: 'fixed' })).toEqual(STYLE_SETTINGS.map((s) => s.key))
        expect(styleSettingKeys(DECLARED)).toEqual(['gap'])
        expect(styleSettingKeys({ kind: 'error', message: 'x' })).toEqual([])
    })
})

describe('withoutSettings', () => {
    it('removes the keys, keeping every other line and comment', () => {
        const text = doc(
            'kind: resume',
            '# my paper',
            'paper: a4',
            'accent: "#336699"',
            'max-pages: 2',
        )
        expect(withoutSettings(text, ['paper', 'accent', 'margin'])).toBe(
            doc('kind: resume', '# my paper', 'max-pages: 2'),
        )
    })

    it('is unchanged with none set, and null when the block does not parse', () => {
        const text = doc('kind: resume')
        expect(withoutSettings(text, ['paper'])).toBe(text)
        expect(withoutSettings(doc('title: [open'), ['paper'])).toBeNull()
    })
})
