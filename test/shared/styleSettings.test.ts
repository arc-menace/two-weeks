// The Style form's settings (sc-319, sc-320): which typed values the render takes,
// how a value is written into the front matter and how it reads back, and the
// settings a style declares.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { formatLocale, initLocale } from '../../src/i18n'
import { RESUME_SNIPPETS } from '../../src/shared/resumeSnippets'
import {
    declaredValues,
    schemaFrom,
    STYLE_SETTINGS,
    settingDefault,
    settingProblem,
    settingValue,
    yamlValue,
} from '../../src/shared/styleSettings'

const setting = (key: string) => STYLE_SETTINGS.find((s) => s.key === key)!
const MARGIN_HINT = 'A length up to 2in, like 0.75in, 2cm or 15mm'
const SIZE_HINT = 'From 7 to 16pt, like 11pt'

describe('settingProblem', () => {
    it.each(['2in', '0.75in', '5cm', '50mm', '144pt', '0in', '.5in', '1 cm'])(
        'takes a margin of %s',
        (value) => expect(settingProblem(setting('margin'), value)).toBeNull(),
    )

    it.each(['2.1in', '5.5cm', '51mm', '145pt'])('refuses a margin past its unit: %s', (value) =>
        expect(settingProblem(setting('margin'), value)).toBe(MARGIN_HINT),
    )

    it.each(['0', '1', '1px', 'wide', '-1in', ''])('refuses a margin of "%s"', (value) =>
        expect(settingProblem(setting('margin'), value)).toBe(MARGIN_HINT),
    )

    it('reads a bare font size as pt', () => {
        expect(settingProblem(setting('font-size'), '11')).toBeNull()
        expect(settingProblem(setting('font-size'), '17')).toBe(SIZE_HINT)
    })

    it('keeps the font size from 7 to 16pt', () => {
        expect(settingProblem(setting('font-size'), '7pt')).toBeNull()
        expect(settingProblem(setting('font-size'), '16pt')).toBeNull()
        expect(settingProblem(setting('font-size'), '6.5pt')).toBe(SIZE_HINT)
        expect(settingProblem(setting('font-size'), '16.5pt')).toBe(SIZE_HINT)
    })

    it('refuses a font size in another unit', () => {
        expect(settingProblem(setting('font-size'), '0.2in')).toBe(SIZE_HINT)
    })

    it.each(['#1f4e79', '#1F4E79', '#000000'])('takes the color %s', (value) =>
        expect(settingProblem(setting('accent'), value)).toBeNull(),
    )

    it.each(['#abc', '1f4e79', '#1f4e7g', 'navy', '#1f4e790'])('refuses the color %s', (value) =>
        expect(settingProblem(setting('accent'), value)).toBe('A hex color like #1f4e79'),
    )

    it('checks a built-in picked value as two-weeks.lua does (sc-532)', () => {
        expect(settingProblem(setting('paper'), 'A4')).toBeNull()
        expect(settingProblem(setting('paper'), 'legal')).toBe('letter or a4')
        expect(settingProblem(setting('heading-rule'), 'True')).toBe('True or false')
        expect(settingProblem(setting('font'), 'Comic Sans')).toBeNull()
        expect(settingProblem(setting('font'), 'x'.repeat(101))).toBe(
            'A font family name, like Libertinus Serif',
        )
    })

    it("lists a choice's options in en-US on any format locale, as two-weeks.lua does (sc-702)", () => {
        const before = formatLocale()
        initLocale('en-GB')
        try {
            expect(settingProblem(setting('line-spacing'), 'loose')).toBe(
                'tight, normal, or relaxed',
            )
            const declared = schemaFrom({ x: { type: 'choice', options: ['a', 'b', 'c'] } })
            expect(declared).toMatchObject({ settings: [{ hint: 'a, b, or c' }] })
        } finally {
            initLocale(before)
        }
    })
})

describe('yamlValue', () => {
    it('leaves a plain word or length bare', () => {
        expect(yamlValue(setting('paper'), 'a4')).toBe('a4')
        expect(yamlValue(setting('margin'), '0.75in')).toBe('0.75in')
        expect(yamlValue(setting('font'), 'Source Sans 3')).toBe('Source Sans 3')
        expect(yamlValue(setting('heading-case'), 'as-written')).toBe('as-written')
    })

    it('leaves a number bare', () => {
        expect(yamlValue(setting('font-size'), '11')).toBe('11')
    })

    it('quotes a color, so # is not a comment', () => {
        expect(yamlValue(setting('accent'), '#336699')).toBe('"#336699"')
    })

    it.each(['|', '·', '•'])('quotes the separator %s', (value) =>
        expect(yamlValue(setting('contact-separator'), value)).toBe(`"${value}"`),
    )

    it.each(['yes', 'true', 'No', 'null', '~'])(
        'quotes %s, which YAML reads as a non-string',
        (value) => expect(yamlValue(setting('font'), value)).toBe(`"${value}"`),
    )

    it('quotes a value with spaces around it', () => {
        expect(yamlValue(setting('font'), ' Inter')).toBe('" Inter"')
    })

    it('leaves a boolean setting bare', () => {
        expect(yamlValue(setting('heading-rule'), 'false')).toBe('false')
        expect(yamlValue(setting('heading-rule'), 'true')).toBe('true')
    })
})

