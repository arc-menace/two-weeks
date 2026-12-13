// The home page's company lookup: the app's profile sources (src/main/company), run from the
// visitor's browser. The order follows the app's profile.ts, minus what a page can't do: the
// company's own pages are never read, DNS goes over HTTPS, and the SEC table is this site's copy.
import { getDomain } from 'tldts'
import { dnsProfile, type MxRecord } from '../../../../src/main/company/dnsRecords'
import { readGleif } from '../../../../src/main/company/gleif'
import { findJobs } from '../../../../src/main/company/jobBoards'
import { getJson } from '../../../../src/main/company/request'
import {
    filerUrl,
    findFiler,
    secProfile,
    tickerRows,
    type TickerRow,
} from '../../../../src/main/company/secRecords'
import { bareHost, isObj, list, runSource, str } from '../../../../src/main/company/values'
import { readWikidata } from '../../../../src/main/company/wikidata'
import { nameFromHost } from '../../../../src/shared/companyHost'
import { companyPlatformOf } from '../../../../src/shared/companyPlatform'
import {
    PROFILE_VERSION,
    type CompanyProfile,
    type DnsProfile,
    type ProfileSource,
    type SecProfile,
    type SourceOutcome,
} from '../../../../src/shared/companyProfile'
import { toSiteUrl } from '../../../../src/shared/externalLink'
import { parseSourceSwitch, type SwitchedSource } from '../../../../src/shared/sourceSwitch'
import type { DemoSource } from './demoSources'

export type LookupResult =
    | { kind: 'invalid' }
    | { kind: 'platform'; platform: string }
    | { kind: 'profile'; name: string; host: string; logos: string[]; profile: CompanyProfile }

/** Where a site's icon usually is, best first. The app reads the homepage for its manifest and
 *  declared icons (main/images/siteIcon.ts); a page can't read that HTML, but an image loads
 *  from any site, so these are the two addresses that need no reading: the 180px touch icon,
 *  then the app's own last resort. The company's site only, never a logo service. */
export const logoCandidates = (site: URL) =>
    ['/apple-touch-icon.png', '/favicon.ico'].map((path) => new URL(path, site).href)

const DOH = 'https://cloudflare-dns.com/dns-query'
// DNS record types by their wire code, which is how an answer names its type.
const RECORD_CODES = { MX: 15, TXT: 16 }
const SKIPPED = { value: null, outcome: 'skipped' as const }

const unique = (values: (string | null | undefined)[]) => [
    ...new Set(values.filter((v): v is string => Boolean(v?.trim())).map((v) => v.trim())),
]

async function dnsAnswers(host: string, type: keyof typeof RECORD_CODES): Promise<string[]> {
    const params = new URLSearchParams({ name: host, type })
    const data = await getJson(`${DOH}?${params.toString()}`, {
        headers: { accept: 'application/dns-json' },
    })
    // A CNAME on the way to the answer is listed too; keep only the type asked for.
    return (isObj(data) ? list(data.Answer) : []).flatMap((answer) =>
        isObj(answer) && answer.type === RECORD_CODES[type] ? (str(answer.data) ?? []) : [],
    )
}

/** '"v=spf1 include:a" " include:b"' -> 'v=spf1 include:a include:b' */
function joinTxtChunks(data: string): string {
    const chunks = [...data.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]!)
    return chunks.length ? chunks.join('') : data
}

async function readDnsOverHttps(host: string): Promise<DnsProfile | null> {
    const [mx, txt] = await Promise.all([dnsAnswers(host, 'MX'), dnsAnswers(host, 'TXT')])
    const records: MxRecord[] = mx.flatMap((data) => {
        const [priority, exchange] = data.split(/\s+/)
        return exchange ? [{ priority: Number(priority) || 0, exchange }] : []
    })
    return dnsProfile(records, txt.map(joinTxtChunks))
}

let tickers: Promise<TickerRow[]> | null = null

