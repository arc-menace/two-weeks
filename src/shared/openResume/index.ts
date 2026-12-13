import { groupTextItemsIntoLines } from './group-text-items-into-lines'
import { groupLinesIntoSections } from './group-lines-into-sections'
import { extractResumeFromSections } from './extract-resume-from-sections'
import type { Lines, Resume, ResumeSectionToLines, TextItems } from './types'

export { readPdf, readPdfForChecks } from './read-pdf'
export type { PdfDocumentLike, PdfjsLike, PdfText } from './read-pdf'
export type * from './types'

export type ParsedResume = {
    lines: Lines
    sections: ResumeSectionToLines
    resume: Resume
}

/**
 * Parses a resume from a pdf's text items (read-pdf.ts).
 *
 * Note: The parser algorithm only works for single column resume in English language
 */
export const parseResume = (textItems: TextItems): ParsedResume => {
    // Step 2. Group text items into lines
    const lines = groupTextItemsIntoLines(textItems)

    // Step 3. Group lines into sections
    const sections = groupLinesIntoSections(lines)

    // Step 4. Extract resume from sections
    const resume = extractResumeFromSections(sections)

    return { lines, sections, resume }
}
