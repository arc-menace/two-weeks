// The resume checks (sc-368) on a saved document, for the CLI (sc-448). The preview runs the
// same shared checks on the PDF it shows; this renders the saved file instead.
import { readFile } from 'node:fs/promises'
import { readPdfForChecks } from '../../shared/openResume'
import {
    DEFAULT_VALIDATION_SETTINGS,
    documentValidationSettings,
    missingFontsIn,
    validateDocument,
} from '../../shared/resumeValidation'
import { parseFrontMatter } from '../../shared/documents'
import { GetApplicationTracker } from '../handlers/applicationTrackerHandler'
import { notFound } from '../handlers/shared'
import { GetUser } from '../handlers/userHandler'
import { RenderSaved } from '../render/renderDocument'
import { ReadDocument } from './documentFiles'

export async function CheckDocument(relative: string, trackerId: string | null) {
    const tracker = trackerId ? await GetApplicationTracker(trackerId) : null
    if (trackerId && !tracker) throw notFound('applicationTracker', trackerId)
    const { content } = await ReadDocument(relative)
    const rendered = await RenderSaved(relative)
    const bytes = new Uint8Array(await readFile(rendered.pdfPath))
    // Loaded on first use, like resume import's: pdf.js is large.
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
    // The readable text check reports a PDF that can't be read.
    const pdf = await readPdfForChecks(pdfjs, bytes).catch(() => null)
    const user = await GetUser()
    const front = parseFrontMatter(content)
    return validateDocument(
        {
            kind: front.kind,
            template: front.template !== null,
            pages: pdf?.pages ?? rendered.pages ?? 0,
            bytes: bytes.byteLength,
            pdf,
            markdown: content,
            keywords: tracker?.jobListing.skills.map((s) => s.name) ?? null,
            missingFonts: missingFontsIn(rendered.notices),
        },
        documentValidationSettings(user?.resumeValidation ?? DEFAULT_VALIDATION_SETTINGS, content),
    )
}
