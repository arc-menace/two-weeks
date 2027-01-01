// One column's tabs, shared by the applications and resume pages: what a click,
// a key or a double click on a tab and on its buttons asks the tab area for.
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import TabStrip from '../../../src/components/ui/TabStrip.vue'
import { endDrag, startTabDrag } from '../../../src/composables/tabDrag'

// jsdom has none of the layout apis the strip measures and scrolls with.
vi.stubGlobal('CSS', { escape: (value: string) => value })
Element.prototype.scrollIntoView = () => {}

let wrapper: VueWrapper

/** Tabs a (shown), b and c in one group; c is the preview and b has unsaved edits. */
function mountStrip({
    slots,
    ...props
}: { pinnable?: boolean; movableGroups?: boolean; slots?: Record<string, () => null> } = {}) {
    wrapper = mount(TabStrip, {
        slots,
        props: {
            panes: [{ pane: 0, groups: [{ group: 0, tabs: ['a', 'b', 'c'], active: 'a' }] }],
            title: (id: string) => `Tab ${id}`,
            pinnable: true,
            shownId: 'a',
            previewId: 'c',
            dirtyIds: new Set(['b']),
            newPane: false,
            movableGroups: false,
            groupSlot: null,
            // Only a's body is rendered, as only it has been shown.
            domId: (id: string, part: 'tab' | 'panel') =>
                part === 'panel' && id !== 'a' ? undefined : `${part}-${id}`,
            ...props,
        },
    })
}

afterEach(() => wrapper.unmount())

/** The tab with its buttons beside it. */
const box = (id: string) => wrapper.get(`[data-tab-id="${id}"]`)
const tab = (id: string) => box(id).get('[role="tab"]')
const closeButton = (id: string) => box(id).get('button[aria-label^="Close"]')
const pinButton = (id: string) => box(id).get('button[aria-pressed]')
const emitted = (event: string) => wrapper.emitted(event) ?? []

/** Dispatches the key and says whether a handler prevented its default. */
async function press(target: ReturnType<typeof tab>, key: string, init: KeyboardEventInit = {}) {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
    target.element.dispatchEvent(event)
    await wrapper.vm.$nextTick()
    return event.defaultPrevented
}

// dragover fires many times a second, so the strip redraws only when the drop marker moves.
describe('a tab dragged over the strip', () => {
    afterEach(endDrag)

    it('redraws for the marker once, not for each dragover on the same spot', async () => {
        const icon = vi.fn(() => null)
        mountStrip({ slots: { 'tab-icon': icon } })
        startTabDrag(new Event('dragstart') as DragEvent, 'a')
        const over = async () => {
            await wrapper.get('.tw-tab-group').trigger('dragover')
            return icon.mock.calls.length
        }

        const before = icon.mock.calls.length
        const first = await over()
        expect(first).toBeGreaterThan(before)
        expect(await over()).toBe(first)
    })
})

describe('a tab', () => {
    it('shows its title, marks the shown one selected and the preview in italics', () => {
        mountStrip()

        expect(tab('a').text()).toBe('Tab a')
        expect(tab('a').attributes('aria-selected')).toBe('true')
        expect(tab('b').attributes('aria-selected')).toBe('false')
        expect(tab('c').get('span.truncate').classes()).toContain('italic')
        expect(tab('a').get('span.truncate').classes()).not.toContain('italic')
    })

    it('points at its body only once the body is rendered', () => {
        mountStrip()

        expect(tab('a').attributes('aria-controls')).toBe('panel-a')
        expect(tab('b').attributes('aria-controls')).toBeUndefined()
        expect(tab('b').attributes('id')).toBe('tab-b')
    })

    it('is activated by a click', async () => {
        mountStrip()

        await tab('b').trigger('click')

        expect(emitted('activate')).toEqual([['b']])
    })

    it.each(['Enter', ' '])('is activated by %j while it has the focus', async (key) => {
        mountStrip()

        expect(await press(tab('b'), key)).toBe(true)

        expect(emitted('activate')).toEqual([['b']])
    })

    it('is the one Tab stop when shown; arrows move the focus without activating', async () => {
        mountStrip()
        document.body.append(wrapper.element as HTMLElement)

        expect(['a', 'b', 'c'].map((id) => tab(id).attributes('tabindex'))).toEqual([
            '0',
            '-1',
            '-1',
        ])
        expect(await press(tab('a'), 'ArrowRight')).toBe(true)
        expect(document.activeElement).toBe(tab('b').element)
        await press(tab('b'), 'End')
        expect(document.activeElement).toBe(tab('c').element)
        await press(tab('c'), 'ArrowRight')
        expect(document.activeElement).toBe(tab('a').element)
        expect(emitted('activate')).toEqual([])
    })

    it('is pinned by a double click and closed by a middle click', async () => {
        mountStrip()

        await tab('c').trigger('dblclick')
        await tab('b').trigger('auxclick', { button: 1 })

        expect(emitted('pin')).toEqual([['c']])
        expect(emitted('close')).toEqual([['b']])
    })

    it('is closed by Delete while it has the focus, once per press', async () => {
        mountStrip()

        expect(await press(tab('b'), 'Delete')).toBe(true)
        await press(tab('b'), 'Delete', { repeat: true })
        await press(tab('b'), 'Delete', { ctrlKey: true })
        await press(tab('b'), 'Backspace')

        expect(emitted('close')).toEqual([['b']])
    })
})

