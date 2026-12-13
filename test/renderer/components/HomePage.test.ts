// Home as a page: which sections show for which searches, and Add's hand-off to Applications.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ApplicationsPage from '../../../src/pages/ApplicationsPage.vue'
import HomePage from '../../../src/pages/HomePage.vue'
import { useApplicationStore } from '../../../src/store/applications'
import { useJobSearchActivityStore } from '../../../src/store/jobSearchActivities'
import { useJobSearchStore } from '../../../src/store/jobSearches'
import { buildJobSearch } from '../helpers/models'
import { fakeApi } from '../helpers/api'
import {
    RouterLink,
    interviewOn,
    oct,
    quietApplication,
    seedSearch,
    sentOn,
    useHomeClock,
} from '../helpers/home'
import { usePiniaPerTest } from '../helpers/pinia'

const push = vi.hoisted(() => vi.fn())
vi.mock('vue-router', () => ({ useRouter: () => ({ push }), onBeforeRouteLeave: vi.fn() }))

usePiniaPerTest()
useHomeClock()

const EMPTY_STATS =
    'Activity, response rate, pay spread and skills show here once you have sent 5 applications.'

// "Export events" and the work search report have their own suites; here each is only a button in a header.
const EXPORT_STUBS = {
    ExportEventsDialog: true,
    WorkSearchReportDialog: true,
    JobSearchActivityDialog: true,
}
const NOTHING_LATER = 'Nothing scheduled after this week.'

let wrapper: VueWrapper

beforeEach(() => {
    fakeApi()
})

afterEach(() => {
    wrapper.unmount()
    push.mockClear()
})

describe('HomePage', () => {
    function page() {
        wrapper = mount(HomePage, {
            global: { stubs: { RouterLink, AddToCalendarButton: true, ...EXPORT_STUBS } },
        })
        return wrapper.findAll('h2').map((h) => h.text().replace(/\s+/g, ' '))
    }

    const text = () => wrapper.text().replace(/\s+/g, ' ')

    // covers HOME-32, HOME-39
    it('on a new search shows the goal, the board and one line for the stats', () => {
        seedSearch({ goal: 10 }, [sentOn(14)])
        expect(page()).toEqual([
            'This week · 9 to go',
            'After this week',
            'Other work search activity',
            'This search so far',
        ])
        expect(text()).toContain(NOTHING_LATER)
        expect(wrapper.findAll('section[aria-current="date"]')).toHaveLength(1)
        expect(text()).toContain(EMPTY_STATS)
    })

    // covers HOME-39
    it('shows the four stat cards from the fifth sent application', () => {
        seedSearch({ goal: 10 }, [sentOn(8), sentOn(9), sentOn(12), sentOn(13), sentOn(14)])
        expect(page()).toEqual([
            'This week · 7 to go',
            'After this week',
            'Other work search activity',
            'This search so far',
            'Activity',
            'Responses',
            'Pay spread',
            'Skills in demand',
        ])
        expect(text()).not.toContain(EMPTY_STATS)
    })

    // covers HOME-38
    it('captions the stats with the search totals, singular for one', () => {
        seedSearch({}, [sentOn(8, interviewOn(12)), sentOn(9), sentOn(13)])
        page()
        expect(text()).toContain('3 applied · 1 interview · 0 offers · 1 company')
    })

    // covers HOME-24, HOME-10
    it('shows "Waiting on you" beside "After this week" when something waits', () => {
        seedSearch({}, [quietApplication(), sentOn(13, interviewOn(20, 10))])
        expect(page()).toEqual(expect.arrayContaining(['Waiting on you', 'After this week']))
        expect(text()).toContain('Follow up')
        expect(text()).not.toContain(NOTHING_LATER)
    })

    // covers HOME-24
    it('hides "Waiting on you" when nothing waits', () => {
        seedSearch({}, [sentOn(13)])
        expect(page()).not.toContain('Waiting on you')
    })

    // covers HOME-10, HOME-12, HOME-34
    it('keeps this week\'s steps on the board and out of "After this week"', () => {
        seedSearch({}, [sentOn(13, interviewOn(16, 10))])
        page()
        expect(text()).toContain(NOTHING_LATER)
        const columns = wrapper.findAll('section').filter((s) => s.find('h3').exists())
        expect(columns[4].text()).toContain('Interview')
    })

    // covers HOME-9
    it('with no goal hides the goal band', () => {
        seedSearch({ goal: null }, [sentOn(13)])
        expect(page()[0]).toBe('After this week')
    })

    // covers HOME-36
    it('Add asks Applications to open its dialog and goes there', async () => {
        seedSearch({}, [sentOn(13)])
        page()
        const add = wrapper.findAll('button').find((b) => b.text() === 'Add')!
        expect(useApplicationStore().addRequested).toBe(false)

        await add.trigger('click')

        expect(useApplicationStore().addRequested).toBe(true)
        expect(push).toHaveBeenCalledExactlyOnceWith('/applications')
    })
})

