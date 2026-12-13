// A company found or named by its website. Same import rules as ipcContract.ts.
import { getDomainWithoutSuffix } from 'tldts'
import { companyPlatformOf } from './companyPlatform'
import { toSiteUrl } from './externalLink'

/** "www.acme.com/about" is "acme.com". Null for a platform page, which many companies share. */
export function companyHost(rawUrl: string | null): string | null {
    const url = toSiteUrl(rawUrl)
    if (!url || companyPlatformOf(rawUrl)) return null
    return url.hostname.toLowerCase().replace(/^www\./, '')
}

/** "acme-rockets.co.uk" is "Acme Rockets", for a site that doesn't name itself. */
export function nameFromHost(rawUrl: string | null): string | null {
    const host = companyHost(rawUrl)
    if (!host) return null
    const label = getDomainWithoutSuffix(host, { allowPrivateDomains: true }) ?? host.split('.')[0]
    const words = label?.split(/[-_]+/).filter(Boolean) ?? []
    return words.map((word) => word[0]!.toUpperCase() + word.slice(1)).join(' ') || null
}

export function findCompanyByHost<T extends { url: string | null }>(
    companies: T[],
    rawUrl: string,
): T | null {
    const host = companyHost(rawUrl)
    if (!host) return null
    return companies.find((company) => companyHost(company.url) === host) ?? null
}
