// The applications page's two columns: when the list collapses to logos, and what stays on screen.
// Then the board: the switch to it, its columns and the modal a card opens.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import ApplicationsPage from '../../../src/pages/ApplicationsPage.vue'
import { demoView } from '../../../src/composables/tour/demoMode'
import { useApplicationStore } from '../../../src/store/applications'
import { useTabStore } from '../../../src/store/tabs'
import { fakeApi, type FakeApi } from '../helpers/api'
import { application, interviewOn, oct, seedSearch } from '../helpers/home'
import { usePiniaPerTest } from '../helpers/pinia'

vi.mock('vue-router', () => ({
    useRouter: () => ({ push: vi.fn() }),
    onBeforeRouteLeave: vi.fn(),
}))

usePiniaPerTest()

const WIDE = 900
const NARROW = 490

/** Whether the tabs let the page go: false is the user staying on unsaved edits. */
let tabsSettle: boolean
const Tabs = defineComponent({
    setup(_, { expose }) {
        expose({ confirmAll: () => Promise.resolve(tabsSettle) })
        return () => h('div')
    },
})

beforeAll(() => {
    // jsdom has no modal dialogs.
    Object.assign(HTMLDialogElement.prototype, {
        showModal(this: HTMLDialogElement) {
            this.setAttribute('open', '')
        },
        close(this: HTMLDialogElement) {
            this.removeAttribute('open')
            this.dispatchEvent(new Event('close'))
        },
    })
})

let wrapper: VueWrapper
let api: FakeApi
let width: number
let observers: (() => void)[]

