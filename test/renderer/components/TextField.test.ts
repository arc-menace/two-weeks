// The field's name with and without a visible label, its url type, and its dense height (sc-513).
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import TextField from '../../../src/components/ui/TextField.vue'

function mountField(props: Record<string, unknown>) {
    return mount(TextField, { props: { id: 'f', modelValue: '', ...props } })
}

describe('TextField', () => {
    it('names the input with a hidden label when there is no visible one', () => {
        const wrapper = mountField({ ariaLabel: 'Characters allowed' })
        expect(wrapper.find('label').exists()).toBe(false)
        expect(wrapper.get('input').attributes('aria-label')).toBe('Characters allowed')
    })

    it('lets a visible label name the input instead', () => {
        const wrapper = mountField({ label: 'Name', ariaLabel: 'Ignored' })
        expect(wrapper.get('label').attributes('for')).toBe('f')
        expect(wrapper.get('input').attributes('aria-label')).toBeUndefined()
    })

    it('ties its error to the input', () => {
        const wrapper = mountField({ ariaLabel: 'Limit', error: 'Too big' })
        const input = wrapper.get('input')
        expect(input.attributes('aria-invalid')).toBe('true')
        expect(wrapper.get(`#${input.attributes('aria-describedby')}`).text()).toBe('Too big')
    })

    // A real url input makes the form's submit refuse "google.com", which the app's checks accept.
    it('renders url as text with a url keyboard, so a bare domain submits', () => {
        const input = mountField({ type: 'url' }).get('input')
        expect(input.attributes('type')).toBe('text')
        expect(input.attributes('inputmode')).toBe('url')
    })

    it('is shorter when dense', () => {
        expect(mountField({}).get('input').classes()).toContain('h-11')
        expect(mountField({ dense: true }).get('input').classes()).toContain('h-9')
    })
})
