// The Edit/Preview button stays put while the text goes from empty to typed (LIST-7).
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import MarkdownField from '../../../src/components/ui/MarkdownField.vue'

function mountField(value: string) {
    return mount(MarkdownField, {
        props: {
            id: 'notes',
            label: 'Notes',
            modelValue: value,
            'onUpdate:modelValue': (v: string) => wrapperRef.setProps({ modelValue: v }),
        },
    })
}

let wrapperRef: ReturnType<typeof mountField>

describe('MarkdownField', () => {
    it('shows a disabled Preview while empty and enables it once text is typed', async () => {
        wrapperRef = mountField('')
        const toggle = () => wrapperRef.find('button')
        expect(toggle().text()).toBe('Preview')
        expect(toggle().attributes('disabled')).toBeDefined()

        await wrapperRef.find('textarea').setValue('Called the recruiter')
        expect(toggle().attributes('disabled')).toBeUndefined()

        await toggle().trigger('click')
        expect(wrapperRef.find('textarea').exists()).toBe(false)
        expect(toggle().text()).toBe('Edit')
    })
})
