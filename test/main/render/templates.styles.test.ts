// The starter styles against the real pandoc and typst (templatesHarness.ts): snippets,
// style.typ contracts, declared settings, hand-written templates and the resume guide.
import { spawnSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { StyleSchemaOf } from '../../../src/main/render/renderDocument'
import { snippetsFor, snippetText } from '../../../src/shared/resumeSnippets'
import { STYLE_SETTINGS } from '../../../src/shared/styleSettings'
import {
    ROOT,
    TEMPLATES,
    exe,
    haveTools,
    folder,
    DOC,
    useTemplate,
    render,
    renderAsIs,
    LOOKS,
    setupTemplateTests,
} from './templatesHarness'

setupTemplateTests()

describe.skipIf(!haveTools)('typst templates', () => {
    describe.each(['resume', 'cover-letter'] as const)('%s snippets', (kind) => {
        it.each(snippetsFor(kind).map((s) => [s.id, s.body]))('%s renders', async (id, body) => {
            const text = snippetText(body)
            expect(text).not.toMatch(/\$|\{\d/)
            const result = await render(
                `---\nid: ${id}\nkind: ${kind}\nname: Jane\n---\n\nIntro line\n\n${text}\n\nAfter\n`,
            )
            expect(result).toMatchObject({ ok: true, pages: id === 'pageBreak' ? 2 : 1 })
        })
    })

    it('reads the job and project snippets as entries', () => {
        for (const id of ['job', 'project']) {
            const body = snippetsFor('resume').find((s) => s.id === id)!.body
            const { stdout } = spawnSync(
                exe('pandoc'),
                ['--to=typst', `--lua-filter=${path.join(TEMPLATES, 'two-weeks.lua')}`],
                { input: snippetText(body), encoding: 'utf8' },
            )
            expect(stdout).toContain('#entry(')
        }
    })

    it('takes a bare font size as points', async () => {
        expect(await render('---\nid: pt\nfont-size: 12\n---\n\nhi\n')).toMatchObject({ ok: true })
    })

    it('keeps typst special characters in an entry heading as text', async () => {
        const markdown = '### C# & $5 | Acme [Labs] | 2020 ]\n\n- item\n'
        const { stdout } = spawnSync(
            exe('pandoc'),
            ['--to=typst', `--lua-filter=${path.join(TEMPLATES, 'two-weeks.lua')}`],
            { input: markdown, encoding: 'utf8' },
        )
        expect(stdout).toContain(String.raw`#entry([C\# & \$5], ([Acme \[Labs\]],), [2020 \]])`)
        expect(await render(`---\nid: chars\n---\n\n${markdown}`)).toMatchObject({ ok: true })
    })

    describe('a trailing | in an entry heading (sc-418)', () => {
        const toTypst = (markdown: string) =>
            spawnSync(
                exe('pandoc'),
                ['--to=typst', `--lua-filter=${path.join(TEMPLATES, 'two-weeks.lua')}`],
                { input: markdown, encoding: 'utf8' },
            ).stdout

        it.each([
            ['### Title | Company |', '#entry([Title], ([Company],), [])'],
            ['### Title |', '#entry([Title], (), [])'],
            ['### Title | Company | City |', '#entry([Title], ([Company], [City]), [])'],
            // Only a trailing empty part means anything; leading or doubled ones are dropped as before.
            ['### | Title | Company', '#entry([Title], (), [Company])'],
            ['### Title || Company', '#entry([Title], (), [Company])'],
            ['### Title | Company', '#entry([Title], (), [Company])'],
        ])('%s reads as %s', (markdown, typst) => {
            expect(toTypst(`${markdown}\n`)).toContain(typst)
        })

        it.each(LOOKS)('%s renders an entry with an empty right side', async (look) => {
            const result = await render(
                '---\nid: pipe\n---\n\n### Engineer | Acme |\n\n- item\n',
                look,
            )
            expect(result).toMatchObject({ ok: true })
        })
    })

    describe('a style.typ', () => {
        it('reports a typst error by its file and line', async () => {
            await useTemplate(
                '#let entry(a, b, c) = a\n#let resume(..args) = {\n  nope\n}\n',
                'style.typ',
            )
            expect(await renderAsIs('---\nid: s\n---\n\nhi\n')).toMatchObject({
                ok: false,
                message: 'style.typ, line 3: unknown variable: nope',
                line: null,
                styleLine: 3,
            })
        })

        it("traces an error on a full template's literal line to that line (sc-318)", async () => {
            await useTemplate('#set page(paper: "us-letter")\n#let x = nope\n$body$\n')
            expect(await renderAsIs('---\nid: s\n---\n\nhi\n')).toMatchObject({
                ok: false,
                message: 'unknown variable: nope',
                line: null,
                styleLine: 2,
            })
        })

        it.each([
            ['#let resume(..args) = args.pos().last()\n', "style.typ doesn't define entry"],
            [
                '#let entry(a, b, c) = a\n#let resume(body) = body\n',
                'style.typ: unexpected argument: paper',
            ],
        ])('says when %j breaks the contract', async (style, message) => {
            await useTemplate(style, 'style.typ')
            expect(await renderAsIs('---\nid: s\n---\n\nhi\n')).toMatchObject({
                ok: false,
                message,
            })
        })

        it("says a `kind` changed away from the style's kind is the problem (sc-420)", async () => {
            await useTemplate(
                '#let entry(a, b, c) = a\n#let resume(..args) = args.pos().last()\n',
                'style.typ',
            )
            expect(await renderAsIs('---\nid: s\nkind: cover-letter\n---\n\nhi\n')).toMatchObject({
                ok: false,
                message:
                    "This document's style is for a resume, so `kind` must be `resume`. Change it back, " +
                    'or make a new cover letter from a cover letter template.',
                line: 3,
            })
        })

        it('says to add `kind` when a document without one meets a cover letter style (sc-420)', async () => {
            await useTemplate(
                '#let entry(a, b, c) = a\n#let cover-letter(..args) = args.pos().last()\n',
                'style.typ',
            )
            expect(await renderAsIs('---\nid: s\n---\n\nhi\n')).toMatchObject({
                ok: false,
                message:
                    "This document's style is for a cover letter, so `kind` must be `cover-letter`. " +
                    'Add `kind: cover-letter` to the settings block, or make a new resume from a resume template.',
                line: null,
            })
        })

        it("keeps the contract error when the other kind's name is only a prefix (sc-420)", async () => {
            await useTemplate('#let entry(a, b, c) = a\n#let resume-item(x) = x\n', 'style.typ')
            expect(await renderAsIs('---\nid: s\nkind: cover-letter\n---\n\nhi\n')).toMatchObject({
                ok: false,
                message: "style.typ doesn't define cover-letter",
            })
        })
    })

    describe('settings a style declares (sc-320)', () => {
        const ENTRY = '#let entry(a, b, c) = a\n'
        const SETTINGS = `#let settings = (
  gap: (type: "length", unit: "in", default: 0.25in, max: 1in),
  tint: (type: "color", default: rgb("#336699"), label: "Tint"),
  count: (type: "number", default: 2, min: 1, max: 5),
  boxed: (type: "boolean", default: false),
  title: (type: "choice", options: ("upper", (value: "as written", label: "As written")), default: "upper"),
  face: (type: "font", default: "Libertinus Serif"),
)
`
        const style = (asserts: string) =>
            `${ENTRY}${SETTINGS}#let resume(gap: 0.25in, tint: rgb("#336699"), count: 2, boxed: false, title: "upper", face: "Libertinus Serif", ..rest, body) = {\n${asserts}\n  body\n}\n`

        it.each(
            LOOKS.flatMap((look) =>
                (['resume', 'cover-letter'] as const).map((k) => [look, k] as const),
            ),
        )('%s %s declares every built-in setting', async (look, kind) => {
            const text = await readFile(
                path.join(TEMPLATES, 'starters', look, `${kind}.typ`),
                'utf8',
            )
            await useTemplate(text, 'style.typ')
            const schema = await StyleSchemaOf(DOC)
            expect(schema).toMatchObject({ kind: 'declared', skipped: [] })
            if (schema.kind !== 'declared') return
            expect(schema.settings.map((s) => s.key)).toEqual(STYLE_SETTINGS.map((s) => s.key))
            const caseDefault = schema.settings.find((s) => s.key === 'heading-case')!.default
            expect(caseDefault).toBe(
                look === 'classic' && kind === 'resume' ? 'upper' : 'as-written',
            )
        })

        it('reads the schema with real typst', async () => {
            await useTemplate(style(''), 'style.typ')
            expect(await StyleSchemaOf(DOC)).toMatchObject({
                kind: 'declared',
                skipped: [],
                settings: [
                    { key: 'gap', type: 'length', default: '0.25in', range: { max: 72 } },
                    { key: 'tint', label: 'Tint', default: '#336699' },
                    { key: 'count', default: '2', range: { min: 1, max: 5 } },
                    { key: 'boxed', default: 'false' },
                    {
                        key: 'title',
                        default: 'upper',
                        options: [
                            { value: 'upper', label: 'upper' },
                            { value: 'as written', label: 'As written' },
                        ],
                    },
                    { key: 'face', default: 'Libertinus Serif' },
                ],
            })
        })

        it('passes set values to the style as typst values', async () => {
            await useTemplate(
                style(
                    '  assert.eq(gap, 0.5in)\n  assert.eq(tint, rgb("#aabbcc"))\n  assert.eq(count, 3)\n' +
                        '  assert.eq(boxed, true)\n  assert.eq(title, "as written")\n' +
                        '  assert.eq(face, "Inter\\") #panic(\\"x")',
                ),
                'style.typ',
            )
            const result = await renderAsIs(
                '---\nid: d\ngap: 0.5in\ntint: "#AABBCC"\ncount: 3\nboxed: true\ntitle: as written\n' +
                    `face: 'Inter") #panic("x'\n---\n\nhi\n`,
            )
            expect(result).toMatchObject({ ok: true })
        })

        it('leaves an unset key to the style default', async () => {
            await useTemplate(style('  assert.eq(gap, 0.25in)\n  assert.eq(count, 2)'), 'style.typ')
            expect(await renderAsIs('---\nid: d\n---\n\nhi\n')).toMatchObject({ ok: true })
        })

        it('fails a value outside the schema on its line', async () => {
            await useTemplate(style(''), 'style.typ')
            expect(await renderAsIs('---\nid: d\ncount: 9\n---\n\nhi\n')).toMatchObject({
                ok: false,
                message: 'count must be a number from 1 to 5, not "9"',
                line: 3,
            })
        })

        it('skips a type the form does not know', async () => {
            await useTemplate(
                `${ENTRY}#let settings = (fill: (type: "gradient"), gap: (type: "length"))\n#let resume(..rest, body) = body\n`,
                'style.typ',
            )
            expect(await StyleSchemaOf(DOC)).toMatchObject({
                kind: 'declared',
                settings: [{ key: 'gap' }],
                skipped: ['fill: type "gradient" isn\'t one the form knows'],
            })
        })

        it("gives a schema that doesn't evaluate as its typst error", async () => {
            await useTemplate(`${ENTRY}#let settings = (\n  gap: nope,\n)\n`, 'style.typ')
            expect(await StyleSchemaOf(DOC)).toEqual({
                kind: 'error',
                message: 'style.typ, line 3: unknown variable: nope',
            })
        })

        it('is the built-in list for a style without settings or a full template', async () => {
            await useTemplate(`${ENTRY}#let resume(..rest, body) = body\n`, 'style.typ')
            expect(await StyleSchemaOf(DOC)).toEqual({ kind: 'fixed' })
            await useTemplate('$body$\n')
            expect(await StyleSchemaOf(DOC)).toEqual({ kind: 'fixed' })
        })
    })

    describe("a document's own template", () => {
        const text = '---\nid: u\nname: Jane\n---\n\nhi\n'

        it('renders one written by hand', async () => {
            await useTemplate('#set text(font: "Libertinus Serif")\n$body$\n')
            expect(await renderAsIs(text)).toMatchObject({ ok: true, pages: 1 })
        })

        it('reads a file beside the document', async () => {
            await writeFile(path.join(folder, DOC, 'note.txt'), 'beside')
            await useTemplate('#read("note.txt")\n$body$\n')
            expect(await renderAsIs(text)).toMatchObject({ ok: true })
        })

        it("can't read a file outside the document's folder", async () => {
            await writeFile(path.join(folder, 'secret.txt'), 'secret')
            await useTemplate('#read("../secret.txt")\n$body$\n')
            const result = await renderAsIs(text)
            expect(result).toMatchObject({ ok: false })
            if (!result.ok) expect(result.message).toContain('escape the project root')
        })

        it("can't download a typst package", async () => {
            await useTemplate('#import "@preview/example:0.1.0": *\n$body$\n')
            const result = await renderAsIs(text)
            expect(result).toMatchObject({ ok: false })
            if (!result.ok) expect(result.message).toContain('failed to download package')
        })

        it("sets the user's own font from .fonts", async () => {
            const fonts = path.join(folder, '.fonts')
            await mkdir(fonts, { recursive: true })
            await writeFile(
                path.join(fonts, 'Mine.ttf'),
                await readFile(path.join(TEMPLATES, 'fonts', 'SourceSans3-Regular.ttf')),
            )
            await useTemplate('#set text(font: "Source Sans 3")\n$body$\n')
            expect(await renderAsIs(text)).toMatchObject({ ok: true, pages: 1 })
        })
    })

    it('passes no contact items for a name without contact details', async () => {
        await useTemplate(
            '#let entry(a, b, c) = a\n#let resume(contact: (), ..rest, body) = {\n  assert.eq(contact, ())\n  body\n}\n',
            'style.typ',
        )
        expect(await renderAsIs('---\nid: c\nname: Jane\n---\n\nhi\n')).toMatchObject({ ok: true })
    })

    describe('the resume guide (sc-299)', () => {
        /** The guide's fenced blocks in `lang`. */
        async function blocks(lang: string) {
            const guide = await readFile(path.join(ROOT, 'src/assets/resume-guide.md'), 'utf8')
            return [...guide.matchAll(/^```(\w+)\n([\s\S]*?)^```$/gm)]
                .filter((m) => m[1] === lang)
                .map((m) => m[2]!)
        }

        it('renders its example style with its example document', async () => {
            const style = (await blocks('typst')).find((b) => b.includes('#let resume('))!
            const document = (await blocks('markdown')).find((b) => b.includes('gap: 0.3in'))!
            await useTemplate(style, 'style.typ')
            expect(await StyleSchemaOf(DOC)).toMatchObject({
                kind: 'declared',
                skipped: [],
                settings: [
                    { key: 'accent' },
                    { key: 'gap', label: 'Space above sections', group: 'Spacing' },
                ],
            })
            expect(await renderAsIs(document)).toMatchObject({ ok: true, pages: 1 })
        })

        it('declares its settings example without skips', async () => {
            const example = (await blocks('typst')).find((b) => !b.includes('#let resume('))!
            await useTemplate(
                `${example}#let entry(a, b, c) = a\n#let resume(..rest, body) = body\n`,
                'style.typ',
            )
            expect(await StyleSchemaOf(DOC)).toMatchObject({ kind: 'declared', skipped: [] })
        })

        it('renders its markdown and front matter examples with a starter', async () => {
            const examples = [
                ...(await blocks('yaml')).map((b) => `${b}\nhi\n`),
                ...(await blocks('markdown')).filter((b) => !b.includes('![')),
            ]
            expect(examples.length).toBeGreaterThan(2)
            for (const example of examples)
                expect(await render(example)).toMatchObject({ ok: true })
        })
    })
})