beforeEach(() => {
    localStorage.clear()
    api = fakeApi()
    tabsSettle = true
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
                ApplicationListHeader: {
                    template: `<div><slot name="before-search" /><slot name="after-search" /></div>`,
                },
                ApplicationTabs: Tabs,
                ApplicationTrackerDetails: true,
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

const sizeField = () => wrapper.find('[role="combobox"][aria-label="Card size"]')
const chosenSize = () => sizeField().text()
const sizes = () => wrapper.findAll('[role="option"]')
async function pickSize(label: string) {
    await sizeField().trigger('click')
    await sizes()
        .find((o) => o.text() === label)!
        .trigger('mousedown')
}
const listWidth = () =>
    wrapper.find<HTMLElement>('.ps-page-gap').element.style.getPropertyValue('--list-width')
const cardsShown = () => wrapper.findAll('h3').length > 0
const detailsShown = () =>
    wrapper.find<HTMLElement>('[data-tour="application-details"]').element.style.display !== 'none'

describe('with room for both columns', () => {
    // covers APPS-CARD-14
    it('collapses the cards to logos, and remembers it', async () => {
        await page()
        expect(cardsShown()).toBe(true)
        expect(chosenSize()).toBe('Large cards')

        await pickSize('Logos only')
        expect(cardsShown()).toBe(false)
        expect(detailsShown()).toBe(true)
        expect(chosenSize()).toBe('Logos only')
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

    // covers APPS-CARD-18
    it('narrows the list for compact cards, and remembers them', async () => {
        await page()
        expect(listWidth()).toBe('400px')

        await pickSize('Compact cards')
        expect(cardsShown()).toBe(true)
        expect(listWidth()).toBe('280px')
        expect(wrapper.find('[aria-label="Add to favorites"]').exists()).toBe(false)

        wrapper.unmount()
        await page()
        expect(chosenSize()).toBe('Compact cards')
        expect(listWidth()).toBe('280px')
    })

    // covers APPS-CARD-14, APPS-CARD-18
    it('goes from logos straight to either size of card', async () => {
        await page()
        for (const label of ['Compact cards', 'Large cards']) {
            await pickSize('Logos only')
            expect(cardsShown()).toBe(false)
            await pickSize(label)
            expect(cardsShown()).toBe(true)
            expect(chosenSize()).toBe(label)
        }
    })

    // covers APPS-CARD-15
    it('never collapses with no application open', async () => {
        localStorage.setItem('applicationListCollapsed', 'true')
        await page({ open: false })
        expect(sizes().map((b) => b.text())).toEqual(['Large cards', 'Compact cards'])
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
    const animating = (property: string) =>
        animate.mock.calls.filter(([frames]) => property in (frames as object[])[0])
    const columnSlides = () => animating('width')
    const cardResizes = () => animating('height')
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
        await pickSize('Logos only')
        await flushPromises()
        expect(animate).toHaveBeenCalledOnce()
        expect(chosenSize()).toBe('Logos only')
        expect(cardsShown()).toBe(true)
        expect(wrapper.findAll('.tw-shut')).toHaveLength(2)
        finish()
        await flushPromises()
        expect(cardsShown()).toBe(false)
        expect(wrapper.find('.tw-shut').exists()).toBe(false)

        await pickSize('Large cards')
        await flushPromises()
        expect(cardsShown()).toBe(true)
        expect(wrapper.find('.tw-shut').exists()).toBe(false)
    })

    it('slides between the two sizes of card without shrinking them to logos', async () => {
        await page()
        await pickSize('Compact cards')
        await flushPromises()
        expect(columnSlides()).toHaveLength(1)
        expect(cardResizes()).toHaveLength(2)
        expect(cardsShown()).toBe(true)
        expect(wrapper.find('.tw-shut').exists()).toBe(false)
    })

    it('grows each card to its height at the width it ends at, not the one it slides from', async () => {
        // As the browser would: a line wraps until the card's text has the open list's width.
        vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
            this: HTMLElement,
        ) {
            if (!this.querySelector('[aria-label="Add to favorites"]')) return 88
            return this.querySelector('.tw-sliding') ? 116 : 136
        })
        localStorage.setItem('applicationListCardSize', '"compact"')
        await page()
        await pickSize('Large cards')
        await flushPromises()
        const grown = [{ height: '88px' }, { height: '116px' }]
        expect(cardResizes().map(([frames]) => frames as object[])).toEqual([grown, grown])
    })

    it('only resizes the cards between sizes that both have the page', async () => {
        width = NARROW
        await page({ open: false })
        await pickSize('Compact cards')
        await flushPromises()
        expect(columnSlides()).toHaveLength(0)
        expect(cardResizes()).toHaveLength(2)
        expect(detailsShown()).toBe(false)
    })

    it('keeps the details up until the list has slid over them', async () => {
        width = NARROW
        await page()
        await pickSize('Large cards')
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

        await pickSize('Large cards')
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
        await pickSize('Logos only')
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

        await pickSize('Large cards')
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
        await pickSize('Large cards')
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

    // covers APPS-CARD-16, APPS-CARD-18
    it('starts at 648px for compact cards', async () => {
        localStorage.setItem('applicationListCardSize', '"compact"')
        width = 647
        await page()
        expect(cardsShown()).toBe(false)
        await resizeTo(648)
        expect(cardsShown()).toBe(true)
    })

    // covers APPS-CARD-16, APPS-CARD-18
    it('makes room for the details by switching to compact, and gives the page back to large', async () => {
        width = 700
        await page()
        expect(chosenSize()).toBe('Logos only')

        await pickSize('Compact cards')
        expect(cardsShown()).toBe(true)
        expect(detailsShown()).toBe(true)

        await pickSize('Large cards')
        expect(cardsShown()).toBe(true)
        expect(detailsShown()).toBe(false)

        await pick('Second Job')
        expect(chosenSize()).toBe('Logos only')
        expect(detailsShown()).toBe(true)
    })

    // covers APPS-CARD-16
    it('keeps a size of card picked there for a wide window, but not logos', async () => {
        localStorage.setItem('applicationListCollapsed', 'true')
        await page()
        await pickSize('Large cards')
        await resizeTo(WIDE)
        expect(chosenSize()).toBe('Large cards')

        await resizeTo(NARROW)
        await pickSize('Large cards')
        await pickSize('Logos only')
        await resizeTo(WIDE)
        expect(chosenSize()).toBe('Large cards')
    })

    // covers APPS-CARD-16
    it('goes back to the details on picking the application already open', async () => {
        await page()
        const { focusedApplicationTrackerId } = useTabStore()
        await pickSize('Large cards')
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
        await pickSize('Large cards')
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

describe('as a board', () => {
    beforeEach(() => {
        seedSearch({}, [
            application([{ eventDate: oct(2) }], 'First Job'),
            application([{ eventDate: oct(2) }, interviewOn(6)], 'Second Job'),
        ])
    })

    const onBoard = () => localStorage.setItem('applicationsView', '"board"')
    const viewButton = (name: string) =>
        wrapper.findAll('[role="radio"]').find((b) => b.text() === name)!
    const columns = () =>
        wrapper
            .findAll('section')
            .map((c) => [c.find('h2').text(), c.findAll('h3').map((card) => card.text())])
    const inModal = () =>
        wrapper.find('dialog[open] application-tracker-details-stub').attributes('trackerid')
    const idOf = (title: string) =>
        useApplicationStore().applicationTrackers.find((t) => t.jobListing.jobTitle === title)!.id

    // covers APPS-BOARD-1, APPS-BOARD-2
    it('swaps the list and details for a column per status, and remembers it', async () => {
        await page()
        expect(viewButton('List').attributes('aria-checked')).toBe('true')

        await viewButton('Board').trigger('click')
        await flushPromises()
        expect(wrapper.find('[data-tour="application-details"]').exists()).toBe(false)
        expect(columns()).toEqual([
            ['Applied', ['First Job']],
            ['Interview', ['Second Job']],
        ])

        wrapper.unmount()
        await page()
        expect(viewButton('Board').attributes('aria-checked')).toBe('true')
        expect(columns()).toHaveLength(2)
    })

    // covers APPS-BOARD-3
    it('ignores "Saved only" left on in the list, which the board has no button for', async () => {
        onBoard()
        useApplicationStore().applicationFilter.savedOnly = true
        await page()
        expect(columns()).toEqual([
            ['Applied', ['First Job']],
            ['Interview', ['Second Job']],
        ])
    })

    // covers APPS-BOARD-1
    it('stays on the list while the user keeps unsaved edits', async () => {
        tabsSettle = false
        await page()
        await viewButton('Board').trigger('click')
        await flushPromises()
        expect(wrapper.find('[data-tour="application-details"]').exists()).toBe(true)
        expect(localStorage.getItem('applicationsView')).toBeNull()
    })

    // covers APPS-BOARD-4, APPS-BOARD-6
    it('opens a card in the modal, leaving the tabs as they were', async () => {
        onBoard()
        await page()
        const tabs = useTabStore()
        const focused = tabs.focusedApplicationTrackerId
        expect(focused).toBe(idOf('First Job'))
        expect(wrapper.find('.tw-timeline').exists()).toBe(false)

        await wrapper
            .findAll('h3 button')
            .find((b) => b.text() === 'Second Job')!
            .trigger('click')
        await flushPromises()
        expect(inModal()).toBe(idOf('Second Job'))
        expect(tabs.focusedApplicationTrackerId).toBe(focused)
    })

    const column = (name: string) =>
        wrapper.findAll('section').find((c) => c.find('h2').text() === name)!
    /** A drag from the card's row to a column, as far as the drop. */
    async function drag(title: string, to: string) {
        await wrapper.find(`[data-focus-row="${idOf(title)}"]`).trigger('dragstart')
        const over = new Event('dragover', { bubbles: true, cancelable: true })
        column(to).element.dispatchEvent(over)
        await column(to).trigger('drop')
        await flushPromises()
        return over
    }

    const quickDrop = () => localStorage.setItem('applicationBoardQuickDrop', 'true')
    const dropDialog = () => wrapper.find('dialog[open]')
    const press = async (label: string) => {
        await dropDialog()
            .findAll('button')
            .find((b) => b.text() === label)!
            .trigger('click')
        await flushPromises()
    }

    // covers APPS-BOARD-13
    it('gives a card dropped on another column that status, as a step done today', async () => {
        onBoard()
        quickDrop()
        await page()
        const id = idOf('First Job')
        api.createApplicationTrackerStatus.mockResolvedValue('new-step')
        api.getApplicationTracker.mockResolvedValue(useApplicationStore().trackerById.get(id)!)

        const over = await drag('First Job', 'Interview')

        expect(over.defaultPrevented).toBe(true)
        expect(api.createApplicationTrackerStatus).toHaveBeenCalledOnce()
        const written = api.createApplicationTrackerStatus.mock.calls[0][0]
        expect(written).toMatchObject({
            applicationTrackerId: id,
            status: 'Interview',
            kind: 'interview',
            completed: true,
            eventHasTime: false,
            compensationId: null,
        })
        const today = new Date()
        today.setHours(0, 0, 0, 0)
        expect(written.eventDate).toEqual(today)
    })

    // covers APPS-BOARD-13
    it('takes no drop on the column the card is in', async () => {
        onBoard()
        await page()
        const over = await drag('First Job', 'Applied')
        expect(over.defaultPrevented).toBe(false)
        expect(api.createApplicationTrackerStatus).not.toHaveBeenCalled()
    })

    // covers APPS-BOARD-13
    it('says why when the step could not be written', async () => {
        onBoard()
        quickDrop()
        await page()
        api.createApplicationTrackerStatus.mockRejectedValue(new Error('No room'))
        await drag('First Job', 'Interview')
        expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    })

    // covers APPS-BOARD-13
    it('leaves the event undated when a step is dated later, so it goes last and is current', async () => {
        onBoard()
        quickDrop()
        await page()
        const store = useApplicationStore()
        const tracker = store.trackerById.get(idOf('First Job'))!
        const later = new Date()
        later.setDate(later.getDate() + 7)
        store.placeApplicationTracker(tracker.id, {
            ...tracker,
            statuses: [
                ...tracker.statuses,
                { ...tracker.statuses[0], id: 'later', eventDate: later, completed: false },
            ],
        })
        await flushPromises()
        api.createApplicationTrackerStatus.mockResolvedValue('new-step')
        api.getApplicationTracker.mockResolvedValue(store.trackerById.get(tracker.id)!)

        await drag('First Job', 'Interview')
        expect(api.createApplicationTrackerStatus.mock.calls[0][0]).toMatchObject({
            status: 'Interview',
            eventDate: null,
            completed: true,
        })
    })

    // covers APPS-BOARD-17
    it('closes once the event is written, even if what follows it fails, so it is not written twice', async () => {
        onBoard()
        quickDrop()
        await page()
        const store = useApplicationStore()
        const tracker = store.trackerById.get(idOf('Second Job'))!
        api.createApplicationTrackerStatus.mockResolvedValue('new-step')
        api.getApplicationTracker.mockResolvedValue(tracker)
        vi.spyOn(store, 'setResumeSent').mockRejectedValue(new Error('No such file'))

        await drag('Second Job', 'Applied')
        await press('Add a new event')

        expect(api.createApplicationTrackerStatus).toHaveBeenCalledOnce()
        expect(dropDialog().exists()).toBe(false)
        expect(wrapper.find('[role="alert"]').text()).toContain(
            'The event was saved, but the resume sent could not be marked',
        )
    })

    // covers APPS-BOARD-17
    it('asks to set up the event first, and writes nothing on Cancel', async () => {
        onBoard()
        await page()
        await drag('First Job', 'Interview')
        expect(dropDialog().find('h2').text()).toBe('Move “First Job” to Interview')
        expect(api.createApplicationTrackerStatus).not.toHaveBeenCalled()
        // The footer's Add is outside the form it submits, and is the primary button.
        const add = dropDialog()
            .findAll('button')
            .find((b) => b.text() === 'Add event')!
        expect(add.attributes('form')).toBe(dropDialog().find('form').attributes('id'))
        expect(add.attributes('type')).toBe('submit')
        expect(add.classes()).toContain('tw-btn--primary')
        expect(dropDialog().find('form').text()).not.toContain('Add event')

        await press('Cancel')
        expect(dropDialog().exists()).toBe(false)
        expect(api.createApplicationTrackerStatus).not.toHaveBeenCalled()
    })

    // covers APPS-BOARD-17
    it('writes the event as set up, and stops asking once told to', async () => {
        onBoard()
        await page()
        const id = idOf('First Job')
        api.createApplicationTrackerStatus.mockResolvedValue('new-step')
        api.getApplicationTracker.mockResolvedValue(useApplicationStore().trackerById.get(id)!)

        await drag('First Job', 'Interview')
        await dropDialog().find('input[type="checkbox"]').setValue(true)
        await dropDialog().find('form').trigger('submit')
        await flushPromises()

        expect(api.createApplicationTrackerStatus.mock.calls[0][0]).toMatchObject({
            applicationTrackerId: id,
            status: 'Interview',
            completed: true,
        })
        expect(dropDialog().exists()).toBe(false)
        expect(wrapper.find('[role="switch"]').attributes('aria-checked')).toBe('false')

        await drag('First Job', 'Interview')
        expect(dropDialog().exists()).toBe(false)
        expect(api.createApplicationTrackerStatus).toHaveBeenCalledTimes(2)

        await wrapper.find('[role="switch"]').trigger('click')
        await drag('First Job', 'Interview')
        expect(dropDialog().exists()).toBe(true)
    })

    // covers APPS-BOARD-18
    it('offers to remove the later events on a drop back onto Applied', async () => {
        onBoard()
        quickDrop()
        await page()
        const tracker = useApplicationStore().trackerById.get(idOf('Second Job'))!
        api.deleteApplicationTrackerStatusesAfter.mockResolvedValue([tracker.statuses[1].id])
        api.getApplicationTracker.mockResolvedValue(tracker)

        await drag('Second Job', 'Applied')
        expect(dropDialog().find('h2').text()).toBe('Move “Second Job” back to Applied?')
        expect(dropDialog().text()).toContain('1 event comes after Applied on its timeline.')
        expect(api.createApplicationTrackerStatus).not.toHaveBeenCalled()

        await press('Remove 1 event')
        expect(api.deleteApplicationTrackerStatusesAfter).toHaveBeenCalledExactlyOnceWith(
            tracker.statuses[0].id,
            [tracker.statuses[1].id],
        )
        expect(api.createApplicationTrackerStatus).not.toHaveBeenCalled()
        expect(dropDialog().exists()).toBe(false)
    })

    // covers APPS-BOARD-18
    it('adds a new Applied event at the end instead when asked to', async () => {
        onBoard()
        quickDrop()
        await page()
        const tracker = useApplicationStore().trackerById.get(idOf('Second Job'))!
        api.createApplicationTrackerStatus.mockResolvedValue('new-step')
        api.getApplicationTracker.mockResolvedValue(tracker)

        await drag('Second Job', 'Applied')
        await press('Add a new event')
        expect(api.deleteApplicationTrackerStatusesAfter).not.toHaveBeenCalled()
        expect(api.createApplicationTrackerStatus.mock.calls[0][0]).toMatchObject({
            applicationTrackerId: tracker.id,
            status: 'Applied',
        })
    })

    // covers APPS-BOARD-18
    it('names only the events it showed, and stays up saying why when that is refused', async () => {
        onBoard()
        await page()
        const store = useApplicationStore()
        const tracker = store.trackerById.get(idOf('Second Job'))!
        await drag('Second Job', 'Applied')
        // Added outside the window while the dialog is up.
        store.placeApplicationTracker(tracker.id, {
            ...tracker,
            statuses: [...tracker.statuses, { ...tracker.statuses[1], id: 'new', position: 'z' }],
        })
        await flushPromises()
        api.deleteApplicationTrackerStatusesAfter.mockRejectedValue(new Error('changed'))

        await press('Remove 1 event')
        expect(api.deleteApplicationTrackerStatusesAfter.mock.calls[0][1]).toEqual([
            tracker.statuses[1].id,
        ])
        expect(dropDialog().find('[role="alert"]').exists()).toBe(true)
    })

    // covers APPS-BOARD-18
    it('keeps the dialog up on Escape while the events are being removed', async () => {
        onBoard()
        await page()
        let fail!: (err: Error) => void
        api.deleteApplicationTrackerStatusesAfter.mockReturnValue(
            new Promise((_, reject) => (fail = reject)),
        )
        const refused = (event: Event) => {
            dropDialog().element.dispatchEvent(event)
            return event.defaultPrevented
        }
        const escape = () => new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })
        const cancel = () => new Event('cancel', { cancelable: true })

        await drag('Second Job', 'Applied')
        expect(refused(escape())).toBe(false)
        expect(refused(cancel())).toBe(false)
        await press('Remove 1 event')
        expect(refused(escape())).toBe(true)
        expect(refused(cancel())).toBe(true)

        fail(new Error('locked'))
        await flushPromises()
        expect(dropDialog().find('[role="alert"]').exists()).toBe(true)
        expect(refused(escape())).toBe(false)
    })

    // covers APPS-BOARD-17
    it('stays up on an Escape that only closes a list in its form', async () => {
        onBoard()
        await page()
        await drag('First Job', 'Interview')
        const method = dropDialog().find('#status-event-contact-method')
        await method.trigger('click')
        expect(method.attributes('aria-expanded')).toBe('true')
        await method.trigger('keydown', { key: 'Escape' })
        expect(method.attributes('aria-expanded')).toBe('false')
        expect(dropDialog().exists()).toBe(true)

        await method.trigger('keydown', { key: 'Escape' })
        expect(dropDialog().exists()).toBe(false)
    })

    const names = () => columns().map(([name]) => name)

    // covers APPS-BOARD-19
    it('keeps the place of a status that is not on the board now when a column moves', async () => {
        onBoard()
        localStorage.setItem(
            'applicationBoardColumns',
            JSON.stringify(['elsewhere', 'applied', 'coffee chat', 'interview']),
        )
        await page()
        const grip = wrapper.find('button[aria-label="Move the Applied column"]')
        await grip.trigger('keydown', { key: 'ArrowRight' })
        await flushPromises()
        expect(names()).toEqual(['Interview', 'Applied'])
        expect(JSON.parse(localStorage.getItem('applicationBoardColumns')!)).toEqual([
            'elsewhere',
            'coffee chat',
            'interview',
            'applied',
        ])
    })

    // covers APPS-BOARD-19
    it('moves a column dropped by its grip to the side of the column it lands on, and remembers it', async () => {
        onBoard()
        await page()
        expect(names()).toEqual(['Applied', 'Interview'])
        // jsdom lays nothing out: every column's box is at 0, so any pointer past it is its far side.
        await column('Interview')
            .find('button[aria-label="Move the Interview column"]')
            .trigger('dragstart')
        const over = new MouseEvent('dragover', { bubbles: true, cancelable: true, clientX: -1 })
        column('Applied').element.dispatchEvent(over)
        expect(over.defaultPrevented).toBe(true)
        await flushPromises()
        // The place it would take, before Applied, with the carried column dimmed.
        expect(column('Applied').classes()).toContain('tw-column--before')
        expect(column('Interview').classes()).toContain('tw-column--lifted')
        column('Applied').element.dispatchEvent(
            new MouseEvent('drop', { bubbles: true, cancelable: true, clientX: -1 }),
        )
        await flushPromises()
        expect(names()).toEqual(['Interview', 'Applied'])
        expect(api.createApplicationTrackerStatus).not.toHaveBeenCalled()

        wrapper.unmount()
        await page()
        expect(names()).toEqual(['Interview', 'Applied'])
    })

    // covers APPS-BOARD-19
    it('takes a column dropped in the gap, on its landing line', async () => {
        onBoard()
        await page()
        await column('Interview')
            .find('button[aria-label="Move the Interview column"]')
            .trigger('dragstart')
        const board = wrapper.find('[aria-label="Applications by status"]')
        // Over the gap with no place shown yet, the drop is refused.
        const early = new MouseEvent('dragover', { bubbles: true, cancelable: true, clientX: 500 })
        board.element.dispatchEvent(early)
        expect(early.defaultPrevented).toBe(false)

        column('Applied').element.dispatchEvent(
            new MouseEvent('dragover', { bubbles: true, cancelable: true, clientX: -1 }),
        )
        const gap = new MouseEvent('dragover', { bubbles: true, cancelable: true, clientX: 500 })
        board.element.dispatchEvent(gap)
        expect(gap.defaultPrevented).toBe(true)
        board.element.dispatchEvent(new MouseEvent('drop', { bubbles: true, cancelable: true }))
        await flushPromises()
        expect(names()).toEqual(['Interview', 'Applied'])
    })

    // covers APPS-BOARD-19
    it('shows no place for a drop that would leave the column where it is', async () => {
        onBoard()
        await page()
        await column('Applied')
            .find('button[aria-label="Move the Applied column"]')
            .trigger('dragstart')
        // Before Interview is where Applied already is.
        const over = new MouseEvent('dragover', { bubbles: true, cancelable: true, clientX: -1 })
        column('Interview').element.dispatchEvent(over)
        await flushPromises()
        expect(over.defaultPrevented).toBe(false)
        expect(wrapper.find('.tw-column--before, .tw-column--after').exists()).toBe(false)
    })

    // covers APPS-BOARD-20
    it('scrolls the board while a drag is held near its edge, and stops with the drag', async () => {
        onBoard()
        await page()
        const frames: FrameRequestCallback[] = []
        vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => frames.push(run))
        vi.stubGlobal('cancelAnimationFrame', () => frames.splice(0))
        const board = wrapper.find<HTMLElement>('[aria-label="Applications by status"]')
        const rect = (left: number, right: number) => ({ left, right }) as DOMRect
        vi.spyOn(board.element, 'getBoundingClientRect').mockReturnValue(rect(0, 1000))
        board.element.scrollLeft = 500
        const hold = (clientX: number) =>
            board.element.dispatchEvent(new MouseEvent('dragover', { bubbles: true, clientX }))

        // Nothing is being dragged yet.
        hold(990)
        expect(frames).toHaveLength(0)

        await wrapper.find(`[data-focus-row="${idOf('First Job')}"]`).trigger('dragstart')
        hold(500)
        expect(frames).toHaveLength(0)

        hold(990)
        frames.shift()!(0)
        const afterOne = board.element.scrollLeft
        expect(afterOne).toBeGreaterThan(500)
        // The pointer sits still: the next frame keeps going.
        frames.shift()!(0)
        expect(board.element.scrollLeft).toBeGreaterThan(afterOne)

        hold(10)
        const before = board.element.scrollLeft
        frames.shift()!(0)
        expect(board.element.scrollLeft).toBeLessThan(before)

        await wrapper.find(`[data-focus-row="${idOf('First Job')}"]`).trigger('dragend')
        expect(frames).toHaveLength(0)
    })

    // covers APPS-BOARD-19
    it('moves a column with the arrow keys on its grip, keeping focus there', async () => {
        onBoard()
        await page()
        const grip = () => wrapper.find<HTMLElement>('button[aria-label="Move the Applied column"]')
        grip().element.focus()
        await grip().trigger('keydown', { key: 'ArrowRight' })
        await flushPromises()
        expect(names()).toEqual(['Interview', 'Applied'])
        expect(document.activeElement).toBe(grip().element)

        await grip().trigger('keydown', { key: 'ArrowRight' })
        await grip().trigger('keydown', { key: 'ArrowLeft' })
        await flushPromises()
        expect(names()).toEqual(['Applied', 'Interview'])
    })

    const zoomOf = () =>
        wrapper.find<HTMLElement>('[role="group"][aria-label="Applications by status"]').element
            .style.zoom
    const zoomButton = (name: string) => wrapper.find(`button[aria-label="${name}"]`)

    // covers APPS-BOARD-15
    it('zooms the board from the header, stops at the ends, and remembers the level', async () => {
        onBoard()
        await page()
        expect(zoomOf()).toBe('1')
        expect(wrapper.find('button[title="Reset zoom"]').attributes('disabled')).toBeDefined()

        await zoomButton('Zoom out').trigger('click')
        expect(zoomOf()).toBe('0.9')
        expect(wrapper.find('button[title="Reset zoom"]').text()).toContain('90%')
        for (let i = 0; i < 10; i++) await zoomButton('Zoom out').trigger('click')
        expect(zoomOf()).toBe('0.5')
        expect(zoomButton('Zoom out').attributes('disabled')).toBeDefined()

        wrapper.unmount()
        await page()
        expect(zoomOf()).toBe('0.5')
        await wrapper.find('button[title="Reset zoom"]').trigger('click')
        expect(zoomOf()).toBe('1')
        await zoomButton('Zoom in').trigger('click')
        expect(zoomOf()).toBe('1.1')
    })

    // covers APPS-BOARD-15
    it('zooms on the wheel with Ctrl held, and leaves a plain wheel to scroll', async () => {
        onBoard()
        await page()
        const board = wrapper.find('[role="group"][aria-label="Applications by status"]')
        const wheel = (init: WheelEventInit) => {
            const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, ...init })
            board.element.dispatchEvent(event)
            return event
        }
        expect(wheel({ deltaY: 100 }).defaultPrevented).toBe(false)
        expect(wheel({ deltaY: 100, ctrlKey: true }).defaultPrevented).toBe(true)
        await flushPromises()
        expect(zoomOf()).toBe('0.9')
        // A pinch comes as many small turns: they add up to a notch rather than a level each.
        for (let i = 0; i < 4; i++) wheel({ deltaY: 20, ctrlKey: true })
        await flushPromises()
        expect(zoomOf()).toBe('0.9')
        wheel({ deltaY: 20, ctrlKey: true })
        await flushPromises()
        expect(zoomOf()).toBe('0.8')
        wheel({ deltaY: -100, ctrlKey: true })
        await flushPromises()
        expect(zoomOf()).toBe('0.9')
        wheel({ deltaY: -100, ctrlKey: true })
        await flushPromises()
        expect(zoomOf()).toBe('1')
    })

    // covers APPS-BOARD-9
    it('opens the application another page asked for', async () => {
        onBoard()
        const tabs = useTabStore()
        tabs.showApplicationTracker(idOf('Second Job'))
        await page({ open: false })
        expect(inModal()).toBe(idOf('Second Job'))
        expect(tabs.requestedApplicationTrackerId).toBeNull()
    })

    // covers APPS-BOARD-9
    it('leaves that to the tab on the list, so a later switch opens nothing', async () => {
        const tabs = useTabStore()
        tabs.showApplicationTracker(idOf('Second Job'))
        await page({ open: false })
        expect(tabs.focusedApplicationTrackerId).toBe(idOf('Second Job'))
        expect(tabs.requestedApplicationTrackerId).toBeNull()

        await viewButton('Board').trigger('click')
        await flushPromises()
        expect(wrapper.find('dialog[open]').exists()).toBe(false)
    })

    // covers APPS-BOARD-10
    it('shows the view the tour is on, whatever the choice, and the choice again after', async () => {
        onBoard()
        demoView.value = 'list'
        try {
            await page()
            expect(wrapper.find('[data-tour="application-details"]').exists()).toBe(true)

            await viewButton('List').trigger('click')
            await flushPromises()
            expect(localStorage.getItem('applicationsView')).toBe('"board"')

            demoView.value = 'board'
            await flushPromises()
            expect(wrapper.find('[data-tour="applications-board"] section').exists()).toBe(true)

            localStorage.setItem('applicationsView', '"list"')
            wrapper.unmount()
            await page()
            expect(wrapper.find('[data-tour="applications-board"]').exists()).toBe(true)
        } finally {
            demoView.value = null
        }
        await flushPromises()
        expect(wrapper.find('[data-tour="application-details"]').exists()).toBe(true)
    })

    // covers APPS-BOARD-15
    it('keeps the drop dialog and a failed drop out of the zoom', async () => {
        onBoard()
        quickDrop()
        await page()
        const zoomed = wrapper.find('[role="group"][aria-label="Applications by status"]')
        api.createApplicationTrackerStatus.mockRejectedValue(new Error('No room'))
        await drag('First Job', 'Interview')
        expect(zoomed.element.contains(wrapper.find('[role="alert"]').element)).toBe(false)

        await drag('Second Job', 'Applied')
        expect(zoomed.element.contains(dropDialog().element)).toBe(false)
        const wheel = { ctrlKey: true, deltaY: 100, bubbles: true, cancelable: true }
        dropDialog().element.dispatchEvent(new WheelEvent('wheel', wheel))
        await flushPromises()
        expect(zoomOf()).toBe('1')
    })

    // covers APPS-BOARD-11
    it("shows the list's empty state with no applications to put in columns", async () => {
        onBoard()
        seedSearch({}, [])
        await page({ open: false })
        expect(wrapper.find('section').exists()).toBe(false)
        expect(wrapper.text()).toContain('No applications yet.')
    })
})
