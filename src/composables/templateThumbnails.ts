// Template thumbnails (sc-303): the first page of a template's PDF from the
// render cache, so editing a template updates it. Each render's page is drawn
// once and kept as an object url for the session.
import type { RenderedPdf } from '../shared/render'

export type ThumbnailApi = Pick<Window['api'], 'templatePreview' | 'readRenderedPdf'>

/** Drawn this many CSS pixels wide, at the screen's pixel ratio. */
const WIDTH = 220

const drawn = new Map<string, { stamp: string; url: string }>()
const loading = new Map<string, Promise<string | null>>()

const stampOf = (pdf: RenderedPdf) => `${pdf.pdfPath}@${new Date(pdf.renderedAt).getTime()}`

/** An image url of the template's first page; null when it can't render. */
export function templateThumbnail(path: string, api: ThumbnailApi = window.api) {
    let pending = loading.get(path)
    if (!pending) {
        pending = load(path, api)
            .catch(() => null)
            .finally(() => loading.delete(path))
        loading.set(path, pending)
    }
    return pending
}

async function load(path: string, api: ThumbnailApi) {
    const pdf = await api.templatePreview(path)
    if (!pdf) return null
    const stamp = stampOf(pdf)
    const known = drawn.get(path)
    if (known?.stamp === stamp) return known.url
    const url = await firstPage(await api.readRenderedPdf(pdf.pdfPath))
    if (known) URL.revokeObjectURL(known.url)
    drawn.set(path, { stamp, url })
    return url
}

export type StyleThumbnailApi = Pick<Window['api'], 'stylePreview' | 'readRenderedPdf'>

/**
 * An image url of the document at `path` in `template`'s style (sc-413); null when
 * it can't render. Drawn again on every ask, since the document may have changed.
 */
export async function styleThumbnail(
    path: string,
    template: string,
    api: StyleThumbnailApi = window.api,
): Promise<string | null> {
    try {
        const pdf = await api.stylePreview(path, template)
        if (!pdf) return null
        const key = `${path}\0${template}`
        const url = await firstPage(await api.readRenderedPdf(pdf.pdfPath))
        const old = drawnStyles.get(key)
        if (old) URL.revokeObjectURL(old)
        drawnStyles.set(key, url)
        return url
    } catch {
        return null
    }
}

/** The latest style thumbnail per document and template, revoked when replaced. */
const drawnStyles = new Map<string, string>()

async function firstPage(bytes: Uint8Array) {
    const { getDocument } = await import('./pdf')
    // pdf.js takes ownership of the buffer it is given.
    const doc = await getDocument({ data: bytes.slice() }).promise
    try {
        const page = await doc.getPage(1)
        const base = page.getViewport({ scale: 1 })
        const viewport = page.getViewport({
            scale: (WIDTH / base.width) * (window.devicePixelRatio || 1),
        })
        const canvas = document.createElement('canvas')
        canvas.width = Math.floor(viewport.width)
        canvas.height = Math.floor(viewport.height)
        await page.render({ canvas, viewport }).promise
        page.cleanup()
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve))
        if (!blob) throw new Error("couldn't draw the page")
        return URL.createObjectURL(blob)
    } finally {
        void doc.loadingTask.destroy()
    }
}
