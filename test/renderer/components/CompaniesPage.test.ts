// The companies page: its three sections, what a click on a company does, the In play cap,
// search as one grid, the layouts, and the empty states. The list's rules are in test/shared/companyList.test.ts.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import CompaniesPage from '../../../src/pages/CompaniesPage.vue'
import type { ApplicationTracker, Company } from '../../../src/models'
import type { CompanyProfile } from '../../../src/shared/companyProfile'
import { useCompanyStore } from '../../../src/store/companies'
import { fakeApi } from '../helpers/api'
import { seedApplicationTrackers } from '../helpers/applications'
import {
    buildApplicationTracker,
    buildApplicationTrackerStatus,
    buildCompany,
    buildJobListing,
    buildJobSearch,
    keyAt,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }))
vi.mock('vue-router', () => ({ useRouter: () => router, useRoute: () => ({ query: {} }) }))

usePiniaPerTest()

const SEARCH = buildJobSearch()
// A fixed noon, so "Tomorrow" can't tip over midnight mid-run.
const NOW = new Date(2026, 9, 14, 12)
const day = (offset: number) => new Date(2026, 9, 14 + offset)

const step = (
    kind: 'saved' | 'applied' | 'interview' | 'rejected',
    offset: number,
    title?: string,
) =>
    buildApplicationTrackerStatus({
        kind,
        status: kind.charAt(0).toUpperCase() + kind.slice(1),
        title: title ?? null,
        eventDate: day(offset),
        // Said outright, so no case leans on the auto-complete rule.
        completed: offset < 0,
    })

/** An application at `company` in the one search, its steps in timeline order. */
function application(
    company: Company,
    steps: ReturnType<typeof step>[],
    jobTitle = 'Engineer',
): ApplicationTracker {
    steps.forEach((s, i) => (s.position = keyAt(i)))
    return buildApplicationTracker({
        jobSearchId: SEARCH.id,
        jobListing: buildJobListing({ company, jobTitle }),
        statuses: steps,
    })
}

const open = (company: Company, jobTitle?: string) =>
    application(company, [step('applied', -3)], jobTitle)
const closed = (company: Company) =>
    application(company, [step('applied', -5), step('rejected', -1)])

let wrapper: VueWrapper
let openWindow: MockInstance<typeof window.open>

/** `fresh` companies have no applications. */
async function mountPage(trackers: ApplicationTracker[], fresh: Company[] = []) {
    seedApplicationTrackers(trackers)
    useCompanyStore().companies.push(...fresh)
    wrapper = mount(CompaniesPage, {
        global: {
            stubs: {
                CompanyLogo: true,
                CompanyResearchQueue: true,
                NewCompanyModal: true,
            },
        },
    })
    await flushPromises()
}

beforeEach(() => {
    localStorage.clear()
    const api = fakeApi()
    api.listAiProviders.mockResolvedValue([])
    api.getResearchJobs.mockResolvedValue([])
    router.push.mockClear()
    openWindow = vi.spyOn(window, 'open').mockReturnValue(null)
    // Only the clock: the page's minute tick and flushPromises keep real timers.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
})

afterEach(() => {
    wrapper.unmount()
    openWindow.mockRestore()
    vi.useRealTimers()
})

const section = (id: 'in-play' | 'applied' | 'not-applied') =>
    wrapper.find(`[aria-labelledby="companies-${id}"]`)
const headings = () => wrapper.findAll('h2').map((h) => h.text().replace(/\s+/g, ' '))
const button = (label: string) => wrapper.findAll('button').find((b) => b.text().startsWith(label))
const press = (label: string) => button(label)!.trigger('click')
const search = (term: string) => wrapper.find('input[type="search"]').setValue(term)
const emptyText = () => wrapper.find('p.text-center').text()

