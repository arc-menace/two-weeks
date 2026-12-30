// The tour's overlay: the offer after onboarding, the popover per stop, and the keys
// and clicks it takes over while the tour runs (sc-124, ONB-18 to ONB-24). The step
// rules are in test/renderer/composables/tour/runner.test.ts.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import TourLayer from '../../../src/components/tour/TourLayer.vue'
import { tourOffered, useAppTour } from '../../../src/composables/tour/appTour'
import type { TourStep } from '../../../src/composables/tour/steps'
import { usePiniaPerTest } from '../helpers/pinia'

const router = vi.hoisted(() => ({
    currentRoute: { value: { path: '/' } },
    push: (path: string) => {
        router.currentRoute.value = { path }
        return Promise.resolve()
    },
}))
vi.mock('vue-router', () => ({ useRouter: () => router }))

const STEPS: TourStep[] = [
    { target: 'first', route: '/', title: 'First stop', body: 'The first one.', also: ['nav'] },
    { target: 'second', route: '/', title: 'Second stop', body: 'The second one.' },
]
vi.mock('../../../src/composables/tour/steps', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../../src/composables/tour/steps')>()),
    tourStepsFor: () => STEPS,
}))

// The example search swap has its own suite; here it would reload stores with no api behind them.
vi.mock('../../../src/composables/tour/demoMode', () => ({
    // Null, as with no example up: the tour then leaves the applications view alone.
    demoView: { value: null },
    showDemo: vi.fn(),
    hideDemo: vi.fn(() => Promise.resolve()),
}))

usePiniaPerTest()

// jsdom has no popover API, no layout and no :popover-open, so open state is tracked here.
const openPopovers = new WeakSet<Element>()
beforeAll(() => {
    // Called back with the element as `this` below.
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const matches = Element.prototype.matches
    Object.assign(HTMLElement.prototype, {
        // jsdom won't focus inside an element with a popover attribute, so it comes off while open.
        showPopover(this: HTMLElement) {
            openPopovers.add(this)
            this.dataset.popover = this.getAttribute('popover') ?? ''
            this.removeAttribute('popover')
        },
        hidePopover(this: HTMLElement) {
            openPopovers.delete(this)
            if (this.dataset.popover !== undefined)
                this.setAttribute('popover', this.dataset.popover)
        },
        checkVisibility: () => true,
        scrollIntoView: () => {},
    })
    Element.prototype.matches = function (this: Element, selector: string) {
        return selector === ':popover-open' ? openPopovers.has(this) : matches.call(this, selector)
    } as typeof matches
})

let wrapper: VueWrapper | null = null

// The same tour the layer drives: useAppTour keeps one per app.
const tour = useAppTour(router as unknown as Parameters<typeof useAppTour>[0])

/** Waits out the tour's moves: under load one flush can land before a reveal has. */
async function settle() {
    await flushPromises()
    await vi.waitFor(() => expect(tour.moving.value).toBe(false))
    await flushPromises()
}

function mountLayer() {
    wrapper = mount(TourLayer, {
        attachTo: document.body,
        // AppButton's capture listener stamps the click, and Vue drops a listener attached in the same
        // millisecond as that stamp, which a fast mount-then-click hits. AppButton has its own tests.
        global: { stubs: { AppButton: { template: '<button type="button"><slot /></button>' } } },
    })
    return wrapper
}

beforeEach(() => {
    for (const s of STEPS) {
        const el = document.createElement('div')
        el.dataset.tour = s.target
        document.body.append(el)
    }
})

afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    tourOffered.value = false
    document.body.innerHTML = ''
})

const offer = () => document.querySelector<HTMLElement>('[aria-labelledby="tour-offer-title"]')!
const stepPopover = () =>
    document.querySelector<HTMLElement>('[aria-labelledby="tour-step-title"]')!
const button = (root: HTMLElement, label: string) =>
    [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)
const press = (key: string) =>
    stepPopover().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))

