// The home page's company lookup with every host faked: what is asked, what is skipped, and
// that one source failing doesn't cost the rest. Wikidata is left unrouted (404, "not found"):
// the app's own wikidata.test.ts covers its matching, and the lookup runs that code unchanged.
// The ticker table is cached per module, so each test imports a fresh copy.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeWeb, fixture, fixtureJson, type Route } from '../../test/main/company/fakeWeb'

const DNS = 'https://cloudflare-dns.com/dns-query'
const SWITCH = '/config/v1/sources.json'
const TICKERS = '/data/sec/company_tickers.json'
const APPLE_FILER = 'https://data.sec.gov/submissions/CIK0000320193.json'
const GLEIF = 'https://api.gleif.org/api/v1/lei-records'
const GREENHOUSE = 'https://boards-api.greenhouse.io/v1/boards'

let lookupCompany: (typeof import('../.vitepress/theme/demo/lookup'))['lookupCompany']
beforeEach(async () => {
    vi.resetModules()
    ;({ lookupCompany } = await import('../.vitepress/theme/demo/lookup'))
})
afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

/** The web with SEC's ticker table up, so only a test about SEC failing sees its warning. */
const fakeSources = (routes: Record<string, Route> = {}) =>
    fakeWeb({ [TICKERS]: fixture('sec-tickers.json'), ...routes })

/** Silences console.warn for a test where a source fails, so it can assert the warning instead. */
const expectWarnings = () => vi.spyOn(console, 'warn').mockImplementation(() => {})

/** Cloudflare's JSON answers: record type 15 is MX, 16 is TXT, 5 is CNAME. */
const dns = (mx: string[], txt: string[], extra: { type: number; data: string }[] = []): Route => {
    return (_init, url) => {
        const [type, rows] = url.searchParams.get('type') === 'MX' ? [15, mx] : [16, txt]
        return {
            type: 'application/dns-json',
            body: JSON.stringify({
                Status: 0,
                Answer: [...extra, ...rows.map((data) => ({ type, data }))],
            }),
        }
    }
}

/** A Greenhouse board that names its owner, with the fixture's open roles. */
const greenhouse = (slug: string, owner: string): Record<string, Route> => ({
    [`${GREENHOUSE}/${slug}`]: { name: owner },
    [`${GREENHOUSE}/${slug}/departments`]: fixture('greenhouse-departments.json'),
})

async function profileOf(address: string) {
    const outcomes: Record<string, string> = {}
    const result = await lookupCompany(address, (source, outcome) => (outcomes[source] = outcome))
    if (result.kind !== 'profile') throw new Error(`Expected a profile, got ${result.kind}`)
    return { ...result, outcomes }
}

describe('what is looked up', () => {
    it('refuses text that is not a website, before any request', async () => {
        const web = fakeSources()
        expect(await lookupCompany('not a website')).toEqual({ kind: 'invalid' })
        expect(await lookupCompany('   ')).toEqual({ kind: 'invalid' })
        expect(web.requested).toEqual([])
    })

    it('refuses a page on a shared platform, naming it, before any request', async () => {
        const web = fakeSources()
        expect(await lookupCompany('https://www.linkedin.com/company/acme')).toEqual({
            kind: 'platform',
            platform: 'LinkedIn',
        })
        expect(web.requested).toEqual([])
    })

    it('asks about the registrable domain, not the subdomain typed', async () => {
        const web = fakeSources()
        const { host, name } = await profileOf('https://careers.acme-rockets.co.uk/jobs')
        expect(host).toBe('acme-rockets.co.uk')
        expect(name).toBe('Acme Rockets')
        expect(web.requested).toContain(`${DNS}?name=acme-rockets.co.uk&type=MX`)
    })

    // The page shows these with an <img>; the lookup itself still requests nothing from the site.
    it("offers the site's own icon addresses as the logo, the touch icon first", async () => {
        const web = fakeSources()
        expect((await profileOf('acme.com/about')).logos).toEqual([
            'https://acme.com/apple-touch-icon.png',
            'https://acme.com/favicon.ico',
        ])
        expect(web.requested.filter((url) => url.startsWith('https://acme.com'))).toEqual([])
    })
})

