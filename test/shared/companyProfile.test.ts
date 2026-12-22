// The profile rules both processes use: reading the stored JSON, when a lookup is due, which source
// wins each fact, and the card handed to a prompt.
import { describe, expect, it } from 'vitest'
import type { Company } from '../../src/models'
import {
    PROFILE_REFRESH_DAYS,
    PROFILE_RETRY_HOURS,
    companyProfileFacts,
    companyProfileForPrompt,
    companyProfileNeedsLookup,
    readCompanyProfile,
    type CompanyProfile,
    type GleifProfile,
    type SecProfile,
    type SiteProfile,
    type WikidataProfile,
} from '../../src/shared/companyProfile'
import { buildCompanyProfile } from '../main/helpers/factories'

const DAY_MS = 86_400_000
const NOW = new Date(2026, 9, 16, 12)
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY_MS)

function company(overrides: Partial<Company> = {}): Company {
    return {
        id: 'c1',
        objectCreated: new Date(2026, 0, 1),
        objectUpdated: null,
        objectDeleted: null,
        name: 'Acme',
        url: 'https://acme.com',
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
        profile: buildCompanyProfile(),
        profileFetchedAt: daysAgo(1),
        research: null,
        researchedAt: null,
        ...overrides,
    }
}

const site = (overrides: Partial<SiteProfile> = {}): SiteProfile => ({
    title: null,
    description: null,
    siteName: null,
    language: null,
    legalName: null,
    foundingDate: null,
    employees: null,
    address: null,
    about: null,
    aboutUrl: null,
    careersUrl: null,
    ...overrides,
})
const wikidata = (overrides: Partial<WikidataProfile> = {}): WikidataProfile => ({
    id: 'Q1',
    label: null,
    description: null,
    industries: [],
    founded: null,
    headquarters: null,
    country: null,
    employees: null,
    employeesAsOf: null,
    parent: null,
    tickers: [],
    ceo: null,
    legalForm: null,
    lei: null,
    wikipediaUrl: null,
    summary: null,
    ...overrides,
})
const sec = (overrides: Partial<SecProfile> = {}): SecProfile => ({
    cik: '0000000001',
    name: 'ACME CORP',
    industry: null,
    sic: null,
    tickers: [],
    exchanges: [],
    incorporatedIn: null,
    address: null,
    fiscalYearEnd: null,
    filerCategory: null,
    ...overrides,
})
const gleif = (overrides: Partial<GleifProfile> = {}): GleifProfile => ({
    lei: 'LEI1',
    legalName: 'ACME CORPORATION',
    jurisdiction: null,
    status: 'ACTIVE',
    legalAddress: null,
    headquarters: null,
    ...overrides,
})

const facts = (profile: Partial<CompanyProfile>) =>
    Object.fromEntries(
        companyProfileFacts(buildCompanyProfile(profile)).map((f) => [
            f.label,
            `${f.value} [${f.source}]`,
        ]),
    )

describe('readCompanyProfile', () => {
    it('round-trips a stored profile', () => {
        const profile = buildCompanyProfile({ links: { x: 'https://x.com/acme' } })
        expect(readCompanyProfile(JSON.parse(JSON.stringify(profile)))).toEqual(profile)
    })

    it.each([
        ['missing', null],
        ['a list', []],
        ['another version', { ...buildCompanyProfile(), version: 2 }],
        ['without a url', { ...buildCompanyProfile(), url: null }],
        ['without links', { ...buildCompanyProfile(), links: [] }],
    ])('reads one that is %s as null', (_label, parsed) => {
        expect(readCompanyProfile(parsed)).toBeNull()
    })
})

