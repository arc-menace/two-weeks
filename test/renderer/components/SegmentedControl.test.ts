// The shared segmented control: which segment reads as checked, what a click picks, and the slot.
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import SegmentedControl from '../../../src/components/ui/SegmentedControl.vue'

const OPTIONS = [
    { value: 'a', label: 'Alpha', title: 'First letter' },
    { value: 'b', label: 'Beta' },
    { value: null, label: 'None' },
]

function mountControl(
    modelValue: string | null,
    slot?: (props: { option: { label: string } }) => unknown,
) {
    return mount(SegmentedControl, {
        props: {
            modelValue,
            options: OPTIONS,
            label: 'Letter',
            'onUpdate:modelValue': () => {},
        },
        slots: slot ? { default: slot } : undefined,
    })
}

const checked = (wrapper: ReturnType<typeof mountControl>) =>
    wrapper.findAll('[role="radio"]').map((r) => r.attributes('aria-checked'))

describe('SegmentedControl', () => {
    it('is a labelled radiogroup with one radio per option', () => {
        const wrapper = mountControl('a')
        expect(wrapper.find('[role="radiogroup"]').attributes('aria-label')).toBe('Letter')
        expect(wrapper.findAll('[role="radio"]').map((r) => r.text())).toEqual([
            'Alpha',
            'Beta',
            'None',
        ])
    })

    it('marks only the selected option as checked', () => {
        expect(checked(mountControl('b'))).toEqual(['false', 'true', 'false'])
    })

    it('treats a null value as an option of its own', () => {
        expect(checked(mountControl(null))).toEqual(['false', 'false', 'true'])
    })

    it('emits the clicked option, null included', async () => {
        const wrapper = mountControl('a')
        await wrapper.findAll('[role="radio"]')[1].trigger('click')
        await wrapper.findAll('[role="radio"]')[2].trigger('click')
        expect(wrapper.emitted('update:modelValue')).toEqual([['b'], [null]])
    })

    it('is one Tab stop, the checked radio, and arrows check the next', async () => {
        const wrapper = mountControl('b')
        const radios = wrapper.findAll('[role="radio"]')
        expect(radios.map((r) => r.attributes('tabindex'))).toEqual(['-1', '0', '-1'])

        await radios[1].trigger('keydown', { key: 'ArrowRight' })
        await radios[1].trigger('keydown', { key: 'ArrowUp' })
        await radios[0].trigger('keydown', { key: 'ArrowLeft' })
        await radios[0].trigger('keydown', { key: 'Home' })
        expect(wrapper.emitted('update:modelValue')).toEqual([[null], ['a'], [null], ['a']])
    })

    it("shows an option's title as hover text", () => {
        const radios = mountControl('a').findAll('[role="radio"]')
        expect(radios[0].attributes('title')).toBe('First letter')
        expect(radios[1].attributes('title')).toBeUndefined()
    })

    it('renders the slot in place of the bare label', () => {
        const wrapper = mountControl('a', ({ option }) => h('em', option.label.toUpperCase()))
        expect(wrapper.findAll('[role="radio"] em').map((e) => e.text())).toEqual([
            'ALPHA',
            'BETA',
            'NONE',
        ])
    })
})
