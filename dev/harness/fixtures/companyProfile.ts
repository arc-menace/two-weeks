// The details page profile section, filled from a real lookup of stripe.com.
import { defineComponent, h } from 'vue'

import CompanyProfile from '../../../src/components/company/CompanyProfile.vue'
import type { Company } from '../../../src/models'
import type { CompanyProfile as Profile } from '../../../src/shared/companyProfile'

const profile: Profile = {
    version: 1,
    url: 'https://stripe.com/',
    site: {
        title: 'Stripe | Financial Infrastructure to Grow Your Revenue',
        description:
            'Stripe is a financial services platform that helps all types of businesses accept payments, build flexible billing models, and manage money movement.',
        siteName: 'Stripe',
        language: 'en-US',
        legalName: 'Stripe, LLC',
        foundingDate: null,
        employees: null,
        address: null,
        about: 'Stripe is a technology company focused on improving the conditions for economic growth and prosperity.\n\nWe build programmable financial infrastructure, rethinking from first principles how financial services should work, to make it easier and cheaper for any business to start and scale.\n\nMore than 5 million businesses build on Stripe, spanning the economic frontier—from solo founders to established enterprises—united by a practical focus on growth. The most ambitious companies in the world use Stripe as core infrastructure to grow faster. They process trillions of dollars a year on Stripe, equivalent to around 1.7% of global GDP.\n\nWhile economic growth makes everyone better off, open markets also enable greater variety. When any business can easily serve a global customer base, the quality and diversity of products in the world increase, and craft and creativity are unleashed into the smallest niches.\n\nOur own growth is wholly contingent on the success of the businesses building on Stripe. We therefore invest back into our technology at an unusual rate. We make upgrades to our products every single day to deliver compounding gains to our customers. We maintain some of the most reliable APIs on the internet. We build entirely new pieces of financial infrastructure to enable new ideas. And our significant advances in risk and fraud infrastructure over many years are making the internet economy safer and more accessible.',
        aboutUrl: 'https://stripe.com/about',
        careersUrl: 'https://stripe.com/careers',
    },
    links: {
        linkedin: 'https://www.linkedin.com/company/stripe',
        x: 'https://twitter.com/stripe',
        facebook: 'https://www.facebook.com/StripeHQ',
        youtube: 'https://youtube.com/@stripe',
        github: 'https://github.com/stripe',
        crunchbase: 'https://www.crunchbase.com/organization/stripe',
        wikipedia: 'https://en.wikipedia.org/wiki/Stripe,_Inc.',
        instagram: 'https://www.instagram.com/stripehq',
    },
    jobs: {
        provider: 'greenhouse',
        boardUrl: 'https://job-boards.greenhouse.io/stripe',
        count: 731,
        sampled: null,
        departments: [
            {
                name: 'Account Executives (EMEA)',
                count: 33,
            },
            {
                name: 'General University',
                count: 23,
            },
            {
                name: 'Global Operations',
                count: 22,
            },
            {
                name: 'Product Sales - MaaS',
                count: 19,
            },
            {
                name: 'Sales Operations (SS&O)',
                count: 16,
            },
            {
                name: 'GEO Sales HQ (NA)',
                count: 15,
            },
            {
                name: 'Security Analytics',
                count: 15,
            },
            {
                name: 'Marketing - PMM',
                count: 14,
            },
        ],
        locations: [
            {
                name: 'Dublin',
                count: 49,
            },
            {
                name: 'Singapore',
                count: 47,
            },
            {
                name: 'Bengaluru',
                count: 34,
            },
            {
                name: 'London',
                count: 33,
            },
            {
                name: 'Chicago',
                count: 22,
            },
            {
                name: 'Mexico City',
                count: 21,
            },
            {
                name: 'Toronto',
                count: 16,
            },
            {
                name: 'San Francisco',
                count: 12,
            },
        ],
        remote: 115,
    },
    dns: {
        emailProvider: 'Google Workspace',
        services: [
            'Anthropic',
            'Apple Business',
            'Atlassian',
            'Canva',
            'Cursor',
            'DocuSign',
            'Meta',
            'Microsoft 365',
            'OpenAI',
            'Postman',
            'Stripe',
        ],
    },
    wikidata: {
        id: 'Q7624104',
        label: 'Stripe',
        description: 'Irish-American payment technology company',
        industries: ['financial services', 'mobile payment industry'],
        founded: '2010',
        headquarters: 'San Francisco',
        country: 'United States',
        employees: 8000,
        employeesAsOf: '2022',
        parent: 'Stripe Global Holdings Inc.',
        tickers: [],
        ceo: 'Patrick Collison',
        legalForm: 'limited liability company',
        lei: '549300CLHGIPTCYHQ143',
        wikipediaUrl: 'https://en.wikipedia.org/wiki/Stripe%2C_Inc.',
        summary:
            'Stripe, LLC is an Irish-American multinational financial services and software as a service (SaaS) company dual-headquartered in South San Francisco, California, United States, and Dublin, Ireland. The company primarily offers payment-processing software and application programming interfaces for e-commerce websites and mobile applications.',
    },
    sec: null,
    gleif: {
        lei: '549300CLHGIPTCYHQ143',
        legalName: 'STRIPE, LLC',
        jurisdiction: 'US-DE',
        status: 'ACTIVE',
        legalAddress: 'WILMINGTON, DE, US',
        headquarters: 'South San Francisco, CA, US',
    },
    sources: {
        site: 'found',
        dns: 'found',
        jobs: 'found',
        wikidata: 'found',
        sec: 'skipped',
        gleif: 'found',
    },
}

export const company: Company = {
    id: 'c1',
    name: 'Stripe',
    url: 'stripe.com',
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
    profile,
    profileFetchedAt: new Date(2026, 9, 16),
    research: null,
    researchedAt: null,
    objectCreated: new Date(),
    objectUpdated: null,
    objectDeleted: null,
}

export default defineComponent(
    () => () =>
        h('div', { class: 'flex max-w-3xl flex-col gap-10' }, [
            h(CompanyProfile, { company, loading: false, error: null }),
            h(CompanyProfile, {
                company: { ...company, profile: null, profileFetchedAt: null },
                loading: true,
                error: null,
            }),
        ]),
)