describe('HomePage, the work search report', () => {
    const opened = vi.fn()
    // Stands in for the dialog, which has its own suite: Home only opens it and hears what it saved.
    const WorkSearchReportDialog = {
        props: ['jobSearchId', 'trackers', 'logged'],
        emits: ['saved'],
        template: '<div data-test="report-dialog" :data-search="jobSearchId" />',
        methods: { open: opened },
    }

    function page() {
        wrapper = mount(HomePage, {
            global: {
                stubs: {
                    RouterLink,
                    AddToCalendarButton: true,
                    ...EXPORT_STUBS,
                    WorkSearchReportDialog,
                },
            },
        })
    }

    const text = () => wrapper.text().replace(/\s+/g, ' ')
    const reportButton = () =>
        wrapper.findAll('button').find((b) => b.text() === 'Work search report')
    const dialog = () => wrapper.findComponent(WorkSearchReportDialog)
    /** The dialog telling Home it saved a report of `count` activities. */
    const saved = (count: number) =>
        (dialog().vm as unknown as { $emit: (event: 'saved', count: number) => void }).$emit(
            'saved',
            count,
        )

    afterEach(() => opened.mockClear())

    // covers HOME-41
    it("opens the dialog on the active search's applications", async () => {
        const trackers = [sentOn(13)]
        seedSearch({}, trackers)
        page()

        await reportButton()!.trigger('click')

        expect(opened).toHaveBeenCalledOnce()
        expect(dialog().props('jobSearchId')).toBe(trackers[0].jobSearchId)
        expect(dialog().props('trackers')).toHaveLength(1)
    })

    // covers HOME-41
    it('has no button for a search with no applications', () => {
        seedSearch({}, [])
        page()
        expect(reportButton()).toBeUndefined()
    })

    // covers HOME-41, HOME-49
    it('has the button for a search with only a logged activity, and hands the dialog its activities', () => {
        seedSearch({}, [])
        const search = buildJobSearch({ id: 'search-1' })
        useJobSearchStore().jobSearches.push(search)
        useJobSearchActivityStore().activities = [
            {
                id: 'fair',
                objectCreated: oct(1),
                objectUpdated: null,
                objectDeleted: null,
                jobSearchId: search.id,
                kind: 'jobFair',
                name: 'Denver Tech Job Fair',
                eventDate: oct(6),
                location: null,
                contact: null,
                contactMethod: null,
                notes: null,
            },
        ]
        page()
        expect(reportButton()).toBeDefined()
        expect(dialog().props('logged')).toHaveLength(1)
    })

    // covers HOME-45
    it.each([
        [1, 'Saved a report of 1 activity.'],
        [3, 'Saved a report of 3 activities.'],
    ])('says what was saved: %i', async (count, note) => {
        seedSearch({}, [sentOn(13)])
        page()

        saved(count)
        await flushPromises()

        expect(text()).toContain(note)
    })

    // covers HOME-45
    it('drops the note when the dialog is opened again', async () => {
        seedSearch({}, [sentOn(13)])
        page()
        saved(3)
        await flushPromises()

        await reportButton()!.trigger('click')

        expect(text()).not.toContain('Saved a report')
    })

    // covers HOME-45
    it("drops the note when the search's applications change", async () => {
        seedSearch({}, [sentOn(13)])
        page()
        saved(3)
        await flushPromises()

        useApplicationStore().setApplicationTrackers([sentOn(13), sentOn(12)])
        await flushPromises()

        expect(text()).not.toContain('Saved a report')
    })
})

describe("ApplicationsPage, arriving from Home's Add", () => {
    const NewApplicationModal = {
        props: ['modelValue'],
        template: '<div data-test="add-dialog" :data-open="String(modelValue)" />',
    }
    // The page asks this before opening Add; an open search answers yes.
    const FinishedSearchDialog = {
        template: '<div />',
        methods: { ask: () => Promise.resolve(true) },
    }

    beforeEach(() => {
        // jsdom has none, and the page measures its list's scrollbar with one.
        vi.stubGlobal(
            'ResizeObserver',
            class {
                observe() {}
                disconnect() {}
            },
        )
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    async function applications() {
        wrapper = mount(ApplicationsPage, {
            global: {
                stubs: {
                    ApplicationListHeader: true,
                    ApplicationSummaryCardList: true,
                    ApplicationTabs: true,
                    ImportApplicationsModal: true,
                    ScrollToTopButton: true,
                    NewApplicationModal,
                    FinishedSearchDialog,
                },
            },
        })
        await flushPromises()
        return wrapper.find('[data-test="add-dialog"]').attributes('data-open')
    }

    // covers HOME-36
    it('opens "Add an application" once and forgets the request', async () => {
        seedSearch({}, [sentOn(13)])
        useApplicationStore().addRequested = true

        expect(await applications()).toBe('true')
        expect(useApplicationStore().addRequested).toBe(false)
    })

    // covers HOME-36
    it('opens nothing on an ordinary visit', async () => {
        seedSearch({}, [sentOn(13)])
        expect(await applications()).toBe('false')
    })
})
