// Which items a "Show all" list draws while it animates. jsdom has no layout or animations, so
// `animate` is a stand-in the test finishes by hand.
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import { useListExpand } from '../../../src/composables/listExpand'

let finish: (() => void)[] = []

beforeEach(() => {
    finish = []
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    Object.assign(HTMLElement.prototype, {
        animate() {
            let cancel = () => {}
            const finished = new Promise<void>((resolve, reject) => {
                finish.push(resolve)
                cancel = () => reject(new Error('cancelled'))
            })
            return { finished, cancel: () => cancel() }
        },
    })
})

afterEach(() => {
    vi.unstubAllGlobals()
    delete (HTMLElement.prototype as Partial<HTMLElement>).animate
})

function list() {
    const box = document.createElement('div')
    for (let i = 0; i < 3; i++) box.append(document.createElement('div'))
    return useListExpand(ref(box), 2)
}

async function finishAll() {
    for (const done of finish.splice(0)) done()
    await flushPromises()
}

// covers COMP-LIST-16
describe('useListExpand', () => {
    it('draws the rest at once on opening', async () => {
        const { expanded, drawn, toggle } = list()
        void toggle()
        await flushPromises()
        expect([expanded.value, drawn.value]).toEqual([true, true])
    })

    it('keeps the rest drawn on closing until they have faded', async () => {
        const { expanded, drawn, toggle } = list()
        void toggle()
        await flushPromises()
        await finishAll()

        void toggle()
        await flushPromises()
        expect([expanded.value, drawn.value]).toEqual([false, true])
        await finishAll()
        expect(drawn.value).toBe(false)
    })

    it('stays open when opened again before it has closed', async () => {
        const { expanded, drawn, toggle } = list()
        void toggle()
        await flushPromises()
        await finishAll()

        void toggle()
        await flushPromises()
        void toggle()
        await flushPromises()
        await finishAll()
        expect([expanded.value, drawn.value]).toEqual([true, true])
    })
})
