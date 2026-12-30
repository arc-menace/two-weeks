// Rules for links that leave the app: turning a stored company url into a real
// one, and which urls main may hand to the OS. Same import rules as
// ipcContract.ts — no electron, no node.

/**
 * Coerces whatever the user typed into an http(s) URL, or null. A bare
 * "acme.com" is the common case and gets https. Anything that parses to another
 * scheme is rejected outright rather than normalised — a stored `file:` url
 * must not become a request for a local file.
 */
export function toSiteUrl(raw: string | null): URL | null {
    if (!raw?.trim()) return null
    const text = raw.trim()
    try {
        const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`)
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
        if (!url.hostname.includes('.')) return null
        return url
    } catch {
        return null
    }
}

/** What two links to one listing share: lowercase host, no trailing slash, no utm_* params. */
export function urlKey(value: string): string {
    const url = new URL(value)
    for (const name of [...url.searchParams.keys()]) {
        if (name.toLowerCase().startsWith('utm_')) url.searchParams.delete(name)
    }
    const path = url.pathname.replace(/\/+$/, '')
    return `${url.host.toLowerCase()}${path}${url.search}`
}

/** The schemes main hands to the default browser, mail, phone or maps app. Anything
 *  else — `file:`, a custom protocol — could launch a local program, so it is
 *  dropped instead. `maps:` opens Apple Maps for commute directions (sc-322). */
const EXTERNAL_PROTOCOLS = ['http:', 'https:', 'mailto:', 'tel:', 'sms:', 'maps:']

/** Typed as a web address, scheme and all: a place field holds an address or a link. */
export const isWebAddress = (text: string | null | undefined) =>
    !!text && /^https?:\/\//i.test(text.trim())

export function isExternalLink(url: string): boolean {
    try {
        return EXTERNAL_PROTOCOLS.includes(new URL(url).protocol)
    } catch {
        return false
    }
}

/** An application already holding the listing `url` (APPS-IMP-12's rule), one in `searchId` first. */
export function findByListingUrl<
    T extends { jobSearchId: string; jobListing: { jobListingUrl: string | null } },
>(trackers: readonly T[], url: string | null, searchId: string | null | undefined): T | null {
    const keyOf = (raw: string | null) => {
        const site = toSiteUrl(raw)
        return site ? urlKey(site.toString()) : null
    }
    const key = keyOf(url)
    if (!key) return null
    const matches = trackers.filter((t) => keyOf(t.jobListing.jobListingUrl) === key)
    return matches.find((t) => t.jobSearchId === searchId) ?? matches[0] ?? null
}
