// Home's "Waiting on you" cards: their order and cap, and answering "Did this happen?" in place.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import WaitingOnYou from '../../../src/components/home/WaitingOnYou.vue'
import type { ApplicationTracker } from '../../../src/models'
import type { AttentionGroups } from '../../../src/shared/needsAttention'
import { useSettingsStore } from '../../../src/store/settings'
import { useTabStore } from '../../../src/store/tabs'
import { fakeApi, type FakeApi } from '../helpers/api'
import {
    buildApplicationStatusOption,
    buildApplicationTracker,
    buildApplicationTrackerStatus,
    buildCompany,
    buildJobListing,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

const push = vi.hoisted(() => vi.fn())
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))

usePiniaPerTest()

const NOW = new Date(2026, 9, 14, 15)

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
})

afterEach(() => {
    wrapper.unmount()
    push.mockClear()
})

function application(jobTitle: string, company: string): ApplicationTracker {
    return buildApplicationTracker({
        jobListing: buildJobListing({ jobTitle, company: buildCompany({ name: company }) }),
    })
}

const quiet = (
    tracker: ApplicationTracker,
    days: number,
    step = buildApplicationTrackerStatus({ status: 'Interview', kind: 'interview' }),
) => ({ tracker, days, chased: step })

function offer(tracker: ApplicationTracker) {
    const status = buildApplicationTrackerStatus({ status: 'Offer Received', kind: 'offer' })
    return { tracker, status, since: new Date(2026, 9, 10) }
}

function pastStep(tracker: ApplicationTracker) {
    const status = buildApplicationTrackerStatus({
        status: 'Interview',
        kind: 'interview',
        eventDate: new Date(2026, 9, 12),
    })
    return { tracker, status }
}

function cards(items: Partial<AttentionGroups>) {
    wrapper = mount(WaitingOnYou, {
        props: { items: { quiet: [], offers: [], pastSteps: [], ...items }, now: NOW },
    })
    return wrapper.findAll('li')
}

const lines = (card: ReturnType<typeof cards>[number]) =>
    card
        .findAll('span')
        .filter((s) => !s.element.children.length)
        .map((s) => s.text())

const button = (card: ReturnType<typeof cards>[number], label: string) =>
    card.findAll('button').find((b) => b.text() === label)!

