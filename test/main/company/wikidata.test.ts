// readWikidata against an in-memory Wikidata: which item is the company, and how its claims
// become facts.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readWikidata } from '../../../src/main/company/wikidata'
import { fakeWeb, type Reply } from './fakeWeb'

afterEach(() => vi.unstubAllGlobals())

type Snak = { datavalue: { value: unknown } }
type ClaimSpec = { value: unknown; rank?: string; qualifiers?: Record<string, Snak[]> }
type ItemSpec = {
    label?: string
    mulLabel?: string
    description?: string
    claims?: Record<string, ClaimSpec[]>
    enwiki?: string
}

const ref = (id: string): ClaimSpec => ({ value: { id } })
const text = (value: string): ClaimSpec => ({ value })
const time = (value: string, precision: number) => ({ time: value, precision })
const snak = (value: unknown): Snak => ({ datavalue: { value } })

function entity(id: string, spec: ItemSpec) {
    const claims = Object.fromEntries(
        Object.entries(spec.claims ?? {}).map(([property, list]) => [
            property,
            list.map((c) => ({
                mainsnak: { snaktype: 'value', datavalue: { value: c.value } },
                rank: c.rank ?? 'normal',
                qualifiers: c.qualifiers,
            })),
        ]),
    )
    return {
        id,
        labels: {
            ...(spec.label ? { en: { value: spec.label } } : {}),
            ...(spec.mulLabel ? { mul: { value: spec.mulLabel } } : {}),
        },
        descriptions: spec.description ? { en: { value: spec.description } } : {},
        claims,
        sitelinks: spec.enwiki ? { enwiki: { title: spec.enwiki } } : {},
    }
}

const json = (value: unknown): Reply => ({ type: 'application/json', body: JSON.stringify(value) })

/** Wikidata's query service, entity API and search, and Wikipedia's summaries. `sites` maps a
 *  host to the items whose website is on it. */
function fakeWikidata(options: {
    items: Record<string, ItemSpec>
    sites?: Record<string, string[]>
    search?: Record<string, string[]>
    summaries?: Record<string, string>
}) {
    return fakeWeb({
        'https://query.wikidata.org/sparql?*': (_init, url) => {
            const query = url.searchParams.get('query') ?? ''
            const host = Object.keys(options.sites ?? {}).find((h) => query.includes(`//${h}>`))
            const limit = Number(query.match(/LIMIT (\d+)/)?.[1] ?? Infinity)
            const ids = (host ? options.sites![host]! : []).slice(0, limit)
            return json({
                results: {
                    // A full uri passes through, for results that aren't an item.
                    bindings: ids.map((id) => ({
                        item: {
                            value: id.includes('/') ? id : `http://www.wikidata.org/entity/${id}`,
                        },
                    })),
                },
            })
        },
        'https://www.wikidata.org/w/api.php?*': (_init, url) => {
            if (url.searchParams.get('action') === 'wbsearchentities') {
                const ids = options.search?.[url.searchParams.get('search') ?? ''] ?? []
                return json({ search: ids.map((id) => ({ id })) })
            }
            const ids = (url.searchParams.get('ids') ?? '').split('|')
            return json({
                entities: Object.fromEntries(
                    ids.map((id) => {
                        const spec = options.items[id]
                        return [id, spec ? entity(id, spec) : { id, missing: '' }]
                    }),
                ),
            })
        },
        'https://en.wikipedia.org/api/rest_v1/page/summary/*': (_init, url) => {
            const title = decodeURIComponent(url.pathname.split('/').pop()!)
            const extract = options.summaries?.[title]
            return extract ? json({ extract }) : { status: 404, body: '' }
        },
    })
}

const COMPANY_FACT = { P452: [ref('Q100')] }
const LABELS: Record<string, ItemSpec> = {
    Q100: { label: 'aerospace' },
    Q101: { label: 'rocketry' },
    Q200: { label: 'Phoenix' },
    Q201: { label: 'United States' },
    Q300: { label: 'Acme Holdings' },
    Q400: { label: 'Nasdaq' },
    Q500: { label: 'Wile E. Coyote' },
    Q501: { label: 'Road Runner' },
    Q600: { label: 'Delaware corporation' },
}

