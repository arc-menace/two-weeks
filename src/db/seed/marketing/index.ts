/**
 * The demo set for marketing captures of the app (`TWOWEEKS_SEED=marketing`): one open search
 * at invented companies, the journal, and filled-in profiles for the two companies with offers.
 * Kept apart from the dev seed so either can change without the other.
 */
import { eq } from 'drizzle-orm'
import { writeTransaction } from '../..'
import * as schema from '../../schema'
import { GetAllApplicationStatusOptions } from '../../../main/handlers/applicationStatusOptionHandler'
import { createSingletonRows } from '../../../main/handlers/userHandler'
import { PROFILE_VERSION, type CompanyProfile } from '../../../shared/companyProfile'
import { companyCreator, seedProConRules, seedSearch, seedStatusOptions } from '..'
import { seedJournal } from '../journal'
import { MARKETING_COMPANIES, type MarketingCompanyKey } from './companies'
import { marketingSearch } from './search'
import { nowIso } from '../../clock'

export async function seedMarketingData(): Promise<void> {
    await createSingletonRows()
    await seedStatusOptions()
    const options = await GetAllApplicationStatusOptions()
    const companyId = companyCreator(MARKETING_COMPANIES)

    await seedSearch(
        marketingSearch,
        { start: -60, end: 0, closed: false },
        options,
        companyId,
        MARKETING_COMPANIES,
    )
    await seedProConRules()
    await seedJournal()

    for (const [key, profile] of Object.entries(PROFILES) as [
        MarketingCompanyKey,
        CompanyProfile,
    ][]) {
        await setProfile(await companyId(key), profile)
    }
}

// Straight at the column: the only writer in the app is the lookup, which can't reach .example.
// A fresh profileFetchedAt keeps the company page from looking it up again.
async function setProfile(companyId: string, profile: CompanyProfile) {
    await writeTransaction((tx) =>
        tx
            .update(schema.companyTable)
            .set({ profile: JSON.stringify(profile), profileFetchedAt: nowIso() })
            .where(eq(schema.companyTable.id, companyId)),
    )
}

function profile(
    key: MarketingCompanyKey,
    site: Partial<CompanyProfile['site']>,
    jobs: CompanyProfile['jobs'],
    legalName: string,
): CompanyProfile {
    const url = MARKETING_COMPANIES[key].url
    return {
        version: PROFILE_VERSION,
        url,
        site: {
            title: null,
            description: null,
            siteName: MARKETING_COMPANIES[key].name,
            language: 'en',
            legalName,
            foundingDate: null,
            employees: null,
            address: null,
            about: null,
            aboutUrl: `${url}/about`,
            careersUrl: `${url}/careers`,
            ...site,
        },
        links: {
            linkedin: `https://www.linkedin.com/company/${new URL(url).hostname.split('.')[0]}-example`,
        },
        jobs,
        dns: null,
        wikidata: null,
        sec: null,
        gleif: null,
        sources: {
            site: 'found',
            jobs: jobs ? 'found' : 'none',
            dns: 'none',
            wikidata: 'none',
            sec: 'skipped',
            gleif: 'none',
        },
    }
}

const PROFILES: Partial<Record<MarketingCompanyKey, CompanyProfile>> = {
    kitepay: profile(
        'kitepay',
        {
            title: 'Kitepay: payments and payouts for small businesses',
            description: 'Get paid, pay your team and close the books, in one place.',
            foundingDate: '2017',
            employees: '420',
            address: 'Portland, OR',
            about:
                'Kitepay started in a Portland bike shop that wanted to pay its mechanics the ' +
                'same day. Today it moves money for 40,000 small businesses across the US.',
        },
        {
            provider: 'greenhouse',
            boardUrl: 'https://kitepay.example/careers',
            count: 38,
            sampled: null,
            departments: [
                { name: 'Engineering', count: 17 },
                { name: 'Sales', count: 8 },
                { name: 'Operations', count: 6 },
                { name: 'Risk', count: 4 },
                { name: 'Design', count: 3 },
            ],
            locations: [
                { name: 'Remote, US', count: 21 },
                { name: 'Portland, OR', count: 12 },
                { name: 'New York, NY', count: 5 },
            ],
            remote: 21,
        },
        'Kitepay, Inc.',
    ),
    larchmere: profile(
        'larchmere',
        {
            title: 'Larchmere Labs: scheduling for research labs',
            description: 'Book instruments, rooms and people without the spreadsheet.',
            foundingDate: '2015',
            employees: '60',
            address: 'Denver, CO',
            about:
                'Larchmere Labs makes scheduling software for university research groups. It is ' +
                'employee-owned and has been profitable since 2019.',
        },
        {
            provider: 'lever',
            boardUrl: 'https://larchmerelabs.example/careers',
            count: 6,
            sampled: null,
            departments: [
                { name: 'Engineering', count: 3 },
                { name: 'Customer Success', count: 2 },
                { name: 'Sales', count: 1 },
            ],
            locations: [{ name: 'Denver, CO', count: 6 }],
            remote: 0,
        },
        'Larchmere Labs LLC',
    ),
}
