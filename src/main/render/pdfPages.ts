// Page count from a PDF's page tree. typst writes the tree uncompressed, so the
// root `/Type /Pages` dictionary's `/Count` is readable as text. Intermediate
// nodes carry smaller counts, so the largest is the document's.
const PAGES_DICT = /\/Type\s*\/Pages(?![A-Za-z])/g

export function pdfPageCount(bytes: Uint8Array): number | null {
    const text = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('latin1')
    let pages: number | null = null
    for (const match of text.matchAll(PAGES_DICT)) {
        const start = text.lastIndexOf('<<', match.index)
        const end = text.indexOf('>>', match.index)
        if (start < 0 || end < 0) continue
        const count = /\/Count\s+(\d+)/.exec(text.slice(start, end))
        if (count) pages = Math.max(pages ?? 0, Number(count[1]))
    }
    return pages
}
