// The preview's zoom controls (RES-376): the buttons step the zoom on top of the fit, the
// percentage shows it, and a fit button puts it back.
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import PdfPreview from '../../../src/components/resume/PdfPreview.vue'
import PdfView from '../../../src/components/resume/PdfView.vue'

const mountPreview = () =>
    mount(PdfPreview, {
        props: { data: new Uint8Array([1]), viewKey: 'a.pdf', emptyText: 'Nothing yet' },
        global: { stubs: { PdfView: true } },
    })

type Preview = ReturnType<typeof mountPreview>

const button = (wrapper: Preview, label: string) =>
    wrapper
        .findAll('button')
        .find((b) => b.text() === label || b.attributes('aria-label') === label)!

const shown = (wrapper: Preview) => wrapper.find('[aria-live="polite"]').text()

describe('PdfPreview zoom', () => {
    it('shows the fit as 100% and steps by 25 points', async () => {
        const wrapper = mountPreview()
        expect(shown(wrapper)).toBe('100%')
        await button(wrapper, 'Zoom in').trigger('click')
        await button(wrapper, 'Zoom in').trigger('click')
        expect(shown(wrapper)).toBe('150%')
        expect(wrapper.findComponent(PdfView).props('scale')).toBe(1.5)
        await button(wrapper, 'Zoom out').trigger('click')
        expect(shown(wrapper)).toBe('125%')
    })

    it("shows the wheel's zoom", async () => {
        const wrapper = mountPreview()
        wrapper.findComponent(PdfView).vm.$emit('update:scale', 1.1)
        await wrapper.vm.$nextTick()
        expect(shown(wrapper)).toBe('110%')
    })

    it('disables Zoom out at 25%', async () => {
        const wrapper = mountPreview()
        for (let i = 0; i < 3; i++) await button(wrapper, 'Zoom out').trigger('click')
        expect(shown(wrapper)).toBe('25%')
        expect(button(wrapper, 'Zoom out').attributes('disabled')).toBeDefined()
    })

    it('goes back to 100% on a fit button, even the one already on', async () => {
        const wrapper = mountPreview()
        await button(wrapper, 'Zoom in').trigger('click')
        await button(wrapper, 'Fit width').trigger('click')
        expect(shown(wrapper)).toBe('100%')
    })
})
