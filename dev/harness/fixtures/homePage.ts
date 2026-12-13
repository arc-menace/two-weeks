// Home beside the sidebar, mid-search: a weekly goal partly met, steps on the board's past,
// present and future days, one of each "Waiting on you" card, and an event after this week.
// ?empty=1 is a search on its first day. Yes/No need window.api, so they show an error here.
import { defineComponent, getCurrentInstance, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import AppSidebar from '../../../src/components/layout/AppSidebar.vue'
import HomePage from '../../../src/pages/HomePage.vue'
import { startOfWeek } from '../../../src/shared/applicationStats'
import { DEFAULT_STATUS_OPTIONS } from '../../../src/shared/applicationStatus'
import { useUserStore } from '../../../src/store/user'
import { seedApplicationTrackers } from '../../../test/renderer/helpers/applications'
import {
    buildApplicationTracker,
    buildApplicationTrackerStatus,
    buildCompany,
    buildJobListing,
    buildJobSearch,
    buildUser,
    keyAt,
} from '../../../test/renderer/helpers/models'

;(window as unknown as { api: unknown }).api = new Proxy({}, { get: () => async () => undefined })

const now = new Date()
const monday = startOfWeek(now)
/** A day counted from this week's Monday, so the board looks the same any day it is opened. */
const weekday = (offset: number, hour?: number) =>
    new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + offset, hour ?? 0)
const daysAgo = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n)

type Step = [status: string, date: Date, opts?: { time?: boolean; completed?: boolean | null }]

function step([status, date, opts]: Step, position: number) {
    const option = DEFAULT_STATUS_OPTIONS.find((o) => o.status === status)
    return buildApplicationTrackerStatus({
        objectCreated: date > now ? now : date,
        status,
        eventDate: date,
        eventHasTime: opts?.time ?? false,
        position: keyAt(position),
        // Auto-complete is off below, so a past step is done only when marked.
        completed: opts?.completed === undefined ? (date <= now ? true : null) : opts.completed,
        icon: option?.icon ?? null,
        color: option?.color ?? null,
        kind: option?.kind ?? null,
    })
}

const search = buildJobSearch({ name: 'Fall 2026 search', startDate: daysAgo(40) })

function tracker(jobTitle: string, company: string, skills: string[], steps: Step[]) {
    return buildApplicationTracker({
        objectCreated: steps[0]![1],
        jobSearchId: search.id,
        jobListing: buildJobListing({
            jobTitle,
            company: buildCompany({ name: company }),
            skills: skills.map((name) => ({ name, years: null })),
        }),
        statuses: steps.map(step),
    })
}

const web = ['TypeScript', 'React', 'Node.js']
const infra = ['AWS', 'Docker', 'Kubernetes', 'TypeScript']

const busy = [
    tracker('Frontend Engineer', 'Initech', web, [['Applied', weekday(0)]]),
    tracker('Platform Engineer', 'Globex', infra, [['Applied', weekday(0)]]),
    tracker('Staff Engineer', 'Hooli', web, [['Applied', weekday(1)]]),
    tracker('Backend Developer', 'Umbrella', infra, [
        ['Applied', daysAgo(12)],
        ['Rejected', weekday(1)],
    ]),
    tracker('Data Engineer', 'Soylent', ['Python', 'AWS'], [['Applied', weekday(2)]]),
    tracker('Product Engineer', 'Massive Dynamic', web, [['Applied', weekday(2)]]),
    tracker('Senior Engineer', 'Acme', web, [
        ['Applied', daysAgo(10)],
        [
            'Recruiter Screening',
            weekday(Math.min(((now.getDay() + 6) % 7) + 1, 6), 14),
            { time: true },
        ],
    ]),
    tracker(
        'Engineering Manager',
        'Stark',
        ['Leadership'],
        [
            ['Applied', daysAgo(15)],
            ['Interview', weekday(0, 10), { time: true, completed: null }],
        ],
    ),
    tracker('Site Reliability Engineer', 'Vandelay', infra, [
        ['Applied', daysAgo(20)],
        ['Interview', daysAgo(14)],
        ['Offer Received', daysAgo(6)],
    ]),
    tracker(
        'Solutions Engineer',
        'Wonka',
        ['Python'],
        [
            ['Applied', daysAgo(16)],
            ['Interview', daysAgo(9)],
        ],
    ),
    tracker('Developer Advocate', 'Tyrell', web, [
        ['Applied', daysAgo(18)],
        ['Interview', daysAgo(11)],
    ]),
    tracker('Full Stack Developer', 'Cyberdyne', web, [
        ['Applied', daysAgo(13)],
        ['Interview', weekday(9, 11), { time: true }],
    ]),
]

const empty = [tracker('Frontend Engineer', 'Initech', web, [['Applied', now]])]

const router = createRouter({
    history: createMemoryHistory(),
    // Every sidebar link, so the router has nothing to warn about.
    routes: ['/', '/applications', '/companies', '/journal', '/resumes', '/dev', '/settings'].map(
        (path) => ({
            path,
            component: { render: () => null },
        }),
    ),
})

export default defineComponent(() => {
    getCurrentInstance()!.appContext.app.use(router)
    seedApplicationTrackers(new URLSearchParams(location.search).has('empty') ? empty : busy)
    useUserStore().user = buildUser({
        applicationGoalCount: 10,
        applicationGoalPeriod: 'week',
        ghostedAfterDays: 21,
        autoCompleteStatuses: false,
    })

    // -m-6 undoes the harness's padding, so the frame matches AppLayout's.
    return () =>
        h('div', { class: '-m-6 flex h-dvh' }, [
            h(AppSidebar),
            h('div', { class: 'min-h-0 min-w-0 flex-1' }, h(HomePage)),
        ])
})
