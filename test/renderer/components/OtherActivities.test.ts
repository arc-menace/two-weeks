// Home's "Other work search activity" and its dialog (sc-499, HOME-49 to HOME-51): the list, and
// logging, editing and deleting an activity. What the report makes of one is test/shared/workSearchReport.test.ts.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import OtherActivities from '../../../src/components/home/OtherActivities.vue'
import SelectField from '../../../src/components/ui/SelectField.vue'
import type { JobSearchActivity } from '../../../src/models'
import { fakeApi, type FakeApi } from '../helpers/api'
import { HOME_NOW, oct } from '../helpers/home'
import { usePiniaPerTest } from '../helpers/pinia'
import { openConfirms } from '../helpers/popover'

beforeAll(() => {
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

usePiniaPerTest()

const SEARCH = 'search-1'
let seq = 0

function logged(day: number, extra: Partial<JobSearchActivity> = {}): JobSearchActivity {
    return {
        id: `a${++seq}`,
        objectCreated: oct(1),
        objectUpdated: null,
        objectDeleted: null,
        jobSearchId: SEARCH,
        kind: 'jobFair',
        name: `Fair on the ${day}th`,
        eventDate: oct(day),
        location: null,
        contact: null,
        contactMethod: null,
        notes: null,
        ...extra,
    }
}

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
    vi.mocked(api.getAllJobSearchActivities).mockResolvedValue([])
})

afterEach(() => wrapper.unmount())

/** Newest first, as Home passes them. */
function mountList(activities: JobSearchActivity[] = []) {
    wrapper = mount(OtherActivities, {
        props: { jobSearchId: SEARCH, activities, now: HOME_NOW },
    })
}

const text = () => wrapper.text().replace(/\s+/g, ' ')
const button = (label: string) => wrapper.findAll('button').find((b) => b.text() === label)!
const rows = () => wrapper.findAll('button.activity-row')
const dialog = () => wrapper.find('dialog')
const isOpen = () => dialog().attributes('open') !== undefined
const field = (id: string) => wrapper.find<HTMLInputElement>(`#${id}`)
const select = (id: string) =>
    wrapper.findAllComponents(SelectField).find((s) => s.props('id') === id)!

describe('the list', () => {
    // covers HOME-49
    it('says what belongs here when there is nothing logged', () => {
        mountList()
        expect(text()).toContain(
            'Log job fairs, workshops and classes for your work search report.',
        )
    })

    // covers HOME-49
    it('shows each activity with its date, name and type', () => {
        mountList([logged(13, { kind: 'workshop', name: 'Resume workshop' })])
        expect(text()).toContain('Tue, Oct 13')
        expect(text()).toContain('Resume workshop')
        expect(text()).toContain('Job search workshop')
    })

    // covers HOME-49
    it('shows the five newest and the rest on "Show all"', async () => {
        const six = [12, 11, 10, 9, 8, 7].map((day) => logged(day))
        mountList(six)
        expect(rows()).toHaveLength(5)
        await button('Show all 6').trigger('click')
        expect(rows()).toHaveLength(6)
        await button('Show fewer').trigger('click')
        expect(rows()).toHaveLength(5)
    })
})

