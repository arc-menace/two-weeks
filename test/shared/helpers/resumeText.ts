// Hand-built PDF text for the resume parser and checks: rows of cells laid out
// like a one-column resume, so no pandoc, typst or pdf.js is needed.
import type { PdfText, TextItem } from '../../../src/shared/openResume'

export type Cell = string | { text: string; bold?: boolean }
/** A row's cells left to right; 'gap' adds the space that starts a new entry. */
export type Row = Cell[] | 'gap'

export const bold = (text: string): Cell => ({ text, bold: true })

const LINE = 14
const ENTRY_GAP = 10

/** One text item per cell, far enough apart on a row that none merge. */
export function textItems(rows: Row[]): TextItem[] {
    const items: TextItem[] = []
    let y = 750
    for (const row of rows) {
        if (row === 'gap') {
            y -= ENTRY_GAP
            continue
        }
        y -= LINE
        let x = 50
        row.forEach((cell, i) => {
            const { text, bold = false } = typeof cell === 'string' ? { text: cell } : cell
            const width = text.length * 5
            items.push({
                text,
                x,
                y,
                width,
                height: 10,
                fontName: bold ? 'ABCDEF+Serif-Bold' : 'ABCDEF+Serif-Regular',
                hasEOL: i === row.length - 1,
            })
            x += width + 100
        })
    }
    return items
}

export const HEADER: Row[] = [
    [bold('Jane Doe')],
    ['jane@janedoe.dev', '|', '(555) 010-0199', '|', 'Denver, CO'],
]
export const SENIOR: Row[] = [
    [bold('Senior Engineer at Acme'), 'Jan 2021 – Present'],
    ['•', 'Led the move of card settlement to streaming with Go and Kafka'],
]
export const JUNIOR: Row[] = [
    [bold('Engineer at Initech'), 'Jun 2017 – Dec 2020'],
    ['•', 'Built the reporting API behind the customer dashboard'],
]
export const EDUCATION: Row[] = [
    [bold('EDUCATION')],
    [bold('B.S. Computer Science at University of Colorado'), '2017'],
]

/** Two jobs, newest first, and a school, every check passing. */
export const RESUME_ROWS: Row[] = [
    ...HEADER,
    [bold('EXPERIENCE')],
    ...SENIOR,
    'gap',
    ...JUNIOR,
    ...EDUCATION,
]

export function pdfText(rows: Row[] = RESUME_ROWS, images = 0): PdfText {
    return { textItems: textItems(rows), images }
}
