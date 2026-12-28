// The documents panel: when it collapses to a rail, and what a narrow window shows in its place.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import ResumeWorkspace from '../../../src/components/resume/ResumeWorkspace.vue'
import { parseResumeLayout, useResumeLayout } from '../../../src/composables/resumeLayout'
import type { RenderToolsStatus } from '../../../src/shared/render'

const WIDE = 900
const NARROW = 490

const TOOLS: RenderToolsStatus = {
    pandoc: { ok: false, error: 'not found' },
    typst: { ok: true, version: '0.14.0' },
}

let wrapper: VueWrapper<InstanceType<typeof ResumeWorkspace>>
let width: number
let resized: () => void

beforeEach(() => {
    // One copy for the whole app, so it outlives each mount.
    Object.assign(useResumeLayout(), parseResumeLayout(null))
    width = WIDE
    // jsdom lays nothing out, so the page's width is given here.
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width)
    vi.stubGlobal(
        'ResizeObserver',
        class {
            constructor(callback: () => void) {
                resized = callback
            }
            observe() {}
            disconnect() {}
        },
    )
})

afterEach(() => {
    wrapper.unmount()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

async function workspace({ documentOpen = true, tools = null as RenderToolsStatus | null } = {}) {
    wrapper = mount(ResumeWorkspace, {
        attachTo: document.body,
        props: { documentOpen, tools },
        slots: {
            navigator: '<button id="row">Resume</button>',
            notices: '<p id="notice">Saved</p>',
            default: '<div id="editor" />',
        },
    })
    await flushPromises()
}

async function resizeTo(to: number) {
    width = to
    resized()
    await nextTick()
}

const toggle = () => wrapper.find('aside button[aria-expanded]')
const panelWidth = () => wrapper.find<HTMLElement>('aside').element.style.width
const shows = (selector: string) => wrapper.find(selector).isVisible()
const both = () => [shows('#row'), shows('#editor')]

describe('with room for the panel and a document', () => {
    // covers RES-379
    it('collapses the panel to a rail, and remembers it', async () => {
        await workspace()
        expect(both()).toEqual([true, true])
        expect(toggle().attributes('aria-label')).toBe('Collapse the documents panel')

        await toggle().trigger('click')
        expect(both()).toEqual([false, true])
        expect(toggle().attributes('aria-label')).toBe('Expand the documents panel')
        expect(wrapper.find('[role="separator"]').exists()).toBe(false)

        wrapper.unmount()
        await workspace()
        expect(both()).toEqual([false, true])
    })

    // covers RES-380
    it('never collapses with nothing open', async () => {
        useResumeLayout().navCollapsed = true
        await workspace({ documentOpen: false })
        expect(toggle().exists()).toBe(false)
        expect(both()).toEqual([true, true])
    })

    // covers RES-3
    it('narrows a wide panel in a smaller window, without forgetting its width', async () => {
        useResumeLayout().navWidth = 480
        await workspace()
        expect(panelWidth()).toBe('480px')
        await resizeTo(700)
        expect(panelWidth()).toBe('316px')
        await resizeTo(WIDE)
        expect(panelWidth()).toBe('480px')
    })
})

describe('in a narrow window', () => {
    beforeEach(() => {
        width = NARROW
    })

    // covers RES-381
    it('starts collapsed, shows one side at a time and leaves the wide choice alone', async () => {
        await workspace()
        expect(both()).toEqual([false, true])

        await toggle().trigger('click')
        expect(both()).toEqual([true, false])

        await resizeTo(WIDE)
        expect(both()).toEqual([true, true])
        await resizeTo(NARROW)
        expect(both()).toEqual([false, true])
    })

    // covers RES-381
    it('starts at 664px, the panel beside a 360px document area', async () => {
        width = 663
        await workspace()
        expect(both()).toEqual([false, true])
        await resizeTo(664)
        expect(both()).toEqual([true, true])
    })

    // covers RES-381
    it('keeps focus on the page when opening the first document collapses the panel', async () => {
        await workspace({ documentOpen: false })
        wrapper.find<HTMLElement>('#row').element.focus()
        await wrapper.setProps({ documentOpen: true })
        await flushPromises()
        expect(both()).toEqual([false, true])
        expect(document.activeElement).toBe(toggle().element)
    })

    // covers RES-381
    it('goes back to the document once one is picked, keeping focus on the page', async () => {
        await workspace()
        await toggle().trigger('click')
        wrapper.find<HTMLElement>('#row').element.focus()
        wrapper.vm.showDocument()
        await flushPromises()
        expect(both()).toEqual([false, true])
        expect(document.activeElement).toBe(toggle().element)
    })

    // covers RES-380, RES-381
    it('keeps the notices up while the panel has the page', async () => {
        await workspace({ documentOpen: false, tools: TOOLS })
        expect(both()).toEqual([true, false])
        expect(shows('#notice')).toBe(true)
        expect(shows('[role="alert"]')).toBe(true)
    })
})