async function startTour() {
    tourOffered.value = true
    mountLayer()
    await settle()
    button(offer(), 'Show me')!.click()
    await settle()
}

it('scrolls what a stop lights along with its target into view, the target last (ONB-35)', async () => {
    const nav = document.createElement('div')
    nav.dataset.tour = 'nav'
    document.body.append(nav)
    const scrolled: (string | undefined)[] = []
    const spy = vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(function (
        this: HTMLElement,
    ) {
        scrolled.push(this.dataset.tour)
    })
    await startTour()
    spy.mockRestore()
    expect(scrolled).toEqual(['nav', 'first'])
})

describe('the offer', () => {
    it('shows once after Finish, with Show me focused (ONB-18)', async () => {
        tourOffered.value = true
        mountLayer()
        await settle()
        expect(openPopovers.has(offer())).toBe(true)
        expect(offer().textContent).toContain('Take a quick tour?')
        expect(document.activeElement?.textContent?.trim()).toBe('Show me')
        expect(tourOffered.value).toBe(false)
    })

    it('does not show without a Finish', async () => {
        mountLayer()
        await settle()
        expect(openPopovers.has(offer())).toBe(false)
    })

    it('Not now closes it without starting the tour', async () => {
        tourOffered.value = true
        mountLayer()
        await settle()
        button(offer(), 'Not now')!.click()
        await settle()
        expect(openPopovers.has(offer())).toBe(false)
        expect(openPopovers.has(stepPopover())).toBe(false)
    })

    it('Escape closes it', async () => {
        tourOffered.value = true
        mountLayer()
        await settle()
        offer().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        expect(openPopovers.has(offer())).toBe(false)
    })

    it('a click behind it goes nowhere and keeps it open', async () => {
        tourOffered.value = true
        mountLayer()
        await settle()
        const page = vi.fn()
        document.addEventListener('click', page)
        document.querySelector<HTMLElement>('.fixed.inset-0')!.click()
        document.removeEventListener('click', page)
        expect(page).not.toHaveBeenCalled()
        expect(openPopovers.has(offer())).toBe(true)
    })

    it('Not now lifts the click blocker', async () => {
        tourOffered.value = true
        mountLayer()
        await settle()
        button(offer(), 'Not now')!.click()
        await settle()
        expect(document.querySelector('.fixed.inset-0')).toBeNull()
    })
})

describe('a stop', () => {
    it('Show me opens the first stop with its count, title and body (ONB-19)', async () => {
        await startTour()
        expect(openPopovers.has(offer())).toBe(false)
        expect(openPopovers.has(stepPopover())).toBe(true)
        const text = stepPopover().textContent
        expect(text).toContain('1 of 2')
        expect(text).toContain('First stop')
        expect(text).toContain('The first one.')
        expect(button(stepPopover(), 'Back')).toBeUndefined()
        expect(document.activeElement?.textContent?.trim()).toBe('Next')
    })

    it('rings Next, which carries on', async () => {
        await startTour()
        const next = button(stepPopover(), 'Next')!
        expect(next.parentElement!.querySelectorAll('.tw-tour-pulse__ring')).toHaveLength(2)
    })

    it('Next moves on, and the last stop says Done', async () => {
        await startTour()
        button(stepPopover(), 'Next')!.click()
        await settle()
        expect(stepPopover().textContent).toContain('Second stop')
        expect(stepPopover().textContent).toContain('2 of 2')
        expect(button(stepPopover(), 'Back')).toBeDefined()
        expect(button(stepPopover(), 'Done')).toBeDefined()
    })

    it('Done ends the tour', async () => {
        await startTour()
        button(stepPopover(), 'Next')!.click()
        await settle()
        button(stepPopover(), 'Done')!.click()
        await settle()
        expect(openPopovers.has(stepPopover())).toBe(false)
    })

    it('End tour ends it', async () => {
        await startTour()
        stepPopover().querySelector<HTMLButtonElement>('[aria-label="End tour"]')!.click()
        await settle()
        expect(openPopovers.has(stepPopover())).toBe(false)
    })
})

