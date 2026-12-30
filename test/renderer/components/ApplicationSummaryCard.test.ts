// The application card as a screen reader and keyboard meet it (sc-662): one named control in its
// heading, with the favorite button reached on its own.
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import ApplicationSummaryCard from '../../../src/components/application/ApplicationSummaryCard.vue'
import type { ApplicationTracker } from '../../../src/models'
import { fakeApi } from '../helpers/api'
import { seedApplicationTrackers } from '../helpers/applications'
import {
    buildApplicationProCon,
    buildApplicationTracker,
    buildApplicationTrackerStatus,
    buildCompany,
    buildCompensation,
    buildJobListing,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

let tracker: ApplicationTracker
let wrapper: VueWrapper

beforeEach(() => {
    fakeApi()
    tracker = buildApplicationTracker({
        jobListing: buildJobListing({
            jobTitle: 'Engineer',
            company: buildCompany({ name: 'Acme' }),
        }),
    })
    seedApplicationTrackers([tracker])
    wrapper = mount(ApplicationSummaryCard, { props: { applicationTracker: tracker } })
})

afterEach(() => wrapper.unmount())

const card = () => wrapper.find('.tw-card-link')
const control = () => wrapper.find('.tw-card-target')
/** What aria-labelledby reads, from the ids it names. */
const accessibleName = () =>
    control()
        .attributes('aria-labelledby')!
        .split(' ')
        .map((id) => wrapper.find(`[id="${id}"]`).text())
        .join(' ')

describe('the card for a screen reader', () => {
    // covers A11Y-14
    it('is one button in its heading, named by the job title and company', () => {
        expect(control().element.tagName).toBe('BUTTON')
        expect(control().element.parentElement?.tagName).toBe('H3')
        expect(accessibleName()).toBe('Engineer Acme')
        expect(card().attributes('tabindex')).toBeUndefined()
    })

    // covers A11Y-28
    it('puts its title in an h4 when asked, for cards under a group heading', async () => {
        await wrapper.setProps({ headingLevel: 4 })
        expect(control().element.parentElement?.tagName).toBe('H4')
    })

    // covers A11Y-14
    it('keeps the favorite button separate from the card button', () => {
        const favorite = wrapper.find('[aria-label="Add to favorites"]')
        expect(favorite.exists()).toBe(true)
        expect(control().element.contains(favorite.element)).toBe(false)
    })
})

describe('its sizes', () => {
    // covers APPS-CARD-18
    it('stops at the title, company and pay when compact', async () => {
        tracker = buildApplicationTracker({
            jobListing: buildJobListing({
                jobTitle: 'Engineer',
                company: buildCompany({ name: 'Acme' }),
                compensation: buildCompensation({
                    annualOverrideMin: 12_000_000,
                    annualOverrideMax: 12_000_000,
                    estimatedAnnualMin: 12_000_000,
                    estimatedAnnualMax: 12_000_000,
                }),
            }),
            statuses: [buildApplicationTrackerStatus({ status: 'Applied' })],
            prosCons: [buildApplicationProCon()],
        })
        seedApplicationTrackers([tracker])
        await wrapper.setProps({ applicationTracker: tracker })
        const extras = () => [
            wrapper.find('[aria-label="Add to favorites"]').exists(),
            wrapper.text().includes('Score'),
            wrapper.text().includes('Applied'),
        ]
        expect(extras()).toEqual([true, true, true])

        await wrapper.setProps({ size: 'compact' })
        expect(extras()).toEqual([false, false, false])
        expect(accessibleName()).toBe('Engineer Acme')
        expect(wrapper.text()).toContain('$120K')
    })
})

describe('clicking it', () => {
    // covers A11Y-14: the timeline sits above the stretched button, so the card takes clicks.
    it('opens it from anywhere on the card, and not from the favorite button', async () => {
        await wrapper.find('[aria-label="Add to favorites"]').trigger('click')
        expect(wrapper.emitted('select')).toBeUndefined()
        await card().find('p').trigger('click')
        expect(wrapper.emitted('select')).toEqual([[tracker.id, false]])
    })
})

describe('opening it from the keyboard', () => {
    // covers A11Y-14
    it.each([
        ['Enter', 'Enter', {}, false],
        ['Space', ' ', {}, false],
        ['Ctrl+Enter', 'Enter', { ctrlKey: true }, true],
        ['Cmd+Enter', 'Enter', { metaKey: true }, true],
    ])('opens it from %s', async (_, key, modifiers, pin) => {
        await control().trigger('keydown', { key, ...modifiers })
        expect(wrapper.emitted('select')).toEqual([[tracker.id, pin]])
    })

    // covers A11Y-14
    it("leaves the favorite button's Enter to the favorite button", async () => {
        await wrapper.find('[aria-label="Add to favorites"]').trigger('keydown', { key: 'Enter' })
        expect(wrapper.emitted('select')).toBeUndefined()
    })
})