describe('settingValue', () => {
    it('trims a string', () => {
        expect(settingValue({ paper: ' a4 ' }, 'paper')).toBe('a4')
    })

    it('shows a number or boolean as text', () => {
        expect(settingValue({ 'font-size': 11 }, 'font-size')).toBe('11')
        expect(settingValue({ 'heading-rule': false }, 'heading-rule')).toBe('false')
    })

    it('is empty for an object, a list, null, a missing key or no front matter', () => {
        expect(settingValue({ font: { name: 'Inter' } }, 'font')).toBe('')
        expect(settingValue({ font: ['Inter'] }, 'font')).toBe('')
        expect(settingValue({ font: null }, 'font')).toBe('')
        expect(settingValue({}, 'font')).toBe('')
        expect(settingValue(null, 'font')).toBe('')
    })
})

describe('settingDefault', () => {
    it('is the same for both kinds when one value', () => {
        expect(settingDefault(setting('paper'), 'resume')).toBe('letter')
        expect(settingDefault(setting('accent'), 'cover-letter')).toBe('#1f4e79')
    })

    it('follows the kind when it has one per kind', () => {
        expect(settingDefault(setting('margin'), 'resume')).toBe('0.6in')
        expect(settingDefault(setting('margin'), 'cover-letter')).toBe('1in')
        expect(settingDefault(setting('font-size'), 'resume')).toBe('10.5pt')
        expect(settingDefault(setting('font-size'), 'cover-letter')).toBe('11pt')
    })

    it('is null when the style decides', () => {
        expect(settingDefault(setting('font'), 'resume')).toBeNull()
        expect(settingDefault(setting('line-spacing'), 'cover-letter')).toBeNull()
    })
})

/** A declared setting as the schema query hands it over. */
function declared(entries: Record<string, unknown>) {
    const schema = schemaFrom(entries)
    if (schema.kind !== 'declared') throw new Error(`not declared: ${schema.kind}`)
    return schema
}
const only = (entry: Record<string, unknown>) => declared({ x: entry }).settings[0]!

describe('schemaFrom', () => {
    it('is the built-in list for a style without settings', () => {
        expect(schemaFrom(null)).toEqual({ kind: 'fixed' })
    })

    it('is an error when settings is not a dictionary', () => {
        expect(schemaFrom([1])).toEqual({
            kind: 'error',
            message: 'settings in style.typ must be a dictionary',
        })
        expect(schemaFrom('x')).toMatchObject({ kind: 'error' })
    })

    it('keeps the order the style declares', () => {
        const keys = declared({
            b: { type: 'font' },
            a: { type: 'boolean' },
        }).settings.map((s) => s.key)
        expect(keys).toEqual(['b', 'a'])
    })

    it('reads a color with its default', () => {
        expect(
            only({ type: 'color', default: { color: '#1f4e79' }, label: 'Accent' }),
        ).toMatchObject({
            type: 'color',
            label: 'Accent',
            default: '#1f4e79',
            group: 'Settings',
        })
    })

    it('labels a setting by its key when it has no label', () => {
        expect(declared({ 'rule-width': { type: 'font' } }).settings[0]!.label).toBe('Rule width')
    })

    it('reads a choice, its default only when an option', () => {
        expect(
            only({ type: 'choice', options: ['upper', 'as written'], default: 'upper' }),
        ).toMatchObject({
            options: [
                { value: 'upper', label: 'upper' },
                { value: 'as written', label: 'as written' },
            ],
            default: 'upper',
        })
        expect(only({ type: 'choice', options: ['a'], default: 'b' }).default).toBeUndefined()
    })

    it('shows a choice option by its label, keeping its value (sc-650)', () => {
        expect(
            only({
                type: 'choice',
                options: [{ value: 'upper', label: 'All caps' }, 'as written', { value: 'x' }],
                default: 'upper',
            }),
        ).toMatchObject({
            options: [
                { value: 'upper', label: 'All caps' },
                { value: 'as written', label: 'as written' },
                { value: 'x', label: 'x' },
            ],
            default: 'upper',
            hint: 'upper, as written, or x',
        })
    })

    it.each([
        [[{ label: 'No value' }]],
        [[{ value: ' ' }]],
        [['  ']],
        [[{ value: 3 }]],
        [['a', 4]],
    ])('skips choice options %j (sc-650)', (options) => {
        expect(declared({ x: { type: 'choice', options } }).skipped).toEqual([
            'x: its options must be a list of text, or of dictionaries with a value',
        ])
    })

    it.each([
        [['upper', 'upper']],
        [['upper', { value: 'upper', label: 'All caps' }]],
        [['upper', 'upper ']],
        [[{ value: ' upper' }, 'upper']],
    ])('skips choice options %j that repeat a value, once trimmed (sc-701, sc-721)', (options) => {
        expect(declared({ x: { type: 'choice', options } }).skipped).toEqual([
            'x: two of its options have the value "upper"',
        ])
    })

    it('trims option values, so the value the form writes is one of them (sc-721)', () => {
        const setting = only({
            type: 'choice',
            options: ['upper ', { value: ' as written', label: 'As written' }],
            default: 'upper ',
        })
        expect(setting.options).toEqual([
            { value: 'upper', label: 'upper' },
            { value: 'as written', label: 'As written' },
        ])
        expect(setting.default).toBe('upper')
        expect(settingProblem(setting, settingValue({ x: 'upper ' }, 'x'))).toBeNull()
    })

    it('keeps options whose values differ only in case', () => {
        expect(only({ type: 'choice', options: ['Upper', 'upper'] }).options).toHaveLength(2)
    })

    it('shows a length in its unit, with its range in the hint', () => {
        const gap = only({
            type: 'length',
            unit: 'in',
            default: { length: 43.199999999999996 },
            min: { length: 0 },
            max: { length: 144 },
        })
        expect(gap).toMatchObject({ default: '0.6in', bareUnit: 'in', range: { min: 0, max: 144 } })
        expect(gap.hint).toBe('A length from 0in to 2in, like 0.6in')
    })

    it('reads a number with its range', () => {
        expect(only({ type: 'number', default: 1.5, min: 1, max: 3 })).toMatchObject({
            default: '1.5',
            range: { min: 1, max: 3 },
            hint: 'A number from 1 to 3',
        })
    })

    it('reads a boolean', () => {
        expect(only({ type: 'boolean', default: false })).toMatchObject({
            default: 'false',
            options: [
                { value: 'true', label: 'On' },
                { value: 'false', label: 'Off' },
            ],
        })
    })

    it('skips what it cannot show, with why', () => {
        expect(
            declared({
                fill: { type: 'gradient' },
                plain: { default: 1 },
                bad: 5,
                Caps: { type: 'font' },
                name: { type: 'font' },
                'max-pages': { type: 'number' },
                cases: { type: 'choice', options: [] },
            }),
        ).toEqual({
            kind: 'declared',
            settings: [],
            skipped: [
                'fill: type "gradient" isn\'t one the form knows',
                'plain: it has no type',
                "bad: it isn't a dictionary",
                'Caps: use lowercase letters, digits and -',
                'name: the app sets it',
                'max-pages: the app sets it',
                'cases: its options must be a list of text, or of dictionaries with a value',
            ],
        })
    })

    it('keeps the built-in control for a built-in key, with the style default', () => {
        const { settings } = declared({
            'heading-case': { type: 'choice', options: ['upper', 'small'], default: 'upper' },
            margin: { type: 'length', default: { length: 1 } },
            'name-align': { type: 'choice', default: 'right' },
        })
        expect(settings[0]).toEqual({ ...setting('heading-case'), default: 'upper' })
        expect(settings[1]).toBe(setting('margin'))
        expect(settings[2]).toBe(setting('name-align'))
    })
})