describe('keys and clicks (ONB-23, ONB-24)', () => {
    it('Right and Left arrows step forward and back', async () => {
        await startTour()
        press('ArrowRight')
        await settle()
        expect(stepPopover().textContent).toContain('Second stop')
        press('ArrowLeft')
        await settle()
        expect(stepPopover().textContent).toContain('First stop')
    })

    it('Escape ends the tour', async () => {
        await startTour()
        press('Escape')
        await settle()
        expect(openPopovers.has(stepPopover())).toBe(false)
    })

    it('keys in the popover never reach app shortcuts', async () => {
        await startTour()
        const shortcut = vi.fn()
        window.addEventListener('keydown', shortcut)
        press('n')
        press('ArrowRight')
        window.removeEventListener('keydown', shortcut)
        expect(shortcut).not.toHaveBeenCalled()
    })

    it('Tab from the last button wraps to the first', async () => {
        await startTour()
        const buttons = stepPopover().querySelectorAll('button')
        buttons[buttons.length - 1].focus()
        press('Tab')
        expect(document.activeElement).toBe(buttons[0])
    })

    it('a click outside the popover goes nowhere', async () => {
        await startTour()
        const page = vi.fn()
        document.addEventListener('click', page)
        const blocker = document.querySelector<HTMLElement>('.fixed.inset-0')!
        blocker.click()
        document.removeEventListener('click', page)
        expect(page).not.toHaveBeenCalled()
        expect(openPopovers.has(stepPopover())).toBe(true)
    })
})

describe('the lit box', () => {
    const spotlight = () => document.querySelector<HTMLElement>('.tw-tour-spotlight')!

    it('pads the stop by 6px', async () => {
        document.querySelector<HTMLElement>('[data-tour="first"]')!.getBoundingClientRect = () =>
            new DOMRect(100, 200, 300, 50)
        await startTour()
        expect(spotlight().style.cssText).toBe(
            'top: 194px; left: 94px; width: 312px; height: 62px;',
        )
    })

    it('stays inside the window for a stop taller than it, so the popover has somewhere to go', async () => {
        document.querySelector<HTMLElement>('[data-tour="first"]')!.getBoundingClientRect = () =>
            new DOMRect(100, -400, 300, window.innerHeight + 1000)
        await startTour()
        expect(spotlight().style.top).toBe('8px')
        expect(spotlight().style.height).toBe(`${window.innerHeight - 16}px`)
    })
})

