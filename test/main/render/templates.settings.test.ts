// The starter styles against the real pandoc and typst (templatesHarness.ts): the Style
// form settings, unset keys matching each starter's defaults, and adding fonts (sc-417).
import { spawnSync } from 'node:child_process'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { formatList, formatLocale, initLocale, t } from '../../../src/i18n'
import {
    AddFontFile,
    AddSystemFont,
    copyName,
    FontPreview,
    parseFontVariants,
    previewFiles,
    splitFonts,
    StyleOptions,
} from '../../../src/main/render/fonts'
import { hasPendingHistory, initHistory, stopHistory } from '../../../src/main/documents/history'
import { parseFrontMatter } from '../../../src/shared/documents'
import { testDir } from '../helpers/db'
import {
    STYLE_SETTINGS,
    settingMustBe,
    settingProblem,
    settingValue,
    yamlValue,
    type StyleSetting,
} from '../../../src/shared/styleSettings'
import {
    exe,
    haveTools,
    folder,
    TEMPLATES,
    fixture,
    useTemplate,
    render,
    renderAsIs,
    SAMPLES,
    pdfText,
    withSettings,
    setupTemplateTests,
} from './templatesHarness'

setupTemplateTests()

describe.skipIf(!haveTools)('typst templates', () => {
    describe('the Style form settings (sc-319)', () => {
        // What each starter does when a key is unset, so unset documents look as before.
        const DEFAULTS: Record<string, string[]> = {
            'classic resume': [
                'font: Libertinus Serif',
                'heading-case: upper',
                'heading-rule: true',
                'name-align: center',
            ],
            'classic cover-letter': [
                'font: Libertinus Serif',
                'heading-case: as-written',
                'heading-rule: false',
                'name-align: center',
            ],
            'sans resume': [
                'font: Source Sans 3',
                'heading-case: as-written',
                'heading-rule: true',
                'name-align: left',
            ],
            'sans cover-letter': [
                'font: Source Sans 3',
                'heading-case: as-written',
                'heading-rule: false',
                'name-align: left',
            ],
        }
        const SHARED = ['line-spacing: normal', 'contact-separator: "|"']

        it.each(SAMPLES)('%s %s: unset keys render as the style defaults', async (look, name) => {
            const content = await fixture(name)
            const kind = parseFrontMatter(content).kind
            const unset = await pdfText(await render(content, look))
            const defaults = [...DEFAULTS[`${look} ${kind}`]!, ...SHARED]
            expect(await pdfText(await render(withSettings(content, defaults), look))).toBe(unset)
        })

        it('gives a full template the settings as variables', async () => {
            await useTemplate(
                '$if(twHeadingCase)$#let case = $twHeadingCase$$endif$\n' +
                    '#let rule = $if(twHeadingRule)$$twHeadingRule$$else$none$endif$\n' +
                    '#assert.eq(case, "upper")\n#assert.eq(rule, false)\n' +
                    '#assert.eq($twNameAlign$, left)\n#assert.eq($twContactSeparator$, "•")\n' +
                    '#assert.eq($twLineSpacing$, "tight")\n#assert.eq($twFont$, "Source Sans 3")\n' +
                    '$body$\n',
            )
            const result = await renderAsIs(
                '---\nid: v\nheading-case: UPPER\nheading-rule: false\nname-align: left\n' +
                    'contact-separator: "•"\nline-spacing: tight\nfont: Source Sans 3\n---\n\nhi\n',
            )
            expect(result).toMatchObject({ ok: true })
        })

        it('leaves an unset setting out for the style to default', async () => {
            await useTemplate('#assert.eq("$twFont$", "")\n$body$\n')
            expect(await renderAsIs('---\nid: v\n---\n\nhi\n')).toMatchObject({ ok: true })
        })

        it('lists the fonts a render can use', async () => {
            const options = await StyleOptions()
            expect(options.fonts).toEqual(
                expect.arrayContaining(['Libertinus Serif', 'Source Sans 3', 'DejaVu Sans Mono']),
            )
            expect(options.fonts).not.toContain('New Computer Modern Math')
            expect(options.systemFonts).not.toContain('Libertinus Serif')
        })

        it("sends a render-only family's file to preview it, and none for a built-in one", async () => {
            const options = await StyleOptions()
            // The app ships these; one also installed here is drawn by the page instead.
            const shipped = ['Carlito', 'EB Garamond', 'Liberation Sans', 'Source Sans 3'].find(
                (f) => !options.installedFonts.includes(f),
            )
            if (shipped) expect((await FontPreview(shipped))?.length).toBeGreaterThan(0)
            expect(await FontPreview('Libertinus Serif')).toBeNull()
            expect(await FontPreview('No Such Family')).toBeNull()
        })
    })
})