describe('declaredValues', () => {
    const { settings } = declared({
        gap: { type: 'length', unit: 'in', max: { length: 72 } },
        tint: { type: 'color' },
        count: { type: 'number', min: 1 },
        boxed: { type: 'boolean' },
        title: { type: 'choice', options: ['upper', 'as written'] },
        face: { type: 'font' },
        'heading-case': { type: 'choice', options: ['upper'] },
    })

    it('turns set values into data, lengths in pt and colors tagged', () => {
        expect(
            declaredValues(settings, {
                gap: '0.5',
                tint: '#AABBCC',
                count: 3,
                boxed: false,
                title: 'as written',
                face: 'Inter") #panic(',
            }),
        ).toEqual({
            values: {
                gap: { length: 36 },
                tint: { color: '#aabbcc' },
                count: 3,
                boxed: false,
                title: 'as written',
                face: 'Inter") #panic(',
            },
        })
    })

    it('leaves out unset keys and the built-in ones two-weeks.lua passes', () => {
        expect(declaredValues(settings, { 'heading-case': 'upper', gap: '' })).toEqual({
            values: {},
        })
    })

    it.each([
        ['gap', '2in', 'gap must be a length up to 1in, like 1in, not "2in"'],
        ['tint', 'red', 'tint must be a hex color like #1f4e79, not "red"'],
        ['count', '0', 'count must be a number of at least 1, not "0"'],
        ['boxed', 'yes', 'boxed must be true or false, not "yes"'],
        ['title', 'lower', 'title must be upper or as written, not "lower"'],
    ])('refuses a bad %s with the render message', (key, value, message) => {
        expect(declaredValues(settings, { [key]: value })).toEqual({ key, message })
    })
})

describe('the resume guide (sc-299)', () => {
    const guide = readFileSync(new URL('../../src/assets/resume-guide.md', import.meta.url), 'utf8')

    it('names every built-in setting with its options', () => {
        for (const s of STYLE_SETTINGS) {
            expect(guide).toContain(`\`${s.key}\``)
            for (const o of s.options ?? []) expect(guide).toContain(o.value)
        }
    })

    it('names every snippet prefix', () => {
        for (const s of RESUME_SNIPPETS) expect(guide).toContain(`\`${s.prefix}\``)
    })
})