/** This site's daily copy of EDGAR's ticker table, fetched once a visit. */
function loadTickers(): Promise<TickerRow[]> {
    tickers ??= getJson('/data/sec/company_tickers.json').then((data) => {
        const rows = tickerRows(data)
        if (!rows) throw new Error('No SEC ticker table on this site')
        return rows
    })
    // A failed load is dropped so the next lookup tries again.
    tickers.catch(() => (tickers = null))
    return tickers
}

// One request a lookup, from the visitor's own browser: none of the app's queue, pause or
// contact User-Agent, which exist because every install shares one identity.
async function readSec(host: string, symbols: string[], names: string[]) {
    const found = findFiler(await loadTickers(), symbols, names)
    return found && secProfile(await getJson(filerUrl(found)), found, host)
}

/** The switch the app obeys (config/v1/sources.json), so turning a registry off there also
 *  stops the demo asking it. Unreadable, every source is on. */
async function switchedOff(): Promise<Set<SwitchedSource>> {
    const rules = parseSourceSwitch(await getJson('/config/v1/sources.json').catch(() => null))
    const off = new Set<SwitchedSource>()
    for (const [name, rule] of Object.entries(rules ?? {}))
        if (!rule.enabled) off.add(name as SwitchedSource)
    return off
}

/** Never throws: a source that fails is reported as 'error' and the rest still land. */
export async function lookupCompany(
    rawUrl: string,
    onOutcome: (source: DemoSource, outcome: SourceOutcome) => void = () => {},
): Promise<LookupResult> {
    const site = toSiteUrl(rawUrl)
    if (!site) return { kind: 'invalid' }
    const platform = companyPlatformOf(rawUrl)
    if (platform) return { kind: 'platform', platform }

    const siteHost = bareHost(site)
    const host = getDomain(site.hostname, { allowPrivateDomains: true }) ?? siteHost
    const guess = nameFromHost(rawUrl)
    const sources = { site: 'skipped' } as Record<ProfileSource, SourceOutcome>
    const report = <T extends { outcome: SourceOutcome }>(source: DemoSource, run: T): T => {
        sources[source] = run.outcome
        onOutcome(source, run.outcome)
        return run
    }

    const off = await switchedOff()
    const dnsRunning = runSource(() => readDnsOverHttps(host)).then((run) => report('dns', run))
    const wikiRun = report(
        'wikidata',
        off.has('wikidata')
            ? SKIPPED
            : await runSource(() => readWikidata(unique([siteHost, host]), unique([guess]), null)),
    )
    const wikidata = wikiRun.value?.profile ?? null
    // With no site to read a name from, Wikidata's label stands in for the user's.
    const names = unique([wikidata?.label, guess])

    const [jobsRun, secRun, dnsRun] = await Promise.all([
        runSource(() => findJobs([], null, host, names)).then((run) => report('jobs', run)),
        off.has('sec')
            ? report('sec', SKIPPED as { value: SecProfile | null; outcome: SourceOutcome })
            : runSource(() => readSec(host, wikidata?.tickers ?? [], names)).then((run) =>
                  report('sec', run),
              ),
        dnsRunning,
    ])

    const legalNames = unique([secRun.value?.name])
    const gleifRun = report(
        'gleif',
        !off.has('gleif') && (wikidata?.lei || legalNames.length)
            ? await runSource(() => readGleif(wikidata?.lei ?? null, legalNames))
            : SKIPPED,
    )

    return {
        kind: 'profile',
        name:
            wikidata?.label ?? gleifRun.value?.legalName ?? secRun.value?.name ?? guess ?? siteHost,
        host,
        logos: logoCandidates(site),
        profile: {
            version: PROFILE_VERSION,
            url: site.href,
            site: null,
            links: wikiRun.value?.links ?? {},
            jobs: jobsRun.value,
            dns: dnsRun.value,
            wikidata,
            sec: secRun.value,
            gleif: gleifRun.value,
            sources,
        },
    }
}
