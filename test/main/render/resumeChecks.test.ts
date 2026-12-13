// The resume checks (sc-368) on real PDFs: the samples rendered with the bundled
// pandoc and typst (templatesHarness.ts), read back with pdf.js as the preview does.
import { readFile } from 'node:fs/promises'
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { describe, expect, it } from 'vitest'
import { parseFrontMatter } from '../../../src/shared/documents'
import {
    STARTER_PLACEHOLDERS,
    starterContent,
    starterProfile,
    type StarterLook,
} from '../../../src/shared/documentStarters'
import { readPdf } from '../../../src/shared/openResume'
import {
    DEFAULT_VALIDATION_SETTINGS,
    missingFontsIn,
    validateDocument,
    validationIssues,
    type ValidationCheckId,
} from '../../../src/shared/resumeValidation'
import { fixture, haveTools, LOOKS, render, setupTemplateTests } from './templatesHarness'

setupTemplateTests()

async function checks(markdown: string, look: StarterLook, keywords: string[] | null = null) {
    const result = await render(markdown, look)
    if (!result.ok) throw new Error(result.message)
    const bytes = new Uint8Array(await readFile(result.pdfPath))
    const task = getDocument({ data: bytes.slice(), fontExtraProperties: true })
    try {
        const doc = await task.promise
        const pdf = await readPdf(doc, [
            OPS.paintImageXObject,
            OPS.paintInlineImageXObject,
            OPS.paintImageXObjectRepeat,
        ])
        return validateDocument(
            {
                kind: parseFrontMatter(markdown).kind,
                template: false,
                pages: doc.numPages,
                bytes: bytes.byteLength,
                pdf,
                markdown,
                keywords,
                missingFonts: missingFontsIn(result.notices),
            },
            DEFAULT_VALIDATION_SETTINGS,
        )
    } finally {
        await task.destroy()
    }
}

type Results = Awaited<ReturnType<typeof checks>>
const statusOf = (results: Results, id: ValidationCheckId) =>
    results.find((r) => r.id === id)?.status
const detailsOf = (results: Results, id: ValidationCheckId) =>
    results.find((r) => r.id === id)?.details

describe.skipIf(!haveTools).each(LOOKS)('resume checks on a %s render', (look) => {
    it('passes every check on the sample resume', async () => {
        const results = await checks(await fixture('sample-resume.md'), look, ['Go', 'kafka'])
        expect(results.map((r) => [r.id, r.status])).toEqual([
            ['pages', 'pass'],
            ['fileSize', 'pass'],
            ['text', 'pass'],
            ['placeholders', 'pass'],
            ['contact', 'pass'],
            ['sections', 'pass'],
            ['dates', 'pass'],
            ['order', 'pass'],
            ['keywords', 'pass'],
            ['hidden', 'pass'],
            ['fonts', 'pass'],
        ])
    })

    it('passes the file checks on the sample cover letter', async () => {
        const results = await checks(await fixture('sample-cover-letter.md'), look)
        expect(results.map((r) => [r.id, r.status])).toEqual([
            ['pages', 'pass'],
            ['fileSize', 'pass'],
            ['text', 'pass'],
            ['placeholders', 'pass'],
            ['hidden', 'pass'],
            ['fonts', 'pass'],
        ])
    })

    it('names a front matter font typst could not find, with its line (sc-426)', async () => {
        const markdown = (await fixture('sample-resume.md')).replace(
            'kind: resume\n',
            'kind: resume\nfont: Nonexistent Sans\n',
        )
        const results = await checks(markdown, look)
        expect(statusOf(results, 'fonts')).toBe('warn')
        expect(detailsOf(results, 'fonts')).toEqual([
            '“Nonexistent Sans” (line 4)',
            'Add the font with “Add font…” on the Style tab, or pick another one.',
        ])
    })

    it('lists the listing skills the PDF does not have', async () => {
        const results = await checks(await fixture('sample-resume.md'), look, ['Go', 'Rust'])
        expect(statusOf(results, 'keywords')).toBe('warn')
        expect(detailsOf(results, 'keywords')).toEqual(['Rust'])
    })

    it('warns about a job with no date', async () => {
        const markdown = (await fixture('sample-resume.md')).replace(' | Jun 2017 – Dec 2020', '')
        const results = await checks(markdown, look)
        expect(statusOf(results, 'dates')).toBe('warn')
        expect(detailsOf(results, 'dates')).toHaveLength(1)
        expect(detailsOf(results, 'dates')![0]).toContain('Initech')
    })

    it('warns about jobs that are not newest first', async () => {
        const markdown = (await fixture('sample-resume.md')).replace(
            'Jan 2021 – Present',
            'Jan 2014 – Dec 2016',
        )
        const results = await checks(markdown, look)
        expect(statusOf(results, 'order')).toBe('warn')
        expect(detailsOf(results, 'order')).toHaveLength(1)
        expect(validationIssues(results)).toBe(1)
    })

    it('warns about a table', async () => {
        const table = '\n| Skill | Years |\n|---|---|\n| Go | 6 |\n'
        const results = await checks((await fixture('sample-resume.md')) + table, look)
        expect(statusOf(results, 'hidden')).toBe('warn')
    })

    it('warns when the header has no phone', async () => {
        const markdown = (await fixture('sample-resume.md')).replace('phone: (555) 010-0199\n', '')
        const results = await checks(markdown, look)
        expect(results.find((r) => r.id === 'contact')).toMatchObject({
            status: 'warn',
            message: "A parser didn't find your phone.",
        })
    })
})

describe.skipIf(!haveTools).each(LOOKS)('the starters on a %s render', (look) => {
    const starter = (kind: 'resume' | 'cover-letter') =>
        starterContent(kind, 'starter', starterProfile(null))
    // The address is commented out in the starter; uncommented, its lines print as they are.
    const withAddress = (markdown: string) => markdown.replace(/^# ?(address:|  +- )/gm, '$1')

    it.each(['resume', 'cover-letter'] as const)(
        'warns about the %s placeholders',
        async (kind) => {
            const placeholders = (await checks(starter(kind), look)).find(
                (r) => r.id === 'placeholders',
            )
            expect(placeholders?.status).toBe('warn')
            expect(placeholders?.details).toEqual(expect.arrayContaining(['Your Name', 'City, ST']))
            expect(placeholders?.details).not.toContain('100 Main Street')
        },
    )

    it('between them print every listed placeholder', async () => {
        const found = new Set([
            ...detailsOf(await checks(starter('resume'), look), 'placeholders')!,
            ...detailsOf(await checks(withAddress(starter('cover-letter')), look), 'placeholders')!,
        ])
        expect([...found].sort()).toEqual([...STARTER_PLACEHOLDERS].sort())
    })
})