describe('a stop that waits for a click', () => {
    let clicked = 0

    beforeEach(() => {
        clicked = 0
        STEPS[0].waitsForClick = 'first-click'
        // The click brings up the next stop, as Add opens its dialog.
        document.querySelector('[data-tour="second"]')!.remove()
        const target = document.createElement('button')
        target.dataset.tour = 'first-click'
        target.addEventListener('click', () => {
            clicked++
            const next = document.createElement('div')
            next.dataset.tour = 'second'
            document.body.append(next)
        })
        document.querySelector('[data-tour="first"]')!.append(target)
    })

    afterEach(() => {
        delete STEPS[0].waitsForClick
    })

    const clickTarget = () => document.querySelector<HTMLElement>('[data-tour="first-click"]')!

    it('rings the button to press, in its own box', async () => {
        clickTarget().getBoundingClientRect = () => new DOMRect(100, 200, 80, 40)
        clickTarget().style.borderRadius = '12px'
        await startTour()
        const pulse = document.querySelector<HTMLElement>('.tw-tour-pulse')!
        expect(pulse.style.top).toBe('200px')
        expect(pulse.style.width).toBe('80px')
        // The rings take their corners from it.
        expect(pulse.style.getPropertyValue('--tour-pulse-radius')).toBe('12px')
        expect(pulse.querySelectorAll('.tw-tour-pulse__ring')).toHaveLength(2)
    })

    describe('how far its rings grow (ONB-41)', () => {
        const animate = vi.fn((_frames: Keyframe[]) => ({ cancel: vi.fn() }))
        // jsdom has no Web Animations, nor matchMedia for the reduced motion check.
        beforeEach(() => {
            Object.assign(HTMLElement.prototype, { animate })
            vi.stubGlobal('matchMedia', () => ({ matches: false }))
        })
        afterEach(() => {
            vi.unstubAllGlobals()
            delete (HTMLElement.prototype as Partial<HTMLElement>).animate
            animate.mockClear()
        })

        /** How far the last rings drawn grow: Next's have no place on a stop that waits. */
        const grown = () =>
            animate.mock.calls
                .map(([frames]) => frames[1].inset)
                .filter((inset) => inset !== undefined)
                .at(-1)

        it('grow 10px with room around the button', async () => {
            clickTarget().getBoundingClientRect = () => new DOMRect(100, 200, 80, 40)
            await startTour()
            expect(grown()).toBe('-10px')
        })

        it('stop 2px short of a window edge nearer than that', async () => {
            clickTarget().getBoundingClientRect = () =>
                new DOMRect(100, window.innerHeight - 58, 80, 50)
            await startTour()
            expect(grown()).toBe('-6px')
        })
    })

    it('rings what the stop suggests in a list, and any of the list still counts', async () => {
        STEPS[0].suggests = '.card'
        const list = document.createElement('div')
        list.dataset.tour = 'first-click'
        const card = document.createElement('div')
        card.className = 'card'
        card.getBoundingClientRect = () => new DOMRect(40, 60, 200, 90)
        list.append(card)
        clickTarget().replaceWith(list)
        await startTour()
        const pulse = document.querySelector<HTMLElement>('.tw-tour-pulse')!
        expect(pulse.style.top).toBe('60px')
        expect(pulse.style.width).toBe('200px')
        delete STEPS[0].suggests
    })

    it('rings nothing that isn’t a button, like a list to pick from', async () => {
        const list = document.createElement('div')
        list.dataset.tour = 'first-click'
        clickTarget().replaceWith(list)
        await startTour()
        expect(document.querySelector('.tw-tour-pulse')).toBeNull()
    })

    it('has no Next, and the popover takes focus', async () => {
        await startTour()
        expect(button(stepPopover(), 'Next')).toBeUndefined()
        expect(document.activeElement).toBe(stepPopover())
    })

    it('moves on by itself once the click brings up the next stop', async () => {
        await startTour()
        clickTarget().click()
        await settle()
        expect(stepPopover().textContent).toContain('Second stop')
    })

    it('Enter does the click for the user', async () => {
        await startTour()
        press('Enter')
        await settle()
        expect(clicked).toBe(1)
        expect(stepPopover().textContent).toContain('Second stop')
    })

    it('lets clicks through only over what to click', async () => {
        clickTarget().getBoundingClientRect = () => new DOMRect(100, 200, 80, 40)
        await startTour()
        const blocker = document.querySelector<HTMLElement>('.fixed.inset-0')!
        // Cut to the click target padded like the lit box.
        expect(blocker.style.clipPath).toContain('M 94 194 h 92 v 52 h -92 Z')
    })

    it('Back from the next stop waits again', async () => {
        await startTour()
        clickTarget().click()
        await settle()
        // Going back closes what the click opened, as the dialog closes for Add.
        document.querySelector('[data-tour="second"]')!.remove()
        press('ArrowLeft')
        await settle()
        expect(stepPopover().textContent).toContain('First stop')
        expect(button(stepPopover(), 'Next')).toBeUndefined()
    })
})

