// The drag handle (sc-259): a keyboard can't drag, so Enter or Space asks for
// "Save PDF as…" instead (sc-323).
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import PdfDragHandle from '../../../src/components/resume/PdfDragHandle.vue'
import type { PdfDragApi } from '../../../src/composables/pdfExport'

function mountHandle() {
    const api: PdfDragApi = {
        preparePdfDrag: vi.fn(() => Promise.resolve('Resume.pdf')),
        startPdfDrag: vi.fn(() => Promise.resolve()),
    }
    return { api, wrapper: mount(PdfDragHandle, { props: { path: 'Resume', api } }) }
}

describe('PdfDragHandle', () => {
    it.each(['Enter', ' '])('asks for Save PDF as on %j', async (key) => {
        const { wrapper, api } = mountHandle()
        await wrapper.trigger('keydown', { key })

        expect(wrapper.emitted('savePdf')).toEqual([[]])
        expect(api.startPdfDrag).not.toHaveBeenCalled()
    })

    it('asks once while the key is held down', async () => {
        const { wrapper } = mountHandle()
        await wrapper.trigger('keydown', { key: 'Enter' })
        await wrapper.trigger('keydown', { key: 'Enter', repeat: true })

        expect(wrapper.emitted('savePdf')).toHaveLength(1)
    })

    it('says in its tooltip that Enter saves it', () => {
        const { wrapper } = mountHandle()
        expect(wrapper.attributes('title')).toBe(
            'Drag the PDF into an upload or a folder, or press Enter to save it',
        )
        expect(wrapper.attributes('aria-keyshortcuts')).toBe('Enter Space')
    })
})
