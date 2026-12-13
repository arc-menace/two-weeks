// The sidebar's share of Home: the application goal on every page and the count on Home's item.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The full-screen logo picks its variant off the OS theme, which is read on import.
vi.hoisted(() => {
    window.matchMedia = (() => ({ matches: false, addEventListener() {} })) as never
})
import AppSidebar from '../../../src/components/layout/AppSidebar.vue'
import SidebarGoal from '../../../src/components/layout/SidebarGoal.vue'
import type { UpdateState } from '../../../src/shared/appUpdate'
import {
    RouterLink,
    oct,
    quietApplication,
    seedSearch,
    sentOn,
    useHomeClock,
} from '../helpers/home'
import { usePiniaPerTest } from '../helpers/pinia'
import { fakeApi, type FakeApi } from '../helpers/api'

vi.mock('vue-router', () => ({
    useRoute: () => ({ path: '/', params: {} }),
    useRouter: () => ({ push: vi.fn() }),
}))

usePiniaPerTest()
useHomeClock()

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
    api.getUpdateState.mockResolvedValue({ kind: 'idle' })
})

afterEach(() => {
    wrapper.unmount()
})

/** Text leaves top to bottom, so adjacent spans don't run together. */
const lines = () =>
    wrapper
        .findAll('span')
        .filter((s) => !s.element.children.length && s.text())
        .map((s) => s.text())

describe('SidebarGoal', () => {
    function goal(collapsed = false) {
        wrapper = mount(SidebarGoal, { props: { collapsed }, global: { stubs: { RouterLink } } })
        return wrapper.find('a')
    }

    // One last week and two this week; the 14th is a Wednesday.
    const sent = () => [sentOn(9), sentOn(12), sentOn(13)]

    // covers NAV-11
    it('is hidden with no goal', () => {
        seedSearch({ goal: null }, sent())
        expect(goal().exists()).toBe(false)
    })

    // covers NAV-11
    it('shows a weekly goal with what is left and the days to do it in', () => {
        seedSearch({ goal: 10, period: 'week' }, sent())
        const link = goal()
        expect(lines()).toEqual(['This week', '/10', '8 to go · 5 days left'])
        expect(wrapper.text()).toContain('2/10')
        expect(link.attributes('title')).toBe('2 of 10 applications this week')
        expect(link.attributes('aria-label')).toBe('2 of 10 applications this week')
    })

    // covers NAV-11
    it('goes to Home when clicked', () => {
        seedSearch({ goal: 10 }, sent())
        expect(goal().attributes('href')).toBe('/')
    })

    // covers NAV-11
    it('reads "1 day left" on the last day of the week', () => {
        vi.setSystemTime(oct(18, 9))
        seedSearch({ goal: 10, period: 'week' }, sent())
        goal()
        expect(lines()).toContain('8 to go · 1 day left')
    })

    // covers NAV-11
    it('counts a daily goal from midnight and leaves out the days', () => {
        seedSearch({ goal: 3, period: 'day' }, [...sent(), sentOn(14)])
        const link = goal()
        expect(lines()).toEqual(['Today', '/3', '2 to go'])
        expect(link.attributes('title')).toBe('1 of 3 applications today')
    })

    // covers NAV-11
    it('counts a monthly goal from the 1st through the end of the month', () => {
        seedSearch({ goal: 10, period: 'month' }, sent())
        const link = goal()
        expect(lines()).toEqual(['This month', '/10', '7 to go · 18 days left'])
        expect(link.attributes('title')).toBe('3 of 10 applications this month')
    })

    // covers NAV-11
    it.each([2, 1])('reads "Goal met!" at or over a goal of %i', (target) => {
        seedSearch({ goal: target, period: 'week' }, sent())
        goal()
        expect(lines()).toContain('Goal met!')
        expect(wrapper.text()).not.toContain('to go')
    })

    // covers NAV-11
    it('collapsed, is a ring around the count that still names the goal', () => {
        seedSearch({ goal: 10, period: 'week' }, sent())
        const link = goal(true)
        expect(link.find('svg text').text()).toBe('2')
        expect(wrapper.text()).not.toContain('to go')
        expect(link.attributes('title')).toBe('2 of 10 applications this week')
    })
})