describe('more lit areas and where the card goes', () => {
    beforeEach(() => {
        const extra = document.createElement('div')
        extra.dataset.tour = 'extra'
        extra.getBoundingClientRect = () => new DOMRect(10, 20, 100, 40)
        document.body.append(extra)
    })

    afterEach(() => {
        delete STEPS[0].also
        delete STEPS[0].card
        delete STEPS[0].lit
    })

    const dim = () => document.querySelector<HTMLElement>('.tw-tour-dim')!

    it('cuts a hole in the dim for each lit area', async () => {
        document.querySelector<HTMLElement>('[data-tour="first"]')!.getBoundingClientRect = () =>
            new DOMRect(300, 200, 100, 50)
        STEPS[0].also = ['extra']
        await startTour()
        // The stop padded by 6px, its path starting 10px in from the corner for its rounding.
        expect(dim().style.clipPath).toContain('M 304 194')
        // The extra one exactly as drawn: no padding, and its own square corners.
        expect(dim().style.clipPath).toContain('M 10 20 h 100 a 0 0')
    })

    it('ends the lit box where another anchor ends, and runs it off the bottom', async () => {
        document.querySelector<HTMLElement>('[data-tour="first"]')!.getBoundingClientRect = () =>
            new DOMRect(100, 200, 300, 100)
        // Narrower than the stop, as Add is beside the list's scrollbar gutter.
        document.querySelector<HTMLElement>('[data-tour="extra"]')!.getBoundingClientRect = () =>
            new DOMRect(100, 250, 250, 40)
        STEPS[0].lit = { widthOf: 'extra', toBottom: true }
        await startTour()
        const spotlight = document.querySelector<HTMLElement>('.tw-tour-spotlight')!
        expect(spotlight.style.width).toBe('262px')
        expect(spotlight.style.height).toBe(`${window.innerHeight + 10 - 194}px`)
    })

    it('widens the lit box on each side, past the usual padding', async () => {
        document.querySelector<HTMLElement>('[data-tour="first"]')!.getBoundingClientRect = () =>
            new DOMRect(100, 200, 300, 100)
        STEPS[0].lit = { widen: 16 }
        await startTour()
        const spotlight = document.querySelector<HTMLElement>('.tw-tour-spotlight')!
        // 6px of padding plus 16 on each side.
        expect(spotlight.style.left).toBe('78px')
        expect(spotlight.style.width).toBe('344px')
    })

    it('rounds an extra lit area as its element is rounded', async () => {
        document.querySelector<HTMLElement>('[data-tour="extra"]')!.style.borderRadius = '9999px'
        STEPS[0].also = ['extra']
        await startTour()
        // A pill: the radius stops at half the 40px height.
        expect(dim().style.clipPath).toContain('M 30 20 h 60 a 20 20')
    })

    it('puts the card inside the box it goes over, at its place', async () => {
        STEPS[0].card = { over: 'extra', at: 'bottom-end' }
        await startTour()
        expect(stepPopover().classList).toContain('tw-tour-popover--bottom-end')
        expect(stepPopover().style.positionAnchor).toBe('--tour-place')
        expect(document.querySelector<HTMLElement>('.tw-tour-place')!.style.cssText).toBe(
            'top: 14px; left: 8px; width: 108px; height: 52px;',
        )
    })

    it('places a card with no box to go over on the stop itself, above it', async () => {
        STEPS[0].card = { at: 'above' }
        await startTour()
        expect(stepPopover().classList).toContain('tw-tour-popover--above')
        expect(stepPopover().style.positionAnchor).toBe('--tour-place')
    })

    describe('a card in the middle (ONB-25)', () => {
        const at = (anchor: string, rect: DOMRect) => {
            document.querySelector<HTMLElement>(`[data-tour="${anchor}"]`)!.getBoundingClientRect =
                () => rect
        }
        /** Where the 300x200 card lands: centered on the box it is anchored to. */
        const cardCorner = () => {
            const { left, top, width, height } =
                document.querySelector<HTMLElement>('.tw-tour-place')!.style
            const px = parseFloat
            return [px(left) + (px(width) - 300) / 2, px(top) + (px(height) - 200) / 2]
        }

        beforeEach(() => {
            STEPS[0].card = { over: 'extra', at: 'center' }
            // jsdom lays nothing out, so the card's size is given here.
            vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(300)
            vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(200)
        })
        afterEach(() => {
            vi.restoreAllMocks()
            delete STEPS[0].waitsForClick
        })

        it('stays in the middle with room for it', async () => {
            at('extra', new DOMRect(200, 100, 500, 400))
            await startTour()
            expect(cardCorner()).toEqual([300, 200])
        })

        it('moves in from the window edge over a sliver of a page', async () => {
            at('extra', new DOMRect(window.innerWidth - 90, 100, 80, 400))
            await startTour()
            expect(cardCorner()).toEqual([window.innerWidth - 8 - 300, 200])
        })

        it('spreads away from the lit area over something narrower than itself', async () => {
            at('extra', new DOMRect(400, 100, 60, 400))
            at('first', new DOMRect(480, 100, 400, 400))
            await startTour()
            // Its right edge on the narrow box's, 6px of padding included.
            expect(cardCorner()).toEqual([466 - 300, 200])
        })

        it('goes above the lit area when spreading away is not enough', async () => {
            at('extra', new DOMRect(80, 100, 60, 400))
            at('first', new DOMRect(200, 306, 400, 300))
            await startTour()
            // 8px above the lit box, which starts 6px above its element.
            expect(cardCorner()).toEqual([8, 300 - 8 - 200])
        })

        it('goes above a button too wide to go beside', async () => {
            document.querySelector('[data-tour="second"]')!.remove()
            const button = document.createElement('button')
            button.dataset.tour = 'press'
            document.body.append(button)
            at('extra', new DOMRect(200, 100, 500, 400))
            at('press', new DOMRect(60, 330, window.innerWidth - 120, 50))
            STEPS[0].waitsForClick = 'press'
            await startTour()
            expect(cardCorner()).toEqual([300, 330 - 18 - 200])
        })

        it('moves off the button it asks for, the shortest way', async () => {
            // Gone, or the tour takes it as the click already done and moves on.
            document.querySelector('[data-tour="second"]')!.remove()
            const button = document.createElement('button')
            button.dataset.tour = 'press'
            document.body.append(button)
            at('extra', new DOMRect(200, 100, 500, 400))
            at('press', new DOMRect(550, 250, 100, 50))
            STEPS[0].waitsForClick = 'press'
            await startTour()
            // Its right edge 18px short of the button: the rings' 10px and 8px more.
            expect(cardCorner()).toEqual([550 - 18 - 300, 200])
        })
    })

    it('without a card, sits beside the stop', async () => {
        await startTour()
        expect(stepPopover().style.positionAnchor).toBe('--tour-target')
        expect(document.querySelector('.tw-tour-place')).toBeNull()
    })
})