describe('DNS over HTTPS', () => {
    it('joins a TXT record split into quoted chunks, and takes one with no quotes', async () => {
        const web = fakeSources({
            [`${DNS}?*`]: dns(
                ['10 aspmx.l.google.com.'],
                [
                    // Only the joined text names Salesforce.
                    '"v=spf1 include:_spf.sales" "force.com ~all"',
                    '"atlassian-domain-verification=abc"',
                    'slack-domain-verification=xyz',
                ],
            ),
        })
        const { profile, outcomes } = await profileOf('acme.com')
        expect(profile.dns).toEqual({
            emailProvider: 'Google Workspace',
            services: ['Atlassian', 'Salesforce', 'Slack'],
        })
        expect(outcomes.dns).toBe('found')
        expect(web.headersOf(`${DNS}?name=acme.com&type=MX`)).toEqual({
            accept: 'application/dns-json',
        })
    })

    it('reads only rows of the type asked for, not a CNAME listed on the way', async () => {
        fakeSources({
            [`${DNS}?*`]: dns(
                ['5 acme-com.mail.protection.outlook.com.'],
                [],
                // Read as records, these would outrank the real MX and name a tool.
                [
                    { type: 5, data: '1 aspmx.l.google.com.' },
                    { type: 5, data: 'slack-domain-verification=xyz' },
                ],
            ),
        })
        expect((await profileOf('acme.com')).profile.dns).toEqual({
            emailProvider: 'Microsoft 365',
            services: [],
        })
    })

    it('reads a domain with no records as nothing found', async () => {
        fakeSources({ [`${DNS}?*`]: dns([], []) })
        const { profile, outcomes } = await profileOf('acme.com')
        expect(profile.dns).toBeNull()
        expect(outcomes.dns).toBe('none')
    })
})

describe('sources', () => {
    it('reports each source once, and never reads the company site', async () => {
        const web = fakeSources({ [`${DNS}?*`]: dns(['10 aspmx.l.google.com.'], []) })
        const { profile, outcomes } = await profileOf('acme.com')
        expect(Object.keys(outcomes).sort()).toEqual(['dns', 'gleif', 'jobs', 'sec', 'wikidata'])
        expect(profile.sources.site).toBe('skipped')
        expect(profile.site).toBeNull()
        const hosts = web.requested.map((url) => new URL(url, 'https://two-weeks.net').hostname)
        expect(hosts.filter((host) => host.endsWith('acme.com'))).toEqual([])
    })

    it('keeps what the other sources found when one fails', async () => {
        const warn = expectWarnings()
        fakeSources({
            [`${DNS}?*`]: { status: 500, body: 'down' },
            ...greenhouse('acme', 'Acme, Inc.'),
        })
        const { profile, outcomes } = await profileOf('acme.com')
        expect(outcomes).toMatchObject({ dns: 'error', jobs: 'found', wikidata: 'none' })
        expect(profile.sources).toMatchObject({ dns: 'error', jobs: 'found' })
        expect(profile.dns).toBeNull()
        expect(profile.jobs).toMatchObject({ provider: 'greenhouse' })
        expect(profile.jobs?.count).toBeGreaterThan(0)
        expect(warn).toHaveBeenCalledWith(
            '[profile] a source failed:',
            expect.objectContaining({ message: `${DNS}?name=acme.com&type=MX: 500` }),
        )
    })

    it('takes a guessed Greenhouse board only when it names this company', async () => {
        fakeSources(greenhouse('acme', 'Acme Staffing Partners'))
        const { profile, outcomes } = await profileOf('acme.com')
        expect(profile.jobs).toBeNull()
        expect(outcomes.jobs).toBe('none')
    })

    it('reports SEC as failed when this site has no ticker table', async () => {
        const warn = expectWarnings()
        fakeWeb()
        expect((await profileOf('apple.com')).outcomes.sec).toBe('error')
        expect(warn).toHaveBeenCalledWith(
            '[profile] a source failed:',
            expect.objectContaining({ message: 'No SEC ticker table on this site' }),
        )
    })

    it('skips GLEIF with no identifier or legal name to match', async () => {
        const web = fakeSources({ [TICKERS]: fixture('sec-tickers.json') })
        const { outcomes } = await profileOf('acme.com')
        expect(outcomes.gleif).toBe('skipped')
        expect(web.requested.filter((url) => url.startsWith(GLEIF))).toEqual([])
    })
})

