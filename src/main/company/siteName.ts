// The name a company's homepage gives itself, for prefilling a new company. Only the homepage
// is read; the full profile lookup runs once the company exists.
import { getDomain } from 'tldts'
import { companyPlatformOf } from '../../shared/companyPlatform'
import { toSiteUrl } from '../../shared/externalLink'
import { bareHost } from './values'
import { readSite } from './site'

const inFlight = new Map<string, AbortController>()

/** Never throws: a blocked, missing or cancelled site is null, and the caller falls back to the host. */
export async function ReadCompanySiteName(
    requestId: string,
    rawUrl: string,
): Promise<string | null> {
    const site = toSiteUrl(rawUrl)
    // A platform's homepage names the platform, not the company.
    if (!site || companyPlatformOf(rawUrl)) return null
    const host = getDomain(site.hostname, { allowPrivateDomains: true }) ?? bareHost(site)

    const controller = new AbortController()
    inFlight.get(requestId)?.abort()
    inFlight.set(requestId, controller)
    try {
        const read = await readSite(site, host, { signal: controller.signal, homeOnly: true })
        if (controller.signal.aborted) return null
        return read.site?.siteName ?? read.site?.legalName ?? null
    } catch (err) {
        if (!controller.signal.aborted) {
            console.warn('[siteName]', err instanceof Error ? err.message : err)
        }
        return null
    } finally {
        if (inFlight.get(requestId) === controller) inFlight.delete(requestId)
    }
}

export function CancelReadCompanySiteName(requestId: string): Promise<void> {
    inFlight.get(requestId)?.abort()
    return Promise.resolve()
}
