// The applications header over the card list: pay, upcoming events, and
// Ghosted/Rejected applications the default filter hides. The last card is
// selected and hidden, to show the selection survives the filter.
import { defineComponent, h } from 'vue'

import ApplicationListHeader from '../../../src/components/application/ApplicationListHeader.vue'
import ApplicationSummaryCardList from '../../../src/components/application/ApplicationSummaryCardList.vue'
import type {
    ApplicationTracker,
    ApplicationTrackerStatus,
    Compensation,
} from '../../../src/models'
import { DEFAULT_STATUS_OPTIONS } from '../../../src/shared/applicationStatus'
import {
    blankCompensationItem as item,
    estimateCompensation,
} from '../../../src/shared/compensation'
import { useJobSearchStore } from '../../../src/store/jobSearches'
import { useSettingsStore } from '../../../src/store/settings'
import { useTabStore } from '../../../src/store/tabs'
import { seedApplicationTrackers } from '../../../test/renderer/helpers/applications'
import { keyAt } from '../../../test/renderer/helpers/models'

const now = new Date()
const day = (offset: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)
const meta = (created = now) => ({
    objectCreated: created,
    objectUpdated: null,
    objectDeleted: null,
})
let seq = 0

function salary(min: number, max: number): Compensation {
    const items = [
        item('pay', 'base', { amountMin: min * 100, amountMax: max * 100, period: 'year' }),
    ]
    const expected = estimateCompensation({ hoursPerWeek: null, items }).expected
    return {
        id: `p${++seq}`,
        ...meta(day(-60)),
        currency: 'USD',
        hoursPerWeek: null,
        notes: null,
        annualOverrideMin: null,
        annualOverrideMax: null,
        estimatedAnnualMin: expected?.min ?? null,
        estimatedAnnualMax: expected?.max ?? null,
        items: items.map((i) => ({ ...i, id: `i${++seq}`, ...meta(day(-60)) })),
    }
}

function step(status: string, offset: number | null, position: number): ApplicationTrackerStatus {
    const option = DEFAULT_STATUS_OPTIONS.find((o) => o.status === status)
    return {
        id: `s${++seq}`,
        // Logged on its date, or today for a future one.
        ...meta(offset === null || offset > 0 ? now : day(offset)),
        status,
        title: null,
        eventDate: offset === null ? null : day(offset),
        eventHasTime: false,
        eventDateSetAt: null,
        durationMinutes: null,
        location: null,
        contactMethod: null,
        position: keyAt(position),
        completed: null,
        icon: option?.icon ?? null,
        color: option?.color ?? null,
        kind: option?.kind ?? null,
        compensation: null,
        compensationFromCompany: true,
    }
}

function tracker(
    jobTitle: string,
    company: string,
    created: number,
    statuses: [string, number | null][],
    pay?: Compensation,
): ApplicationTracker {
    const steps = statuses.map(([s, offset], i) => step(s, offset, i))
    return {
        id: `t${++seq}`,
        ...meta(day(created)),
        jobSearchId: 'js',
        jobListing: {
            id: `l${++seq}`,
            ...meta(day(created)),
            jobTitle,
            company: {
                id: `c${++seq}`,
                ...meta(),
                name: company,
            } as ApplicationTracker['jobListing']['company'],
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
            compensation: pay ?? null,
        },
        statuses: steps,
        stepsUpdated: new Date(Math.max(...steps.map((s) => s.objectCreated.getTime()))),
        prosCons: [],
        questions: [],
        documents: [],
        contacts: [],
        favorite: seq % 3 === 1,
        notes: null,
        folderId: null,
        origin: null,
        celebratedAt: null,
    }
}

const trackers = [
    tracker(
        'Frontend Engineer',
        'Initech',
        -20,
        [
            ['Saved', -20],
            ['Applied', -18],
            ['Interview', 3],
        ],
        salary(120000, 140000),
    ),
    tracker(
        'Platform Engineer',
        'Globex',
        -15,
        [
            ['Saved', -15],
            ['Applied', -14],
        ],
        salary(160000, 185000),
    ),
    tracker('Staff Engineer', 'Hooli', -10, [
        ['Saved', -10],
        ['Applied', -9],
        ['Recruiter Screening', 0],
    ]),
    tracker(
        'Backend Developer',
        'Umbrella',
        -8,
        [
            ['Saved', -8],
            ['Applied', -7],
            ['Rejected', -2],
        ],
        salary(130000, 130000),
    ),
    tracker(
        'Data Engineer',
        'Soylent',
        -6,
        [
            ['Saved', -6],
            ['Applied', -5],
            ['Interview', 10],
        ],
        salary(95000, 110000),
    ),
    tracker(
        'Site Reliability Engineer',
        'Vandelay',
        -30,
        [
            ['Saved', -30],
            ['Applied', -29],
            ['Ghosted', -1],
        ],
        salary(200000, 220000),
    ),
    tracker('Product Engineer', 'Massive Dynamic', -4, [['Saved', -4]]),
]

export default defineComponent(() => {
    const jobSearchStore = useJobSearchStore()
    const settingsStore = useSettingsStore()
    const tabStore = useTabStore()
    jobSearchStore.jobSearches = [
        { id: 'js', ...meta(), name: 'Job search', icon: null, startDate: day(-60), endDate: null },
    ]
    seedApplicationTrackers(trackers)
    settingsStore.applicationStatusOptions = DEFAULT_STATUS_OPTIONS.map((o, i) => ({
        id: `o${i}`,
        ...meta(),
        ...o,
        sortOrder: keyAt(i),
    }))
    tabStore.openApplicationTracker(trackers[2]!.id, true)
    tabStore.openApplicationTracker(trackers[5]!.id)

    return () =>
        // Same column and scroll box as ApplicationsPage, capped so the scrollbar shows.
        h('div', { class: 'flex flex-col pl-page-gap' }, [
            h(ApplicationListHeader, { searchClass: 'w-[400px]', class: 'mr-page-gap' }),
            h(
                'div',
                { class: 'flex h-[480px] w-[400px] flex-col pt-page-gap' },
                h(
                    'div',
                    {
                        class: '-ml-page-gap pl-page-gap min-h-0 flex-1 overflow-y-auto pr-page-gap',
                    },
                    h(ApplicationSummaryCardList),
                ),
            ),
        ])
})