describe('WaitingOnYou', () => {
    // covers HOME-24
    it('orders cards offers, then steps to confirm, then follow-ups', () => {
        const list = cards({
            quiet: [quiet(application('Data Engineer', 'Soylent'), 9)],
            pastSteps: [pastStep(application('Staff Engineer', 'Hooli'))],
            offers: [offer(application('Platform Engineer', 'Globex'))],
        })
        // The title is the first truncating line of a card.
        expect(list.map((c) => c.find('.truncate').text())).toEqual([
            'Offer to decide on',
            'Did this happen?',
            'Follow up',
        ])
    })

    // covers HOME-25, HOME-26, HOME-27
    it('says which application each card is about and since when', () => {
        const [offerCard, stepCard, quietCard] = cards({
            quiet: [quiet(application('Data Engineer', 'Soylent'), 9)],
            pastSteps: [pastStep(application('Staff Engineer', 'Hooli'))],
            offers: [offer(application('Platform Engineer', 'Globex'))],
        })
        expect(lines(offerCard)).toEqual(
            expect.arrayContaining(['Platform Engineer · Globex', 'Since Oct 10']),
        )
        expect(lines(stepCard)).toEqual(
            expect.arrayContaining(['Interview · Staff Engineer · Hooli', 'Oct 12']),
        )
        expect(lines(quietCard)).toEqual(
            expect.arrayContaining(['Data Engineer · Soylent', 'No response in 9 days']),
        )
    })

    // covers HOME-25
    it('reads "No response in 1 day" for a single day', () => {
        const [card] = cards({ quiet: [quiet(application('Data Engineer', 'Soylent'), 1)] })
        expect(card.text()).toContain('No response in 1 day')
        expect(card.text()).not.toContain('days')
    })

    // covers HOME-28
    it('shows eight cards, then how many more', () => {
        const many = Array.from({ length: 10 }, (_, i) =>
            quiet(application(`Application ${i}`, 'Initech'), 20 - i),
        )
        expect(cards({ quiet: many })).toHaveLength(8)
        expect(wrapper.text()).toContain('and 2 more')
    })

    // covers HOME-28
    it('shows every card when "and N more" is clicked', async () => {
        const many = Array.from({ length: 10 }, (_, i) =>
            quiet(application(`Application ${i}`, 'Initech'), 20 - i),
        )
        cards({ quiet: many })
        const more = wrapper.findAll('button').find((b) => b.text() === 'and 2 more')!
        await more.trigger('click')
        expect(wrapper.findAll('li')).toHaveLength(10)
        expect(wrapper.text()).not.toContain('more')
    })

    // covers HOME-28
    it('says nothing of more with eight or fewer', () => {
        cards({ quiet: [quiet(application('Data Engineer', 'Soylent'), 9)] })
        expect(wrapper.text()).not.toContain('more')
    })

    // covers HOME-28
    it('opens the application on Applications when a card is clicked', async () => {
        const tracker = application('Data Engineer', 'Soylent')
        const open = vi.spyOn(useTabStore(), 'openApplicationTracker')
        const [card] = cards({ quiet: [quiet(tracker, 9)] })
        await card.find('button').trigger('click')
        expect(open).toHaveBeenCalledWith(tracker.id)
        expect(push).toHaveBeenCalledWith('/applications')
    })

    // covers HOME-37
    it('offers Yes and No only on a "Did this happen?" card', () => {
        const [offerCard, stepCard, quietCard] = cards({
            quiet: [quiet(application('Data Engineer', 'Soylent'), 9)],
            pastSteps: [pastStep(application('Staff Engineer', 'Hooli'))],
            offers: [offer(application('Platform Engineer', 'Globex'))],
        })
        const answers = (card: typeof stepCard) =>
            card
                .findAll('button')
                .map((b) => b.text())
                .filter((t) => t === 'Yes' || t === 'No')
        expect(answers(offerCard)).toEqual([])
        expect(answers(stepCard)).toEqual(['Yes', 'No'])
        expect(answers(quietCard)).toEqual([])
        // Yes is the affirmative answer, so it alone wears the primary color.
        expect(button(stepCard, 'Yes').classes()).toContain('waiting-answer--primary')
        expect(button(stepCard, 'No').classes()).not.toContain('waiting-answer--primary')
    })

    // covers HOME-37
    it.each([
        ['Yes', true],
        ['No', false],
    ])(
        '%s saves the step as happened: %s, without opening the application',
        async (label, completed) => {
            const step = pastStep(application('Staff Engineer', 'Hooli'))
            api.updateApplicationTrackerStatus.mockResolvedValue({ ...step.status, completed })
            const [card] = cards({ pastSteps: [step] })

            await button(card, label).trigger('click')
            await flushPromises()

            expect(api.updateApplicationTrackerStatus).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({ id: step.status.id, completed }),
            )
            expect(push).not.toHaveBeenCalled()
            expect(wrapper.find('[role="alert"]').exists()).toBe(false)
        },
    )

    // covers HOME-37
    it('shows the error when an answer cannot be saved, and clears it on the next try', async () => {
        const step = pastStep(application('Staff Engineer', 'Hooli'))
        api.updateApplicationTrackerStatus.mockRejectedValueOnce(new Error('The disk is full'))
        const [card] = cards({ pastSteps: [step] })

        await button(card, 'Yes').trigger('click')
        await flushPromises()
        expect(wrapper.find('[role="alert"]').text()).toBe('The disk is full')

        api.updateApplicationTrackerStatus.mockResolvedValue({ ...step.status, completed: true })
        await button(card, 'Yes').trigger('click')
        await flushPromises()
        expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    })

    // covers HOME-40
    it('offers "Followed up" only on a "Follow up" card', () => {
        const [offerCard, stepCard, quietCard] = cards({
            quiet: [quiet(application('Data Engineer', 'Soylent'), 9)],
            pastSteps: [pastStep(application('Staff Engineer', 'Hooli'))],
            offers: [offer(application('Platform Engineer', 'Globex'))],
        })
        const has = (card: typeof quietCard) =>
            card.findAll('button').some((b) => b.text() === 'Followed up')
        expect([has(offerCard), has(stepCard), has(quietCard)]).toEqual([false, false, true])
        expect(button(quietCard, 'Followed up').attributes('aria-label')).toBe(
            'Followed up on Data Engineer · Soylent',
        )
    })

    // covers HOME-40
    it('"Followed up" logs a done, all-day "Followed up" step today, without opening the application', async () => {
        const tracker = application('Data Engineer', 'Soylent')
        const [card] = cards({ quiet: [quiet(tracker, 9)] })

        await button(card, 'Followed up').trigger('click')
        await flushPromises()

        expect(api.createApplicationTrackerStatus).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                applicationTrackerId: tracker.id,
                status: 'Followed up',
                title: 'Followed up on Interview',
                kind: 'followUp',
                eventDate: new Date(2026, 9, 14),
                eventHasTime: false,
                completed: true,
            }),
        )
        expect(push).not.toHaveBeenCalled()
        expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    })

    // covers HOME-40
    it('names the chased step by its title when it has one', async () => {
        const step = buildApplicationTrackerStatus({
            status: 'Interview',
            title: 'Panel with the CTO',
            kind: 'interview',
        })
        const [card] = cards({ quiet: [quiet(application('Data Engineer', 'Soylent'), 9, step)] })

        await button(card, 'Followed up').trigger('click')
        await flushPromises()

        expect(api.createApplicationTrackerStatus).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ title: 'Followed up on Panel with the CTO' }),
        )
    })

    // covers HOME-40
    it("uses the user's own follow-up status when there is one", async () => {
        useSettingsStore().applicationStatusOptions = [
            buildApplicationStatusOption({
                status: 'Nudged',
                icon: 'envelope',
                color: '#3b82f6',
                kind: 'followUp',
            }),
        ]
        const [card] = cards({ quiet: [quiet(application('Data Engineer', 'Soylent'), 9)] })

        await button(card, 'Followed up').trigger('click')
        await flushPromises()

        expect(api.createApplicationTrackerStatus).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                status: 'Nudged',
                icon: 'envelope',
                color: '#3b82f6',
                kind: 'followUp',
            }),
        )
    })

    // covers HOME-40
    it('shows the error when "Followed up" cannot be saved', async () => {
        api.createApplicationTrackerStatus.mockRejectedValueOnce(new Error('The disk is full'))
        const [card] = cards({ quiet: [quiet(application('Data Engineer', 'Soylent'), 9)] })

        await button(card, 'Followed up').trigger('click')
        await flushPromises()

        expect(wrapper.find('[role="alert"]').text()).toBe('The disk is full')
        expect(button(card, 'Followed up').attributes('disabled')).toBeUndefined()
    })
})