describe('sections', () => {
    it('heads each with its name and count, and leaves out an empty one', async () => {
        const [live, past, fresh] = ['Live', 'Past', 'Fresh'].map((name) => buildCompany({ name }))
        await mountPage([open(live), closed(past)], [fresh])

        expect(headings()).toEqual([
            'In play 1 · open applications in your current search',
            'Other applications 1',
            'No applications yet 1',
        ])

        await press('With applications')

        expect(headings()).toHaveLength(2)
        expect(section('not-applied').exists()).toBe(false)
    })

    it('shows a company in play as a card, one with past applications as a card, the rest as rows', async () => {
        const [live, past, fresh] = ['Live', 'Past', 'Fresh'].map((name) => buildCompany({ name }))
        await mountPage([open(live), closed(past)], [fresh])

        expect(section('in-play').find('.tw-card-link').text()).toContain('Live')
        expect(section('applied').find('.tw-card-link').text()).toContain('1 application')
        expect(section('not-applied').find('button.company-row').text()).toContain('Fresh')
    })

    it('an In play card names the application, where it stands and what is next', async () => {
        const acme = buildCompany({ name: 'Acme' })
        await mountPage([
            application(
                acme,
                [step('applied', -3), step('interview', 1, 'Panel')],
                'Staff Engineer',
            ),
            open(acme, 'Other role'),
        ])

        const card = section('in-play').find('.tw-card-link').text().replace(/\s+/g, ' ')

        expect(card).toContain('Staff Engineer + 1 more')
        expect(card).toContain('Applied')
        expect(card).toContain('Panel · Tomorrow')
    })
})

describe('clicking a company', () => {
    const acme = buildCompany({ name: 'Acme', url: 'https://acme.example' })

    it.each([
        [
            'an In play card',
            () => mountPage([open(acme)]),
            () => section('in-play').find('.tw-card-target'),
        ],
        [
            'a card',
            () => mountPage([closed(acme)]),
            () => section('applied').find('.tw-card-target'),
        ],
        ['a row', () => mountPage([], [acme]), () => section('not-applied').find('.company-row')],
    ])('opens its page from %s', async (_, arrange, target) => {
        await arrange()

        await target().trigger('click')

        expect(router.push).toHaveBeenCalledWith(`/companies/${acme.id}`)
        expect(openWindow).not.toHaveBeenCalled()
    })

    it('opens its website instead with Ctrl held, and says so in the tooltip', async () => {
        await mountPage([], [acme])
        const row = section('not-applied').find('.company-row')

        await row.trigger('click', { ctrlKey: true })

        expect(openWindow).toHaveBeenCalledWith('https://acme.example/', '_blank')
        expect(router.push).not.toHaveBeenCalled()
        expect(row.attributes('title')).toBe(
            'Acme\nhttps://acme.example\nCtrl+click to open the website',
        )
    })

    it.each([
        [
            'an In play card',
            () => mountPage([open(acme)]),
            () => section('in-play').find('.tw-card-target'),
        ],
        [
            'a card',
            () => mountPage([closed(acme)]),
            () => section('applied').find('.tw-card-target'),
        ],
    ])('shows the tooltip on %s', async (_, arrange, card) => {
        await arrange()

        expect(card().attributes('title')).toBe(
            'Acme\nhttps://acme.example\nCtrl+click to open the website',
        )
    })

    it.each([
        [
            'an In play card',
            () => mountPage([open(acme)]),
            () => section('in-play').find('.tw-card-target'),
        ],
        [
            'a card',
            () => mountPage([closed(acme)]),
            () => section('applied').find('.tw-card-target'),
        ],
        ['a row', () => mountPage([], [acme]), () => section('not-applied').find('.company-row')],
    ])(
        'opens the website from %s with Ctrl+Enter, and its page with Enter',
        async (_, arrange, target) => {
            await arrange()

            await target().trigger('keydown', { key: 'Enter', ctrlKey: true })

            expect(openWindow).toHaveBeenCalledWith('https://acme.example/', '_blank')
            expect(router.push).not.toHaveBeenCalled()

            await target().trigger('keydown', { key: 'Enter' })

            expect(router.push).toHaveBeenCalledWith(`/companies/${acme.id}`)
        },
    )

    it('opens its page with Ctrl held when it has no website', async () => {
        const bare = buildCompany({ name: 'Bare', url: null })
        await mountPage([], [bare])
        const row = section('not-applied').find('.company-row')

        await row.trigger('click', { ctrlKey: true })

        expect(router.push).toHaveBeenCalledWith(`/companies/${bare.id}`)
        expect(row.attributes('title')).toBe('Bare')
    })

    // covers A11Y-13
    it.each([
        ['an In play card', () => mountPage([open(acme)]), 'in-play' as const],
        ['a card', () => mountPage([closed(acme)]), 'applied' as const],
    ])(
        "is one button named for the company, in the card's heading, on %s",
        async (_, arrange, id) => {
            await arrange()

            const buttons = section(id).find('.tw-card-link').findAll('button')
            expect(buttons.map((b) => b.text())).toEqual(['Acme'])
            expect(buttons[0].element.parentElement?.tagName).toBe('H3')
        },
    )
})