describe("AppSidebar's Home item", () => {
    function home(stubs: Record<string, unknown> = { SidebarGoal: true }) {
        wrapper = mount(AppSidebar, {
            global: { stubs: { RouterLink, JobSearchMenu: true, ...stubs } },
        })
        return wrapper.findAll('a').find((a) => a.attributes('href') === '/')!
    }

    // covers NAV-12
    it('shows how many things wait on the user', () => {
        seedSearch({}, [quietApplication(), quietApplication(), sentOn(13)])
        const link = home()
        expect(link.findAll('span').map((s) => s.text())).toEqual(['Home', '2'])
        expect(link.attributes('aria-label')).toBe('Home, 2 waiting on you')
    })

    // covers NAV-12
    it('shows no badge with nothing waiting', () => {
        seedSearch({}, [sentOn(13)])
        const link = home()
        expect(link.text()).toBe('Home')
        expect(link.attributes('aria-label')).toBeUndefined()
    })

    // covers NAV-12
    it('puts no badge on the other items', () => {
        seedSearch({}, [quietApplication()])
        home()
        const others = wrapper.findAll('a').filter((a) => a.attributes('href') !== '/')
        // Dev builds add a Dev item, so the list is checked by shape, not by name.
        expect(others.length).toBeGreaterThan(3)
        expect(others.filter((a) => /\d/.test(a.text()))).toEqual([])
    })

    // covers NAV-12
    it('collapsed, keeps the count and names it in the tooltip', () => {
        localStorage.setItem('sidebarCollapsed', 'true')
        seedSearch({}, [quietApplication()])
        const link = home()
        expect(link.text()).toBe('1')
        expect(link.attributes('title')).toBe('Home, 1 waiting on you')
        expect(link.attributes('aria-label')).toBe('Home, 1 waiting on you')
    })

    // covers NAV-2
    it('saves the collapsed choice for the next launch', async () => {
        seedSearch({}, [])
        home()
        await wrapper.find('button[aria-label="Collapse sidebar"]').trigger('click')
        expect(localStorage.getItem('sidebarCollapsed')).toBe('true')
        await wrapper.find('button[aria-label="Expand sidebar"]').trigger('click')
        expect(localStorage.getItem('sidebarCollapsed')).toBe('false')
    })

    // covers NAV-11
    it('carries the goal under the job search switcher', () => {
        seedSearch({ goal: 10, period: 'week' }, [sentOn(13)])
        home({})
        expect(wrapper.find('a[title="1 of 10 applications this week"]').exists()).toBe(true)
    })
})

describe("AppSidebar's Report a bug button", () => {
    function mountSidebar(open = vi.fn()) {
        seedSearch({}, [])
        wrapper = mount(AppSidebar, {
            global: {
                stubs: {
                    RouterLink,
                    JobSearchMenu: true,
                    SidebarGoal: true,
                    BugReportDialog: { template: '<div />', methods: { open } },
                },
            },
        })
        return open
    }

    // covers NAV-14
    it('sits above Settings and opens the dialog', async () => {
        const open = mountSidebar()
        const report = wrapper.findAll('button').find((b) => b.text() === 'Report a bug')!
        const settings = wrapper.findAll('a').find((a) => a.attributes('href') === '/settings')!
        expect(
            report.element.compareDocumentPosition(settings.element) &
                Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy()
        await report.trigger('click')
        expect(open).toHaveBeenCalledOnce()
    })

    // covers NAV-14
    it('collapsed, is an icon named in its tooltip', () => {
        localStorage.setItem('sidebarCollapsed', 'true')
        mountSidebar()
        const report = wrapper.find('button[aria-label="Report a bug"]')
        expect(report.attributes('title')).toBe('Report a bug')
        expect(report.text()).toBe('')
    })
})

describe("AppSidebar's update item", () => {
    const RELEASE_URL = 'https://github.com/o/r/releases/tag/v1.1.0'

    async function mountWith(state: UpdateState) {
        api.getUpdateState.mockResolvedValue(state)
        seedSearch({}, [])
        wrapper = mount(AppSidebar, {
            global: { stubs: { RouterLink, JobSearchMenu: true, SidebarGoal: true } },
        })
        await flushPromises()
    }
    const restart = () => wrapper.findAll('button').find((b) => b.text() === 'Restart to update')
    const available = () => wrapper.findAll('a').find((a) => a.text() === 'Update available')

    // covers NAV-19
    it('offers "Restart to update" above Report a bug once one is ready', async () => {
        api.installUpdate.mockResolvedValue()
        await mountWith({ kind: 'ready', version: '1.1.0' })
        const report = wrapper.findAll('button').find((b) => b.text() === 'Report a bug')!
        expect(
            restart()!.element.compareDocumentPosition(report.element) &
                Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy()
        expect(restart()!.attributes('title')).toBe('Quits two weeks and installs the update')
        await restart()!.trigger('click')
        expect(api.installUpdate).toHaveBeenCalledOnce()
    })

    // covers NAV-19
    it('links "Update available" to the release page', async () => {
        await mountWith({ kind: 'available', version: '1.1.0', url: RELEASE_URL })
        expect(available()!.attributes('href')).toBe(RELEASE_URL)
        expect(available()!.attributes('title')).toBe(
            'Version 1.1.0 is available. Opens its download page.',
        )
    })

    // covers NAV-19
    it.each<UpdateState>([
        { kind: 'unsupported' },
        { kind: 'idle' },
        { kind: 'checking' },
        { kind: 'upToDate' },
        { kind: 'downloading' },
        { kind: 'failed' },
    ])('shows nothing for %o', async (state) => {
        await mountWith(state)
        expect(restart()).toBeUndefined()
        expect(available()).toBeUndefined()
    })

    // covers NAV-19
    it('appears when main pushes a finished download', async () => {
        await mountWith({ kind: 'downloading' })
        api.emit('onUpdateStateChanged', { kind: 'ready', version: '1.1.0' })
        await flushPromises()
        expect(restart()).toBeDefined()
    })

    // covers NAV-19
    it('collapsed, is an icon named by its label', async () => {
        localStorage.setItem('sidebarCollapsed', 'true')
        await mountWith({ kind: 'available', version: '1.1.0', url: RELEASE_URL })
        const link = wrapper.find('a[aria-label="Update available"]')
        expect(link.attributes('href')).toBe(RELEASE_URL)
        expect(link.text()).toBe('')
    })
})
