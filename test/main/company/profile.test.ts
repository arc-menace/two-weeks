// lookupCompanyProfile with each source stubbed: what feeds what, which sources are skipped, and
// that one failing source doesn't cost the rest.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readDns } from '../../../src/main/company/dns'
import { findJobs } from '../../../src/main/company/jobBoards'
import { lookupCompanyProfile } from '../../../src/main/company/profile'
import { readSec } from '../../../src/main/company/registries'
import { readGleif } from '../../../src/main/company/gleif'
import { readSite, type SiteRead } from '../../../src/main/company/site'
import { sourceOn } from '../../../src/main/company/sourceSwitch'
import { readWikidata, type WikidataRead } from '../../../src/main/company/wikidata'
import type { SiteProfile, WikidataProfile } from '../../../src/shared/companyProfile'

vi.mock('../../../src/main/company/site', () => ({ readSite: vi.fn() }))
vi.mock('../../../src/main/company/dns', () => ({ readDns: vi.fn() }))
vi.mock('../../../src/main/company/jobBoards', () => ({ findJobs: vi.fn() }))
vi.mock('../../../src/main/company/wikidata', () => ({ readWikidata: vi.fn() }))
vi.mock('../../../src/main/company/registries', () => ({ readSec: vi.fn() }))
vi.mock('../../../src/main/company/gleif', () => ({ readGleif: vi.fn() }))
vi.mock('../../../src/main/company/sourceSwitch', () => ({ sourceOn: vi.fn() }))

const site = vi.mocked(readSite)
const dns = vi.mocked(readDns)
const jobs = vi.mocked(findJobs)
const wikidata = vi.mocked(readWikidata)
const sec = vi.mocked(readSec)
const gleif = vi.mocked(readGleif)
const switchedOn = vi.mocked(sourceOn)

const SITE: SiteProfile = {
    title: 'Acme',
    description: null,
    siteName: 'Acme Co',
    language: null,
    legalName: 'Acme, Inc.',
    foundingDate: null,
    employees: null,
    address: null,
    about: null,
    aboutUrl: null,
    careersUrl: 'https://acme.com/careers',
}
const siteRead = (overrides: Partial<SiteRead> = {}): SiteRead => ({
    site: SITE,
    links: {},
    pages: ['<html></html>'],
    wikidataId: null,
    careersUrl: 'https://acme.com/careers',
    ...overrides,
})
const wiki = (overrides: Partial<WikidataProfile> = {}): WikidataRead => ({
    links: {},
    profile: {
        id: 'Q1',
        label: 'Acme Corporation',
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
    },
})

beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    for (const mock of [site, dns, jobs, wikidata, sec, gleif]) mock.mockReset()
    site.mockResolvedValue(siteRead())
    dns.mockResolvedValue(null)
    jobs.mockResolvedValue(null)
    wikidata.mockResolvedValue(null)
    sec.mockResolvedValue(null)
    gleif.mockResolvedValue(null)
    switchedOn.mockReset().mockResolvedValue(true)
})

