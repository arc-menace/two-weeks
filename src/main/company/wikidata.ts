// Wikidata knows industry, founding, headquarters, headcount, parent and listings for most
// notable companies, and links the Wikipedia article. Matched by the company's website (P856),
// so a name shared by two companies can't pick the wrong one.
import type { SocialLinks, SocialNetwork, WikidataProfile } from '../../shared/companyProfile'
import { getJson } from './request'
import { isObj, list, onHost, str, type Obj } from './values'

const API = 'https://www.wikidata.org/w/api.php'
const SUMMARY_MAX_CHARS = 1200

const P = {
    website: 'P856',
    industry: 'P452',
    inception: 'P571',
    headquarters: 'P159',
    country: 'P17',
    employees: 'P1128',
    pointInTime: 'P585',
    parent: 'P749',
    exchange: 'P414',
    ticker: 'P249',
    ceo: 'P169',
    legalForm: 'P1454',
    lei: 'P1278',
    endTime: 'P582',
} as const

// Claims only a company tends to have: industry, headquarters, headcount, founder, CEO, legal
// form, listing.
const ORG_FACTS = ['P452', 'P159', 'P1128', 'P112', 'P169', 'P1454', 'P414']
// Developer, owner, operator, manufacturer: from a product to the company behind it.
const OWNED_BY = ['P178', 'P127', 'P137', 'P176']

const SOCIAL_IDS: [string, SocialNetwork, (id: string) => string][] = [
    ['P4264', 'linkedin', (id) => `https://www.linkedin.com/company/${id}`],
    ['P2002', 'x', (id) => `https://x.com/${id}`],
    ['P2013', 'facebook', (id) => `https://www.facebook.com/${id}`],
    ['P2003', 'instagram', (id) => `https://www.instagram.com/${id}`],
    ['P2397', 'youtube', (id) => `https://www.youtube.com/channel/${id}`],
    ['P2037', 'github', (id) => `https://github.com/${id}`],
    ['P2088', 'crunchbase', (id) => `https://www.crunchbase.com/organization/${id}`],
]

const api = (params: Record<string, string>) =>
    getJson(`${API}?${new URLSearchParams({ ...params, format: 'json', origin: '*' }).toString()}`)

type Claim = Obj & { mainsnak: Obj; rank: string; qualifiers?: Record<string, Obj[]> }

/** The claims Wikidata itself would show: preferred ones if any, else normal, never deprecated.
 *  A claim with an end time (a former CEO, an old headquarters) loses to one without. */
function best(entity: Obj, property: string): Claim[] {
    const claims = isObj(entity.claims) ? list(entity.claims[property]) : []
    const live = claims.filter(
        (c): c is Claim =>
            isObj(c) &&
            isObj(c.mainsnak) &&
            c.rank !== 'deprecated' &&
            c.mainsnak.snaktype === 'value',
    )
    const current = live.filter((c) => !c.qualifiers?.[P.endTime])
    const pool = current.length ? current : live
    const preferred = pool.filter((c) => c.rank === 'preferred')
    return preferred.length ? preferred : pool
}

const value = (snak: Obj): unknown => (isObj(snak.datavalue) ? snak.datavalue.value : null)
const itemId = (snak: Obj) => {
    const v = value(snak)
    return isObj(v) && typeof v.id === 'string' ? v.id : null
}
const strings = (entity: Obj, property: string) =>
    best(entity, property).flatMap((c) => str(value(c.mainsnak)) ?? [])

/** '+2010-00-00T00:00:00Z' at precision 9 -> '2010'. */
function timeText(snak: Obj): string | null {
    const v = value(snak)
    if (!isObj(v) || typeof v.time !== 'string') return null
    const m = v.time.match(/^\+?(\d{4})-(\d{2})-(\d{2})/)
    if (!m) return null
    const precision = typeof v.precision === 'number' ? v.precision : 9
    if (precision >= 11) return `${m[1]}-${m[2]}-${m[3]}`
    if (precision === 10) return `${m[1]}-${m[2]}`
    return precision === 9 ? m[1]! : null
}

