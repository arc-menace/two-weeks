// The details pane when its listing changes outside the window (the CLI). An
// untouched draft follows the change; an edited one keeps the user's edits and
// asks, so neither side's work is lost without the user choosing. A save from
// the pane itself also moves the listing, and must not ask. An open, changed
// section form (a pro/con here) counts as an edit too.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import ApplicationTrackerDetails from '../../../src/components/application/ApplicationTrackerDetails.vue'
import type { JobListing } from '../../../src/models'
import { useApplicationStore } from '../../../src/store/applications'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildApplicationTracker, buildJobListing } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { seedApplicationTrackers } from '../helpers/applications'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))

usePiniaPerTest()

const LISTING = buildJobListing({
    id: 'listing',
    jobTitle: 'Engineer',
    objectUpdated: new Date(2026, 9, 1),
})
const TRACKER = buildApplicationTracker({ id: 'tracker', jobListing: LISTING })

let api: FakeApi
let wrapper: VueWrapper

/** A section with an unsaved-draft hook and nothing open. */
const section = defineComponent({
    setup(_, { expose }) {
        expose({ dirty: false, save: () => Promise.resolve(true), discard: () => {} })
        return () => h('div')
    },
})

const STUBS = {
    ApplicationTimelineDetails: section,
    PayComparison: true,
    ProsConsSection: section,
    ApplicationDocumentsSection: true,
    JobListingFields: true,
    CompensationEditor: true,
    CompanyLogo: true,
    CompanyPicker: true,
    FavoriteToggle: true,
    ConfirmButton: true,
}

/** `real` names the stubbed sections to mount for real. */
function mountDetails(real: (keyof typeof STUBS)[] = []) {
    const stubs = { ...STUBS }
    for (const name of real) delete stubs[name]
    wrapper = mount(ApplicationTrackerDetails, {
        props: { trackerId: 'tracker' },
        global: { stubs },
    })
}

beforeEach(() => {
    api = fakeApi()
    seedApplicationTrackers([TRACKER])
    mountDetails()
})

afterEach(() => {
    wrapper.unmount()
})

const heading = () => wrapper.find('h1').text()
const bar = () => wrapper.find('[role="status"]')
const button = (label: string) => {
    const found = wrapper.findAll('button').find((b) => b.text() === label)
    if (!found) throw new Error(`no ${label} button`)
    return found
}

/** What the store holds after the CLI changed the listing and the window re-read it. */
async function changeOutside(fields: Partial<JobListing>) {
    useApplicationStore().placeApplicationTracker(TRACKER.id, {
        ...TRACKER,
        jobListing: { ...LISTING, objectUpdated: new Date(2026, 9, 2), ...fields },
    })
    await flushPromises()
}

async function editTitle(title: string) {
    await wrapper.find('button[aria-label="Edit job title"]').trigger('click')
    await wrapper.find('#job-title').setValue(title)
    await wrapper.find('#job-title').trigger('keydown', { key: 'Enter' })
}

describe('a change from outside the window', () => {
    it('is followed quietly when nothing was edited', async () => {
        await changeOutside({ jobTitle: 'Senior Engineer' })
        expect(heading()).toBe('Senior Engineer')
        expect(bar().exists()).toBe(false)
        expect((wrapper.vm as unknown as { dirty: boolean }).dirty).toBe(false)
    })

    it('keeps unsaved edits and offers a reload', async () => {
        await editTitle('My title')
        await changeOutside({ jobTitle: 'Senior Engineer' })
        expect(heading()).toBe('My title')
        expect(bar().text()).toContain('Changed outside the app')
    })

    it('drops the edits for the new listing on Reload', async () => {
        await editTitle('My title')
        await changeOutside({ jobTitle: 'Senior Engineer' })
        await button('Reload').trigger('click')
        expect(heading()).toBe('Senior Engineer')
        expect(bar().exists()).toBe(false)
    })

    it('counts a change to the stated pay', async () => {
        await editTitle('My title')
        await changeOutside({
            objectUpdated: LISTING.objectUpdated,
            compensation: {
                id: 'pay',
                objectCreated: new Date(2026, 9, 2),
                objectUpdated: null,
                currency: 'USD',
                hoursPerWeek: null,
                notes: null,
                annualOverrideMin: null,
                annualOverrideMax: null,
                estimatedAnnualMin: null,
                estimatedAnnualMax: null,
                items: [],
            },
        })
        expect(bar().exists()).toBe(true)
    })

    it('keeps the outside change to fields the user left alone on Save', async () => {
        api.updateJobListing.mockImplementation((input) =>
            Promise.resolve({ ...LISTING, ...input, objectUpdated: new Date(2026, 9, 3) }),
        )
        await editTitle('My title')
        await changeOutside({ location: 'Denver' })
        await button('Save').trigger('click')
        await flushPromises()
        expect(api.updateJobListing).toHaveBeenCalledWith(
            expect.objectContaining({ jobTitle: 'My title', location: 'Denver' }),
        )
        expect(api.createCompensation).not.toHaveBeenCalled()
        expect(bar().exists()).toBe(false)
    })

    it('is not raised by a re-read that changed nothing', async () => {
        await editTitle('My title')
        await changeOutside({ objectUpdated: LISTING.objectUpdated })
        expect(bar().exists()).toBe(false)
    })
})

