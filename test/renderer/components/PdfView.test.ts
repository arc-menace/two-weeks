// PdfView's failure text: a catalog reason, never pdf.js's own English (sc-430), and its
// Mod+scroll zoom on top of the fit (RES-376).
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PdfView from '../../../src/components/resume/PdfView.vue'

// pdf.js doesn't run under jsdom; each test sets what opening the bytes does
const { getDocument } = vi.hoisted(() => ({ getDocument: vi.fn() }))
vi.mock('../../../src/composables/pdf', () => ({ getDocument }))

const pdfError = (name: string, message: string) => Object.assign(new Error(message), { name })

let wrapper: VueWrapper | null = null

// Takes a maker, not a promise, so a rejection is never left unhandled before the view awaits it
async function failure(open: () => Promise<unknown>) {
    getDocument.mockImplementation(() => ({ promise: open() }))
    wrapper = mount(PdfView, {
        props: { data: new Uint8Array([1, 2, 3]), viewKey: 'a.pdf', zoom: 'width' },
    })
    await flushPromises()
    return wrapper.emitted('failed')
}

afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    vi.restoreAllMocks()
})

describe('PdfView', () => {
    it("says a file pdf.js can't open can't be read, not pdf.js's words", async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {})
        const emitted = await failure(() =>
            Promise.reject(pdfError('InvalidPDFException', 'Invalid PDF structure.')),
        )
        expect(emitted).toEqual([["the file can't be read as a PDF"]])
    })

    it('says a locked PDF is password-protected', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {})
        const emitted = await failure(() =>
            Promise.reject(pdfError('PasswordException', 'No password given')),
        )
        expect(emitted).toEqual([['it is password-protected']])
    })

    it("logs pdf.js's own error for the log window", async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        const err = pdfError('InvalidPDFException', 'Invalid PDF structure.')
        await failure(() => Promise.reject(err))
        expect(warn).toHaveBeenCalledWith("[pdf] couldn't open the PDF:", err)
    })

    it('says a page that fails to draw could not be drawn', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {})
        const doc = {
            numPages: 1,
            getPage: () => Promise.reject(new Error('Bad page')),
            loadingTask: { destroy: () => Promise.resolve() },
        }
        const emitted = await failure(() => Promise.resolve(doc))
        expect(emitted).toEqual([["a page couldn't be drawn"]])
    })
})

// A one-page PDF 200pt wide, which jsdom's 0-wide view fits to its 50px floor: a scale of 0.25.
function onePager() {
    const scales: number[] = []
    const page = {
        getViewport: ({ scale }: { scale: number }) => {
            scales.push(scale)
            return { width: 200 * scale, height: 280 * scale, scale }
        },
        render: () => ({ promise: Promise.resolve() }),
        getAnnotations: () => Promise.resolve([]),
        cleanup: () => {},
    }
    const doc = {
        numPages: 1,
        getPage: () => Promise.resolve(page),
        loadingTask: { destroy: () => Promise.resolve() },
    }
    getDocument.mockImplementation(() => ({ promise: Promise.resolve(doc) }))
    return scales
}

async function shown(scale = 1) {
    wrapper = mount(PdfView, {
        props: {
            data: new Uint8Array([1]),
            viewKey: 'a.pdf',
            zoom: 'width',
            scale,
            'onUpdate:scale': (value: number) => wrapper!.setProps({ scale: value }),
        },
    })
    await flushPromises()
    return wrapper
}

const pageOf = (view: VueWrapper) =>
    (view.element as HTMLElement).querySelector<HTMLElement>('.shadow-card')!

const wheel = (view: VueWrapper, init: WheelEventInit) => {
    const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, ...init })
    // Over a page, as the pointer would be; it bubbles to the view.
    pageOf(view).dispatchEvent(event)
    return event
}

describe('zooming with the wheel', () => {
    afterEach(() => vi.useRealTimers())

    it('zooms in on Ctrl+scroll up, instead of the window', async () => {
        onePager()
        const view = await shown()
        const event = wheel(view, { ctrlKey: true, deltaY: -100 })
        expect(event.defaultPrevented).toBe(true)
        expect(view.emitted('update:scale')![0][0]).toBeCloseTo(Math.exp(0.2))
    })

    it('leaves a plain scroll alone', async () => {
        onePager()
        const view = await shown()
        expect(wheel(view, { deltaY: -100 }).defaultPrevented).toBe(false)
        expect(view.emitted('update:scale')).toBeUndefined()
    })

    it('stretches the pages at once and redraws them sharp once the wheel stops', async () => {
        const scales = onePager()
        const view = await shown()
        vi.useFakeTimers()
        wheel(view, { ctrlKey: true, deltaY: -100 })
        const page = pageOf(view)
        expect(Number(page.style.zoom)).toBeCloseTo(Math.exp(0.2))
        scales.length = 0
        await vi.runAllTimersAsync()
        expect(scales).toContain(0.25 * Math.exp(0.2))
        expect(pageOf(view).style.zoom).toBe('')
    })

    it('stops at 400% and at 25%', async () => {
        onePager()
        const view = await shown()
        for (let i = 0; i < 20; i++) wheel(view, { ctrlKey: true, deltaY: -500 })
        expect(view.emitted('update:scale')!.at(-1)![0]).toBe(4)
        for (let i = 0; i < 20; i++) wheel(view, { ctrlKey: true, deltaY: 500 })
        expect(view.emitted('update:scale')!.at(-1)![0]).toBe(0.25)
    })

    it('draws at a scale set from outside, like a fit button putting it back', async () => {
        const scales = onePager()
        const view = await shown(2)
        expect(scales).toContain(0.5)
        scales.length = 0
        await view.setProps({ scale: 1 })
        await flushPromises()
        expect(scales).toContain(0.25)
        expect(scales).not.toContain(0.5)
    })

    it('starts another PDF at its fit', async () => {
        const scales = onePager()
        const view = await shown(2)
        scales.length = 0
        await view.setProps({ viewKey: 'b.pdf', data: new Uint8Array([2]) })
        await flushPromises()
        expect(view.emitted('update:scale')!.at(-1)).toEqual([1])
        expect(scales).toContain(0.25)
        expect(scales).not.toContain(0.5)
    })
})

describe('fitting the page', () => {
    it('fits a whole page to the same height whether or not a horizontal scrollbar shows (RES-383)', async () => {
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1024)
        vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(304)
        const clientHeight = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get')
        for (const visible of [304, 289]) {
            clientHeight.mockReturnValue(visible)
            const scales = onePager()
            wrapper = mount(PdfView, {
                props: { data: new Uint8Array([1]), viewKey: 'a.pdf', zoom: 'page' },
            })
            await flushPromises()
            // 304 less the padding is the page's own 280pt height.
            expect(scales.at(-1)).toBe(1)
            wrapper.unmount()
        }
    })
})
