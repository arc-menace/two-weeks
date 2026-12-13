// Template thumbnails (sc-303): a render's first page is drawn once, redrawn
// when the template renders again, and overlapping asks share one load.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ThumbnailApi } from '../../../src/composables/templateThumbnails'
import type { RenderedPdf } from '../../../src/shared/render'

// pdf.js doesn't run under jsdom; a one-page document stands in.
const getDocument = vi.fn(() => ({
    promise: Promise.resolve({
        getPage: () =>
            Promise.resolve({
                getViewport: ({ scale }: { scale: number }) => ({
                    width: 612 * scale,
                    height: 792 * scale,
                }),
                render: () => ({ promise: Promise.resolve() }),
                cleanup: () => undefined,
            }),
        loadingTask: { destroy: () => Promise.resolve() },
    }),
}))
vi.mock('../../../src/composables/pdf', () => ({ getDocument }))

let templateThumbnail: typeof import('../../../src/composables/templateThumbnails').templateThumbnail
let api: { [K in keyof ThumbnailApi]: ReturnType<typeof vi.fn<ThumbnailApi[K]>> }
let urls: number
const revoked: string[] = []

const rendered = (at: number): RenderedPdf => ({
    pdfPath: '/cache/classic.pdf',
    pages: 1,
    renderedAt: new Date(at),
})

beforeEach(async () => {
    // The drawn urls live in module state for the session.
    vi.resetModules()
    ;({ templateThumbnail } = await import('../../../src/composables/templateThumbnails'))
    getDocument.mockClear()
    urls = 0
    revoked.length = 0
    vi.stubGlobal('URL', {
        ...URL,
        createObjectURL: () => `blob:${++urls}`,
        revokeObjectURL: (url: string) => revoked.push(url),
    })
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((resolve) =>
        resolve(new Blob(['png'])),
    )
    api = {
        templatePreview: vi.fn<ThumbnailApi['templatePreview']>(),
        readRenderedPdf: vi.fn<ThumbnailApi['readRenderedPdf']>(),
    }
    api.readRenderedPdf.mockResolvedValue(new Uint8Array([1]))
})

afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

describe('templateThumbnail', () => {
    it("draws the template's first page", async () => {
        api.templatePreview.mockResolvedValue(rendered(1))
        expect(await templateThumbnail('Classic', api)).toBe('blob:1')
        expect(api.templatePreview).toHaveBeenCalledWith('Classic')
        expect(api.readRenderedPdf).toHaveBeenCalledWith('/cache/classic.pdf')
    })

    it('reuses the drawn url while the render is the same', async () => {
        api.templatePreview.mockResolvedValue(rendered(1))
        await templateThumbnail('Classic', api)
        expect(await templateThumbnail('Classic', api)).toBe('blob:1')
        expect(api.readRenderedPdf).toHaveBeenCalledOnce()
        expect(getDocument).toHaveBeenCalledOnce()
    })

    it('redraws for a new renderedAt and revokes the old url', async () => {
        api.templatePreview.mockResolvedValue(rendered(1))
        await templateThumbnail('Classic', api)
        api.templatePreview.mockResolvedValue(rendered(2))
        expect(await templateThumbnail('Classic', api)).toBe('blob:2')
        expect(revoked).toEqual(['blob:1'])
    })

    it('is null when the template has no preview', async () => {
        api.templatePreview.mockResolvedValue(null)
        expect(await templateThumbnail('Classic', api)).toBeNull()
        expect(api.readRenderedPdf).not.toHaveBeenCalled()
    })

    it('is null when the preview throws', async () => {
        api.templatePreview.mockRejectedValue(new Error('render failed'))
        expect(await templateThumbnail('Classic', api)).toBeNull()
    })

    it('is null when the PDF cannot be read', async () => {
        api.templatePreview.mockResolvedValue(rendered(1))
        api.readRenderedPdf.mockRejectedValue(new Error('ENOENT'))
        expect(await templateThumbnail('Classic', api)).toBeNull()
    })

    it('shares one load between overlapping calls for a template', async () => {
        api.templatePreview.mockResolvedValue(rendered(1))
        const [a, b] = await Promise.all([
            templateThumbnail('Classic', api),
            templateThumbnail('Classic', api),
        ])
        expect([a, b]).toEqual(['blob:1', 'blob:1'])
        expect(api.templatePreview).toHaveBeenCalledOnce()
    })

    it('asks again once a load has finished', async () => {
        api.templatePreview.mockResolvedValue(null)
        await templateThumbnail('Classic', api)
        await templateThumbnail('Classic', api)
        expect(api.templatePreview).toHaveBeenCalledTimes(2)
    })
})

describe('styleThumbnail (sc-413)', () => {
    it("draws the document in the template's style, revoking the last one for the pair", async () => {
        const { styleThumbnail } = await import('../../../src/composables/templateThumbnails')
        const styleApi = {
            stylePreview: vi.fn().mockResolvedValue(rendered(1)),
            readRenderedPdf: api.readRenderedPdf,
        }
        expect(await styleThumbnail('Mine', 'Classic', styleApi)).toBe('blob:1')
        expect(styleApi.stylePreview).toHaveBeenCalledWith('Mine', 'Classic')
        expect(await styleThumbnail('Mine', 'Classic', styleApi)).toBe('blob:2')
        expect(revoked).toEqual(['blob:1'])
    })

    it('is null when it fails to render', async () => {
        const { styleThumbnail } = await import('../../../src/composables/templateThumbnails')
        const failing = {
            stylePreview: vi.fn().mockResolvedValue(null),
            readRenderedPdf: api.readRenderedPdf,
        }
        expect(await styleThumbnail('Mine', 'Classic', failing)).toBeNull()
        failing.stylePreview.mockRejectedValue(new Error('gone'))
        expect(await styleThumbnail('Mine', 'Classic', failing)).toBeNull()
    })
})
