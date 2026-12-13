// The switch's name, hidden or shown beside it, and that a click on the shown text flips it (sc-513).
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ToggleSwitch from '../../../src/components/ui/ToggleSwitch.vue'

function mountSwitch(props: { labelSide?: 'start' | 'end' } = {}, slot?: string) {
    const wrapper = mount(ToggleSwitch, {
        props: {
            modelValue: false,
            label: 'Dark theme',
            ...props,
            'onUpdate:modelValue': (value: boolean) => void wrapper.setProps({ modelValue: value }),
        },
        slots: slot ? { default: slot } : undefined,
        attachTo: document.body,
    })
    return wrapper
}

describe('ToggleSwitch', () => {
    it('names itself for screen readers only by default', () => {
        const wrapper = mountSwitch()
        expect(wrapper.get('[role="switch"]').attributes('aria-label')).toBe('Dark theme')
        expect(wrapper.text()).toBe('')
        wrapper.unmount()
    })

    it.each([
        ['start', 0],
        ['end', 1],
    ] as const)('shows the label on the %s side', (labelSide, textIndex) => {
        const wrapper = mountSwitch({ labelSide })
        const label = wrapper.get('label')
        expect(label.text()).toBe('Dark theme')
        const children = [...label.element.children]
        expect(children[textIndex]?.textContent).toBe('Dark theme')
        expect(wrapper.get('[role="switch"]').attributes('aria-label')).toBe('Dark theme')
        wrapper.unmount()
    })

    it('flips when its shown text is clicked', async () => {
        const wrapper = mountSwitch({ labelSide: 'start' })
        ;(wrapper.get('label > span').element as HTMLElement).click()
        await wrapper.vm.$nextTick()
        expect(wrapper.get('[role="switch"]').attributes('aria-checked')).toBe('true')
        wrapper.unmount()
    })

    it('shows slot content in place of the label but keeps the label as the name', () => {
        const wrapper = mountSwitch({ labelSide: 'start' }, '<b>Slow data</b><i>Adds a delay</i>')
        expect(wrapper.get('label').text()).toBe('Slow dataAdds a delay')
        expect(wrapper.get('[role="switch"]').attributes('aria-label')).toBe('Dark theme')
        wrapper.unmount()
    })
})
