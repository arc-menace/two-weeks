// Application cards with each kind of summary pay: a yearly range with extras,
// hourly, an offer over the listing, the user's own yearly estimate, and none.
import { defineComponent, h } from 'vue'

import ApplicationSummaryCard from '../../../src/components/application/ApplicationSummaryCard.vue'
import type {
    ApplicationTracker,
    ApplicationTrackerStatus,
    Compensation,
    NewCompensationItem,
} from '../../../src/models'
import {
    blankCompensationItem as item,
    estimateCompensation,
    type MoneyRange,
} from '../../../src/shared/compensation'

const now = new Date()
const meta = { objectCreated: now, objectUpdated: null, objectDeleted: null }
let seq = 0

function pkg(
    items: NewCompensationItem[],
    hoursPerWeek: number | null = null,
    override: MoneyRange | null = null,
): Compensation {
    const expected = override ?? estimateCompensation({ hoursPerWeek, items }).expected
    return {
        id: `p${++seq}`,
        ...meta,
        currency: 'USD',
        hoursPerWeek,
        notes: null,
        annualOverrideMin: override?.min ?? null,
        annualOverrideMax: override?.max ?? null,
        estimatedAnnualMin: expected?.min ?? null,
        estimatedAnnualMax: expected?.max ?? null,
        items: items.map((i) => ({ ...i, id: `i${++seq}`, ...meta })),
    }
}

function offer(compensation: Compensation): ApplicationTrackerStatus {
    return {
        id: `s${++seq}`,
        ...meta,
        status: 'Offer Received',
        title: null,
        eventDate: new Date(now.getTime() - 86_400_000),
        eventHasTime: false,
        eventDateSetAt: null,
        durationMinutes: null,
        location: null,
        contactMethod: null,
        position: 'a0',
        completed: true,
        icon: null,
        color: '#8757f1',
        kind: 'offer',
        compensation,
        compensationFromCompany: true,
    }
}

function tracker(
    jobTitle: string,
    pay: { listed?: Compensation; statuses?: ApplicationTrackerStatus[] },
): ApplicationTracker {
    return {
        id: `t${++seq}`,
        ...meta,
        jobSearchId: 'js',
        jobListing: {
            id: `l${++seq}`,
            ...meta,
            jobTitle,
            company: null,
            hirer: null,
            jobListingUrl: null,
            datePosted: null,
            employmentType: null,
            engagementType: null,
            contractLengthMonths: null,
            workplaceType: null,
            onsiteDaysPerWeek: null,
            location: null,
            travelPercent: null,
            seniority: null,
            companyLocationId: null,
            skills: [],
            compensation: pay.listed ?? null,
        },
        statuses: pay.statuses ?? [],
        stepsUpdated: null,
        prosCons: [],
        questions: [],
        documents: [],
        contacts: [],
        favorite: false,
        notes: null,
        folderId: null,
        origin: null,
        celebratedAt: null,
    }
}

const salary = (min: number, max: number) =>
    item('pay', 'base', { amountMin: min * 100, amountMax: max * 100, period: 'year' })

const cards = [
    tracker('Salary with bonus', {
        listed: pkg([
            salary(165000, 190000),
            item('pay', 'bonus', { percentMin: 1000, percentOf: 'base', isGuaranteed: false }),
        ]),
    }),
    tracker('Plain salary', { listed: pkg([salary(90000, 90000)]) }),
    tracker('Hourly', {
        listed: pkg(
            [item('pay', 'base', { amountMin: 7800, amountMax: 8500, period: 'hour' })],
            40,
        ),
    }),
    tracker('Offer over the listing', {
        listed: pkg([salary(120000, 140000)]),
        statuses: [offer(pkg([salary(150000, 150000)]))],
    }),
    tracker('Your estimate only', {
        listed: pkg([], null, { min: 5200000, max: 6000000 }),
    }),
    tracker('Your estimate over a base', {
        listed: pkg([salary(90000, 90000)], null, { min: 9500000, max: 11000000 }),
    }),
    tracker('No pay', {}),
]

export default defineComponent(
    () => () =>
        h(
            'div',
            { class: 'flex max-w-96 flex-col gap-3' },
            cards.map((t) => h(ApplicationSummaryCard, { applicationTracker: t, now })),
        ),
)
