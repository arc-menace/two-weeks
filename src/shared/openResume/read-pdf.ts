import type { TextItem, TextItems } from './types'

/** The parts of a pdf.js document this reads, so neither process imports pdf.js here. */
export type PdfDocumentLike = {
    numPages: number
    getPage(n: number): Promise<PdfPageLike>
}
export type PdfPageLike = {
    getTextContent(): Promise<{ items: unknown[] }>
    getOperatorList(): Promise<{ fnArray: number[] }>
    commonObjs: { get(id: string): unknown }
    cleanup(): unknown
}

type PdfjsTextItem = {
    str: string
    transform: number[]
    width: number
    height: number
    fontName: string
    hasEOL: boolean
}

/**
 * pdf.js doesn't always flag the end of a line (a large name above a smaller
 * contact line came through as one), so an item whose next sits on another
 * baseline ends its line too, as does a page's last.
 */
const markLineEnds = (items: TextItems) => {
    items.forEach((item, i) => {
        const next = items[i + 1]
        if (!next) return void (item.hasEOL = true)
        if (item.hasEOL || (next.hasEOL && next.text.trim() === '')) return
        const height = Math.min(item.height || next.height, next.height || item.height)
        if (height > 0 && Math.abs(next.y - item.y) > height / 2) item.hasEOL = true
    })
}

export type PdfText = {
    textItems: TextItems
    /** How many of `imageOps` the pages draw. */
    images: number
}

/**
 * Step 1: Read pdf and output textItems by concatenating results from each page.
 *
 * It returns a new TextItem type, which adds x and y positions and replaces the
 * loaded font name with the original font name.
 */
export const readPdf = async (pdfFile: PdfDocumentLike, imageOps: number[]): Promise<PdfText> => {
    let textItems: TextItems = []
    let images = 0

    for (let i = 1; i <= pdfFile.numPages; i++) {
        const page = await pdfFile.getPage(i)
        const textContent = await page.getTextContent()

        // Wait for font data to be loaded
        const { fnArray } = await page.getOperatorList()
        images += fnArray.filter((fn) => imageOps.includes(fn)).length
        const commonObjs = page.commonObjs

        const pageTextItems: TextItems = []
        for (const item of textContent.items) {
            // Marked content items have no text.
            if (typeof (item as PdfjsTextItem).str !== 'string') continue
            const { str, transform, width, height, fontName, hasEOL } = item as PdfjsTextItem

            // Origin (0, 0) is bottom left.
            const x = transform[4] ?? 0
            const y = transform[5] ?? 0

            // Non system fonts have a loaded name, e.g. "g_d8_f1"; commonObjs has the
            // original (e.g. "GVDLYI+Arial-BoldMT").
            let original = fontName
            try {
                const font = commonObjs.get(fontName) as { name?: unknown } | null
                if (typeof font?.name === 'string') original = font.name
            } catch {
                // Not loaded: keep the loaded name.
            }

            // pdfjs reads a "-" as "-­‐" (with a soft hyphen in between) in some files.
            const text = str.replace(/-­‐/g, '-')

            pageTextItems.push({ text, x, y, width, height, fontName: original, hasEOL })
        }
        markLineEnds(pageTextItems)
        textItems.push(...pageTextItems)
        page.cleanup()
    }

    // Filter out empty space textItem noise
    const isEmptySpace = (textItem: TextItem) => !textItem.hasEOL && textItem.text.trim() === ''
    textItems = textItems.filter((textItem) => !isEmptySpace(textItem))

    return { textItems, images }
}

/** The pdf.js pieces the resume checks use; the renderer and main each pass their own build. */
export type PdfjsLike = {
    getDocument(source: { data: Uint8Array; fontExtraProperties: boolean; verbosity?: number }): {
        promise: Promise<PdfDocumentLike>
        destroy(): unknown
    }
    OPS: {
        paintImageXObject: number
        paintInlineImageXObject: number
        paintImageXObjectRepeat: number
    }
}

/** A rendered PDF as the resume checks read it (sc-368): its text, the images it draws, its pages. */
export async function readPdfForChecks(
    pdfjs: PdfjsLike,
    bytes: Uint8Array,
): Promise<PdfText & { pages: number }> {
    const { OPS } = pdfjs
    // pdf.js takes ownership of the buffer; the font's real name needs the extra properties.
    const task = pdfjs.getDocument({ data: bytes.slice(), fontExtraProperties: true, verbosity: 0 })
    try {
        const pdf = await task.promise
        const text = await readPdf(pdf, [
            OPS.paintImageXObject,
            OPS.paintInlineImageXObject,
            OPS.paintImageXObjectRepeat,
        ])
        return { ...text, pages: pdf.numPages }
    } finally {
        void task.destroy()
    }
}
