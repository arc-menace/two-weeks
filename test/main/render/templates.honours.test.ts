// The starter styles against the real pandoc and typst (templatesHarness.ts): each
// Style form setting changes the PDF. Its own file because it is the slowest.
import { describe, expect, it } from 'vitest'
import {
    haveTools,
    fixture,
    render,
    SAMPLES,
    pdfText,
    withSettings,
    setupTemplateTests,
} from './templatesHarness'

setupTemplateTests()

describe.skipIf(!haveTools)('typst templates', () => {
    describe('the Style form settings (sc-319)', () => {
        it.each(SAMPLES)('%s %s honours each setting', async (look, name) => {
            // The sample cover letter has no heading of its own.
            const content = `${await fixture(name)}\n## A Heading\n\nText.\n`
            for (const [key, a, b] of [
                ['font', 'DejaVu Sans Mono', 'Libertinus Serif'],
                ['font', 'Source Sans 3', 'Libertinus Serif'],
                ['line-spacing', 'tight', 'relaxed'],
                ['heading-case', 'upper', 'as-written'],
                ['heading-rule', 'true', 'false'],
                ['name-align', 'center', 'left'],
                ['contact-separator', '"•"', '"·"'],
            ]) {
                const first = await render(withSettings(content, [`${key}: ${a}`]), look)
                expect(first).toMatchObject({ ok: true, pages: 1 })
                // Read before the next render writes over the same cached PDF.
                const firstText = await pdfText(first)
                const second = await render(withSettings(content, [`${key}: ${b}`]), look)
                expect(firstText === (await pdfText(second)), key).toBe(false)
            }
        })
    })
})
