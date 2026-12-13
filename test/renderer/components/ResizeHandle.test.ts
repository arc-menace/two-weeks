// The panel resize handle the Documents panel and the AI chat share: which way grows
// the panel, and that every way of moving it stays within its bounds.
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ResizeHandle from '../../../src/components/ui/ResizeHandle.vue'

function handle(grows: 'right' | 'up', size = 300) {
    const wrapper = mount(ResizeHandle, {
        props: {
            label: 'Resize',
            grows,
            min: 200,
            max: 400,
            defaultSize: 280,
            modelValue: size,
            'onUpdate:modelValue': (value: number) => wrapper.setProps({ modelValue: value }),
        },
    })
    return wrapper
}

const sizeOf = (wrapper: ReturnType<typeof handle>) => wrapper.props('modelValue')

describe('ResizeHandle', () => {
    it.each([
        ['right', 'ArrowRight', 'ArrowLeft', 'vertical'],
        ['up', 'ArrowUp', 'ArrowDown', 'horizontal'],
    ] as const)(
        'grows %s with %s and shrinks with %s',
        async (grows, bigger, smaller, orientation) => {
            const wrapper = handle(grows)
            expect(wrapper.attributes('aria-orientation')).toBe(orientation)
            await wrapper.trigger('keydown', { key: bigger })
            expect(sizeOf(wrapper)).toBe(316)
            await wrapper.trigger('keydown', { key: smaller })
            await wrapper.trigger('keydown', { key: smaller })
            expect(sizeOf(wrapper)).toBe(284)
        },
    )

    it('stays within its bounds, and Home, End and a double-click jump', async () => {
        const wrapper = handle('right', 395)
        await wrapper.trigger('keydown', { key: 'ArrowRight' })
        expect(sizeOf(wrapper)).toBe(400)
        await wrapper.trigger('keydown', { key: 'Home' })
        expect(sizeOf(wrapper)).toBe(200)
        await wrapper.trigger('keydown', { key: 'End' })
        expect(sizeOf(wrapper)).toBe(400)
        await wrapper.trigger('dblclick')
        expect(sizeOf(wrapper)).toBe(280)
    })

    it('ignores other keys', async () => {
        const wrapper = handle('up')
        await wrapper.trigger('keydown', { key: 'ArrowRight' })
        expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    })
})