describe('companyProfileNeedsLookup', () => {
    it('never runs without a url', () => {
        expect(companyProfileNeedsLookup(company({ url: null, profile: null }), NOW)).toBe(false)
    })

    it('runs for a company never looked up, or marked stale by a url change', () => {
        expect(companyProfileNeedsLookup(company({ profile: null }), NOW)).toBe(true)
        expect(companyProfileNeedsLookup(company({ profileFetchedAt: null }), NOW)).toBe(true)
    })

    it('waits out the refresh period, even when the last lookup found nothing', () => {
        const at = (days: number) => company({ profileFetchedAt: daysAgo(days) })
        expect(companyProfileNeedsLookup(at(PROFILE_REFRESH_DAYS), NOW)).toBe(false)
        expect(companyProfileNeedsLookup(at(PROFILE_REFRESH_DAYS + 0.01), NOW)).toBe(true)
    })

    it('retries soon when the site, job board and Wikidata all failed and nothing was found', () => {
        const offline = buildCompanyProfile({
            sources: {
                site: 'error',
                jobs: 'error',
                dns: 'none',
                wikidata: 'error',
                sec: 'skipped',
                gleif: 'skipped',
            },
        })
        const at = (hours: number) =>
            company({ profile: offline, profileFetchedAt: daysAgo(hours / 24) })
        expect(companyProfileNeedsLookup(at(PROFILE_RETRY_HOURS), NOW)).toBe(false)
        expect(companyProfileNeedsLookup(at(PROFILE_RETRY_HOURS + 0.01), NOW)).toBe(true)
    })

    it('waits the full period when only some sources failed or something was found', () => {
        const base = buildCompanyProfile().sources
        const lookedUpYesterday = (sources: Partial<CompanyProfile['sources']>) =>
            company({
                profile: buildCompanyProfile({ sources: { ...base, ...sources } }),
                profileFetchedAt: daysAgo(1),
            })
        expect(companyProfileNeedsLookup(lookedUpYesterday({ site: 'error' }), NOW)).toBe(false)
        expect(
            companyProfileNeedsLookup(
                lookedUpYesterday({ site: 'error', wikidata: 'error', dns: 'found' }),
                NOW,
            ),
        ).toBe(false)
        // The job board answered, so the network was up.
        expect(
            companyProfileNeedsLookup(
                lookedUpYesterday({ site: 'error', wikidata: 'error', jobs: 'none' }),
                NOW,
            ),
        ).toBe(false)
    })
})

describe('companyProfileFacts', () => {
    it('is empty for a profile that found nothing', () => {
        expect(companyProfileFacts(buildCompanyProfile())).toEqual([])
    })

    it('takes the legal name from GLEIF, then SEC, then the site', () => {
        const all = { site: site({ legalName: 'Acme, Inc.' }), sec: sec(), gleif: gleif() }
        expect(facts(all)['Legal name']).toBe('ACME CORPORATION [gleif]')
        expect(facts({ ...all, gleif: null })['Legal name']).toBe('ACME CORP [sec]')
        expect(facts({ ...all, gleif: null, sec: null })['Legal name']).toBe('Acme, Inc. [site]')
    })

    it('takes headquarters from Wikidata, then SEC, GLEIF, the site', () => {
        const all = {
            wikidata: wikidata({ headquarters: 'Phoenix' }),
            sec: sec({ address: 'TEMPE, AZ' }),
            gleif: gleif({ headquarters: 'Mesa, AZ, US' }),
            site: site({ address: 'Scottsdale, AZ' }),
        }
        expect(facts(all).Headquarters).toBe('Phoenix [wikidata]')
        expect(facts({ ...all, wikidata: null }).Headquarters).toBe('TEMPE, AZ [sec]')
        expect(facts({ ...all, wikidata: null, sec: null }).Headquarters).toBe(
            'Mesa, AZ, US [gleif]',
        )
        expect(facts({ site: all.site }).Headquarters).toBe('Scottsdale, AZ [site]')
    })

    it("falls through Wikidata's empty industry list to SEC's", () => {
        expect(
            facts({ wikidata: wikidata(), sec: sec({ industry: 'Guided Missiles' }) }).Industry,
        ).toBe('Guided Missiles [sec]')
        expect(
            facts({ wikidata: wikidata({ industries: ['aerospace', 'rocketry'] }) }).Industry,
        ).toBe('aerospace, rocketry [wikidata]')
    })

    it('formats a headcount with its year, else uses the site', () => {
        expect(
            facts({ wikidata: wikidata({ employees: 8000, employeesAsOf: '2023' }) }).Employees,
        ).toBe('8,000 (2023) [wikidata]')
        expect(facts({ wikidata: wikidata({ employees: 40 }) }).Employees).toBe('40 [wikidata]')
        expect(facts({ site: site({ employees: '1000–5000' }) }).Employees).toBe('1000–5000 [site]')
    })

    it("lists Wikidata's tickers, else SEC's with their exchanges", () => {
        expect(facts({ wikidata: wikidata({ tickers: ['Nasdaq:ACME'] }) }).Public).toBe(
            'Nasdaq:ACME [wikidata]',
        )
        expect(
            facts({ sec: sec({ tickers: ['ACME', 'ACMEW'], exchanges: ['Nasdaq'] }) }).Public,
        ).toBe('Nasdaq:ACME, ACMEW [sec]')
    })

    it('takes incorporation from SEC, then GLEIF', () => {
        expect(
            facts({ sec: sec({ incorporatedIn: 'DE' }), gleif: gleif({ jurisdiction: 'US-DE' }) })
                .Incorporated,
        ).toBe('DE [sec]')
        expect(facts({ gleif: gleif({ jurisdiction: 'US-DE' }) }).Incorporated).toBe(
            'US-DE [gleif]',
        )
    })

    it('reads mail host and tools off DNS', () => {
        expect(
            facts({ dns: { emailProvider: 'Google Workspace', services: ['Slack', 'Zoom'] } }),
        ).toEqual({
            Email: 'Google Workspace [dns]',
            Tools: 'Slack, Zoom [dns]',
        })
    })
})

