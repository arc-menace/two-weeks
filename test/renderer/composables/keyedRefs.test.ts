// The ref functions the tab bodies use to find their editors and details by tab.
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref, shallowReactive, watchEffect } from 'vue'
import { keyedRefs } from '../../../src/composables/keyedRefs'

const Item = defineComponent({
    props: { name: { type: String, required: true } },
    setup: (props, { expose }) => {
        expose({ name: props.name })
        return () => h('i', props.name)
    },
})

/** A list of Items by key, re-rendered whenever `tick` changes. */
function mountList(items: Map<string, { name: string }>, keys = ref(['a', 'b'])) {
    const tick = ref(0)
    const refOf = keyedRefs(items)
    const wrapper = mount(
        defineComponent({
            setup: () => () =>
                h(
                    'div',
                    { 'data-tick': tick.value },
                    keys.value.map((key) => h(Item, { key, name: key, ref: refOf(key) })),
                ),
        }),
    )
    return { wrapper, tick, keys, refOf }
}

describe('keyedRefs', () => {
    it('holds each mounted instance under its key', () => {
        const items = new Map<string, { name: string }>()
        mountList(items)

        expect([...items.keys()]).toEqual(['a', 'b'])
        expect(items.get('b')?.name).toBe('b')
    })

    it('hands back the same function for a key, so a re-render retriggers no reader', async () => {
        const items = shallowReactive(new Map<string, { name: string }>())
        const { tick, refOf } = mountList(items)
        const read = vi.fn(() => [...items.keys()])
        watchEffect(read, { flush: 'sync' })
        read.mockClear()

        expect(refOf('a')).toBe(refOf('a'))
        tick.value++
        await nextTick()

        expect(read).not.toHaveBeenCalled()
    })

    it('forgets an instance when it unmounts, and takes it again when it comes back', async () => {
        const items = new Map<string, { name: string }>()
        const { keys } = mountList(items)

        keys.value = ['a']
        await nextTick()
        expect([...items.keys()]).toEqual(['a'])

        keys.value = ['a', 'b']
        await nextTick()
        expect([...items.keys()]).toEqual(['a', 'b'])
    })
})
