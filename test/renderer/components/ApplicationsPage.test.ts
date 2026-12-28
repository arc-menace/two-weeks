// The applications page's two columns: when the list collapses to logos, and what stays on screen.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ApplicationsPage from '../../../src/pages/ApplicationsPage.vue'
import { useApplicationStore } from '../../../src/store/applications'
import { useTabStore } from '../../../src/store/tabs'
import { fakeApi } from '../helpers/api'
import { application, oct, seedSearch } from '../helpers/home'
import { usePiniaPerTest } from '../helpers/pinia'

vi.mock('vue-router', () => ({
    useRouter: () => ({ push: vi.fn() }),
    onBeforeRouteLeave: vi.fn(),
}))

usePiniaPerTest()

const WIDE = 900
const NARROW = 490

let wrapper: VueWrapper
let width: number
let observers: (() => void)[]

beforeEach(() => {
    localStorage.clear()
    fakeApi()
    width = WIDE
    observers = []
    // jsdom lays nothing out, so the columns' width is given here.
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width)
    HTMLElement.prototype.scrollIntoView = vi.fn()
    HTMLElement.prototype.scrollTo = vi.fn()
    vi.stubGlobal(
        'ResizeObserver',
        class {
            constructor(callback: () => void) {
                observers.push(callback)
            }
            observe() {}
            disconnect() {}
        },
    )
    seedSearch({}, [
        application([{ eventDate: oct(2) }], 'First Job'),
        application([{ eventDate: oct(3) }], 'Second Job'),
    ])
})

