// The applications page's Add modal, open, over a few companies to pick from.
// Add itself calls window.api, so it fails here; everything up to it works.
// Pasting a url fakes a 3s listing read, so the loader, its cancels and the
// autofill show. A url containing "acme" reads as an existing company, "fail"
// fails to show the retry, and anything else names a new company. Every read
// fills the position fields and brings a pay package with one of each figure
// the editor shows.
import { defineComponent, h, ref } from 'vue'

import NewApplicationModal from '../../../src/components/application/NewApplicationModal.vue'
import type { Company } from '../../../src/models'
import { blankCompensationItem } from '../../../src/shared/compensation'
import { EMPTY_PARSED_LISTING } from '../../../src/shared/listingImport'
import { useCompanyStore } from '../../../src/store/companies'

function company(id: string, name: string): Company {
    return {
        id,
        name,
        url: null,
        description: null,
        phone: null,
        reviewsUrl: null,
        reviewsRating: null,
        reviewsCheckedAt: null,
        logoFileName: null,
        logoSource: null,
        logoFetchedAt: null,
        logoLookupFailed: false,
        logoLookupBlocked: false,
        profile: null,
        profileFetchedAt: null,
        research: null,
        researchedAt: null,
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
    }
}

const pending = new Map<string, () => void>()
Object.assign(window, {
    api: {
        parseListingUrl: (requestId: string, url: string) =>
            new Promise((resolve, reject) => {
                const timer = setTimeout(() => {
                    pending.delete(requestId)
                    if (url.includes('fail')) return reject(new Error('The site answered 403'))
                    resolve({
                        ...EMPTY_PARSED_LISTING,
                        jobTitle: 'Senior Engineer',
                        companyName: url.includes('acme') ? 'Acme Corp, Inc.' : 'Hooli',
                        datePosted: new Date(2026, 9, 6),
                        employmentType: 'fullTime',
                        engagementType: 'permanent',
                        workplaceType: 'hybrid',
                        onsiteDaysPerWeek: 3,
                        location: 'Austin, TX',
                        description:
                            '## About\n\nBuild the **thing**.\n\n- Ship it\n- Keep it running',
                        compensation: {
                            currency: 'USD',
                            hoursPerWeek: null,
                            notes: null,
                            annualOverrideMin: null,
                            annualOverrideMax: null,
                            items: [
                                blankCompensationItem('pay', 'base', {
                                    amountMin: 14_000_000,
                                    amountMax: 18_000_000,
                                    period: 'year',
                                }),
                                blankCompensationItem('pay', 'bonus', {
                                    percentMin: 1000,
                                    percentMax: 1500,
                                    percentOf: 'base',
                                    period: 'year',
                                    isGuaranteed: false,
                                }),
                                blankCompensationItem('pay', 'equity'),
                                blankCompensationItem('benefit', 'health'),
                                blankCompensationItem('benefit', 'pto', {
                                    details: { unlimited: true },
                                }),
                                blankCompensationItem('benefit', 'parentalLeave', {
                                    quantity: 16,
                                    quantityUnit: 'weeks',
                                }),
                            ],
                        },
                    })
                }, 3000)
                pending.set(requestId, () => {
                    clearTimeout(timer)
                    resolve(null)
                })
            }),
        cancelParseListingUrl: (requestId: string) => {
            pending.get(requestId)?.()
            pending.delete(requestId)
            return Promise.resolve()
        },
    },
})

export default defineComponent(() => {
    useCompanyStore().companies = [
        company('a', 'Acme Corp'),
        company('b', 'Globex'),
        company('c', 'Initech'),
    ]
    const open = ref(false)
    setTimeout(() => (open.value = true))
    return () =>
        h('div', [
            h('button', { onClick: () => (open.value = true) }, 'Open'),
            h(NewApplicationModal, {
                modelValue: open.value,
                'onUpdate:modelValue': (v: boolean) => (open.value = v),
            }),
        ])
})
