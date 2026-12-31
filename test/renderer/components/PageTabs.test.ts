// The bar under PageTabs sliding between tabs (A11Y-33), measured from fake tab positions since jsdom
// lays nothing out.
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PageTabs from '../../../src/components/ui/PageTabs.vue'

const TABS = [
    { value: 'documents', label: 'Documents' },
    { value: 'templates', label: 'Templates' },
]
const animate = vi.fn()
let wrapper: VueWrapper
let reduced: boolean
let widths: Record<string, number>

beforeEach(() => {
    reduced = false
    widths = { Documents: 100, Templates: 50 }
    animate.mockReset()
    HTMLElement.prototype.animate = animate
    vi.stubGlobal('matchMedia', () => ({ matches: reduced }))
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
    ) {
        const label = this.parentElement!.textContent.trim()
        return { left: label === 'Documents' ? 0 : 100, width: widths[label] } as DOMRect
    })
    wrapper = mount(PageTabs, { props: { tabs: TABS, modelValue: 'documents' } })
})

afterEach(() => {
    wrapper.unmount()
    delete (HTMLElement.prototype as Partial<HTMLElement>).animate
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

async function pick(value: string) {
    await wrapper.setProps({ modelValue: value })
    await nextTick()
}

describe('the bar', () => {
    it('is under the selected tab only, and stays still until another is picked', () => {
        expect(wrapper.findAll('.tw-tabs__bar')).toHaveLength(1)
        expect(wrapper.find('[aria-selected="true"] .tw-tabs__bar').exists()).toBe(true)
        expect(animate).not.toHaveBeenCalled()
    })

    it("slides from the old tab's place and width to the new one's", async () => {
        await pick('templates')
        expect(wrapper.find('[aria-selected="true"]').text()).toBe('Templates')
        expect(animate).toHaveBeenCalledOnce()
        expect(animate.mock.calls[0][0]).toEqual({
            transform: ['translateX(-100px) scaleX(2)', 'none'],
        })
    })

    it('moves at once with reduced motion', async () => {
        reduced = true
        await pick('templates')
        expect(wrapper.find('[aria-selected="true"] .tw-tabs__bar').exists()).toBe(true)
        expect(animate).not.toHaveBeenCalled()
    })

    it("doesn't slide while the tabs are hidden", async () => {
        widths = { Documents: 0, Templates: 0 }
        await pick('templates')
        expect(animate).not.toHaveBeenCalled()
    })
})