describe('the In play cap', () => {
    const inPlay = (count: number) =>
        Array.from({ length: count }, (_, i) => open(buildCompany({ name: `Company ${i}` })))
    const cards = () => section('in-play').findAll('.tw-card-link')

    it('shows six, then the rest behind "Show all"', async () => {
        await mountPage(inPlay(7))

        expect(cards()).toHaveLength(6)

        await press('Show all 7')

        expect(cards()).toHaveLength(7)

        await press('Show fewer')

        expect(cards()).toHaveLength(6)
    })

    it('has no "Show all" at six', async () => {
        await mountPage(inPlay(6))

        expect(cards()).toHaveLength(6)
        expect(button('Show all')).toBeUndefined()
    })
})

describe('searching', () => {
    it('replaces the sections with one grid of cards', async () => {
        // No url: the builder's default is on acme.example, which the term would match too.
        const [live, fresh, other] = ['Acme Live', 'Acme Fresh', 'Globex'].map((name) =>
            buildCompany({ name, url: null }),
        )
        await mountPage([open(live)], [fresh, other])

        await search('acme')

        expect(headings()).toEqual([])
        expect(wrapper.findAll('.company-row')).toHaveLength(0)
        // The tooltip is the bare name here, as no company has a website.
        expect(wrapper.findAll('.tw-card-target').map((c) => c.attributes('title'))).toEqual([
            'Acme Live',
            'Acme Fresh',
        ])
    })

    it('says when nothing matches', async () => {
        await mountPage([], [buildCompany({ name: 'Acme' })])

        await search('zzz')

        expect(emptyText()).toBe('No companies match “zzz”.')
    })
})

