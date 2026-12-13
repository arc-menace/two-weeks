// The starter styles against the real pandoc and typst (templatesHarness.ts): each
// starter and sample renders to one page, and a bad setting or typst error fails on its line.
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { starterContent } from '../../../src/shared/documentStarters'
import {
    exe,
    TEMPLATES,
    haveTools,
    fixture,
    withSetting,
    pdfText,
    render,
    LOOKS,
    setupTemplateTests,
} from './templatesHarness'

setupTemplateTests()

describe.skipIf(!haveTools)('typst templates', () => {
    describe.each(
        LOOKS.flatMap((look) =>
            (['resume', 'cover-letter'] as const).map((kind) => [look, kind] as const),
        ),
    )('%s starter %s', (look, kind) => {
        const blank = { name: null, email: null, phone: null, location: null, links: [] }
        const full = {
            name: 'Jane: Doe',
            email: 'jane@example.com',
            phone: '555',
            location: 'Denver, CO',
            links: [
                { label: '', url: 'https://github.com/jane' },
                { label: 'Site', url: 'https://jane.dev' },
            ],
        }
        it.each([
            ['placeholders', blank],
            ['a profile', full],
        ])('renders to one page with %s', async (_, profile) => {
            const result = await render(starterContent(kind, 'starter', profile), look)
            expect(result).toMatchObject({ ok: true, pages: 1 })
        })
    })

    describe.each(
        LOOKS.flatMap((look) =>
            ['sample-resume.md', 'sample-cover-letter.md'].map((n) => [look, n] as const),
        ),
    )('%s %s', (look, name) => {
        it.each(['letter', 'a4'])('renders to one %s page', async (paper) => {
            const result = await render(withSetting(await fixture(name), 'paper', paper), look)
            expect(result).toMatchObject({ ok: true, pages: 1 })
        })
    })

    describe('header links', () => {
        const LINKS = [
            '---',
            'name: Jane',
            'email: jane@example.com',
            'links:',
            '  - https://github.com/jane',
            '  - www.linkedin.com/in/jane',
            '  - text: Portfolio',
            '    url: jane.dev/work',
            '  - "[Blog](blog.jane.dev)"',
            '  - Open to relocation',
            '---',
            '',
            'hi',
            '',
        ].join('\n')
        const targets = (pdf: string) => [...pdf.matchAll(/\/URI\s*\(([^)]*)\)/g)].map((m) => m[1])

        it.each(LOOKS)('links the email and each site, adding https:// (%s)', async (look) => {
            const pdf = await pdfText(await render(LINKS, look))
            expect(targets(pdf).sort()).toEqual([
                'https://blog.jane.dev',
                'https://github.com/jane',
                'https://jane.dev/work',
                'https://www.linkedin.com/in/jane',
                'mailto:jane@example.com',
            ])
        })

        it('fails a text: entry without a usable url on the links line', async () => {
            const result = await render(
                '---\nname: Jane\nlinks:\n  - text: Portfolio\n    url: not a site\n---\n\nhi\n',
            )
            expect(result).toMatchObject({ ok: false, line: 3 })
            if (!result.ok)
                expect(result.message).toContain(
                    'links entry needs a url like https://jane.dev, not "not a site"',
                )
        })
    })

    it.each([
        ['paper', 'legal', 'paper must be letter or a4, not "legal"'],
        ['margin', '5in', 'margin must be a length up to 2in'],
        ['margin', '1', 'margin must be a length up to 2in'],
        ['font-size', '30pt', 'font-size must be from 7 to 16pt'],
        ['accent', 'blue', 'accent must be a hex color'],
        ['line-spacing', 'loose', 'line-spacing must be tight, normal, or relaxed, not "loose"'],
        ['heading-case', 'lower', 'heading-case must be upper or as-written, not "lower"'],
        ['heading-rule', 'maybe', 'heading-rule must be true or false, not "maybe"'],
        ['name-align', 'right', 'name-align must be center or left, not "right"'],
        ['contact-separator', '"/"', 'contact-separator must be |, ·, or •, not "/"'],
        ['font', `"${'x'.repeat(101)}"`, 'font must be a font family name'],
    ])('fails a bad %s (%s) on its front matter line', async (key, value, message) => {
        const result = await render(`---\nid: bad\nname: Jane\n${key}: ${value}\n---\n\nhi\n`)
        expect(result).toMatchObject({ ok: false, line: 4 })
        if (!result.ok) expect(result.message).toContain(message)
    })

    describe("a typst error's markdown line (sc-526)", () => {
        const head = '---\nid: lines\nname: Jane\n---\n\n## Experience\n\n'

        it('finds a raw typst line whose text appears elsewhere too', async () => {
            const raw = '```{=typst}\n#let x = 1\n```'
            const bad = '```{=typst}\n#let x = 1\n#nope\n```'
            const result = await render(`${head}${raw}\n\nSome prose\n\n${bad}\n`)
            expect(result).toMatchObject({ ok: false, message: 'unknown variable: nope', line: 16 })
        })

        it("gives converted prose's error its paragraph's first line", async () => {
            const result = await render(`${head}- one\n- two\n\nSee\n![](missing.png)\n`)
            expect(result).toMatchObject({ ok: false, line: 11 })
        })

        it('marks no line on blocks the two dialects split differently, and pairs the rest again', () => {
            const { stdout } = spawnSync(
                exe('pandoc'),
                [`--from=${path.join(TEMPLATES, 'markdown-lines.lua')}`, '--to=typst'],
                {
                    input: `${head}Intro\n- a\n\n- b\n\n\`\`\`{=typst}\n#nope\n\`\`\`\n`,
                    encoding: 'utf8',
                },
            )
            // pandoc writes CRLF on Windows.
            const typst = stdout.replaceAll('\r\n', '\n')
            expect(typst).toContain('// tw-end\nIntro - a')
            expect(typst).toContain('// tw-end\n- b')
            expect(typst).toContain('// tw-line:13-15\n#nope')
        })

        it('renders as before with the line markers in the source', async () => {
            const markdown = `${head}### Dev | Acme | 2020\n\n- did a\n  - nested\n\n\\newpage\n\nEnd\n`
            expect(await render(markdown)).toMatchObject({ ok: true, pages: 2 })
        })
    })
})
