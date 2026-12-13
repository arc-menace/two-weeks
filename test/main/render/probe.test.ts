// Not a test: `npm run render:probe -- <file.md>` runs this to show what a real render
// reads back as (pdf.js text, OpenResume's parse, the resume checks). Skipped otherwise.
import { readFile, writeFile } from 'node:fs/promises'
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { describe, it } from 'vitest'
import { parseFrontMatter } from '../../../src/shared/documents'
import type { StarterLook } from '../../../src/shared/documentStarters'
import { parseResume, readPdf } from '../../../src/shared/openResume'
import {
    DEFAULT_VALIDATION_SETTINGS,
    missingFontsIn,
    validateDocument,
} from '../../../src/shared/resumeValidation'
import { haveTools, render, setupTemplateTests } from './templatesHarness'

const FILE = process.env.RENDER_PROBE
const OUT = process.env.RENDER_PROBE_OUT
const LOOK = (process.env.RENDER_PROBE_LOOK || 'classic') as StarterLook

setupTemplateTests()

describe.skipIf(!FILE || !OUT || !haveTools)('render probe', () => {
    it('writes the report', async () => {
        const markdown = await readFile(FILE!, 'utf8')
        const result = await render(markdown, LOOK)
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
            const { lines, sections, resume } = parseResume(pdf.textItems)
            const checks = validateDocument(
                {
                    kind: parseFrontMatter(markdown).kind,
                    template: false,
                    pages: doc.numPages,
                    bytes: bytes.byteLength,
                    pdf,
                    markdown,
                    keywords: null,
                    missingFonts: missingFontsIn(result.notices),
                },
                DEFAULT_VALIDATION_SETTINGS,
            )
            const report = [
                `${LOOK}: ${doc.numPages} page(s), ${bytes.byteLength} bytes, ${pdf.images} image(s)`,
                '',
                '## Lines (text | font)',
                ...lines.map((line) =>
                    line.map((item) => `${item.text} |${item.fontName}`).join('  ¦  '),
                ),
                '',
                '## Sections',
                Object.keys(sections).join(', '),
                '',
                '## Parsed resume',
                JSON.stringify(resume, null, 2),
                '',
                '## Checks',
                ...checks.map((c) => `${c.status.padEnd(7)} ${c.label}: ${c.message}`),
            ]
            await writeFile(OUT!, report.join('\n') + '\n')
        } finally {
            await task.destroy()
        }
    })
})