describe('lookupCompanyProfile', () => {
    it('is null for something that is not a website', async () => {
        expect(await lookupCompanyProfile('mailto:a', 'Acme')).toBeNull()
        expect(site).not.toHaveBeenCalled()
    })

    it("hands the site's names, pages and careers page to the later sources", async () => {
        site.mockResolvedValue(siteRead({ wikidataId: 'Q9' }))
        await lookupCompanyProfile('https://www.acme.com/en', 'Acme')
        expect(site).toHaveBeenCalledWith(new URL('https://www.acme.com/en'), 'acme.com')
        expect(dns).toHaveBeenCalledWith('acme.com')
        const names = ['Acme', 'Acme Co', 'Acme, Inc.']
        expect(jobs).toHaveBeenCalledWith(
            ['<html></html>'],
            'https://acme.com/careers',
            'acme.com',
            names,
        )
        expect(wikidata).toHaveBeenCalledWith(['acme.com'], names, 'Q9')
    })

    it('looks a subdomain up as its registrable domain, trying the subdomain first on Wikidata', async () => {
        site.mockResolvedValue(siteRead({ careersUrl: null }))
        await lookupCompanyProfile('https://careers.acme.co.uk/jobs', 'Acme')
        expect(site).toHaveBeenCalledWith(new URL('https://careers.acme.co.uk/jobs'), 'acme.co.uk')
        expect(dns).toHaveBeenCalledWith('acme.co.uk')
        expect(jobs).toHaveBeenCalledWith(expect.anything(), null, 'acme.co.uk', expect.anything())
        expect(wikidata).toHaveBeenCalledWith(
            ['careers.acme.co.uk', 'acme.co.uk'],
            expect.anything(),
            null,
        )
    })

    it('keeps a site on a hosting suffix as its own domain', async () => {
        await lookupCompanyProfile('https://acme.github.io', 'Acme')
        expect(dns).toHaveBeenCalledWith('acme.github.io')
    })

    it.each([
        ['https://www.linkedin.com/company/acme', 'LinkedIn'],
        ['github.com/acme', 'GitHub'],
        ['https://acme.notion.site', 'Notion'],
        ['https://boards.greenhouse.io/acme', 'Greenhouse'],
    ])('asks nothing for %s, a page on %s', async (url, platform) => {
        const profile = await lookupCompanyProfile(url, 'Acme')

        expect(profile).toMatchObject({ platform, site: null, wikidata: null, links: {} })
        expect(Object.values(profile!.sources)).toEqual(Array(6).fill('skipped'))
        for (const source of [site, dns, jobs, wikidata, sec, gleif])
            expect(source).not.toHaveBeenCalled()
    })

    it("still looks up a platform's own homepage", async () => {
        const profile = await lookupCompanyProfile('https://www.linkedin.com/', 'LinkedIn')
        expect(profile?.platform).toBeUndefined()
        expect(dns).toHaveBeenCalledWith('linkedin.com')
    })

    it("gives SEC Wikidata's tickers and label along with the names", async () => {
        wikidata.mockResolvedValue(wiki({ tickers: ['Nasdaq:ACME'] }))
        await lookupCompanyProfile('acme.com', 'Acme')
        expect(sec).toHaveBeenCalledWith(
            'acme.com',
            ['Nasdaq:ACME'],
            ['Acme Corporation', 'Acme', 'Acme Co', 'Acme, Inc.'],
        )
    })

    it('skips GLEIF with neither an LEI nor a legal name', async () => {
        site.mockResolvedValue(siteRead({ site: { ...SITE, legalName: null } }))
        const profile = await lookupCompanyProfile('acme.com', 'Acme')
        expect(gleif).not.toHaveBeenCalled()
        expect(profile?.sources.gleif).toBe('skipped')
    })

    it("gives GLEIF Wikidata's LEI and the legal names", async () => {
        wikidata.mockResolvedValue(wiki({ lei: 'LEI1' }))
        await lookupCompanyProfile('acme.com', 'Acme')
        expect(gleif).toHaveBeenCalledWith('LEI1', ['Acme, Inc.'])
    })

    it("skips the registries the site's switch turns off, asking them nothing", async () => {
        switchedOn.mockImplementation((name) => Promise.resolve(name === 'gleif'))
        const profile = await lookupCompanyProfile('https://acme.com', 'Acme')
        expect(profile?.sources).toMatchObject({
            wikidata: 'skipped',
            sec: 'skipped',
            gleif: 'none',
        })
        expect(wikidata).not.toHaveBeenCalled()
        expect(sec).not.toHaveBeenCalled()
        expect(gleif).toHaveBeenCalled()
    })

    it('records a failing source as an error and keeps the rest', async () => {
        site.mockRejectedValue(new Error('403'))
        wikidata.mockRejectedValue(new Error('timeout'))
        dns.mockResolvedValue({ emailProvider: 'Google Workspace', services: [] })
        const profile = await lookupCompanyProfile('acme.com', 'Acme')
        expect(profile?.sources).toEqual({
            site: 'error',
            dns: 'found',
            jobs: 'none',
            wikidata: 'error',
            sec: 'none',
            gleif: 'skipped',
        })
        expect(profile?.dns?.emailProvider).toBe('Google Workspace')
        expect(jobs).toHaveBeenCalledWith([], null, 'acme.com', ['Acme'])
    })

    it('reads a homepage with nothing to say as none', async () => {
        site.mockResolvedValue(siteRead({ site: null }))
        expect((await lookupCompanyProfile('acme.com', 'Acme'))?.sources.site).toBe('none')
    })

    it("prefers the site's own social links over Wikidata's", async () => {
        site.mockResolvedValue(siteRead({ links: { x: 'https://x.com/acme' } }))
        wikidata.mockResolvedValue({
            ...wiki(),
            links: { x: 'https://x.com/old_acme', github: 'https://github.com/acme' },
        })
        expect((await lookupCompanyProfile('acme.com', 'Acme'))?.links).toEqual({
            x: 'https://x.com/acme',
            github: 'https://github.com/acme',
        })
    })
})