const read = (knownId: string | null = null, names = ['Acme']) =>
    readWikidata(['acme.com'], names, knownId)

describe('reading an item', () => {
    it('turns the claims into facts, links and a summary', async () => {
        fakeWikidata({
            sites: { 'acme.com': ['Q1'] },
            items: {
                ...LABELS,
                Q1: {
                    label: 'Acme Corporation',
                    description: 'American rocket maker',
                    enwiki: 'Acme Corporation',
                    claims: {
                        P452: [ref('Q100'), ref('Q101')],
                        P571: [{ value: time('+1949-03-01T00:00:00Z', 11) }],
                        P159: [ref('Q200')],
                        P17: [ref('Q201')],
                        P1128: [
                            {
                                value: { amount: '+5000' },
                                qualifiers: { P585: [snak(time('+2020-00-00T00:00:00Z', 9))] },
                            },
                            {
                                value: { amount: '+8000' },
                                qualifiers: { P585: [snak(time('+2023-00-00T00:00:00Z', 9))] },
                            },
                        ],
                        P749: [ref('Q300')],
                        P414: [{ value: { id: 'Q400' }, qualifiers: { P249: [snak('ACME')] } }],
                        P169: [ref('Q500')],
                        P1454: [ref('Q600')],
                        P1278: [text('549300ACME000000000')],
                        P4264: [text('acme-corp')],
                        P2002: [text('acme')],
                        P2037: [text('acme')],
                    },
                },
            },
            summaries: { Acme_Corporation: 'Acme Corporation makes rockets.' },
        })
        expect(await read()).toEqual({
            links: {
                linkedin: 'https://www.linkedin.com/company/acme-corp',
                x: 'https://x.com/acme',
                github: 'https://github.com/acme',
                wikipedia: 'https://en.wikipedia.org/wiki/Acme_Corporation',
            },
            profile: {
                id: 'Q1',
                label: 'Acme Corporation',
                description: 'American rocket maker',
                industries: ['aerospace', 'rocketry'],
                founded: '1949-03-01',
                headquarters: 'Phoenix',
                country: 'United States',
                employees: 8000,
                employeesAsOf: '2023',
                parent: 'Acme Holdings',
                tickers: ['Nasdaq:ACME'],
                ceo: 'Wile E. Coyote',
                legalForm: 'Delaware corporation',
                lei: '549300ACME000000000',
                wikipediaUrl: 'https://en.wikipedia.org/wiki/Acme_Corporation',
                summary: 'Acme Corporation makes rockets.',
            },
        })
    })

    it.each([
        [11, '1949-03-01'],
        [10, '1949-03'],
        [9, '1949'],
        [8, null],
    ])('reads a founding date at precision %i as %s', async (precision, founded) => {
        fakeWikidata({
            sites: { 'acme.com': ['Q1'] },
            items: {
                ...LABELS,
                Q1: {
                    claims: {
                        ...COMPANY_FACT,
                        P571: [{ value: time('+1949-03-01T00:00:00Z', precision) }],
                    },
                },
            },
        })
        expect((await read())?.profile.founded).toBe(founded)
    })

    it.each([
        ['P4264', 'linkedin', 'https://www.linkedin.com/company/acme'],
        ['P2002', 'x', 'https://x.com/acme'],
        ['P2013', 'facebook', 'https://www.facebook.com/acme'],
        ['P2003', 'instagram', 'https://www.instagram.com/acme'],
        ['P2397', 'youtube', 'https://www.youtube.com/channel/acme'],
        ['P2037', 'github', 'https://github.com/acme'],
        ['P2088', 'crunchbase', 'https://www.crunchbase.com/organization/acme'],
    ])('reads %s as the %s profile', async (property, network, url) => {
        fakeWikidata({
            sites: { 'acme.com': ['Q1'] },
            items: { ...LABELS, Q1: { claims: { ...COMPANY_FACT, [property]: [text('acme')] } } },
        })
        expect((await read())?.links).toEqual({ [network]: url })
    })

    it('reads a founding date before the common era as none, not a year AD', async () => {
        fakeWikidata({
            sites: { 'acme.com': ['Q1'] },
            items: {
                ...LABELS,
                Q1: {
                    claims: {
                        ...COMPANY_FACT,
                        P571: [{ value: time('-0500-01-01T00:00:00Z', 9) }],
                    },
                },
            },
        })
        expect((await read())?.profile.founded).toBeNull()
    })

    it('skips ended and deprecated claims, and prefers a preferred one', async () => {
        fakeWikidata({
            sites: { 'acme.com': ['Q1'] },
            items: {
                ...LABELS,
                Q1: {
                    claims: {
                        ...COMPANY_FACT,
                        P169: [
                            {
                                value: { id: 'Q500' },
                                qualifiers: { P582: [snak(time('+2020-00-00T00:00:00Z', 9))] },
                            },
                            ref('Q501'),
                        ],
                        P159: [
                            { value: { id: 'Q200' }, rank: 'deprecated' },
                            { value: { id: 'Q201' }, rank: 'normal' },
                        ],
                        P749: [ref('Q300'), { value: { id: 'Q201' }, rank: 'preferred' }],
                    },
                },
            },
        })
        expect((await read())?.profile).toMatchObject({
            ceo: 'Road Runner',
            headquarters: 'United States',
            parent: 'United States',
        })
    })

    it("uses the language-neutral label when there's no English one", async () => {
        fakeWikidata({
            sites: { 'acme.com': ['Q1'] },
            items: {
                Q100: { mulLabel: 'aerospace' },
                Q1: { mulLabel: 'Acme', claims: COMPANY_FACT },
            },
        })
        expect((await read())?.profile).toMatchObject({ label: 'Acme', industries: ['aerospace'] })
    })

    it('caps the Wikipedia summary', async () => {
        fakeWikidata({
            sites: { 'acme.com': ['Q1'] },
            items: { ...LABELS, Q1: { enwiki: 'Acme', claims: COMPANY_FACT } },
            summaries: { Acme: 'x'.repeat(5000) },
        })
        const summary = (await read())?.profile.summary ?? ''
        expect(summary).toHaveLength(1200)
        expect(summary.endsWith('…')).toBe(true)
    })
})