afterEach(() => {
    wrapper.unmount()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

async function page({ open = true } = {}) {
    if (open) useTabStore().ensureTabLayout()
    wrapper = mount(ApplicationsPage, {
        attachTo: document.body,
        global: {
            stubs: {
                ApplicationListHeader: { template: `<div><slot name="before-search" /></div>` },
                ApplicationTabs: true,
                ImportApplicationsModal: true,
                NewApplicationModal: true,
                FinishedSearchDialog: true,
                ScrollToTopButton: true,
            },
        },
    })
    await flushPromises()
}

async function resizeTo(to: number) {
    width = to
    observers.forEach((resized) => resized())
    await flushPromises()
}

const toggle = () => wrapper.find('button[aria-expanded]')
const cardsShown = () => wrapper.findAll('h3').length > 0
const detailsShown = () =>
    wrapper.find<HTMLElement>('[data-tour="application-details"]').element.style.display !== 'none'

describe('with room for both columns', () => {
    // covers APPS-CARD-14
    it('collapses the cards to logos, and remembers it', async () => {
        await page()
        expect(cardsShown()).toBe(true)
        expect(toggle().attributes('aria-label')).toBe('Collapse the application list')

        await toggle().trigger('click')
        expect(cardsShown()).toBe(false)
        expect(detailsShown()).toBe(true)
        expect(toggle().attributes('aria-label')).toBe('Expand the application list')
        expect(wrapper.find('button[aria-label="Second Job — Initech"]').exists()).toBe(true)
        expect(wrapper.find('button[aria-label="Add"]').exists()).toBe(true)

        wrapper.unmount()
        await page()
        expect(cardsShown()).toBe(false)
    })

    // covers APPS-CARD-14
    it('opens an application from its logo', async () => {
        localStorage.setItem('applicationListCollapsed', 'true')
        await page()
        await wrapper.find('button[aria-label^="Second Job"]').trigger('click')
        const { focusedApplicationTrackerId } = useTabStore()
        expect(
            wrapper.find(`[data-focus-row="${focusedApplicationTrackerId}"] button`).attributes(),
        ).toMatchObject({ 'aria-label': 'Second Job — Initech' })
        expect(cardsShown()).toBe(false)
    })

    // covers APPS-CARD-14
    it('keeps focus on the logo when opening the first application collapses the list', async () => {
        localStorage.setItem('applicationListCollapsed', 'true')
        await page({ open: false })
        await pick('Second Job')
        expect(cardsShown()).toBe(false)
        expect(document.activeElement?.getAttribute('aria-label')).toBe('Second Job — Initech')
    })

    // covers APPS-CARD-14
    it('says so in the rail when nothing matches', async () => {
        localStorage.setItem('applicationListCollapsed', 'true')
        await page()
        useApplicationStore().applicationFilter.query = 'zzzz'
        await flushPromises()
        expect(wrapper.find('[role="img"][title="No applications match."]').exists()).toBe(true)
    })

    // covers APPS-CARD-15
    it('never collapses with no application open', async () => {
        localStorage.setItem('applicationListCollapsed', 'true')
        await page({ open: false })
        expect(toggle().exists()).toBe(false)
        expect(cardsShown()).toBe(true)
    })
})

/** From the keyboard, with focus on the card. */
async function pick(title: string) {
    const card = wrapper.findAll<HTMLElement>('h3 button').find((b) => b.text() === title)!
    card.element.focus()
    await card.trigger('keydown', { key: 'Enter' })
    await flushPromises()
}

// covers APPS-CARD-17
describe('sliding', () => {
    const animate = vi.fn()
    /** Ends the running slide, as the browser does after its 200ms. */
    let finish: () => void

    beforeEach(() => {
        animate.mockReset().mockImplementation(() => {
            const animation = { cancel: vi.fn(), onfinish: null as (() => void) | null }
            finish = () => animation.onfinish?.()
            return animation
        })
        HTMLElement.prototype.animate = animate
        vi.stubGlobal('matchMedia', () => ({ matches: false }))
    })
    afterEach(() => {
        delete (HTMLElement.prototype as Partial<HTMLElement>).animate
    })

    it('slides on the button, and swaps the cards for logos at the end', async () => {
        await page()
        await toggle().trigger('click')
        await flushPromises()
        expect(animate).toHaveBeenCalledOnce()
        expect(toggle().attributes('aria-expanded')).toBe('false')
        expect(cardsShown()).toBe(true)
        expect(wrapper.findAll('.tw-shut')).toHaveLength(2)
        finish()
        await flushPromises()
        expect(cardsShown()).toBe(false)
        expect(wrapper.find('.tw-shut').exists()).toBe(false)

        await toggle().trigger('click')
        await flushPromises()
        expect(cardsShown()).toBe(true)
        expect(wrapper.find('.tw-shut').exists()).toBe(false)
    })

    it('keeps the details up until the list has slid over them', async () => {
        width = NARROW
        await page()
        await toggle().trigger('click')
        await flushPromises()
        expect(detailsShown()).toBe(true)
        finish()
        await flushPromises()
        expect(detailsShown()).toBe(false)
    })

    it('swaps at once when the window is resized, also mid-slide', async () => {
        await page()
        await resizeTo(NARROW)
        expect(animate).not.toHaveBeenCalled()
        expect(cardsShown()).toBe(false)

        await toggle().trigger('click')
        await flushPromises()
        await resizeTo(WIDE)
        expect(animate).toHaveBeenCalledOnce()
        expect(cardsShown()).toBe(true)
        await resizeTo(NARROW)
        expect(cardsShown()).toBe(false)
    })

    it('swaps at once with reduced motion', async () => {
        vi.stubGlobal('matchMedia', () => ({ matches: true }))
        await page()
        await toggle().trigger('click')
        expect(animate).not.toHaveBeenCalled()
        expect(cardsShown()).toBe(false)
    })
})

describe('in a narrow window', () => {
    beforeEach(() => {
        width = NARROW
    })

    // covers APPS-CARD-16
    it('starts collapsed, shows one column at a time and leaves the wide choice alone', async () => {
        await page()
        expect(cardsShown()).toBe(false)
        expect(detailsShown()).toBe(true)

        await toggle().trigger('click')
        expect(cardsShown()).toBe(true)
        expect(detailsShown()).toBe(false)

        await resizeTo(WIDE)
        expect(cardsShown()).toBe(true)
        expect(detailsShown()).toBe(true)

        await resizeTo(NARROW)
        expect(cardsShown()).toBe(false)
    })

    // covers APPS-CARD-16
    it('goes back to the details once a card is picked, with focus on its logo', async () => {
        await page()
        await toggle().trigger('click')
        await pick('Second Job')

        expect(cardsShown()).toBe(false)
        expect(detailsShown()).toBe(true)
        expect(document.activeElement?.getAttribute('aria-label')).toBe('Second Job — Initech')
    })

    // covers APPS-CARD-16
    it('starts at 768px, the cards beside a 360px details pane', async () => {
        width = 767
        await page()
        expect(cardsShown()).toBe(false)
        await resizeTo(768)
        expect(cardsShown()).toBe(true)
    })

    // covers APPS-CARD-16
    it('goes back to the details on picking the application already open', async () => {
        await page()
        const { focusedApplicationTrackerId } = useTabStore()
        await toggle().trigger('click')
        await wrapper.find(`[data-focus-row="${focusedApplicationTrackerId}"] > *`).trigger('click')
        expect(detailsShown()).toBe(true)
    })

    // covers APPS-CARD-9
    it('pins on a double-click whose second click lands on the details', async () => {
        await page({ open: false })
        const card = wrapper.findAll('h3 button').find((b) => b.text() === 'Second Job')!
        await card.trigger('click')
        const tabs = useTabStore()
        const id = tabs.focusedApplicationTrackerId!
        const open = vi.spyOn(tabs, 'openApplicationTracker')
        // Neither the details nor another application's logo takes the second click.
        for (const anchor of ['application-details', 'application-list'])
            expect(wrapper.find(`[data-tour="${anchor}"]`).classes()).toContain(
                'pointer-events-none',
            )
        wrapper
            .find('[data-tour="applications-column"]')
            .element.parentElement!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
        expect(open).toHaveBeenCalledWith(id, true)
    })

    // covers APPS-CARD-16
    it('goes back to the details when an application is opened without its card', async () => {
        await page()
        await toggle().trigger('click')
        const tabs = useTabStore()
        const other = useApplicationStore().applicationTrackers.find(
            ({ id }) => id !== tabs.focusedApplicationTrackerId,
        )!
        tabs.openApplicationTracker(other.id)
        await flushPromises()
        expect(detailsShown()).toBe(true)
    })

    // covers APPS-CARD-15
    it('gives the list the page with no application open', async () => {
        await page({ open: false })
        expect(cardsShown()).toBe(true)
        expect(detailsShown()).toBe(false)
    })
})
