// A cover letter's signature (sc-792) against the real pandoc and typst (templatesHarness.ts):
// where it goes, that every look gets it, and what a bad one says.
import { spawnSync } from 'node:child_process'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { StyleOptions } from '../../../src/main/render/fonts'
import { SIGNATURE_FONTS } from '../../../src/shared/signature'
import {
    DOC,
    exe,
    fixture,
    folder,
    haveTools,
    LOOKS,
    pdfText,
    render,
    renderAsIs,
    ROOT,
    setupTemplateTests,
    TEMPLATES,
    useTemplate,
    withSettings,
} from './templatesHarness'

setupTemplateTests()

const FONT = 'signature-font: Sacramento'
const IMAGE = 'signature-image: signature.png'
const PICTURE = path.join(ROOT, 'site', 'public', 'icon-192.png')

const letter = (settings: string[], body: string) =>
    ['---', 'kind: cover-letter', 'name: Jane Doe', ...settings, '---', '', body, ''].join('\n')

/** The letter's typst from the real filter. */
function typstOf(markdown: string) {
    const run = spawnSync(
        exe('pandoc'),
        ['--from=markdown', '--to=typst', `--lua-filter=${path.join(TEMPLATES, 'two-weeks.lua')}`],
        { input: markdown, encoding: 'utf8' },
    )
    expect(run.stderr).toBe('')
    return run.stdout.replaceAll('\r', '')
}

