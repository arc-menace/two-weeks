// The details pane for one application, in a pane wider than its form so the
// timeline's right edge can be checked against the inputs'. Save and the
// timeline's writes call window.api, so they fail here; the document resolver
// is stubbed so the linked resume shows.
import { defineComponent, h } from 'vue'

import ApplicationTrackerDetails from '../../../src/components/application/ApplicationTrackerDetails.vue'
import type { ApplicationTrackerStatus, ProConRule } from '../../../src/models'
import { useCompanyStore } from '../../../src/store/companies'
import { useJournalStore } from '../../../src/store/journal'
import { useSettingsStore } from '../../../src/store/settings'
import {
    buildApplicationContact,
    buildApplicationDocument,
    buildApplicationProCon,
    buildApplicationTracker,
    buildApplicationTrackerStatus,
    buildCompany,
    buildCompensation,
    buildContact,
    buildJobListing,
    keyAt,
} from '../../../test/renderer/helpers/models'
import { seedApplicationTrackers } from '../../../test/renderer/helpers/applications'

const now = new Date()
const meta = { objectCreated: now, objectUpdated: null, objectDeleted: null }
const daysFromNow = (days: number) => new Date(now.getTime() + days * 86_400_000)

function status(
    id: string,
    name: string,
    days: number,
    icon: string,
    color: string | null,
): ApplicationTrackerStatus {
    return buildApplicationTrackerStatus({
        id,
        status: name,
        eventDate: daysFromNow(days),
        // Offset, since keyAt takes a slot from 0 and past steps have negative days.
        position: keyAt(days + 100),
        icon,
        color,
    })
}

const company = buildCompany({ id: 'c1', name: 'Initech', url: 'initech.com' })
const agency = buildCompany({ id: 'c2', name: 'Hays Recruiting', url: null })
const recruiter = buildContact({
    id: 'p1',
    firstName: 'Maya',
    lastName: 'Chen',
    jobTitle: 'Technical recruiter',
    company: agency,
})

const pay = buildCompensation({
    id: 'pay1',
    estimatedAnnualMin: 14_000_000,
    estimatedAnnualMax: 16_500_000,
    items: [
        {
            id: 'i1',
            ...meta,
            category: 'pay',
            kind: 'base',
            label: null,
            amountMin: 12_000_000,
            amountMax: 15_000_000,
            period: 'year',
            percentMin: null,
            percentMax: null,
            percentOf: null,
            quantity: null,
            quantityUnit: null,
            isGuaranteed: true,
            details: null,
            notes: null,
        },
        {
            id: 'i2',
            ...meta,
            category: 'pay',
            kind: 'bonus',
            label: null,
            amountMin: null,
            amountMax: null,
            period: null,
            percentMin: 1000,
            percentMax: 1500,
            percentOf: 'base',
            quantity: null,
            quantityUnit: null,
            isGuaranteed: false,
            details: null,
            notes: null,
        },
        {
            id: 'i3',
            ...meta,
            category: 'benefit',
            kind: 'pto',
            label: null,
            amountMin: null,
            amountMax: null,
            period: null,
            percentMin: null,
            percentMax: null,
            percentOf: null,
            quantity: 20,
            quantityUnit: 'days',
            isGuaranteed: true,
            details: null,
            notes: null,
        },
    ],
})

const tracker = buildApplicationTracker({
    id: 't1',
    jobListing: buildJobListing({
        id: 'l1',
        jobTitle: 'Platform Engineer',
        company,
        hirer: agency,
        jobListingUrl: 'https://initech.com/jobs/platform-engineer',
        datePosted: daysFromNow(-20),
        employmentType: 'fullTime',
        engagementType: 'permanent',
        workplaceType: 'hybrid',
        onsiteDaysPerWeek: 3,
        location: 'Austin, TX',
        skills: [
            { name: 'TypeScript', years: 5 },
            { name: 'Vue', years: null },
            { name: 'Postgres', years: 3 },
        ],
        compensation: pay,
    }),
    statuses: [
        status('a', 'Saved', -12, 'bookmark', null),
        status('b', 'Applied', -10, 'check', '#00883a'),
        status('c', 'Interview', 4, 'user-tie', '#2b72e5'),
    ],
    documents: [
        buildApplicationDocument({
            id: 'd1',
            kind: 'resume',
            documentId: 'doc-1',
            fileName: null,
            sentAt: daysFromNow(-10),
            sentCommit: 'abc',
        }),
    ],
    contacts: [buildApplicationContact({ id: 'ac1', contactId: 'p1', role: 'recruiter' })],
    prosCons: [
        buildApplicationProCon({
            id: 'p1',
            side: 'pro',
            title: 'Small team',
            weight: 4,
            notes: 'Six engineers, so real ownership.',
        }),
        buildApplicationProCon({ id: 'p2', side: 'pro', title: 'Close to home', weight: 2 }),
        buildApplicationProCon({
            id: 'p3',
            side: 'con',
            title: 'Legacy stack',
            weight: 3,
            notes: 'Still on Angular 1 for the admin app.',
        }),
    ],
    favorite: true,
    notes: 'Recruiter said the team is **remote-first**. Ask about on-call.',
})

const rules: ProConRule[] = [
    { id: 'r1', side: 'con', title: null, weight: 2, condition: { type: 'noBenefits' }, ...meta },
]

// Enough of the api for the documents row and the description to resolve.
Object.assign(window, {
    api: {
        resolveApplicationDocuments: () =>
            Promise.resolve([{ id: 'd1', name: 'Initech resume', path: 'jobs/initech/resume' }]),
        getJobListingDescription: () =>
            Promise.resolve(
                '## About the role\n\nBuild the **platform** the rest of Initech runs on.',
            ),
    },
})

export default defineComponent(() => {
    const settingsStore = useSettingsStore()
    const companyStore = useCompanyStore()
    const journalStore = useJournalStore()
    seedApplicationTrackers([tracker])
    companyStore.companies = [company, agency]
    journalStore.contacts = [recruiter]
    settingsStore.proConRules = rules
    return () =>
        h(
            'div',
            { class: 'bg-card rounded-card shadow-card overflow-hidden h-[52rem] w-[80rem]' },
            h(ApplicationTrackerDetails, { trackerId: tracker.id }),
        )
})