/** The headcount with the latest point in time. */
function employees(entity: Obj): { count: number; asOf: string | null } | null {
    const counts = best(entity, P.employees).flatMap((c) => {
        const v = value(c.mainsnak)
        const amount = isObj(v) ? Number(v.amount) : NaN
        if (!Number.isFinite(amount)) return []
        const when = c.qualifiers?.[P.pointInTime]?.[0]
        return [{ count: amount, asOf: when ? timeText(when) : null }]
    })
    return counts.sort((a, b) => (b.asOf ?? '').localeCompare(a.asOf ?? ''))[0] ?? null
}

/** The most ids wbgetentities takes at once. */
const MAX_ENTITIES = 50

async function getEntities(ids: string[], props: string): Promise<Record<string, Obj>> {
    if (!ids.length) return {}
    const data = await api({
        action: 'wbgetentities',
        ids: ids.slice(0, MAX_ENTITIES).join('|'),
        props,
        // 'mul' holds a label shared by every language, which newer items use instead of 'en'.
        languages: 'en|mul',
        sitefilter: 'enwiki',
    })
    return isObj(data) && isObj(data.entities) ? (data.entities as Record<string, Obj>) : {}
}

const enLabel = (entity: Obj | undefined, key: 'labels' | 'descriptions' = 'labels') => {
    const values = entity && isObj(entity[key]) ? entity[key] : null
    if (!values) return null
    const label = isObj(values.en) ? values.en : values.mul
    return isObj(label) ? str(label.value) : null
}

const has = (entity: Obj | undefined, property: string) =>
    Boolean(entity && isObj(entity.claims) && list(entity.claims[property]).length)

/** An item with company facts, rather than a product or website that shares its url. Read off
 *  the claims, since walking P31's subclass tree in SPARQL takes 10s+. */
const isCompany = (entity: Obj | undefined) => ORG_FACTS.some((property) => has(entity, property))

/** The one company among these items, or the one company their products belong to (discord.com
 *  is the app's website on Wikidata; its developer is the company). Null when it's ambiguous. */
async function pickCompany(ids: string[]): Promise<string | null> {
    const entities = await getEntities(ids, 'claims')
    const ownersOf = (id: string) =>
        OWNED_BY.flatMap((property) =>
            best(entities[id] ?? {}, property).flatMap((c) => itemId(c.mainsnak) ?? []),
        )
    // A product can carry company facts too (a founder, an industry); one owned by another
    // candidate is that candidate's product.
    const companies = ids
        .filter((id) => isCompany(entities[id]))
        .filter((id, _, all) => !ownersOf(id).some((owner) => all.includes(owner)))
    if (companies.length) return companies.length === 1 ? companies[0]! : null
    const owners = [...new Set(ids.flatMap(ownersOf))]
    const ownerEntities = await getEntities(owners, 'claims')
    const ownerCompanies = owners.filter((id) => isCompany(ownerEntities[id]))
    return ownerCompanies.length === 1 ? ownerCompanies[0]! : null
}

/** Items whose official website is this host, http or https, with or without www and a trailing
 *  slash: those are separate IRIs to the query service. All of them, not a few: results come in
 *  no order, and microsoft.com's ten (products, a studio it bought) left out Microsoft. */
async function byWebsite(host: string): Promise<string | null> {
    const variants = ['https', 'http'].flatMap((scheme) =>
        ['', 'www.'].flatMap((www) => [
            `<${scheme}://${www}${host}>`,
            `<${scheme}://${www}${host}/>`,
        ]),
    )
    const query = `SELECT DISTINCT ?item WHERE { VALUES ?site { ${variants.join(' ')} } ?item wdt:${P.website} ?site } LIMIT ${MAX_ENTITIES}`
    const data = await getJson(
        `https://query.wikidata.org/sparql?${new URLSearchParams({ query, format: 'json' }).toString()}`,
        { headers: { accept: 'application/sparql-results+json' } },
    )
    const bindings = isObj(data) && isObj(data.results) ? list(data.results.bindings) : []
    const ids = bindings.flatMap((b) => {
        const uri = isObj(b) && isObj(b.item) ? str(b.item.value) : null
        return uri?.match(/Q\d+$/)?.[0] ?? []
    })
    return ids.length ? pickCompany(ids) : null
}

/** A name search, kept only when the hit's website is this host. Catches items whose P856 is a
 *  deeper url ("https://acme.com/en-us") that the exact query misses. */
