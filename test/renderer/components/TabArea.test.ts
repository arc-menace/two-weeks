// The tab shortcuts, which leave tabs alone while a page's list covers them.
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TabArea from '../../../src/components/ui/TabArea.vue'
import TabStrip from '../../../src/components/ui/TabStrip.vue'
import { dispatchShortcut } from '../../../src/composables/shortcuts'
import { endDrag, startGroupDrag } from '../../../src/composables/tabDrag'
import { emptyTabLayout, openTab } from '../../../src/composables/tabLayout'

let wrapper: VueWrapper
let visible: boolean
const focus = vi.fn()
const close = vi.fn()

beforeEach(() => {
    visible = true
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            disconnect() {}
        },
    )
    // jsdom has neither layout nor this.
    HTMLElement.prototype.checkVisibility = () => visible
    wrapper = mount(TabArea, {
        props: {
            layout: openTab(openTab(emptyTabLayout(), 'a', true), 'b', true),
            actions: { focus, close } as never,
            dirtyIds: new Set<string>(),
            title: (id: string) => id,
        },
        shallow: true,
    })
})

afterEach(() => {
    wrapper.unmount()
    vi.clearAllMocks()
    vi.unstubAllGlobals()
    delete (HTMLElement.prototype as Partial<HTMLElement>).checkVisibility
})

function press(action: string) {
    const event = new KeyboardEvent('keydown', { key: 'j', code: 'KeyJ', ctrlKey: true })
    dispatchShortcut(event, { [action]: 'Mod+J' }, false)
}

// covers APPS-CARD-16, RES-381
describe('the tab shortcuts', () => {
    it('switch and close tabs on screen', () => {
        press('tabs.previous')
        expect(focus).toHaveBeenCalledWith('a')
        press('tabs.close')
        expect(close).toHaveBeenCalledWith('b')
    })

    it('do nothing to tabs no one sees', () => {
        visible = false
        press('tabs.previous')
        press('tabs.close')
        expect(focus).not.toHaveBeenCalled()
        expect(close).not.toHaveBeenCalled()
    })
})

// dragover fires many times a second, so the strips get a new slot only when it moves.
describe('a group dragged over a strip', () => {
    afterEach(endDrag)

    const strip = () => wrapper.getComponent(TabStrip)
    async function over(pane: number, index: number) {
        strip().vm.$emit('groupOver', pane, index)
        await wrapper.vm.$nextTick()
        return strip().props('groupSlot')
    }

    it('keeps the same slot for dragovers on one spot, and a new one when it moves', async () => {
        startGroupDrag(new Event('dragstart') as DragEvent, { pane: 0, group: 0 }, 2)
        const first = await over(0, 2)
        expect(first).toEqual({ pane: 0, index: 2 })
        expect(await over(0, 2)).toBe(first)
        expect(await over(0, 3)).toEqual({ pane: 0, index: 3 })
    })

    it('has no slot over a spot that would leave the group where it is', async () => {
        startGroupDrag(new Event('dragstart') as DragEvent, { pane: 0, group: 0 }, 2)
        await over(0, 2)
        expect(await over(0, 1)).toBeNull()
    })
})
