// How the tour brings up the "Research with AI" stop on a company's page, whose profile column is
// behind a tab in a narrow window (sc-782).
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import { h } from 'vue'
import CompanyDetailsLayout from '../../../../src/components/company/CompanyDetailsLayout.vue'
import { useAppTour } from '../../../../src/composables/tour/appTour'
import { usePiniaPerTest } from '../../helpers/pinia'

vi.mock('../../../../src/composables/tour/steps', async (importOriginal) => {
    const real = await importOriginal<typeof import('../../../../src/composables/tour/steps')>()
    return {
        ...real,
        tourStepsFor: () => real.TOUR_STEPS.filter((s) => s.target === 'company-research'),
    }
})
vi.mock('../../../../src/composables/tour/demoMode', () => ({
    demoView: { value: null },
    showDemo: vi.fn(),
    hideDemo: vi.fn(() => Promise.resolve()),
}))

usePiniaPerTest()

// jsdom has no container queries, so their hiding classes are read here instead.
let narrow = false
const proto = HTMLElement.prototype
const original = {
    checkVisibility: Object.getOwnPropertyDescriptor(proto, 'checkVisibility'),
    scrollIntoView: Object.getOwnPropertyDescriptor(proto, 'scrollIntoView'),
}
beforeAll(() => {
    Object.assign(proto, {
        checkVisibility(this: HTMLElement) {
            const hidden = narrow ? '@max-[800px]:hidden' : '@min-[800px]:hidden'
            return !this.closest(`.${CSS.escape(hidden)}`)
        },
        scrollIntoView: () => {},
    })
})
afterAll(() => {
    for (const key of ['checkVisibility', 'scrollIntoView'] as const) {
        const was = original[key]
        if (was) Object.defineProperty(proto, key, was)
        else Reflect.deleteProperty(proto, key)
    }
})

const router = { currentRoute: { value: { path: '/companies/one' } }, push: vi.fn() }
const tour = useAppTour(router as unknown as Parameters<typeof useAppTour>[0])

let wrapper: VueWrapper

function mountPage() {
    wrapper = mount(CompanyDetailsLayout, {
        attachTo: document.body,
        slots: { profile: () => h('button', { 'data-tour': 'company-research' }) },
    })
}

const pickedTab = () => wrapper.find('[role="tab"][aria-selected="true"]').text()

afterEach(() => {
    tour.end()
    wrapper.unmount()
})

// covers ONB-44
it('opens the Profile tab when a narrow window hides the button', async () => {
    narrow = true
    mountPage()
    await tour.start()
    expect(tour.step.value?.target).toBe('company-research')
    expect(tour.target.value?.dataset.tour).toBe('company-research')
    expect(pickedTab()).toBe('Profile')
})

// covers ONB-44
it('opens it on a page that is still loading', async () => {
    narrow = true
    const started = tour.start()
    await flushPromises()
    mountPage()
    await started
    expect(tour.target.value?.dataset.tour).toBe('company-research')
})

it('leaves the tabs alone in a window wide enough for both columns', async () => {
    narrow = false
    mountPage()
    await tour.start()
    expect(tour.target.value?.dataset.tour).toBe('company-research')
    expect(pickedTab()).toBe('Details')
})
