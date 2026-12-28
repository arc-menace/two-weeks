// The tab shortcuts, which leave tabs alone while a page's list covers them.
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TabArea from '../../../src/components/ui/TabArea.vue'
import { dispatchShortcut } from '../../../src/composables/shortcuts'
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