describe("the pane's own save", () => {
    it('does not ask about the change it made', async () => {
        api.updateJobListing.mockImplementation((input) =>
            Promise.resolve({
                ...LISTING,
                jobTitle: input.jobTitle,
                objectUpdated: new Date(2026, 9, 3),
            }),
        )
        await editTitle('Saved title')
        await button('Save').trigger('click')
        await flushPromises()
        expect(api.updateJobListing).toHaveBeenCalledOnce()
        expect(heading()).toBe('Saved title')
        expect(bar().exists()).toBe(false)
    })
})

describe('notes', () => {
    const dirty = () => (wrapper.vm as unknown as { dirty: boolean }).dirty

    it('count as unsaved, and save on the tracker alone', async () => {
        api.updateApplicationTracker.mockImplementation((input) =>
            Promise.resolve({ ...TRACKER, ...input, objectUpdated: new Date(2026, 9, 3) }),
        )
        await wrapper.find('#application-notes').setValue('Ask about **on-call**')
        expect(dirty()).toBe(true)

        await button('Save').trigger('click')
        await flushPromises()
        // Only what the update writes, not the listing and steps (sc-475).
        expect(api.updateApplicationTracker).toHaveBeenCalledWith({
            id: 'tracker',
            jobSearchId: TRACKER.jobSearchId,
            notes: 'Ask about **on-call**',
            origin: null,
        })
        expect(api.updateJobListing).not.toHaveBeenCalled()
        expect(dirty()).toBe(false)
        expect(wrapper.find('#application-notes').exists()).toBe(false)
        expect(wrapper.find('strong').text()).toBe('on-call')
        expect(bar().exists()).toBe(false)
    })

    it('saves blank notes as null', async () => {
        seedApplicationTrackers([{ ...TRACKER, notes: 'Old' }])
        await flushPromises()
        api.updateApplicationTracker.mockImplementation((input) =>
            Promise.resolve({ ...TRACKER, ...input }),
        )
        const notes = wrapper.find('label[for="application-notes"]').element.closest('section')
        const edit = wrapper.findAll('button').find((b) => notes?.contains(b.element))
        await edit?.trigger('click')
        await wrapper.find('#application-notes').setValue('   ')
        await button('Save').trigger('click')
        await flushPromises()
        expect(api.updateApplicationTracker).toHaveBeenCalledWith(
            expect.objectContaining({ notes: null }),
        )
    })

    it('keeps unsaved notes when they change outside', async () => {
        await wrapper.find('#application-notes').setValue('Mine')
        seedApplicationTrackers([{ ...TRACKER, notes: 'From the CLI' }])
        await flushPromises()
        expect(bar().exists()).toBe(true)
        expect(dirty()).toBe(true)
    })
})

