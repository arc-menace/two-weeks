// The search picker from the keyboard (the company picker among others): what a screen
// reader is told is highlighted, and what Enter takes (A11Y-34).
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import SearchPicker from '../../../src/components/ui/SearchPicker.vue'

let wrapper: VueWrapper
afterEach(() => wrapper.unmount())

const scrolled = vi.fn()
Element.prototype.scrollIntoView = function (this: Element) {
    scrolled(this.id)
}

function mountPicker() {
    wrapper = mount(SearchPicker, {
        props: {
            id: 'company',
            label: 'Company',
            modelValue: null,
            items: [
                { id: 'acme', label: 'Acme' },
                { id: 'globex', label: 'Globex' },
            ],
        },
        attachTo: document.body,
    })
}

it('points at the highlighted option as the arrows move it, and keeps it in view', async () => {
    mountPicker()
    const input = wrapper.get('input')
    expect(input.attributes('aria-activedescendant')).toBeUndefined()

    await input.trigger('focus')
    const highlighted = () =>
        wrapper.get(`[id="${input.attributes('aria-activedescendant')}"][aria-selected="true"]`)
    expect(highlighted().text()).toBe('Acme')
    await input.trigger('keydown', { key: 'ArrowDown' })
    expect(highlighted().text()).toBe('Globex')
    await vi.waitFor(() =>
        expect(scrolled).toHaveBeenLastCalledWith(highlighted().attributes('id')),
    )

    await input.trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('update:modelValue')).toEqual([['globex']])
})
