// The company profile lookup, without AI or API keys. The homepage and DNS go first; what they
// find (names, a Wikidata id, the careers page) steers the job board and registry lookups.
// Never throws: each source that fails is recorded as 'error' and the rest still land.
import {
    PROFILE_VERSION,
    type CompanyProfile,
    type ProfileSource,
    type SourceOutcome,
} from '../../shared/companyProfile'
import { getDomain } from 'tldts'
import { companyPlatformOf } from '../../shared/companyPlatform'
import { toSiteUrl } from '../../shared/externalLink'
import { readDns } from './dns'
import { findJobs } from './jobBoards'
import { readGleif } from './gleif'
import { readSec } from './registries'
import { bareHost, runSource } from './values'
import { readSite } from './site'
import { sourceOn } from './sourceSwitch'
import { readWikidata } from './wikidata'

const SKIPPED = { value: null, outcome: 'skipped' as const }

const unique = (values: (string | null | undefined)[]) => [
    ...new Set(values.filter((v): v is string => Boolean(v?.trim())).map((v) => v.trim())),
]

/** Nothing is asked: every source would describe the platform instead. Stored so the
 *  company isn't looked up again every launch. */
function platformProfile(site: URL, platform: string): CompanyProfile {
    return {
        version: PROFILE_VERSION,
        url: site.href,
        platform,
        site: null,
        links: {},
        jobs: null,
        dns: null,
        wikidata: null,
        sec: null,
        gleif: null,
        sources: {
            site: 'skipped',
            jobs: 'skipped',
            dns: 'skipped',
            wikidata: 'skipped',
            sec: 'skipped',
            gleif: 'skipped',
        },
    }
}

export async function lookupCompanyProfile(
    rawUrl: string,
    companyName: string,
): Promise<CompanyProfile | null> {
    const site = toSiteUrl(rawUrl)
    if (!site) return null
    const platform = companyPlatformOf(rawUrl, companyName)
    if (platform) return platformProfile(site, platform)
    // careers.acme.com is still acme.com to DNS, Wikidata and a job board slug.
    const siteHost = bareHost(site)
    const host = getDomain(site.hostname, { allowPrivateDomains: true }) ?? siteHost
    const sources = {} as Record<ProfileSource, SourceOutcome>

    const [siteRun, dnsRun] = await Promise.all([
        runSource(() => readSite(site, host)),
        runSource(() => readDns(host)),
    ])
    const siteRead = siteRun.value
    sources.site = siteRead?.site ? 'found' : siteRun.outcome === 'error' ? 'error' : 'none'
    sources.dns = dnsRun.outcome

    // The site's switch can turn a registry off; it is recorded as not asked.
    const [wikidataOn, secOn, gleifOn] = await Promise.all([
        sourceOn('wikidata'),
        sourceOn('sec'),
        sourceOn('gleif'),
    ])
    const names = unique([companyName, siteRead?.site?.siteName, siteRead?.site?.legalName])
    const [jobsRun, wikiRun] = await Promise.all([
        runSource(() => findJobs(siteRead?.pages ?? [], siteRead?.careersUrl ?? null, host, names)),
        wikidataOn
            ? runSource(() =>
                  readWikidata(unique([siteHost, host]), names, siteRead?.wikidataId ?? null),
              )
            : SKIPPED,
    ])
    sources.jobs = jobsRun.outcome
    sources.wikidata = wikiRun.outcome
    const wikidata = wikiRun.value?.profile ?? null

    const secRun = secOn
        ? await runSource(() =>
              readSec(host, wikidata?.tickers ?? [], unique([wikidata?.label, ...names])),
          )
        : SKIPPED
    sources.sec = secRun.outcome

    const legalNames = unique([siteRead?.site?.legalName, secRun.value?.name])
    const gleifRun =
        gleifOn && (wikidata?.lei || legalNames.length)
            ? await runSource(() => readGleif(wikidata?.lei ?? null, legalNames))
            : SKIPPED
    sources.gleif = gleifRun.outcome

    return {
        version: PROFILE_VERSION,
        url: site.href,
        site: siteRead?.site ?? null,
        // The site's own links first; Wikidata fills the networks it doesn't link.
        links: { ...wikiRun.value?.links, ...siteRead?.links },
        jobs: jobsRun.value,
        dns: dnsRun.value,
        wikidata,
        sec: secRun.value,
        gleif: gleifRun.value,
        sources,
    }
}