describe('registries', () => {
    const appleFiling = (website: string) => ({
        ...(fixtureJson('sec-submissions.json') as object),
        website,
    })
    const apple = (website: string): Record<string, Route> => ({
        [TICKERS]: fixture('sec-tickers.json'),
        [APPLE_FILER]: appleFiling(website),
        [`${GLEIF}?*`]: { data: [(fixtureJson('gleif-record.json') as { data: unknown }).data] },
    })

    it('matches SEC by name when the filing names this site, then GLEIF by legal name', async () => {
        const web = fakeSources(apple('https://www.apple.com'))
        const { profile, outcomes, name } = await profileOf('apple.com')
        expect(outcomes).toMatchObject({ sec: 'found', gleif: 'found' })
        expect(profile.sec).toMatchObject({ cik: '0000320193', name: 'Apple Inc.' })
        expect(profile.gleif?.lei).toBe('HWUPKR0MPOU8FGXBT394')
        expect(name).toBe('Apple Inc.')
        const gleifAsked = web.requested.find((url) => url.startsWith(GLEIF))
        expect(new URL(gleifAsked!).searchParams.get('filter[entity.legalName]')).toBe('Apple Inc.')
    })

    it('refuses a name match whose filing names another site', async () => {
        fakeSources(apple('https://www.apple-records.example'))
        const { profile, outcomes } = await profileOf('apple.com')
        expect(profile.sec).toBeNull()
        expect(outcomes).toMatchObject({ sec: 'none', gleif: 'skipped' })
    })

    it('fetches the ticker table once across lookups', async () => {
        const web = fakeSources(apple('https://www.apple.com'))
        await profileOf('apple.com')
        await profileOf('apple.com')
        expect(web.requested.filter((url) => url === TICKERS)).toHaveLength(1)
    })

    it('tries the ticker table again after a failed load', async () => {
        const warn = expectWarnings()
        const web = fakeWeb()
        expect((await profileOf('apple.com')).outcomes.sec).toBe('error')
        expect(warn).toHaveBeenCalledWith(
            '[profile] a source failed:',
            expect.objectContaining({ message: 'No SEC ticker table on this site' }),
        )
        Object.assign(web.routes, apple('https://www.apple.com'))
        expect((await profileOf('apple.com')).outcomes.sec).toBe('found')
    })
})

describe('the published switch', () => {
    const off = (...names: string[]) => ({
        sources: Object.fromEntries(names.map((name) => [name, { enabled: false }])),
    })

    it('never asks a registry it turns off, and reports it skipped', async () => {
        const web = fakeSources({
            [SWITCH]: off('wikidata', 'sec', 'gleif'),
            [TICKERS]: fixture('sec-tickers.json'),
            [`${DNS}?*`]: dns(['10 aspmx.l.google.com.'], []),
        })
        const { profile, outcomes } = await profileOf('apple.com')
        expect(outcomes).toMatchObject({ wikidata: 'skipped', sec: 'skipped', gleif: 'skipped' })
        expect(profile.sources).toMatchObject({ wikidata: 'skipped', sec: 'skipped' })
        const asked = web.requested.join('\n')
        expect(asked).not.toMatch(/wikidata\.org|wikipedia\.org|sec\.gov|gleif\.org/)
        expect(asked).not.toContain(TICKERS)
        // The sources it doesn't cover still run.
        expect(outcomes.dns).toBe('found')
    })

    it('turns off only the source named', async () => {
        const web = fakeSources({ [SWITCH]: off('sec'), [TICKERS]: fixture('sec-tickers.json') })
        const { outcomes } = await profileOf('acme.com')
        expect(outcomes).toMatchObject({ sec: 'skipped', wikidata: 'none' })
        expect(web.requested.some((url) => url.includes('wikidata.org'))).toBe(true)
    })

    it('leaves every source on when the switch cannot be read', async () => {
        fakeSources({
            [SWITCH]: { status: 500, body: 'down' },
            [TICKERS]: fixture('sec-tickers.json'),
        })
        expect((await profileOf('acme.com')).outcomes).toMatchObject({
            wikidata: 'none',
            sec: 'none',
        })
    })
})
