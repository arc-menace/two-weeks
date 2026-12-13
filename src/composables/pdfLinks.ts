// Where a PDF page's web links sit, so the preview can lay real links over the
// canvas pdf.js draws (the canvas itself can't be clicked through to a url).

export type PdfLinkArea = { url: string; left: number; top: number; width: number; height: number }

/** The parts of a pdf.js page viewport this uses. */
export type ViewportLike = { convertToViewportPoint(x: number, y: number): number[] }

// Anything else (javascript:, file:) must never become an href inside the app.
const OPENABLE = /^(?:https?:\/\/|mailto:)/i

/** Link annotations with an http, https or mailto url, in the viewport's CSS pixels. */
export function linkAreas(annotations: unknown[], viewport: ViewportLike): PdfLinkArea[] {
    return annotations.flatMap((a) => {
        const { subtype, url, rect } = (a ?? {}) as {
            subtype?: unknown
            url?: unknown
            rect?: unknown
        }
        if (subtype !== 'Link' || typeof url !== 'string' || !OPENABLE.test(url)) return []
        if (!Array.isArray(rect) || rect.length !== 4) return []
        const [px1, py1, px2, py2] = rect as [number, number, number, number]
        const [x1, y1] = viewport.convertToViewportPoint(px1, py1) as [number, number]
        const [x2, y2] = viewport.convertToViewportPoint(px2, py2) as [number, number]
        const left = Math.min(x1, x2)
        const top = Math.min(y1, y2)
        return [{ url, left, top, width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) }]
    })
}