describe('origin', () => {
    const dirty = () => (wrapper.vm as unknown as { dirty: boolean }).dirty

    beforeEach(async () => {
        wrapper.unmount()
        api.updateApplicationTracker.mockImplementation((input) =>
            Promise.resolve({ ...TRACKER, ...input }),
        )
        seedApplicationTrackers([{ ...TRACKER, origin: 'referral', notes: 'Old' }])
        mountDetails(['JobListingFields'])
        await flushPromises()
    })

    it('shows in the overview by its label', () => {
        expect(wrapper.find('section[aria-label="Overview"]').text()).toContain('Origin Referral')
        expect(dirty()).toBe(false)
    })

    it('saves a picked origin on the tracker alone, keeping the notes', async () => {
        await button('Edit details').trigger('click')
        await wrapper.find('#job-origin').setValue('Cold email you sent')
        expect(dirty()).toBe(true)
        await button('Save').trigger('click')
        await flushPromises()
        expect(api.updateApplicationTracker).toHaveBeenCalledExactlyOnceWith({
            id: 'tracker',
            jobSearchId: TRACKER.jobSearchId,
            notes: 'Old',
            origin: 'coldEmailSent',
        })
        expect(api.updateJobListing).not.toHaveBeenCalled()
        expect(dirty()).toBe(false)
        expect(bar().exists()).toBe(false)
    })

    it('saves an emptied origin as none', async () => {
        await button('Edit details').trigger('click')
        await wrapper.find('#job-origin').setValue('')
        await button('Save').trigger('click')
        await flushPromises()
        expect(api.updateApplicationTracker).toHaveBeenCalledWith(
            expect.objectContaining({ origin: null }),
        )
        expect(wrapper.find('section[aria-label="Overview"]').text()).not.toContain('Origin')
    })

    it('keeps an unsaved origin when it changes outside', async () => {
        await button('Edit details').trigger('click')
        await wrapper.find('#job-origin').setValue('Union hall')
        seedApplicationTrackers([{ ...TRACKER, origin: 'event', notes: 'Old' }])
        await flushPromises()
        expect(bar().exists()).toBe(true)
        expect((wrapper.find('#job-origin').element as HTMLInputElement).value).toBe('Union hall')
    })
})

// covers APPS-DET-15
it('focuses the title field, and says an empty title is needed', async () => {
    wrapper.unmount()
    wrapper = mount(ApplicationTrackerDetails, {
        attachTo: document.body,
        props: { trackerId: 'tracker' },
        global: { stubs: STUBS },
    })
    await wrapper.find('button[aria-label="Edit job title"]').trigger('click')
    const field = wrapper.find('#job-title')
    expect(document.activeElement).toBe(field.element)

    await field.setValue(' ')
    expect(wrapper.find('#job-title-error').text()).toBe('Add a job title.')
    expect(field.attributes('aria-describedby')).toBe('job-title-error')
})

// covers APPS-DET-10
describe("the details form's Cancel", () => {
    const dirty = () => (wrapper.vm as unknown as { dirty: boolean }).dirty
    const overview = () => wrapper.find('section[aria-label="Overview"]')

    beforeEach(() => {
        wrapper.unmount()
        mountDetails(['JobListingFields', 'CompensationEditor'])
    })

    it('drops what was changed in the form and shows the overview', async () => {
        await button('Edit details').trigger('click')
        await wrapper.find('#job-location').setValue('Denver')
        await wrapper.find('#job-origin').setValue('Union hall')
        await button('Add pay').trigger('click')
        expect(dirty()).toBe(true)

        await button('Cancel').trigger('click')
        expect(wrapper.find('#job-location').exists()).toBe(false)
        expect(overview().text()).not.toContain('Denver')
        expect(overview().text()).not.toContain('Union hall')
        expect(dirty()).toBe(false)
    })

    it('keeps edits from before the form opened, and to fields outside it', async () => {
        await button('Edit details').trigger('click')
        await wrapper.find('#job-location').setValue('Denver')
        await button('Done').trigger('click')

        await button('Edit details').trigger('click')
        await wrapper.find('#job-location').setValue('Boston')
        await editTitle('My title')
        await wrapper.find('#application-notes').setValue('Mine')
        await button('Cancel').trigger('click')

        expect(overview().text()).toContain('Denver')
        expect(heading()).toBe('My title')
        expect((wrapper.find('#application-notes').element as HTMLTextAreaElement).value).toBe(
            'Mine',
        )
    })

    it('follows an outside change once no edits are left', async () => {
        await button('Edit details').trigger('click')
        await wrapper.find('#job-location').setValue('Denver')
        await changeOutside({ location: 'Boston' })
        expect(bar().exists()).toBe(true)

        await button('Cancel').trigger('click')
        expect(bar().exists()).toBe(false)
        expect(overview().text()).toContain('Boston')
        expect(dirty()).toBe(false)
    })
})

