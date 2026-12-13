// Companies beside the sidebar under a stand-in for the macOS title strip (logo at the right),
// with all three sections: In play, Other applications and No applications yet.
// window.api is stubbed to resolve empty, so there are no logos or research tab.
import { defineComponent, getCurrentInstance, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import LogoLight from '../../../src/assets/logo/logo-light.svg?component'
import AppSidebar from '../../../src/components/layout/AppSidebar.vue'
import CompaniesPage from '../../../src/pages/CompaniesPage.vue'
import { useCompanyStore } from '../../../src/store/companies'
import { seedApplicationTrackers } from '../../../test/renderer/helpers/applications'
import {
    buildApplicationTracker,
    buildApplicationTrackerStatus,
    buildCompany,
    buildJobListing,
    buildJobSearch,
} from '../../../test/renderer/helpers/models'

;(window as unknown as { api: unknown }).api = new Proxy({}, { get: () => async () => undefined })

const now = new Date()
const daysAgo = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n)
const search = buildJobSearch({ name: 'Fall 2026 search', startDate: daysAgo(40) })

function tracker(company: string, kind: 'applied' | 'rejected', ago: number) {
    return buildApplicationTracker({
        jobSearchId: search.id,
        jobListing: buildJobListing({
            jobTitle: 'Senior Engineer',
            company: buildCompany({ name: company, reviewsRating: 35 + (ago % 10) }),
        }),
        statuses: [
            buildApplicationTrackerStatus({
                kind: 'applied',
                status: 'Applied',
                eventDate: daysAgo(ago + 5),
                completed: true,
            }),
            ...(kind === 'rejected'
                ? [
                      buildApplicationTrackerStatus({
                          kind: 'rejected',
                          status: 'Rejected',
                          eventDate: daysAgo(ago),
                          completed: true,
                      }),
                  ]
                : []),
        ],
    })
}

const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/', '/applications', '/companies', '/journal', '/resumes', '/dev', '/settings'].map(
        (path) => ({ path, component: { render: () => null } }),
    ),
})

export default defineComponent(() => {
    getCurrentInstance()!.appContext.app.use(router)
    seedApplicationTrackers([
        tracker('Initech', 'applied', 2),
        tracker('Globex', 'applied', 4),
        tracker('Hooli', 'applied', 6),
        tracker('Umbrella', 'rejected', 3),
        tracker('Soylent', 'rejected', 8),
        tracker('Massive Dynamic', 'rejected', 12),
        tracker('Stark', 'rejected', 15),
    ])
    useCompanyStore().companies.push(
        ...['Acme', 'Cyberdyne', 'Tyrell', 'Vandelay', 'Wonka'].map((name) =>
            buildCompany({ name }),
        ),
    )

    // -m-6 undoes the harness's padding; the strip matches App.vue's on macOS.
    return () =>
        h('div', { class: '-m-6 flex h-dvh flex-col' }, [
            h('div', { class: 'flex h-8 shrink-0 flex-row-reverse' }, [
                h(
                    'div',
                    {
                        class: 'me-3 flex items-center',
                    },
                    [h(LogoLight, { class: 'h-[24px] w-[24px]' })],
                ),
            ]),
            h('div', { class: 'flex min-h-0 flex-1' }, [
                h(AppSidebar),
                h('div', { class: 'min-h-0 min-w-0 flex-1' }, h(CompaniesPage)),
            ]),
        ])
})