// covers COMP-LIST-22, COMP-LIST-23, COMP-LIST-24
describe('the layout', () => {
    const options = () => wrapper.findAll('[role="menuitemradio"]')
    const pick = (label: string) =>
        options()
            .find((o) => o.text() === label)!
            .trigger('click')
    const checked = () =>
        options()
            .filter((o) => o.attributes('aria-checked') === 'true')
            .map((o) => o.text())
    const cards = () => wrapper.findAll('.tw-card-link')
    const profiled = (name: string) =>
        buildCompany({
            name,
            profile: {
                site: { description: 'We make widgets.' },
                jobs: { count: 12 },
                wikidata: null,
                sec: null,
                gleif: null,
            } as CompanyProfile,
        })

    it('offers three card sizes and a list, medium until one is picked', async () => {
        await mountPage([], [buildCompany()])

        expect(options().map((o) => o.text())).toEqual([
            'Small cards',
            'Medium cards',
            'Large cards',
            'List',
        ])
        expect(checked()).toEqual(['Medium cards'])
        expect(wrapper.find('button[aria-label="Layout: Medium cards"]').exists()).toBe(true)
    })

    it('has no picker with no companies', async () => {
        await mountPage([])

        expect(options()).toHaveLength(0)
    })

    it('shows every section as rows in the list, with what the cards say', async () => {
        const [live, past, fresh] = ['Live', 'Past', 'Fresh'].map((name) => buildCompany({ name }))
        await mountPage(
            [application(live, [step('applied', -3), step('interview', 1, 'Panel')]), closed(past)],
            [fresh],
        )

        await pick('List')

        expect(cards()).toHaveLength(0)
        const row = (id: Parameters<typeof section>[0]) => section(id).find('button.company-row')
        expect(row('in-play').text()).toContain('Engineer')
        expect(row('in-play').text()).toContain('Panel · Tomorrow')
        expect(row('applied').text()).toContain('1 application')
        expect(row('not-applied').text()).not.toContain('No applications')

        await row('in-play').trigger('click')

        expect(router.push).toHaveBeenCalledWith(`/companies/${live.id}`)
    })

    it('shows search results as rows in the list', async () => {
        await mountPage([], [buildCompany({ name: 'Acme' })])

        await pick('List')
        await search('acme')

        expect(cards()).toHaveLength(0)
        expect(wrapper.find('.company-row').text()).toContain('No applications')
    })

    it('leaves companies with no applications as rows in every layout', async () => {
        await mountPage([], [buildCompany()])

        for (const label of ['Small cards', 'Medium cards', 'Large cards', 'List']) {
            await pick(label)
            expect(section('not-applied').findAll('.company-row')).toHaveLength(1)
        }
    })

    it('says less on a small card and more on a large one', async () => {
        await mountPage([closed(profiled('Acme'))])
        const text = () => section('applied').text()

        expect(text()).toContain('12 open roles')
        expect(text()).not.toContain('We make widgets.')

        await pick('Large cards')

        expect(text()).toContain('12 open roles')
        expect(text()).toContain('We make widgets.')

        await pick('Small cards')

        expect(text()).not.toContain('12 open roles')
        expect(text()).toContain('1 application')
    })

    it('is kept for the next visit, and reads an unknown one as medium', async () => {
        await mountPage([], [buildCompany()])
        await pick('Large cards')
        wrapper.unmount()

        await mountPage([])

        expect(checked()).toEqual(['Large cards'])
        wrapper.unmount()

        localStorage.setItem('companyLayout', '"huge"')
        await mountPage([])

        expect(checked()).toEqual(['Medium cards'])
    })
})

describe('empty states', () => {
    it('says there are no companies, with no filter or sort to use', async () => {
        await mountPage([])

        expect(emptyText()).toBe('No companies yet.')
        expect(wrapper.find('[role="radiogroup"]').exists()).toBe(false)
    })

    it('says when no company has an application', async () => {
        await mountPage([], [buildCompany()])

        await press('With applications')

        expect(emptyText()).toBe('No companies with applications yet.')
    })

    it('says when every company has one', async () => {
        await mountPage([open(buildCompany())])

        await press('No applications')

        expect(emptyText()).toBe('Every company has an application.')
    })

    // The dropdowns a narrow row shows in place of the groups; CSS hides one or the other.
    it('filters from the Show dropdown, its options counted in parentheses', async () => {
        await mountPage([], [buildCompany()])
        const options = wrapper.findAll('[aria-label="Show"] ~ ul [role="option"]')

        expect(options.map((o) => o.text())).toEqual([
            'All (1)',
            'With applications (0)',
            'No applications (1)',
        ])
        await options[1].trigger('mousedown')

        expect(emptyText()).toBe('No companies with applications yet.')
    })
})

describe('add company', () => {
    it('opens the add modal from the + button, with no companies yet', async () => {
        await mountPage([])

        await wrapper.find('button[aria-label="Add company"]').trigger('click')

        expect(wrapper.findComponent({ name: 'NewCompanyModal' }).attributes('modelvalue')).toBe(
            'true',
        )
    })
})