describe('companyProfileForPrompt', () => {
    it('is just the name and url before a lookup', () => {
        expect(JSON.parse(companyProfileForPrompt(company({ profile: null })))).toEqual({
            name: 'Acme',
            url: 'https://acme.com',
        })
    })

    it('merges facts, descriptions and open roles, dropping what is empty', () => {
        const profile = buildCompanyProfile({
            site: site({ description: 'Rockets for everyone', about: 'About text' }),
            wikidata: wikidata({
                description: 'American rocket maker',
                founded: '1949',
                summary: 'Lead.',
            }),
            jobs: {
                provider: 'greenhouse',
                boardUrl: 'https://boards.greenhouse.io/acme',
                count: 12,
                sampled: null,
                departments: Array.from({ length: 8 }, (_, i) => ({
                    name: `Team ${i}`,
                    count: 8 - i,
                })),
                locations: [{ name: 'Phoenix', count: 12 }],
                remote: 0,
            },
        })
        expect(JSON.parse(companyProfileForPrompt(company({ profile, url: null })))).toEqual({
            name: 'Acme',
            Founded: '1949',
            tagline: 'Rockets for everyone',
            wikidata: 'American rocket maker',
            summary: 'Lead.',
            openRoles: {
                count: 12,
                departments: [
                    'Team 0 (8)',
                    'Team 1 (7)',
                    'Team 2 (6)',
                    'Team 3 (5)',
                    'Team 4 (4)',
                    'Team 5 (3)',
                ],
                locations: ['Phoenix (12)'],
                remote: 0,
            },
        })
    })

    it("uses the about page when there's no Wikipedia summary, and keeps found links", () => {
        const profile = buildCompanyProfile({
            site: site({ about: 'About text' }),
            links: { x: 'https://x.com/acme' },
        })
        expect(JSON.parse(companyProfileForPrompt(company({ profile })))).toMatchObject({
            summary: 'About text',
            links: { x: 'https://x.com/acme' },
        })
    })

    it('leaves out a board with no count', () => {
        const profile = buildCompanyProfile({
            jobs: {
                provider: 'bamboohr',
                boardUrl: 'https://acme.bamboohr.com',
                count: null,
                sampled: null,
                departments: [],
                locations: [],
                remote: null,
            },
        })
        expect(JSON.parse(companyProfileForPrompt(company({ profile })))).not.toHaveProperty(
            'openRoles',
        )
    })
})