describe('the font list (sc-417)', () => {
    const LISTED = [
        'Arial',
        '  ├ /System/Library/Fonts/Supplemental/Arial.ttf',
        '  │   Style: Normal, Weight: 400, Stretch: 100%',
        '  └ /System/Library/Fonts/Supplemental/Arial Bold.ttf',
        '      Style: Normal, Weight: 700, Stretch: 100%',
        '',
        'Libertinus Serif',
        '  └ (Embedded)',
        '      Style: Normal, Weight: 400, Stretch: 100%',
        '',
        'Source Sans 3',
        '  ├ /Library/Fonts/SourceSans3-Regular.ttf',
        '  └ /app/fonts/SourceSans3-Regular.ttf',
        '',
        'STIX Two Math',
        '  └ /Library/Fonts/STIXTwoMath.otf',
        '',
        'ADT Slab Numeric',
        '  └ /System/Library/Fonts/ADTNumeric.ttc (Variable)',
        '      Weight: 300-900 (Default: 300)',
    ].join('\n')

    it("splits typst's list into usable families and installed ones with their files", () => {
        const { fonts, system, installed } = splitFonts(parseFontVariants(LISTED), ['/app/fonts'])
        expect(fonts).toEqual(['Libertinus Serif', 'Source Sans 3'])
        expect(installed).toEqual(['Arial', 'Source Sans 3', 'ADT Slab Numeric'])
        expect(Object.fromEntries(system)).toEqual({
            Arial: [
                '/System/Library/Fonts/Supplemental/Arial.ttf',
                '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
            ],
            'ADT Slab Numeric': ['/System/Library/Fonts/ADTNumeric.ttc'],
        })
    })

    it('previews each family with its upright file nearest regular weight', () => {
        const listed = [
            'Carlito',
            '  ├ /app/fonts/Carlito-Italic.ttf',
            '  │   Style: Italic, Weight: 400, Stretch: 100%',
            '  ├ /app/fonts/Carlito-Bold.ttf',
            '  │   Style: Normal, Weight: 700, Stretch: 100%',
            '  └ /app/fonts/Carlito-Regular.ttf',
            '      Style: Normal, Weight: 400, Stretch: 100%',
        ].join('\n')
        expect(Object.fromEntries(previewFiles(`${listed}\n\n${LISTED}`))).toEqual({
            Carlito: '/app/fonts/Carlito-Regular.ttf',
            Arial: '/System/Library/Fonts/Supplemental/Arial.ttf',
            'ADT Slab Numeric': '/System/Library/Fonts/ADTNumeric.ttc',
        })
    })

    it('names a copy so template export finds it by its family', () => {
        expect(copyName('Arial', '/fonts/Arial Bold.ttf')).toBe('Arial Bold.ttf')
        expect(copyName('Times New Roman', '/fonts/times.ttf')).toBe('Times New Roman-times.ttf')
    })

    it("drops characters template export's font rule refuses", () => {
        expect(copyName('Font', '/fonts/Font+Bold (W3).ttf')).toBe('FontBold W3.ttf')
    })
})