describe('an open pro/con form', () => {
    const dirty = () => (wrapper.vm as unknown as { dirty: boolean }).dirty
    const details = () => wrapper.vm as unknown as { save(): Promise<boolean>; discard(): void }

    beforeEach(async () => {
        wrapper.unmount()
        mountDetails(['ProsConsSection'])
        await button('Add pro').trigger('click')
    })

    it('is not an edit until something is typed', () => {
        expect(dirty()).toBe(false)
    })

    it('counts as unsaved once changed, and saves with the tab', async () => {
        api.createApplicationProCon.mockResolvedValue('pc')
        await wrapper.find('#procon-new-pro-title').setValue('Remote')
        expect(dirty()).toBe(true)

        expect(await details().save()).toBe(true)
        expect(api.createApplicationProCon).toHaveBeenCalledWith(
            expect.objectContaining({ side: 'pro', title: 'Remote' }),
        )
        expect(dirty()).toBe(false)
    })

    it('refuses to save without a title', async () => {
        await wrapper.find('#procon-new-pro-notes').setValue('Notes only')
        expect(await details().save()).toBe(false)
        expect(wrapper.text()).toContain('Add a title before saving.')
        expect(api.createApplicationProCon).not.toHaveBeenCalled()
    })

    it('closes on discard', async () => {
        await wrapper.find('#procon-new-pro-title').setValue('Remote')
        details().discard()
        await flushPromises()
        expect(dirty()).toBe(false)
        expect(wrapper.find('#procon-new-pro-title').exists()).toBe(false)
    })

    it('collapses back to the header once closed with none listed (PROS-6)', async () => {
        details().discard()
        await flushPromises()
        const headings = wrapper.findAll('h3').map((h) => h.text())
        expect(headings).not.toContain('Pros')
        expect(headings).not.toContain('Cons')
        expect(button('Add con').exists()).toBe(true)
    })

    it('shows both columns while the form is open', () => {
        const headings = wrapper.findAll('h3').map((h) => h.text())
        expect(headings).toEqual(expect.arrayContaining(['Pros', 'Cons']))
    })
})

describe('the description (sc-474)', () => {
    const descriptionLabel = () => wrapper.findAll('label').find((l) => l.text() === 'Description')

    // The first mount already loaded a null description, so the store forgets it.
    async function remount(description: Promise<string | null>) {
        wrapper.unmount()
        useApplicationStore().descriptions = {}
        api.getJobListingDescription.mockClear()
        api.getJobListingDescription.mockReturnValue(description)
        mountDetails()
        await flushPromises()
    }

    beforeEach(() => {
        api.updateJobListing.mockImplementation((input) =>
            Promise.resolve({
                ...LISTING,
                jobTitle: input.jobTitle,
                objectUpdated: new Date(2026, 9, 3),
            }),
        )
    })

    it("reads the listing's description when the pane opens and shows it", async () => {
        await remount(Promise.resolve('Build **APIs**.'))
        expect(api.getJobListingDescription).toHaveBeenCalledWith('listing')
        expect(wrapper.find('strong').text()).toBe('APIs')
    })

    it('hides the field until the description loads', async () => {
        await remount(new Promise(() => {}))
        expect(descriptionLabel()).toBeUndefined()
    })

    it('does not count the loaded description as an edit', async () => {
        await remount(Promise.resolve('Build APIs.'))
        expect(descriptionLabel()).toBeDefined()
        expect((wrapper.vm as unknown as { dirty: boolean }).dirty).toBe(false)
    })

    it('leaves the description out of a save that did not change it', async () => {
        await remount(Promise.resolve('Build APIs.'))
        await editTitle('My title')
        await button('Save').trigger('click')
        await flushPromises()
        expect(api.updateJobListing).toHaveBeenCalledOnce()
        expect(api.updateJobListing.mock.calls[0][0]).not.toHaveProperty('description')
    })

    it('sends an edited description, and does not read it back', async () => {
        await remount(Promise.resolve(null))
        await wrapper.find('#job-description').setValue('New text.')
        await button('Save').trigger('click')
        await flushPromises()
        expect(api.updateJobListing).toHaveBeenCalledWith(
            expect.objectContaining({ description: 'New text.' }),
        )
        expect(api.getJobListingDescription).toHaveBeenCalledOnce()
        expect(wrapper.find('#job-description').exists()).toBe(false)
        expect(wrapper.text()).toContain('New text.')
    })
})
