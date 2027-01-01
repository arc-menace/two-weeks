// The tab shortcuts, which leave tabs alone while a page's list covers them.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TabArea from '../../../src/components/ui/TabArea.vue'
import TabStrip from '../../../src/components/ui/TabStrip.vue'
import { dispatchShortcut } from '../../../src/composables/shortcuts'
import { endDrag, startGroupDrag } from '../../../src/composables/tabDrag'
import {
    closeTab,
    createTabGroup,
    emptyTabLayout,
    moveTab,
    moveTabGroup,
    openTab,
    pinTab,
    splitRightTab,
    unpinTab,
    unsplitPanes,
    type TabLayout,
} from '../../../src/composables/tabLayout'
import type { TabActions } from '../../../src/components/ui/tabActions'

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
            unobserve() {}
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

// covers APPS-TAB-27 to APPS-TAB-29
describe('the keyboard ways to drag', () => {
    let layout: TabLayout

    /** The real strip, its moves applied as a page's store would. Wide enough for every pane. */
    function mountArea(start: TabLayout, dirty: string[] = []) {
        wrapper.unmount()
        vi.stubGlobal('CSS', { escape: (value: string) => value })
        Element.prototype.scrollIntoView = () => {}
        // jsdom has no popover API.
        HTMLElement.prototype.showPopover = () => {}
        HTMLElement.prototype.hidePopover = () => {}
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
            width: 2000,
        } as DOMRect)
        const set = (next: TabLayout) => {
            layout = next
            void wrapper.setProps({ layout })
        }
        const actions: TabActions = {
            focus,
            close,
            closeMany: vi.fn(),
            pin: (id) => set(pinTab(layout, id)),
            unpin: (id) => set(unpinTab(layout, id)),
            move: (id, to) => set(moveTab(layout, id, to)),
            moveGroup: (from, pane, index) => set(moveTabGroup(layout, from, pane, index)),
            createGroup: (id) => set(createTabGroup(layout, id)),
            unsplit: () => set(unsplitPanes(layout)),
            splitRight: (id) => set(splitRightTab(layout, id)),
        }
        layout = start
        wrapper = mount(TabArea, {
            props: { layout, actions, dirtyIds: new Set(dirty), title: (id: string) => id },
            attachTo: document.body,
        })
    }

    afterEach(() => vi.restoreAllMocks())

    const tab = (id: string) => wrapper.get<HTMLElement>(`[data-tab-id="${id}"] [role="tab"]`)
    const items = () => wrapper.findAll<HTMLButtonElement>('[role="menuitem"]')
    const openMenu = async (id: string) => {
        await tab(id).trigger('contextmenu')
        await flushPromises()
    }
    const item = (label: string) => items().find((b) => b.text() === label)
    const pick = async (id: string, label: string) => {
        await openMenu(id)
        await item(label)!.trigger('click')
        await flushPromises()
    }

    async function pressOn(target: Element, action: string) {
        const event = new KeyboardEvent('keydown', {
            key: 'j',
            code: 'KeyJ',
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
        })
        const run = (e: Event) =>
            void dispatchShortcut(e as KeyboardEvent, { [action]: 'Mod+J' }, false)
        window.addEventListener('keydown', run, { once: true })
        target.dispatchEvent(event)
        await flushPromises()
    }

    const start = (panes: string[][][], recent = panes.flat(2)): TabLayout => ({
        panes,
        recent,
        preview: null,
    })

    it('move the tab under the focus, which stays on it across panes', async () => {
        mountArea(start([[['a', 'b']], [['c']]]))
        tab('b').element.focus()

        await pressOn(tab('b').element, 'tabs.moveRight')

        expect(layout.panes).toEqual([[['a']], [['b', 'c']]])
        expect(document.activeElement).toBe(tab('b').element)

        await pressOn(tab('b').element, 'tabs.moveLeft')
        expect(layout.panes).toEqual([[['a', 'b']], [['c']]])
        expect(document.activeElement).toBe(tab('b').element)
    })

    it('move the open tab from inside its body, leaving the focus there', async () => {
        mountArea(start([[['a', 'b']]]))
        const body = wrapper.get<HTMLElement>('[data-tab-body="a"]').element
        body.focus()

        await pressOn(body, 'tabs.moveRight')

        expect(layout.panes).toEqual([[['b', 'a']]])
        expect(document.activeElement).toBe(body)
    })

    it('offer each move in the tab menu, disabled where it can go no further', async () => {
        mountArea(start([[['a', 'b'], ['c']]]))

        await openMenu('a')
        expect(item('Move left')!.element.disabled).toBe(true)
        expect(item('Move right')!.element.disabled).toBe(false)
        expect(item('Move group left')!.element.disabled).toBe(true)
        expect(item('Move group right')!.element.disabled).toBe(false)

        await pick('b', 'Move right')
        expect(layout.panes).toEqual([[['a'], ['b', 'c']]])
        expect(document.activeElement).toBe(tab('b').element)

        await pick('b', 'Move group right')
        expect(layout.panes).toEqual([[['a']], [['b', 'c']]])
        expect(document.activeElement).toBe(tab('b').element)
    })

    it('split right from the tab menu, taking the focus into the new pane', async () => {
        mountArea(start([[['a', 'b']]]))

        await pick('b', 'Split right')

        expect(layout.panes).toEqual([[['a']], [['b']]])
        expect(document.activeElement).toBe(tab('b').element)
    })

    it("hand the focus to the open tab when Delete closes a pane's only one", async () => {
        mountArea(start([[['a']], [['b']]], ['b', 'a']))
        close.mockImplementation((id: string) => {
            layout = closeTab(layout, id)
            void wrapper.setProps({ layout })
        })
        tab('b').element.focus()

        await tab('b').trigger('keydown', { key: 'Delete' })
        await flushPromises()

        expect(layout.panes).toEqual([[['a']]])
        expect(document.activeElement).toBe(tab('a').element)
        close.mockReset()
    })

    it('offer no group moves while there is one group', async () => {
        mountArea(start([[['a', 'b']]]))

        await openMenu('a')

        expect(items().map((b) => b.text())).not.toContain('Move group left')
        expect(items().map((b) => b.text())).not.toContain('Move group right')
    })

    it('pin and unpin from the tab menu, but never unpin unsaved edits', async () => {
        mountArea({ ...start([[['a', 'b', 'c']]]), preview: 'c' }, ['b'])

        await pick('c', 'Keep open')
        expect(layout.preview).toBeNull()
        await pick('a', 'Unpin')
        expect(layout.preview).toBe('a')
        await openMenu('b')
        expect(item('Unpin')!.element.disabled).toBe(true)
    })
})