describe('finding the company', () => {
    it('finds Microsoft on microsoft.com, not a studio it owns that lists the same site', async () => {
        // The real candidates for microsoft.com (sc-158), with Microsoft last.
        const products = [
            'Q265039',
            'Q736141',
            'Q3857028',
            'Q1314677',
            'Q1064344',
            'Q1185139',
            'Q1148740',
            'Q7663554',
        ]
        fakeWikidata({
            sites: { 'microsoft.com': ['Q978096', ...products, 'Q2283'] },
            items: {
                ...LABELS,
                ...Object.fromEntries(
                    products.map((id) => [id, { claims: { P178: [ref('Q2283')] } }]),
                ),
                Q978096: {
                    label: 'BigPark',
                    description: 'Defunct video game developer',
                    enwiki: 'BigPark',
                    claims: { ...COMPANY_FACT, P127: [ref('Q2283')], P2088: [text('bigpark')] },
                },
                Q2283: {
                    label: 'Microsoft',
                    description: 'American multinational technology corporation',
                    enwiki: 'Microsoft',
                    claims: { ...COMPANY_FACT, P2088: [text('microsoft')] },
                },
            },
            summaries: { Microsoft: 'Microsoft Corporation is an American technology company.' },
        })

        const hit = await readWikidata(['microsoft.com'], ['Microsoft'], null)

        expect(hit?.profile).toMatchObject({
            id: 'Q2283',
            description: 'American multinational technology corporation',
            summary: 'Microsoft Corporation is an American technology company.',
        })
        expect(hit?.links.crunchbase).toBe('https://www.crunchbase.com/organization/microsoft')
        expect(hit?.links.wikipedia).toBe('https://en.wikipedia.org/wiki/Microsoft')
    })

    it('takes the narrowest host that has an item', async () => {
        fakeWikidata({
            sites: { 'aws.acme.com': ['Q2'], 'acme.com': ['Q1'] },
            items: {
                ...LABELS,
                Q1: { label: 'Acme', claims: COMPANY_FACT },
                Q2: { label: 'Acme Cloud', claims: COMPANY_FACT },
            },
        })
        const hit = await readWikidata(['aws.acme.com', 'acme.com'], ['Acme Cloud'], null)
        expect(hit?.profile.id).toBe('Q2')
    })

    it('falls back to the registrable domain when the subdomain has no item', async () => {
        fakeWikidata({
            sites: { 'acme.com': ['Q1'] },
            items: { ...LABELS, Q1: { label: 'Acme', claims: COMPANY_FACT } },
        })
        const hit = await readWikidata(['careers.acme.com', 'acme.com'], ['Acme'], null)
        expect(hit?.profile.id).toBe('Q1')
    })

    it('is the company, not a product on the same site', async () => {
        fakeWikidata({
            sites: { 'acme.com': ['Q2', 'Q1'] },
            items: {
                ...LABELS,
                Q1: { label: 'Acme Inc', claims: COMPANY_FACT },
                Q2: { label: 'Acme App' },
            },
        })
        expect((await read())?.profile.id).toBe('Q1')
    })

    it("ignores a product's own company facts when its maker is also a match", async () => {
        fakeWikidata({
            sites: { 'acme.com': ['Q2', 'Q1'] },
            items: {
                ...LABELS,
                Q1: { claims: COMPANY_FACT },
                Q2: { claims: { P112: [ref('Q500')], P178: [ref('Q1')] } },
            },
        })
        expect((await read())?.profile.id).toBe('Q1')
    })

    it('follows a product to the company that makes it', async () => {
        fakeWikidata({
            sites: { 'acme.com': ['Q2'] },
            items: {
                ...LABELS,
                Q1: { claims: COMPANY_FACT },
                Q2: { claims: { P178: [ref('Q1')] } },
            },
        })
        expect((await read())?.profile.id).toBe('Q1')
    })

    it('reads only results that end in an item id', async () => {
        fakeWikidata({
            sites: { 'acme.com': ['http://www.wikidata.org/entity/statement/Q1-abc', 'Q2'] },
            items: { ...LABELS, Q1: { claims: COMPANY_FACT }, Q2: { claims: COMPANY_FACT } },
        })
        expect((await read())?.profile.id).toBe('Q2')
    })

    it('gives up on two unrelated companies sharing the site', async () => {
        fakeWikidata({
            sites: { 'acme.com': ['Q1', 'Q3'] },
            items: { ...LABELS, Q1: { claims: COMPANY_FACT }, Q3: { claims: COMPANY_FACT } },
        })
        expect(await read()).toBeNull()
    })

    it('uses an id from the site without searching', async () => {
        const web = fakeWikidata({
            items: { ...LABELS, Q9: { label: 'Acme', claims: COMPANY_FACT } },
        })
        expect((await read('Q9'))?.profile.id).toBe('Q9')
        expect(
            web.requested.some((url) => url.includes('sparql') || url.includes('wbsearch')),
        ).toBe(false)
    })

    it('falls back to a name search, kept only for a hit on this site', async () => {
        fakeWikidata({
            search: { Acme: ['Q7', 'Q8'] },
            items: {
                ...LABELS,
                Q7: { claims: { ...COMPANY_FACT, P856: [text('https://acme-bakery.com')] } },
                Q8: { claims: { ...COMPANY_FACT, P856: [text('https://www.acme.com/en-us')] } },
            },
        })
        expect((await read())?.profile.id).toBe('Q8')
    })

    it('reads a namesake on another site as no match', async () => {
        fakeWikidata({
            search: { Acme: ['Q7'] },
            items: {
                ...LABELS,
                Q7: { claims: { ...COMPANY_FACT, P856: [text('https://acme-bakery.com')] } },
            },
        })
        expect(await read()).toBeNull()
    })
})
