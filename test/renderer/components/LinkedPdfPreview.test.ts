// A linked PDF tab watches its file while open and rereads it when main says it
// changed (sc-323).
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import LinkedPdfPreview from '../../../src/components/resume/LinkedPdfPreview.vue'
import PdfFilePreview from '../../../src/components/resume/PdfFilePreview.vue'

type LinkedPdfApi = Pick<
    Window['api'],
    | 'readApplicationPdf'
    | 'watchApplicationPdf'
    | 'unwatchApplicationPdf'
    | 'onApplicationPdfChanged'
>

function fakeApi() {
    let listener: ((linkId: string) => void) | null = null
    const api = {
        readApplicationPdf: vi.fn(() => Promise.resolve(new Uint8Array([1]))),
        watchApplicationPdf: vi.fn(() => Promise.resolve()),
        unwatchApplicationPdf: vi.fn(() => Promise.resolve()),
        onApplicationPdfChanged: vi.fn((l: (linkId: string) => void) => {
            listener = l
            return () => (listener = null)
        }),
    } satisfies LinkedPdfApi
    return { api, changed: (linkId: string) => listener?.(linkId), listening: () => !!listener }
}

const mountPreview = (api: LinkedPdfApi, linkId = 'link-1') =>
    mount(LinkedPdfPreview, {
        props: { viewKey: `linked:${linkId}`, linkId, api },
        global: { stubs: { PdfFilePreview: true } },
    })

const version = (wrapper: ReturnType<typeof mountPreview>) =>
    wrapper.findComponent(PdfFilePreview).props('version') as number

describe('LinkedPdfPreview', () => {
    it("watches the link's file while open and rereads on its change", async () => {
        const { api, changed } = fakeApi()
        const wrapper = mountPreview(api)
        expect(api.watchApplicationPdf).toHaveBeenCalledWith('link-1')
        expect(version(wrapper)).toBe(0)

        changed('another-link')
        await flushPromises()
        expect(version(wrapper)).toBe(0)

        changed('link-1')
        await flushPromises()
        expect(version(wrapper)).toBe(1)
    })

    it('lets go of the watch when the tab closes', async () => {
        const { api, listening } = fakeApi()
        const wrapper = mountPreview(api)
        wrapper.unmount()
        await flushPromises()

        expect(api.unwatchApplicationPdf).toHaveBeenCalledWith('link-1')
        expect(listening()).toBe(false)
    })

    it('releases only after a watch still being set up', async () => {
        const { api } = fakeApi()
        let finish = () => {}
        api.watchApplicationPdf.mockImplementation(
            () => new Promise<void>((resolve) => (finish = resolve)),
        )
        const wrapper = mountPreview(api)
        wrapper.unmount()
        await flushPromises()
        expect(api.unwatchApplicationPdf).not.toHaveBeenCalled()

        finish()
        await flushPromises()
        expect(api.unwatchApplicationPdf).toHaveBeenCalledWith('link-1')
    })

    it('still shows the file when the watch fails', async () => {
        const { api } = fakeApi()
        api.watchApplicationPdf.mockImplementation(() => Promise.reject(new Error('gone')))
        const wrapper = mountPreview(api)
        await flushPromises()

        expect(wrapper.findComponent(PdfFilePreview).exists()).toBe(true)
    })
})