describe.skipIf(!haveTools)('adding fonts (sc-417)', () => {
    const SOURCE = path.join(TEMPLATES, 'fonts', 'SourceSans3-Bold.ttf')
    const added = () => path.join(folder, '.fonts', 'SourceSans3-Bold.ttf')

    it('copies a picked font file into .fonts and names its families', async () => {
        expect(await AddFontFile(SOURCE)).toEqual({
            name: 'SourceSans3-Bold.ttf',
            families: ['Source Sans 3'],
            renamed: null,
        })
        expect(await readFile(added())).toEqual(await readFile(SOURCE))
    })

    it("tells the folder's history about the copy, which skips the store (sc-525)", async () => {
        initHistory({ root: path.join(testDir(), 'history') })
        try {
            await AddFontFile(SOURCE)
            expect(hasPendingHistory()).toBe(true)
        } finally {
            await stopHistory()
        }
    })

    it('adds the file under a new name when a different one has its name (sc-524)', async () => {
        await mkdir(path.join(folder, '.fonts'))
        await writeFile(added(), 'mine')
        expect(await AddFontFile(SOURCE)).toEqual({
            name: 'SourceSans3-Bold-2.ttf',
            families: ['Source Sans 3'],
            renamed: { from: 'SourceSans3-Bold.ttf', to: 'SourceSans3-Bold-2.ttf' },
        })
        expect(await readFile(added(), 'utf8')).toBe('mine')
        expect(await readFile(path.join(folder, '.fonts', 'SourceSans3-Bold-2.ttf'))).toEqual(
            await readFile(SOURCE),
        )
    })

    it('adds nothing when the same file is already there', async () => {
        await mkdir(path.join(folder, '.fonts'))
        await writeFile(added(), await readFile(SOURCE))
        expect(await AddFontFile(SOURCE)).toEqual({
            name: 'SourceSans3-Bold.ttf',
            families: ['Source Sans 3'],
            renamed: null,
        })
        expect(await readdir(path.join(folder, '.fonts'))).toEqual(['SourceSans3-Bold.ttf'])
    })

    it('adds nothing and notes nothing when a numbered file already holds the same font (sc-524)', async () => {
        await mkdir(path.join(folder, '.fonts'))
        await writeFile(added(), 'mine')
        const numbered = path.join(folder, '.fonts', 'SourceSans3-Bold-2.ttf')
        await writeFile(numbered, await readFile(SOURCE))
        expect(await AddFontFile(SOURCE)).toEqual({
            name: 'SourceSans3-Bold-2.ttf',
            families: ['Source Sans 3'],
            renamed: null,
        })
        expect((await readdir(path.join(folder, '.fonts'))).sort()).toEqual([
            'SourceSans3-Bold-2.ttf',
            'SourceSans3-Bold.ttf',
        ])
    })

    it('names the copy by its family so template export takes it', async () => {
        const picked = path.join(folder, 'bold.ttf')
        await writeFile(picked, await readFile(SOURCE))
        expect(await AddFontFile(picked)).toEqual({
            name: 'Source Sans 3-bold.ttf',
            families: ['Source Sans 3'],
            renamed: null,
        })
        expect(await readdir(path.join(folder, '.fonts'))).toEqual(['Source Sans 3-bold.ttf'])
    })

    it('adds nothing when the same file is already there by the family name', async () => {
        const picked = path.join(folder, 'bold.ttf')
        await writeFile(picked, await readFile(SOURCE))
        await mkdir(path.join(folder, '.fonts'))
        await writeFile(
            path.join(folder, '.fonts', 'Source Sans 3-bold.ttf'),
            await readFile(SOURCE),
        )
        expect(await AddFontFile(picked)).toMatchObject({
            name: 'Source Sans 3-bold.ttf',
            renamed: null,
        })
        expect(await readdir(path.join(folder, '.fonts'))).toEqual(['Source Sans 3-bold.ttf'])
    })

    it('numbers the family name when a different file has it (sc-524)', async () => {
        const picked = path.join(folder, 'bold.ttf')
        await writeFile(picked, await readFile(SOURCE))
        await mkdir(path.join(folder, '.fonts'))
        await writeFile(path.join(folder, '.fonts', 'Source Sans 3-bold.ttf'), 'mine')
        expect(await AddFontFile(picked)).toEqual({
            name: 'Source Sans 3-bold-2.ttf',
            families: ['Source Sans 3'],
            renamed: { from: 'Source Sans 3-bold.ttf', to: 'Source Sans 3-bold-2.ttf' },
        })
        expect((await readdir(path.join(folder, '.fonts'))).sort()).toEqual([
            'Source Sans 3-bold-2.ttf',
            'Source Sans 3-bold.ttf',
        ])
    })

    it("refuses a file that isn't .ttf or .otf", async () => {
        await expect(AddFontFile(path.join(TEMPLATES, 'fonts', 'OFL.txt'))).rejects.toThrow(
            'Pick a .ttf or .otf font file',
        )
    })

    it("refuses a family that isn't installed", async () => {
        await expect(AddSystemFont('No Such Family 417')).rejects.toThrow(
            "“No Such Family 417” isn't installed on this computer",
        )
    })

    it('notes a front matter font that renders in the fallback, with its line', async () => {
        const result = await render(
            '---\nid: f\nkind: resume\nfont: Nonexistent Sans\n---\n\n# Jane\n',
        )
        expect(result).toMatchObject({
            ok: true,
            notices: [
                {
                    message:
                        "Font “Nonexistent Sans” isn't available, so the style's fallback was used",
                    line: 4,
                    font: 'Nonexistent Sans',
                },
            ],
        })
    })

    it('has no notice when the font is there', async () => {
        const result = await render(
            '---\nid: f\nkind: resume\nfont: Source Sans 3\n---\n\n# Jane\n',
        )
        expect(result).toMatchObject({ ok: true, notices: [] })
    })
})

