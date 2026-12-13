// The read-only job description tab beside an application's document (sc-258).
// It reads the stores, so an edit made elsewhere shows while it is open.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import JobDescriptionView from '../../../src/components/resume/JobDescriptionView.vue'
import type { JobListing } from '../../../src/models'
import { useApplicationStore } from '../../../src/store/applications'
import { useCompanyStore } from '../../../src/store/companies'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildApplicationTracker, buildCompany, buildJobListing } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { seedApplicationTrackers } from '../helpers/applications'

usePiniaPerTest()

const COMPANY = buildCompany({ id: 'company', name: 'Acme' })
const DESCRIPTION = '## About\n\nBuild **APIs**.'

let wrapper: VueWrapper
let api: FakeApi

beforeEach(() => {
    api = fakeApi()
})

async function mountView(
    listing: Partial<JobListing> = {},
    description: string | null = DESCRIPTION,
) {
    api.getJobListingDescription.mockResolvedValue(description)
    const jobListing = buildJobListing({
        id: 'listing',
        jobTitle: 'Backend Engineer',
        company: COMPANY,
        jobListingUrl: 'https://acme.example/jobs/1',
        ...listing,
    })
    seedApplicationTrackers([buildApplicationTracker({ id: 'tracker', jobListing })])
    useCompanyStore().companies = [COMPANY]
    wrapper = mount(JobDescriptionView, { props: { trackerId: 'tracker' } })
    await flushPromises()
    return jobListing
}

afterEach(() => {
    wrapper.unmount()
})

const title = () => wrapper.find('h2').text()
const company = () => wrapper.find('h2 + p').text()
const postingLink = () => wrapper.findAll('a').find((a) => a.text() === 'View posting')

describe('the listing', () => {
    it('shows the job title, company and rendered description', async () => {
        await mountView()
        expect(title()).toBe('Backend Engineer')
        expect(company()).toBe('Acme')
        expect(wrapper.find('.markdown h2').text()).toBe('About')
        expect(wrapper.find('.markdown strong').text()).toBe('APIs')
    })

    it('reads the description for its listing when it opens', async () => {
        await mountView()
        expect(api.getJobListingDescription).toHaveBeenCalledExactlyOnceWith('listing')
    })

    it('shows neither the description nor the fallback while it loads', async () => {
        api.getJobListingDescription.mockReturnValue(new Promise(() => {}))
        seedApplicationTrackers([
            buildApplicationTracker({ id: 'tracker', jobListing: buildJobListing() }),
        ])
        wrapper = mount(JobDescriptionView, { props: { trackerId: 'tracker' } })
        await flushPromises()
        expect(wrapper.find('.markdown').exists()).toBe(false)
        expect(wrapper.text()).not.toContain('This listing has no description.')
    })

    it('says it is read-only', async () => {
        await mountView()
        expect(wrapper.text()).toContain('Read-only')
    })
})

describe('"View posting"', () => {
    it('links to the posting in a new window', async () => {
        await mountView()
        const link = postingLink()
        expect(link?.attributes('href')).toBe('https://acme.example/jobs/1')
        expect(link?.attributes('target')).toBe('_blank')
        expect(link?.attributes('rel')).toBe('noopener noreferrer')
    })

    it('adds https to a url typed without a scheme', async () => {
        await mountView({ jobListingUrl: 'acme.example/jobs/1' })
        expect(postingLink()?.attributes('href')).toBe('https://acme.example/jobs/1')
    })

    it.each([
        ['no url', null],
        ['a blank url', '  '],
        ['a non-web scheme', 'file:///etc/passwd'],
        ['a host without a dot', 'localhost'],
    ])('is hidden for %s', async (_, url) => {
        await mountView({ jobListingUrl: url })
        expect(postingLink()).toBeUndefined()
    })
})

describe('fallback text', () => {
    it.each([null, '', '  \n'])(
        'says "This listing has no description." for %j',
        async (description) => {
            await mountView({}, description)
            expect(wrapper.text()).toContain('This listing has no description.')
            expect(wrapper.find('.markdown').exists()).toBe(false)
        },
    )

    it('says "Untitled application" with a blank job title', async () => {
        await mountView({ jobTitle: '  ' })
        expect(title()).toBe('Untitled application')
    })

    it('says "Unknown company" with no company', async () => {
        await mountView({ company: null })
        expect(company()).toBe('Unknown company')
    })
})

describe('a change in the stores', () => {
    it('shows an edit to the listing, reading its description again', async () => {
        const listing = await mountView()
        const store = useApplicationStore()
        api.getJobListingDescription.mockResolvedValue('New text.')
        store.placeApplicationTracker('tracker', {
            ...store.applicationTrackers[0],
            jobListing: {
                ...listing,
                jobTitle: 'Staff Engineer',
                jobListingUrl: null,
                objectUpdated: new Date(2030, 0, 1),
            },
        })
        await flushPromises()
        expect(title()).toBe('Staff Engineer')
        expect(wrapper.find('.markdown').text()).toBe('New text.')
        expect(postingLink()).toBeUndefined()
        expect(api.getJobListingDescription).toHaveBeenCalledTimes(2)
    })

    it("shows the company store's name over the listing's stale copy", async () => {
        await mountView()
        useCompanyStore().companies = [{ ...COMPANY, name: 'Acme Labs' }]
        await nextTick()
        expect(company()).toBe('Acme Labs')
    })

    it('shows "This application was deleted." once the application is gone', async () => {
        await mountView()
        seedApplicationTrackers([])
        await nextTick()
        expect(wrapper.text()).toContain('This application was deleted.')
        expect(wrapper.find('h2').exists()).toBe(false)
        expect(postingLink()).toBeUndefined()
    })
})
