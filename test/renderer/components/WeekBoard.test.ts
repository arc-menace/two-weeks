// Home's week board: a column a day, what each lists, and where a click goes.
import { mount, type DOMWrapper, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import WeekBoard from '../../../src/components/home/WeekBoard.vue'
import type { ApplicationTracker, ApplicationTrackerStatus } from '../../../src/models'
import { weekBoard } from '../../../src/shared/applicationStats'
import { useTabStore } from '../../../src/store/tabs'
import {
    buildApplicationTracker,
    buildApplicationTrackerStatus,
    buildCompany,
    buildJobListing,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

const push = vi.hoisted(() => vi.fn())
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))

usePiniaPerTest()

const at = (day: number, hour = 0) => new Date(2026, 9, day, hour)
// Wednesday 14 Oct 2026, so the board runs Monday 12 to Sunday 18.
const NOW = at(14, 15)

let wrapper: VueWrapper

afterEach(() => {
    wrapper.unmount()
    push.mockClear()
})

function application(
    jobTitle: string,
    company: string | null,
    statuses: Partial<ApplicationTrackerStatus>[],
): ApplicationTracker {
    return buildApplicationTracker({
        jobListing: buildJobListing({
            jobTitle,
            company: company ? buildCompany({ name: company }) : null,
        }),
        statuses: statuses.map((s) => buildApplicationTrackerStatus(s)),
    })
}

const sent = (jobTitle: string, company: string | null, day: number) =>
    application(jobTitle, company, [{ eventDate: at(day) }])

const interview = (extra: Partial<ApplicationTrackerStatus>) => ({
    status: 'Interview',
    kind: 'interview' as const,
    ...extra,
})

function board(trackers: ApplicationTracker[], autoComplete = false) {
    wrapper = mount(WeekBoard, {
        props: { days: weekBoard(trackers, NOW), autoComplete, now: NOW },
    })
    return wrapper.findAll('section')
}

type Column = DOMWrapper<Element>

const chips = (column: Column) => column.findAll('button.board-chip')

/** The lines of a heading or an entry, top to bottom. */
const lines = (el: Column) =>
    el
        .findAll('span')
        .filter((s) => !s.element.children.length && s.text())
        .map((s) => s.text())

describe('WeekBoard', () => {
    // covers HOME-33
    it('has a column a day, with today named "Today" and marked current', () => {
        const columns = board([])
        expect(columns).toHaveLength(7)
        expect(columns.map((c) => lines(c.find('h3')).join(' '))).toEqual([
            'Mon 12',
            'Tue 13',
            'Today 14',
            'Thu 15',
            'Fri 16',
            'Sat 17',
            'Sun 18',
        ])
        expect(columns.map((c) => c.attributes('aria-current'))).toEqual([
            undefined,
            undefined,
            'date',
            undefined,
            undefined,
            undefined,
            undefined,
        ])
    })

    // covers HOME-34
    it('lists a sent application as its job title over its company', () => {
        const [, tuesday] = board([sent('Frontend Engineer', 'Initech', 13)])
        expect(chips(tuesday).map(lines)).toEqual([['Frontend Engineer', 'Initech']])
    })

    // covers HOME-34
    it('names a sent application with no company "Unknown company"', () => {
        const [, tuesday] = board([sent('Frontend Engineer', null, 13)])
        expect(tuesday.text()).toContain('Unknown company')
    })

    // covers HOME-34
    it("lists a day's steps before what was sent, with the application and any time", () => {
        const columns = board([
            sent('Data Engineer', 'Soylent', 14),
            application('Staff Engineer', 'Hooli', [
                { eventDate: at(1) },
                interview({ eventDate: at(14, 10), eventHasTime: true }),
            ]),
        ])
        const [step, sentChip] = chips(columns[2])
        expect(step.text()).toContain('Interview')
        expect(step.text()).toContain('Staff Engineer · Hooli')
        expect(step.text()).toContain('10:00')
        expect(sentChip.text()).toContain('Data Engineer')
    })

    // covers HOME-34
    it('tints only a step from today on that has not happened and whose time has not passed', () => {
        const columns = board([
            application('Past', 'A', [interview({ eventDate: at(12) })]),
            application('Earlier', 'E', [interview({ eventDate: at(14, 9), eventHasTime: true })]),
            application('Today', 'B', [interview({ eventDate: at(14, 18), eventHasTime: true })]),
            application('Done', 'C', [interview({ eventDate: at(15), completed: true })]),
            sent('Sent today', 'D', 14),
        ])
        const tinted = (day: number) =>
            chips(columns[day]).map((c) => c.classes().includes('bg-brand-50'))
        expect(tinted(0)).toEqual([false])
        expect(tinted(2)).toEqual([false, true, false])
        expect(tinted(3)).toEqual([false])
    })

    // covers HOME-35
    it('shows six entries in a column, then how many more', () => {
        const columns = board(
            Array.from({ length: 8 }, (_, i) => sent(`Application ${i}`, 'Initech', 13)),
        )
        expect(chips(columns[1])).toHaveLength(6)
        expect(columns[1].text()).toContain('and 2 more')
        expect(columns[0].text()).not.toContain('more')
    })

    // covers HOME-35
    it('shows the rest of a column when "and N more" is clicked', async () => {
        const columns = board(
            Array.from({ length: 8 }, (_, i) => sent(`Application ${i}`, 'Initech', 13)),
        )
        await columns[1].find('button.board-more').trigger('click')
        expect(chips(columns[1])).toHaveLength(8)
        expect(columns[1].find('button.board-more').exists()).toBe(false)
    })

    // covers HOME-35
    it('opens the application on Applications when an entry is clicked', async () => {
        const tracker = sent('Frontend Engineer', 'Initech', 13)
        const open = vi.spyOn(useTabStore(), 'openApplicationTracker')
        const columns = board([tracker])
        await chips(columns[1])[0].trigger('click')
        expect(open).toHaveBeenCalledWith(tracker.id)
        expect(push).toHaveBeenCalledWith('/applications')
    })

    // covers HOME-36
    it('has an Add button in today only, which asks the page to add', async () => {
        const columns = board([])
        const adds = columns.map((c) => c.findAll('button').filter((b) => b.text() === 'Add'))
        expect(adds.map((a) => a.length)).toEqual([0, 0, 1, 0, 0, 0, 0])
        await adds[2][0].trigger('click')
        expect(wrapper.emitted('add')).toHaveLength(1)
    })
})