// Every built-in check runs in the form (settingProblem) and in two-weeks.lua; both read the
// same generated rules (sc-532), and this runs each case through both to show they agree. The
// form side runs in en-GB, whose lists drop the serial comma, as the words match on any format
// locale (sc-702).
describe.skipIf(!haveTools)(
    'built-in setting checks in the form and two-weeks.lua (sc-532)',
    () => {
        const before = formatLocale()
        beforeAll(() => initLocale('en-GB'))
        afterAll(() => initLocale(before))

        it('formats lists in en-GB here', () => {
            expect(formatList(['a', 'b', 'c'], 'disjunction')).toBe('a, b or c')
        })

        function casesFor(setting: StyleSetting): string[] {
            switch (setting.type) {
                case 'choice':
                case 'boolean': {
                    const values = setting.options!.map((o) => o.value)
                    return [...values, ...values.map((v) => v.toUpperCase()), 'nope']
                }
                case 'length': {
                    const units = Object.entries(setting.units!)
                    const min = setting.min ?? 0
                    return [
                        ...units.flatMap(([unit, max]) => [
                            `${max}${unit}`,
                            `${max + 0.5}${unit}`,
                            `${min}${unit}`,
                            `${min - 0.5}${unit}`,
                        ]),
                        String(units[0]![1]),
                        '1px',
                        'wide',
                    ]
                }
                case 'color':
                    return ['#1f4e79', '#1F4E79', '#abc', 'navy']
                default:
                    return ['Comic Sans', 'Ünïcödé Sans', 'x'.repeat(100), 'x'.repeat(101)]
            }
        }

        const cases = STYLE_SETTINGS.flatMap((s) =>
            casesFor(s).map((value) => [s.key, value] as const),
        )

        it.each(cases)('%s: %s', (key, value) => {
            const setting = STYLE_SETTINGS.find((s) => s.key === key)!
            const markdown = `---\n${key}: ${yamlValue(setting, value)}\n---\n\nhi\n`
            // As the render reads it: YAML may have made it a number or a boolean.
            const read = settingValue(parseFrontMatter(markdown).data, key)
            const form = settingProblem(setting, read)
                ? t('shared.styleSettings.mustBe', {
                      key,
                      must: settingMustBe(setting),
                      value: read,
                  })
                : null
            const { stderr } = spawnSync(
                exe('pandoc'),
                ['--to=typst', `--lua-filter=${path.join(TEMPLATES, 'two-weeks.lua')}`],
                { input: markdown, encoding: 'utf8' },
            )
            const lua = /two-weeks\[[\w-]+\]: (.*)/.exec(stderr)?.[1]?.trim() ?? null
            expect(lua).toBe(form)
        })
    },
)