async function byName(host: string, names: string[]): Promise<string | null> {
    for (const name of names) {
        const data = await api({
            action: 'wbsearchentities',
            search: name,
            language: 'en',
            type: 'item',
            limit: '7',
        })
        const ids = (isObj(data) ? list(data.search) : []).flatMap((hit) =>
            isObj(hit) && typeof hit.id === 'string' ? [hit.id] : [],
        )
        const entities = await getEntities(ids, 'claims')
        const matches = ids.filter((id) =>
            strings(entities[id] ?? {}, P.website).some((site) => onHost(site, host)),
        )
        const match = matches.length ? await pickCompany(matches) : null
        if (match) return match
    }
    return null
}

async function wikipediaSummary(title: string): Promise<string | null> {
    const data = await getJson(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`,
    )
    const extract = isObj(data) ? str(data.extract) : null
    if (!extract) return null
    return extract.length > SUMMARY_MAX_CHARS
        ? `${extract.slice(0, SUMMARY_MAX_CHARS - 1)}…`
        : extract
}

export type WikidataRead = { profile: WikidataProfile; links: SocialLinks }

/** `hosts` narrowest first: "aws.amazon.com" is AWS before amazon.com is Amazon. The name
 *  search accepts any of them, or their subdomains. */
export async function readWikidata(
    hosts: string[],
    names: string[],
    knownId: string | null,
): Promise<WikidataRead | null> {
    let id = knownId
    for (const host of hosts) id ??= await byWebsite(host)
    id ??= await byName(hosts.at(-1)!, names)
    if (!id) return null

    const entity = (await getEntities([id], 'labels|descriptions|claims|sitelinks'))[id]
    if (!entity || entity.missing !== undefined) return null

    const refs = (property: string) =>
        best(entity, property).flatMap((c) => itemId(c.mainsnak) ?? [])
    const exchanges = best(entity, P.exchange).flatMap((c) => {
        const exchange = itemId(c.mainsnak)
        const ticker = c.qualifiers?.[P.ticker]?.[0]
        return exchange ? [{ exchange, ticker: ticker ? str(value(ticker)) : null }] : []
    })
    const referenced = [
        ...refs(P.industry),
        ...refs(P.headquarters),
        ...refs(P.country),
        ...refs(P.parent),
        ...refs(P.ceo),
        ...refs(P.legalForm),
        ...exchanges.map((e) => e.exchange),
    ]
    const labels = await getEntities([...new Set(referenced)], 'labels')
    const labelOf = (ref: string | undefined) => (ref ? enLabel(labels[ref]) : null)

    const sitelinks =
        isObj(entity.sitelinks) && isObj(entity.sitelinks.enwiki) ? entity.sitelinks.enwiki : null
    const title = sitelinks ? str(sitelinks.title) : null
    const headcount = employees(entity)
    const inception = best(entity, P.inception)[0]

    const links: SocialLinks = {}
    for (const [property, network, toUrl] of SOCIAL_IDS) {
        const handle = strings(entity, property)[0]
        if (handle) links[network] = toUrl(handle)
    }
    if (title)
        links.wikipedia = `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`

    return {
        links,
        profile: {
            id,
            label: enLabel(entity),
            description: enLabel(entity, 'descriptions'),
            industries: refs(P.industry)
                .flatMap((ref) => labelOf(ref) ?? [])
                .slice(0, 4),
            founded: inception ? timeText(inception.mainsnak) : null,
            headquarters: labelOf(refs(P.headquarters)[0]),
            country: labelOf(refs(P.country)[0]),
            employees: headcount?.count ?? null,
            employeesAsOf: headcount?.asOf?.slice(0, 4) ?? null,
            parent: labelOf(refs(P.parent)[0]),
            tickers: exchanges.flatMap(({ exchange, ticker }) => {
                const name = labelOf(exchange)
                return ticker ? [name ? `${name}:${ticker}` : ticker] : []
            }),
            ceo: labelOf(refs(P.ceo)[0]),
            legalForm: labelOf(refs(P.legalForm)[0]),
            lei: strings(entity, P.lei)[0] ?? null,
            wikipediaUrl: links.wikipedia ?? null,
            summary: title ? await wikipediaSummary(title).catch(() => null) : null,
        },
    }
}
