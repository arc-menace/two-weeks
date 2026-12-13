// The navigator rows' rename field (sc-433): what Enter, Escape and leaving the field emit.
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import InlineRenameField from '../../../src/components/ui/InlineRenameField.vue'

let wrapper: VueWrapper

function mountField(value = 'Drafts') {
    wrapper = mount(InlineRenameField, {
        props: { value, label: `Rename ${value}` },
        attachTo: document.body,
    })
    return wrapper.find('input')
}

afterEach(() => wrapper.unmount())

describe('the rename field', () => {
    it('starts with the name, focused', () => {
        const input = mountField()
        expect(input.element.value).toBe('Drafts')
        expect(document.activeElement).toBe(input.element)
    })

    it('emits the trimmed name on Enter, once even when the blur follows', async () => {
        const input = mountField()
        await input.setValue('  Sent  ')
        await wrapper.find('form').trigger('submit')
        await input.trigger('blur')
        expect(wrapper.emitted('rename')).toEqual([['Sent']])
        expect(wrapper.emitted('cancel')).toBeUndefined()
    })

    it('emits the name on leaving the field', async () => {
        const input = mountField()
        await input.setValue('Sent')
        await input.trigger('blur')
        expect(wrapper.emitted('rename')).toEqual([['Sent']])
    })

    it('cancels on a blank or unchanged name', async () => {
        const input = mountField()
        await input.setValue('   ')
        await input.trigger('blur')
        expect(wrapper.emitted('cancel')).toHaveLength(1)
        wrapper.unmount()

        const again = mountField()
        await again.trigger('blur')
        expect(wrapper.emitted('cancel')).toHaveLength(1)
        expect(wrapper.emitted('rename')).toBeUndefined()
    })

    it('cancels on Escape, ignoring the blur that follows', async () => {
        const input = mountField()
        await input.setValue('Sent')
        await input.trigger('keydown', { key: 'Escape' })
        await input.trigger('blur')
        expect(wrapper.emitted('cancel')).toHaveLength(1)
        expect(wrapper.emitted('rename')).toBeUndefined()
    })
})