describe('a stop inside a modal dialog', () => {
    afterEach(() => {
        delete STEPS[1].opens
    })

    it("draws its popover inside the dialog, where it isn't inert, and back out after", async () => {
        const dialog = document.createElement('dialog')
        dialog.setAttribute('open', '')
        // jsdom has no close(); the first stop closes dialogs holding a stop, as Back out of Add's does.
        dialog.close = () => dialog.removeAttribute('open')
        STEPS[1].opens = 'newApplication'
        dialog.append(document.querySelector('[data-tour="second"]')!)
        document.body.append(dialog)
        await startTour()
        expect(stepPopover().closest('dialog')).toBeNull()
        press('ArrowRight')
        await settle()
        expect(stepPopover().closest('dialog')).toBe(dialog)
        expect(document.querySelector('.tw-tour-spotlight')!.closest('dialog')).toBe(dialog)
        press('ArrowLeft')
        await settle()
        expect(stepPopover().closest('dialog')).toBeNull()
    })
})

describe('leaving the layout', () => {
    it('ends the tour', async () => {
        await startTour()
        wrapper!.unmount()
        wrapper = null
        // Mounted again (back from onboarding, say), nothing is still running.
        mountLayer()
        await settle()
        expect(openPopovers.has(stepPopover())).toBe(false)
    })
})