// What axe's aria-required-children and nested-interactive check (sc-661).
describe('the strip for a screen reader', () => {
    it('is a tablist of exactly its tabs, with nothing to press inside either', () => {
        mountStrip({ movableGroups: true })

        const list = wrapper.get('[role="tablist"]')
        expect(list.attributes('aria-owns')).toBe('tab-a tab-b tab-c')
        expect(list.element.childElementCount).toBe(0)
        const tabs = wrapper.findAll('[role="tab"]')
        expect(tabs.map((t) => t.attributes('id'))).toEqual(['tab-a', 'tab-b', 'tab-c'])
        for (const t of tabs) expect(t.find('button, a, input, [tabindex]').exists()).toBe(false)
    })

    it('has one Tab stop, grips and buttons included', () => {
        mountStrip({ movableGroups: true })

        const stops = wrapper
            .findAll<HTMLElement>('button, a, input, [tabindex]')
            .filter((el) => el.element.tabIndex >= 0)
        expect(stops.map((el) => el.attributes('id'))).toEqual(['tab-a'])
        expect(wrapper.get('[title="Drag to move this group"]').attributes('aria-hidden')).toBe(
            'true',
        )
    })
})

describe('the close button', () => {
    it('closes its tab without activating it', async () => {
        mountStrip()

        await closeButton('b').trigger('click')

        expect(emitted('close')).toEqual([['b']])
        expect(emitted('activate')).toEqual([])
    })

    it.each(['Enter', ' '])('keeps %j for itself, so the key presses it', async (key) => {
        mountStrip()

        // Prevented, the browser would never turn the key into the button's click.
        expect(await press(closeButton('b'), key)).toBe(false)

        expect(emitted('activate')).toEqual([])
    })

    it('says when its tab has unsaved edits', () => {
        mountStrip()

        expect(closeButton('b').attributes('aria-label')).toBe('Close (unsaved edits)')
        expect(closeButton('a').attributes('aria-label')).toBe('Close')
    })
})

describe('the pin button', () => {
    it('keeps the preview open, and unpins a pinned tab', async () => {
        mountStrip()

        expect(pinButton('c').attributes('title')).toBe('Keep open')
        await pinButton('c').trigger('click')
        expect(pinButton('a').attributes('title')).toBe('Unpin')
        await pinButton('a').trigger('click')

        expect(emitted('pin')).toEqual([['c']])
        expect(emitted('unpin')).toEqual([['a']])
        expect(emitted('activate')).toEqual([])
    })

    it('does nothing for a pinned tab with unsaved edits', () => {
        mountStrip()

        expect(pinButton('b').attributes('disabled')).toBeDefined()
        expect(pinButton('b').attributes('title')).toBe('Kept open while it has unsaved edits')
    })

    it('takes a double click as one press, not an unpin and a pin again', async () => {
        mountStrip()

        // What a browser sends for a double click: two clicks counted in `detail`, then dblclick.
        const send = (type: string, detail: number) =>
            pinButton('a').element.dispatchEvent(new MouseEvent(type, { detail, bubbles: true }))
        send('click', 1)
        send('click', 2)
        send('dblclick', 2)
        await wrapper.vm.$nextTick()

        expect(emitted('unpin')).toEqual([['a']])
        expect(emitted('pin')).toEqual([])
    })

    it('keeps a double click on the close button from pinning its tab', async () => {
        mountStrip()

        await closeButton('c').trigger('dblclick')

        expect(emitted('pin')).toEqual([])
    })

    it.each(['Enter', ' '])('keeps %j for itself, so the key presses it', async (key) => {
        mountStrip()

        expect(await press(pinButton('c'), key)).toBe(false)

        expect(emitted('activate')).toEqual([])
    })

    it('is not there for a layout with no preview tab', () => {
        mountStrip({ pinnable: false })

        expect(box('a').find('button[aria-pressed]').exists()).toBe(false)
    })
})
