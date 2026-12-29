// The offer-accepted dialog over an accepted offer with pay, in a search 41 days
// old with 3 applications. Finish needs window.api, so it fails here.
import { defineComponent, h } from 'vue'

import OfferAcceptedDialog from '../../../src/components/application/OfferAcceptedDialog.vue'
import type { ApplicationTracker, JobSearch } from '../../../src/models'
import { blankCompensationItem as item } from '../../../src/shared/compensation'
import { useApplicationStore } from '../../../src/store/applications'
import { useJobSearchStore } from '../../../src/store/jobSearches'
import { seedApplicationTrackers } from '../../../test/renderer/helpers/applications'

const now = new Date()
const meta = { objectCreated: now, objectUpdated: null, objectDeleted: null }
const search: JobSearch = {
    id: 'js',
    ...meta,
    name: 'Fall 2026 search',
    icon: null,
    startDate: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 41),
    endDate: null,
}

function tracker(id: string, jobTitle: string, accepted = false): ApplicationTracker {
    return {
        id,
        ...meta,
        jobSearchId: search.id,
        jobListing: {
            id: `l-${id}`,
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
            compensation: null,
        },
        stepsUpdated: accepted ? now : null,
        statuses: accepted
            ? [
                  {
                      id: `s-${id}`,
                      ...meta,
                      status: 'Offer Accepted',
                      title: null,
                      eventDate: now,
                      eventHasTime: false,
                      eventDateSetAt: null,
                      durationMinutes: null,
                      location: null,
                      contactMethod: null,
                      position: 'a0',
                      completed: true,
                      icon: 'handshake',
                      color: '#10b981',
                      kind: 'accepted',
                      compensationFromCompany: true,
                      compensation: {
                          id: 'pay',
                          ...meta,
                          currency: 'USD',
                          hoursPerWeek: null,
                          notes: null,
                          annualOverrideMin: null,
                          annualOverrideMax: null,
                          estimatedAnnualMin: 15500000,
                          estimatedAnnualMax: 15500000,
                          items: [
                              {
                                  ...item('pay', 'base', {
                                      amountMin: 15500000,
                                      amountMax: 15500000,
                                      period: 'year',
                                  }),
                                  id: 'i1',
                                  ...meta,
                              },
                          ],
                      },
                  },
              ]
            : [],
        prosCons: [],
        questions: [],
        documents: [],
        contacts: [],
        folderId: null,
        favorite: false,
        notes: null,
        origin: null,
        celebratedAt: accepted ? now : null,
    }
}

export default defineComponent(() => {
    useJobSearchStore().jobSearches = [search]
    const applications = useApplicationStore()
    seedApplicationTrackers([
        tracker('t1', 'Senior Software Engineer', true),
        tracker('t2', 'Staff Engineer'),
        tracker('t3', 'Platform Engineer'),
    ])
    applications.celebrating = 't1'
    return () =>
        h('div', [
            h(
                'button',
                { class: 'underline', onClick: () => (applications.celebrating = 't1') },
                'Show again',
            ),
            h(OfferAcceptedDialog),
        ])
})
