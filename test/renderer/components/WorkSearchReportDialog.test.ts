// The work search report's dialog (sc-498, HOME-41 to HOME-45): the dates it opens on, what
// they hold, and the save. What counts as an activity is test/shared/workSearchReport.test.ts.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import WorkSearchReportDialog from '../../../src/components/home/WorkSearchReportDialog.vue'
import type {
    ApplicationTracker,
    ApplicationTrackerStatus,
    JobSearchActivity,
} from '../../../src/models'
import { fakeApi, type FakeApi } from '../helpers/api'
import { HOME_NOW, oct } from '../helpers/home'
import { buildApplicationTracker, buildApplicationTrackerStatus, keyAt } from '../helpers/models'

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

const SEARCH = 'search-1'

/** An application whose steps happened on these days of October 2026; null is a step with no date. */
function application(
    days: (number | null)[],
    extra: Partial<ApplicationTrackerStatus> = {},
): ApplicationTracker {
    return buildApplicationTracker({
        jobSearchId: SEARCH,
        statuses: days.map((day, position) =>
            buildApplicationTrackerStatus({
                objectCreated: oct(1),
                position: keyAt(position),
                eventDate: day === null ? null : oct(day, 12),
                completed: true,
                ...extra,
            }),
        ),
    })
}

// As the dialog writes a week's days: in the machine's locale.
const dayFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
const span = (from: number, to: number) =>
    `${dayFormat.format(oct(from))} – ${dayFormat.format(oct(to))}`

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
})

afterEach(() => wrapper.unmount())

/** Mounts and opens it over these applications, on Wednesday 14 Oct 2026. */
async function open(
    trackers: ApplicationTracker[] = [application([5])],
    autoComplete = true,
    logged: JobSearchActivity[] = [],
) {
    wrapper = mount(WorkSearchReportDialog, {
        props: { jobSearchId: SEARCH, trackers, logged, autoComplete, now: HOME_NOW },
    })
    await reopen()
}

async function reopen() {
    ;(wrapper.vm as unknown as { open: () => void }).open()
    await flushPromises()
}

const from = () => wrapper.find<HTMLInputElement>('#work-search-report-from')
const to = () => wrapper.find<HTMLInputElement>('#work-search-report-to')

async function pick(first: string, last: string) {
    await from().setValue(first)
    await to().setValue(last)
}

const isOpen = () => wrapper.find('dialog').attributes('open') !== undefined
const button = (text: string) => wrapper.findAll('button').find((b) => b.text() === text)!
const canSave = () => button('Save PDF').attributes('disabled') === undefined
const weeks = () =>
    wrapper.findAll('li').map((li) => li.findAll('span').map((s) => s.text().replace(/\s+/g, ' ')))
const text = () => wrapper.text().replace(/\s+/g, ' ')
const save = async () => {
    await wrapper.find('form').trigger('submit')
    await flushPromises()
}

describe('the dates', () => {
    // covers HOME-41
    it('open on the Sunday and Saturday of the week before this one', async () => {
        await open()
        expect(from().element.value).toBe('2026-10-04')
        expect(to().element.value).toBe('2026-10-10')
    })

    // covers HOME-41
    it('go back to that week on each open', async () => {
        await open()
        await pick('2026-09-01', '2026-09-30')
        button('Cancel').element.click()
        await reopen()
        expect(from().element.value).toBe('2026-10-04')
        expect(to().element.value).toBe('2026-10-10')
    })
})