describe('logging an activity', () => {
    // covers HOME-50
    it('opens blank on a job board activity dated today', async () => {
        mountList()
        await wrapper.find('button[aria-label="Log activity"]').trigger('click')
        expect(isOpen()).toBe(true)
        expect(wrapper.find('h2#job-search-activity-title').text()).toBe('Log activity')
        expect(select('job-search-activity-kind').props('modelValue')).toBe('jobBoard')
        expect(text()).toContain('Posting your resume or searching listings on a job board.')
        expect(field('job-search-activity-date').element.value).toBe('2026-10-14')
        expect(select('job-search-activity-contact-method').props('modelValue')).toBe('')
    })

    // covers HOME-50
    it('names what is missing instead of saving', async () => {
        mountList()
        await wrapper.find('button[aria-label="Log activity"]').trigger('click')
        await wrapper.find('form').trigger('submit')
        expect(text()).toContain('Give it a name.')
        await field('job-search-activity-name').setValue('Indeed')
        await field('job-search-activity-date').setValue('')
        await wrapper.find('form').trigger('submit')
        expect(text()).toContain('Give it a date.')
        expect(api.createJobSearchActivity).not.toHaveBeenCalled()
        expect(isOpen()).toBe(true)
    })

    // covers HOME-50
    it('saves the trimmed fields on the search and closes', async () => {
        vi.mocked(api.createJobSearchActivity).mockResolvedValue('new')
        mountList()
        await wrapper.find('button[aria-label="Log activity"]').trigger('click')
        select('job-search-activity-kind').vm.$emit('update:modelValue', 'jobFair')
        select('job-search-activity-contact-method').vm.$emit('update:modelValue', 'inPerson')
        await field('job-search-activity-name').setValue('  Denver Tech Job Fair ')
        await field('job-search-activity-date').setValue('2026-10-10')
        await field('job-search-activity-location').setValue('Convention Center')
        await field('job-search-activity-contact').setValue('   ')
        await wrapper.find('textarea').setValue('Met six employers')
        await wrapper.find('form').trigger('submit')
        await flushPromises()
        expect(api.createJobSearchActivity).toHaveBeenCalledWith({
            jobSearchId: SEARCH,
            kind: 'jobFair',
            name: 'Denver Tech Job Fair',
            eventDate: new Date(2026, 9, 10),
            location: 'Convention Center',
            contact: null,
            contactMethod: 'inPerson',
            notes: 'Met six employers',
        })
        expect(isOpen()).toBe(false)
    })

    // covers HOME-50
    it('keeps the dialog open with the error when the save fails', async () => {
        vi.mocked(api.createJobSearchActivity).mockRejectedValue(new Error('Disk is full'))
        mountList()
        await wrapper.find('button[aria-label="Log activity"]').trigger('click')
        await field('job-search-activity-name').setValue('Indeed')
        await wrapper.find('form').trigger('submit')
        await flushPromises()
        expect(isOpen()).toBe(true)
        expect(text()).toContain('Disk is full')
    })

    // covers HOME-53
    it('disables Cancel while saving, so a failed save still shows', async () => {
        let fail!: (err: Error) => void
        vi.mocked(api.createJobSearchActivity).mockReturnValue(
            new Promise((_, reject) => (fail = reject)),
        )
        mountList()
        await wrapper.find('button[aria-label="Log activity"]').trigger('click')
        await field('job-search-activity-name').setValue('Indeed')
        await wrapper.find('form').trigger('submit')
        expect(button('Cancel').attributes('disabled')).toBeDefined()
        fail(new Error('Disk is full'))
        await flushPromises()
        expect(isOpen()).toBe(true)
        expect(text()).toContain('Disk is full')
        expect(button('Cancel').attributes('disabled')).toBeUndefined()
    })

    // covers HOME-53: a retry would log it twice.
    it('closes on a save that lands even when the re-read after it fails', async () => {
        vi.mocked(api.createJobSearchActivity).mockResolvedValue('a-new')
        vi.mocked(api.getAllJobSearchActivities).mockRejectedValueOnce(new Error('Read failed'))
        mountList()
        await wrapper.find('button[aria-label="Log activity"]').trigger('click')
        await field('job-search-activity-name').setValue('Indeed')
        await wrapper.find('form').trigger('submit')
        await flushPromises()
        expect(isOpen()).toBe(false)
        expect(text()).not.toContain('Read failed')
    })
})

describe('a logged activity', () => {
    // covers HOME-50
    it('opens filled for editing and saves by id', async () => {
        const fair = logged(9, { contactMethod: 'online', notes: 'Booth 12' })
        vi.mocked(api.updateJobSearchActivity).mockResolvedValue(fair)
        mountList([fair])
        await rows()[0].trigger('click')
        expect(wrapper.find('h2#job-search-activity-title').text()).toBe('Edit activity')
        expect(field('job-search-activity-name').element.value).toBe('Fair on the 9th')
        expect(field('job-search-activity-date').element.value).toBe('2026-10-09')
        expect(select('job-search-activity-contact-method').props('modelValue')).toBe('online')
        await field('job-search-activity-name').setValue('Fall job fair')
        await wrapper.find('form').trigger('submit')
        await flushPromises()
        expect(api.updateJobSearchActivity).toHaveBeenCalledWith(
            expect.objectContaining({ id: fair.id, name: 'Fall job fair', notes: 'Booth 12' }),
        )
        expect(isOpen()).toBe(false)
    })

    // covers HOME-50, HOME-51
    it('deletes from the dialog', async () => {
        const fair = logged(9)
        vi.mocked(api.deleteJobSearchActivity).mockResolvedValue(true)
        mountList([fair])
        await rows()[0].trigger('click')
        await openConfirms(wrapper)
        const confirm = wrapper.find('[role="alertdialog"]')
        expect(confirm.text()).toContain('Delete this activity?')
        await confirm
            .findAll('button')
            .find((b) => b.text() === 'Delete')!
            .trigger('click')
        await flushPromises()
        expect(api.deleteJobSearchActivity).toHaveBeenCalledWith(fair.id)
        expect(isOpen()).toBe(false)
    })

    // covers HOME-50
    it('has no Delete while logging a new one', async () => {
        mountList()
        await wrapper.find('button[aria-label="Log activity"]').trigger('click')
        expect(wrapper.find('[aria-label="Delete activity"]').exists()).toBe(false)
    })
})