/** Its lines, with `SIGNATURE` for the signature block. */
function bodyOf(markdown: string) {
    return typstOf(markdown)
        .replace(/#block\([^)]*sticky: true\)\[\n.*\n\]/g, 'SIGNATURE')
        .replace(/#v\(1fr\)\n.*\[\n#set align\((\w+)\)/g, 'BOTTOM $1')
        .split(/\s*\n\s*/)
        .filter(Boolean)
}

describe.skipIf(!haveTools)('a signature', () => {
    describe('goes', () => {
        it.each([
            [
                'above the typed name',
                'Sincerely,\n\nJane Doe',
                ['Sincerely,', 'SIGNATURE', 'Jane Doe'],
            ],
            [
                'between a closing and a name in one paragraph',
                'Sincerely,  \nJane Doe',
                ['Sincerely,', 'SIGNATURE', 'Jane Doe'],
            ],
            [
                'above the last line that is the name, whatever follows',
                'Jane Doe\n\nHi.\n\nJANE DOE\n\nEnclosure',
                ['Jane Doe', 'Hi.', 'SIGNATURE', 'JANE DOE', 'Enclosure'],
            ],
            [
                'at the end with no such line',
                'I am Jane Doe.\n\nBest',
                ['I am Jane Doe.', 'Best', 'SIGNATURE'],
            ],
            [
                'at a \\signature line, over the name',
                'Best\n\n\\signature\n\nBye\n\nJane Doe',
                ['Best', 'SIGNATURE', 'Bye', 'Jane Doe'],
            ],
            [
                'at a \\signature line inside a paragraph',
                'Sincerely,\n\\signature\nJane Doe',
                ['Sincerely,', 'SIGNATURE', 'Jane Doe'],
            ],
        ])('%s', (_, body, expected) => {
            expect(bodyOf(letter([FONT], body))).toEqual(expected)
        })

        it('above a name in capitals, accents and all', () => {
            const signed = letter([FONT], 'Best\n\nJOSÉ ÑANDÚ').replace('Jane Doe', 'José Ñandú')
            expect(bodyOf(signed)).toEqual(['Best', 'SIGNATURE', 'JOSÉ ÑANDÚ'])
        })

        it('above the text it is signed with, when the letter ends in that', () => {
            const body = 'Best,\n\nJoe Doe'
            expect(bodyOf(letter([FONT, 'signature-text: Joe Doe'], body))).toEqual([
                'Best,',
                'SIGNATURE',
                'Joe Doe',
            ])
        })

        it('nowhere without one, and a \\signature line prints nothing', () => {
            expect(bodyOf(letter([], 'Best,  \n\\signature  \nJane Doe'))).toEqual(
                bodyOf(letter([], 'Best,  \nJane Doe')),
            )
            expect(bodyOf(letter([], 'Best\n\n\\signature\n\nJane Doe'))).toEqual([
                'Best',
                'Jane Doe',
            ])
        })

        it('nowhere in a resume', () => {
            const resume = letter([FONT], 'Jane Doe').replace('cover-letter', 'resume')
            expect(bodyOf(resume)).toEqual(['Jane Doe'])
        })
    })

    // Windows takes the last byte of "à" for a space.
    it.each([
        ['name', letter([FONT], 'Hi.').replace('Jane Doe', 'Nicolà')],
        ['signature-text', letter([FONT, 'signature-text: Nicolà'], 'Hi.')],
    ])('keeps a %s ending in "à" whole', (_, markdown) => {
        const typst = typstOf(markdown)
        expect(typst).toMatch(/sticky: true\)\[\n.*Nicolà.*\n\]/)
        expect(typst).not.toContain('\uFFFD')
    })

    describe('the closer', () => {
        const RIGHT = 'closing-position: bottom-right'

        it.each([
            [
                'its sign-off, signature and name',
                [FONT, RIGHT],
                'Hi.\n\nSincerely,\n\nJane Doe\n\nEnclosure',
                ['Hi.', 'BOTTOM right', 'Sincerely,', 'SIGNATURE', 'Jane Doe', 'Enclosure', ']'],
            ],
            [
                'unsigned, from one paragraph with the text',
                ['closing-position: bottom-left'],
                'Hi.  \nMit freundlichen Grüßen  \nJane Doe',
                ['Hi.', 'BOTTOM left', 'Mit freundlichen Grüßen \\ Jane Doe', ']'],
            ],
            [
                'without a sentence over it',
                [FONT, RIGHT],
                'Let us talk.\n\nJane Doe',
                ['Let us talk.', 'BOTTOM right', 'SIGNATURE', 'Jane Doe', ']'],
            ],
            [
                'under another name',
                [RIGHT],
                'Let us talk.\n\nBest,\n\nJ. Doe',
                ['Let us talk.', 'BOTTOM right', 'Best,', 'J. Doe', ']'],
            ],
            [
                'signed under another name',
                [FONT, RIGHT],
                'Let us talk.\n\nSincerely,\n\nJoe Doe',
                ['Let us talk.', 'BOTTOM right', 'Sincerely,', 'Joe Doe', 'SIGNATURE', ']'],
            ],
            [
                'signed under another name in one paragraph',
                [FONT, RIGHT],
                'Let us talk.\n\nSincerely,  \nJoe Doe',
                ['Let us talk.', 'BOTTOM right', 'Sincerely, \\ Joe Doe', 'SIGNATURE', ']'],
            ],
            [
                'under another name, from one paragraph with the text',
                [RIGHT],
                'Let us talk.  \nSincerely,  \nJoe Doe',
                ['Let us talk.', 'BOTTOM right', 'Sincerely, \\ Joe Doe', ']'],
            ],
        ])('moves with %s', (_, settings, body, expected) => {
            expect(bodyOf(letter(settings, body))).toEqual(expected)
        })

        it.each([
            ['below-text', 'Hi.\n\nBest,\n\nJane Doe'],
            ['bottom-right', 'Hi there.\n\nI look forward to it.'],
            ['bottom-right', 'Hi.\n\nBest,\n\nJane Doe\n\n\\newpage\n\nEnclosure'],
        ])('stays put at %s with %j', (position, body) => {
            expect(bodyOf(letter([`closing-position: ${position}`], body))).toEqual(
                bodyOf(letter([], body)),
            )
        })

        it.each([[[FONT]], [[]]])('stays whole when too much follows the name: %j', (signed) => {
            const body =
                'Hi.\n\nSincerely,\n\nJane Doe\n\n555 0100\n\njane at doe\n\nDenver\n\nEnclosures\n\ncc Sam'
            expect(bodyOf(letter([...signed, RIGHT], body))).toEqual(bodyOf(letter(signed, body)))
        })

        it("isn't the end of a sentence wrapped in the markdown", () => {
            const body =
                'I have worked on ledgers for years and years, and that is why I would\nlike to talk'
            expect(bodyOf(letter([RIGHT], body))).toEqual(bodyOf(letter([], body)))
        })

        it.each([2, 6])("isn't the letter under a name at the top, %i paragraphs long", (n) => {
            const body = `Jane Doe${'\n\nHi there.'.repeat(n)}`
            expect(bodyOf(letter([RIGHT], body))).toEqual(bodyOf(letter([], body)))
        })

        it.each(LOOKS)('stays on the page in the %s style', async (look) => {
            const content = await fixture('sample-cover-letter.md')
            // Both renders write the same file.
            const below = await pdfText(await render(withSettings(content, [FONT]), look))
            const result = await render(withSettings(content, [FONT, RIGHT]), look)
            expect(result).toMatchObject({ ok: true, pages: 1 })
            expect(await pdfText(result)).not.toBe(below)
        })

        it('refuses a position it has no name for', async () => {
            expect(await render(letter(['closing-position: top'], 'Jane Doe'))).toMatchObject({
                ok: false,
                line: 4,
                message:
                    'closing-position must be below-text, bottom-left, or bottom-right, not "top"',
            })
        })
    })

    it.each(LOOKS)('shows in the %s style, typed or as an image', async (look) => {
        const content = await fixture('sample-cover-letter.md')
        const plain = await pdfText(await render(content, look))

        const typed = await render(withSettings(content, [FONT]), look)
        expect(typed).toMatchObject({ ok: true, pages: 1, notices: [] })
        expect(plain).not.toContain('Sacramento')
        expect(await pdfText(typed)).toContain('Sacramento')

        await writeFile(path.join(folder, DOC, 'signature.png'), await readFile(PICTURE))
        const image = await render(withSettings(content, [IMAGE]), look)
        expect(image).toMatchObject({ ok: true, pages: 1 })
        expect(plain).not.toContain('/Subtype/Image')
        expect((await pdfText(image)).replace(/\s/g, '')).toContain('/Subtype/Image')
    })

    it('shows with a full pandoc template', async () => {
        await useTemplate('$body$\n')
        const result = await renderAsIs(letter([FONT], 'Jane Doe'))
        expect(await pdfText(result)).toContain('Sacramento')
    })

    it('says whose signature an image is to a screen reader', async () => {
        await render(letter([IMAGE], 'Jane Doe'))
        await writeFile(path.join(folder, DOC, 'signature.png'), await readFile(PICTURE))
        const result = await render(letter([IMAGE], 'Jane Doe'))
        expect(await pdfText(result)).toContain('/Alt(Signature of Jane Doe)')
    })

    it.each(["Jane's sig.png", 'my--sig.png', 'a~b~c.png'])(
        'finds an image by its name as written: %s',
        async (name) => {
            const content = letter([`signature-image: ${name}`], 'Jane Doe')
            await render(content)
            await copyFile(PICTURE, path.join(folder, DOC, name))
            expect(await render(content)).toMatchObject({ ok: true })
        },
    )

    it('writes its own text rather than the name, with or without a name', () => {
        const typst = (markdown: string) =>
            spawnSync(
                exe('pandoc'),
                [
                    '--from=markdown',
                    '--to=typst',
                    `--lua-filter=${path.join(TEMPLATES, 'two-weeks.lua')}`,
                ],
                { input: markdown, encoding: 'utf8' },
            ).stdout
        const signed = letter([FONT, 'signature-text: Janie D'], 'Jane Doe')
        expect(typst(signed)).toContain('"bounds")[Janie D]')
        expect(typst(signed.replace('name: Jane Doe\n', ''))).toContain('"bounds")[Janie D]')
        expect(typst(letter([FONT], 'Hi'))).toContain('"bounds")[Jane Doe]')
    })

    it("leaves a style's own setting by one of its names to the style", async () => {
        await useTemplate(
            '#let entry(a, b, c) = a\n' +
                '#let settings = (signature-size: (type: "length", default: 10pt))\n' +
                '#let cover-letter(signature-size: 10pt, ..rest, body) = {\n' +
                '  assert.eq(signature-size, 30pt)\n  body\n}\n',
            'style.typ',
        )
        const result = await renderAsIs(letter([FONT, 'signature-size: 30pt'], 'Jane Doe'))
        expect(await pdfText(result)).not.toContain('Sacramento')
    })

    it("lists a signature font for text only when it's the user's too", async () => {
        const font = 'MrsSaintDelafield-Regular.ttf'
        expect((await StyleOptions()).fonts).not.toContain('Mrs Saint Delafield')
        await mkdir(path.join(folder, '.fonts'), { recursive: true })
        await copyFile(path.join(TEMPLATES, 'fonts', font), path.join(folder, '.fonts', font))
        expect((await StyleOptions()).fonts).toContain('Mrs Saint Delafield')
    })

    it('ships every font it offers', async () => {
        for (const font of SIGNATURE_FONTS)
            expect(
                await render(letter([`signature-font: ${font}`], 'Jane Doe')),
                font,
            ).toMatchObject({ ok: true, notices: [] })
    })

    it("names a font that isn't there and its line", async () => {
        const result = await render(letter(['signature-font: No Such Hand'], 'Jane Doe'))
        expect(result).toMatchObject({ ok: true, notices: [{ font: 'No Such Hand', line: 4 }] })
    })

    it.each([
        ['is missing', null],
        ["isn't a picture", 'not a png'],
    ])('fails on its front matter line when the image %s', async (_, bytes) => {
        if (bytes) await writeFile(path.join(folder, DOC, 'signature.png'), bytes)
        expect(await render(letter([IMAGE], 'Jane Doe'))).toMatchObject({
            ok: false,
            line: 4,
            message:
                "The signature image “signature.png” is missing or isn't a picture the PDF can use",
        })
    })

    it('refuses a size it has no name for', async () => {
        expect(await render(letter([FONT, 'signature-size: huge'], 'Jane Doe'))).toMatchObject({
            ok: false,
            line: 5,
            message: 'signature-size must be small, medium, or large, not "huge"',
        })
    })
})