describe('what the dates hold', () => {
    // covers HOME-42
    it('counts an activity logged on the search in its week', async () => {
        const fair: JobSearchActivity = {
            id: 'fair',
            objectCreated: oct(1),
            objectUpdated: null,
            objectDeleted: null,
            jobSearchId: SEARCH,
            kind: 'jobFair',
            name: 'Denver Tech Job Fair',
            eventDate: oct(6),
            location: null,
            contact: null,
            contactMethod: null,
            notes: null,
        }
        await open([application([5])], true, [fair])
        expect(weeks()).toEqual([[span(4, 10), '2 activities']])
        expect(text()).toContain('2 activities over 1 week')
    })

    // covers HOME-42
    it('lists every week the range touches with its count, then the total', async () => {
        await open([application([5, 6]), application([13])])
        await pick('2026-10-04', '2026-10-24')
        expect(weeks()).toEqual([
            [span(4, 10), '2 activities'],
            [span(11, 17), '1 activity'],
            [span(18, 24), '0 activities'],
        ])
        expect(text()).toContain('3 activities over 3 weeks')
        expect(canSave()).toBe(true)
    })

    // covers HOME-42
    it('labels a week by only the days of it in the range', async () => {
        await open()
        await pick('2026-10-06', '2026-10-12')
        expect(weeks().map((w) => w[0])).toEqual([span(6, 10), span(11, 12)])
    })

    // covers HOME-42
    it('counts one activity in one week in the singular', async () => {
        await open()
        expect(text()).toContain('1 activity over 1 week')
    })

    // covers HOME-42
    it('counts only steps that happened, by the auto-complete setting it is given', async () => {
        const unmarked = [application([5], { completed: null })]
        await open(unmarked, false)
        expect(text()).toContain('No activities in those dates.')
        wrapper.unmount()
        await open(unmarked, true)
        expect(text()).toContain('1 activity over 1 week')
    })

    // covers HOME-43
    it('says so and cannot save when the dates hold no activity', async () => {
        await open([application([5], { status: 'Saved', kind: 'saved' })])
        expect(weeks()).toEqual([[span(4, 10), '0 activities']])
        expect(text()).toContain('No activities in those dates.')
        expect(canSave()).toBe(false)
    })

    // covers HOME-43
    it.each([
        ['a blank date', '2026-10-04', '', 'Pick both dates.'],
        [
            'an end before the start',
            '2026-10-10',
            '2026-10-04',
            'The end date is before the start date.',
        ],
        ['more than two years', '2024-10-01', '2026-10-10', 'Pick a range of two years or less.'],
    ])(
        'names the problem with %s, lists no weeks and cannot save',
        async (_name, first, last, message) => {
            await open()
            await pick(first, last)
            expect(text()).toContain(message)
            expect(weeks()).toEqual([])
            expect(canSave()).toBe(false)
        },
    )

    // covers HOME-44
    it.each([
        [[null], '1 step with no date is left out. Give it a date to include it.'],
        [[null, null], '2 steps with no date are left out. Give them a date to include them.'],
    ])('says how many undated steps are left out: %j', async (undated, note) => {
        await open([application([5, ...undated])])
        expect(text()).toContain(note)
        expect(text()).toContain('1 activity over 1 week')
    })

    // covers HOME-44
    it('says nothing of undated steps when there are none', async () => {
        await open()
        expect(text()).not.toContain('with no date')
    })
})

describe('Save PDF', () => {
    // covers HOME-45
    it('asks main for the search and the days picked, then closes and reports the count', async () => {
        api.saveWorkSearchReport.mockResolvedValue(4)
        await open()

        await save()

        expect(api.saveWorkSearchReport).toHaveBeenCalledExactlyOnceWith(SEARCH, {
            from: oct(4),
            to: oct(10),
        })
        expect(isOpen()).toBe(false)
        expect(wrapper.emitted('saved')).toEqual([[4]])
    })

    // covers HOME-45
    it('stays open, reporting nothing, when the save dialog is cancelled', async () => {
        api.saveWorkSearchReport.mockResolvedValue(null)
        await open()

        await save()

        expect(isOpen()).toBe(true)
        expect(wrapper.emitted('saved')).toBeUndefined()
        expect(canSave()).toBe(true)
    })

    // covers HOME-45
    it("shows a failure's message until a date changes", async () => {
        api.saveWorkSearchReport.mockRejectedValue(
            new Error(
                "Error invoking remote method 'report:saveWorkSearch': Error: typst was not found",
            ),
        )
        await open()

        await save()

        expect(isOpen()).toBe(true)
        expect(text()).toContain('typst was not found')
        expect(text()).not.toContain('Error invoking')
        expect(wrapper.emitted('saved')).toBeUndefined()

        await to().setValue('2026-10-09')
        expect(text()).not.toContain('typst was not found')
        expect(text()).toContain('1 activity over 1 week')
    })

    // covers HOME-45
    it('forgets a failure when opened again', async () => {
        api.saveWorkSearchReport.mockRejectedValue(new Error('typst was not found'))
        await open()
        await save()

        await reopen()

        expect(text()).not.toContain('typst was not found')
    })

    // covers HOME-43
    it('asks main for nothing when the dates hold no activity', async () => {
        await open([])
        await save()
        expect(api.saveWorkSearchReport).not.toHaveBeenCalled()
    })

    it('Cancel closes without saving', async () => {
        await open()
        button('Cancel').element.click()
        expect(isOpen()).toBe(false)
        expect(api.saveWorkSearchReport).not.toHaveBeenCalled()
    })
})
