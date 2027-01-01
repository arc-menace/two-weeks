// The timeline rail's resting scroll: where it opens, and again each time its
// tab shows (TL-46). And what its steps say to a screen reader.
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TimelineRail from '../../../src/components/application/TimelineRail.vue'
import type { RailStep } from '../../../src/components/application/railStep'

// jsdom lays nothing out, so each step is 120px wide in a 400px rail.
const STEP = 120
const WIDTH = 400

let observed: (() => void) | null = null
let railWidth = WIDTH
const scrollLefts = new WeakMap<Element, number>()

vi.stubGlobal(
    'ResizeObserver',
    class {
        constructor(callback: () => void) {
            observed = callback
        }
        observe() {}
        unobserve() {}
        disconnect() {}
    },
)

function isRail(el: Element) {
    return el.classList.contains('tw-rail')
}

beforeEach(() => {
    railWidth = WIDTH
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (
        this: HTMLElement,
    ) {
        return [...(this.parentElement?.children ?? [])].indexOf(this) * STEP
    })
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(STEP)
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) {
        return isRail(this) ? railWidth : 0
    })
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(function (this: Element) {
        return isRail(this) ? this.querySelectorAll('button').length * STEP : 0
    })
    vi.spyOn(Element.prototype, 'scrollLeft', 'get').mockImplementation(function (this: Element) {
        return scrollLefts.get(this) ?? 0
    })
    vi.spyOn(Element.prototype, 'scrollLeft', 'set').mockImplementation(function (
        this: Element,
        value: number,
    ) {
        const max = isRail(this) ? this.scrollWidth - this.clientWidth : 0
        scrollLefts.set(this, Math.max(0, Math.min(value, max)))
    })
})

let wrapper: VueWrapper
afterEach(() => {
    wrapper?.unmount()
    vi.restoreAllMocks()
})

/** Eight steps, the first `done` of them happened. */
function steps(done: number): RailStep[] {
    return Array.from({ length: 8 }, (_, i) => ({
        id: `s${i}`,
        title: `Step ${i}`,
        date: 'No date',
        complete: i < done,
        icon: null,
        color: null,
    }))
}

function mountRail(done: number, selectedId: string | null = null) {
    wrapper = mount(TimelineRail, {
        props: { steps: steps(done), selectedId, locked: false, busy: false, showAdd: true },
        attachTo: document.body,
    })
    return wrapper.find('.tw-rail').element
}

describe('a step', () => {
    it('says whether it has happened, which the marker only shows', () => {
        mountRail(1)

        const names = wrapper.findAll('[data-step-id]').map((b) => b.text())
        expect(names[0]).toContain('Happened')
        expect(names[1]).toContain('Not happened yet')
    })
})

describe('TimelineRail resting scroll (TL-46)', () => {
    it('opens with the step before the next event at the left edge', () => {
        expect(mountRail(4).scrollLeft).toBe(3 * STEP)
    })

    it('opens at the start when nothing has happened', () => {
        expect(mountRail(0).scrollLeft).toBe(0)
    })

    it('opens at the end when every step has happened', () => {
        const rail = mountRail(8)
        expect(rail.scrollLeft).toBe(rail.scrollWidth - WIDTH)
    })

    it('opens on the selected step rather than the next event', () => {
        const rail = mountRail(1, 's7')
        // s7 ends at 960; the pinned "Add event" padding is 0 in jsdom.
        expect(rail.scrollLeft).toBe(8 * STEP - WIDTH)
    })

    it('waits until a hidden rail shows, and places it again each time it does', () => {
        railWidth = 0
        const rail = mountRail(5)
        expect(rail.scrollLeft).toBe(0)

        railWidth = WIDTH
        observed!()
        expect(rail.scrollLeft).toBe(4 * STEP)

        rail.scrollLeft = 0
        observed!()
        expect(rail.scrollLeft).toBe(0)

        railWidth = 0
        observed!()
        railWidth = WIDTH
        observed!()
        expect(rail.scrollLeft).toBe(4 * STEP)
    })
})
