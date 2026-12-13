/**
 * Finds a company's logo by asking the company's own site for it.
 *
 * Deliberately not a logo API: the request goes to the site the user already
 * has the url for, so there is no key to manage, no per-lookup cost, and no
 * third party told which companies the user is applying to.
 *
 * The tradeoff is that this returns a *site icon*, which for some companies is
 * a favicon-shaped mark rather than a wordmark. Looking at the manifest and the
 * apple-touch-icon before /favicon.ico is what keeps that usable — those are
 * 192-512px and 180px respectively, where favicon.ico is often 16px.
 */
import { toSiteUrl } from '../../shared/externalLink'
import { isBlockPageHtml } from '../company/site'
import { MAX_SCRAPED_IMAGE_BYTES } from '../../shared/imageAsset'
import { readCapped, siteFetch, userAgent, type SiteFetchOptions } from '../http'
import { sniffImageExtension } from './imageStore'

const REQUEST_TIMEOUT_MS = 6000
// Enough for any plausible <head>, and a homepage past it is read only this
// far — the icon links are at the top of the document, and pulling the rest of
// a 650KB marketing page to find them is waste.
const MAX_HTML_BYTES = 512 * 1024
// The window's lookups and its launch sweep share this, so a 429 is waited out once rather than
// recorded as a miss: the user's click waits at most the capped hold, and the sweep has time.
const QUEUE: SiteFetchOptions = {
    spacing: 'light',
    onRateLimit: 'wait',
    retries: 1,
    timeoutMs: REQUEST_TIMEOUT_MS,
}

/** Ranked best-first. `size` is the icon's edge in px where the site declared
 *  one, and is what breaks ties within a rel. */
type Candidate = { url: string; rank: number; size: number }

/** A 2xx response, or null after discarding the body of any other. */
async function request(url: string, accept: string): Promise<Response | null> {
    const response = await siteFetch(
        url,
        { redirect: 'follow', headers: { accept, 'user-agent': userAgent() } },
        QUEUE,
    )
    if (response.ok) return response
    await response.body?.cancel().catch(() => {})
    return null
}

/** "180x180" / "192x192 512x512" / "any" -> the largest edge declared, 0 if none. */
function parseSizes(value: string | undefined): number {
    if (!value) return 0
    if (/\bany\b/i.test(value)) return 1024 // a scalable icon beats any raster one
    let best = 0
    for (const match of value.matchAll(/(\d+)\s*[x×]\s*(\d+)/gi)) {
        best = Math.max(best, Number(match[1]), Number(match[2]))
    }
    return best
}

function attribute(tag: string, name: string): string | undefined {
    const match = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))
    return match ? (match[2] ?? match[3] ?? match[4]) : undefined
}

/**
 * Pulls icon candidates out of a page's <link> tags. A regex rather than a DOM:
 * main has no document, and adding a parser dependency to read four attributes
 * off a handful of tags is not worth it.
 */
function linkCandidates(html: string, base: URL): { icons: Candidate[]; manifest: string | null } {
    const icons: Candidate[] = []
    let manifest: string | null = null

    for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
        const tag = match[0]
        const rel = attribute(tag, 'rel')?.toLowerCase()
        const href = attribute(tag, 'href')
        if (!rel || !href) continue

        let resolved: string
        try {
            resolved = new URL(href, base).toString()
        } catch {
            continue
        }

        if (rel.split(/\s+/).includes('manifest')) {
            manifest ??= resolved
            continue
        }
        // rel is a space-separated set, so "apple-touch-icon-precomposed" and
        // "shortcut icon" both have to match by substring. A mask-icon is a
        // one-colour silhouette, no use as a logo.
        if (rel.includes('mask-icon')) continue
        const rank = rel.includes('apple-touch-icon') ? 2 : rel.includes('icon') ? 1 : 0
        if (rank === 0) continue
        icons.push({ url: resolved, rank, size: parseSizes(attribute(tag, 'sizes')) })
    }

    return { icons, manifest }
}

/** The web app manifest's icons[] — the largest, best-labelled images a site
 *  publishes about itself, when it publishes one at all. */
async function manifestCandidates(manifestUrl: string, base: URL): Promise<Candidate[]> {
    try {
        const response = await request(manifestUrl, 'application/manifest+json, application/json')
        if (!response) return []
        const bytes = await readCapped(response, MAX_HTML_BYTES, 'truncate')
        if (!bytes) return []
        const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes))
        const icons = (parsed as { icons?: unknown }).icons
        if (!Array.isArray(icons)) return []

        return icons.flatMap((icon: unknown) => {
            if (typeof icon !== 'object' || icon === null) return []
            const { src, sizes } = icon as { src?: unknown; sizes?: unknown }
            if (typeof src !== 'string') return []
            try {
                return [
                    {
                        url: new URL(src, manifestUrl || base).toString(),
                        rank: 3,
                        size: parseSizes(typeof sizes === 'string' ? sizes : undefined),
                    },
                ]
            } catch {
                return []
            }
        })
    } catch {
        return []
    }
}

async function fetchImage(url: string): Promise<Uint8Array | null> {
    try {
        const response = await request(url, 'image/*')
        if (!response) return null
        const bytes = await readCapped(response, MAX_SCRAPED_IMAGE_BYTES, 'reject')
        // Content-Type is not consulted: plenty of sites serve a valid PNG as
        // text/plain, and plenty serve an HTML 404 page as image/png.
        return bytes && sniffImageExtension(bytes) ? bytes : null
    } catch {
        return null
    }
}

// Statuses bot walls answer with. 503 is left out: it is as often a site that is down. A 429 that
// outlasts the queue's wait is a miss, not a wall: a later lookup can succeed.
const BLOCKED_STATUSES = new Set([401, 403])

/** `blocked`: no icon, and the homepage was a bot wall's refusal rather than a
 *  page with nothing usable, so the user knows a retry won't help. */
export type SiteIconResult =
    { bytes: Uint8Array; blocked: false } | { bytes: null; blocked: boolean }

/**
 * The scrape, best source first: manifest icons, then apple-touch-icon, then
 * any declared icon, then /favicon.ico as the last resort. Resolves to the
 * bytes of the first candidate that actually downloads and is really an image.
 *
 * Never throws — an unreachable site is an ordinary outcome here, not an error
 * the user needs shown.
 */
export async function lookUpSiteIcon(rawUrl: string | null): Promise<SiteIconResult> {
    const site = toSiteUrl(rawUrl)
    if (!site) return { bytes: null, blocked: false }

    const candidates: Candidate[] = []
    let blocked = false
    try {
        // Fetched directly rather than through request(): the status of a refusal matters here.
        const response = await siteFetch(
            site.toString(),
            { redirect: 'follow', headers: { accept: 'text/html', 'user-agent': userAgent() } },
            QUEUE,
        )
        if (!response.ok) {
            blocked = BLOCKED_STATUSES.has(response.status)
            await response.body?.cancel().catch(() => {})
        } else {
            const bytes = await readCapped(response, MAX_HTML_BYTES, 'truncate')
            if (bytes) {
                const html = new TextDecoder().decode(bytes)
                const title = html.match(/<title\b[^>]*>([^<]*)/i)?.[1]?.trim() ?? ''
                blocked = isBlockPageHtml(title, html)
                // response.url, not `site`: relative hrefs resolve against where
                // the redirects actually landed.
                const base = new URL(response.url || site.toString())
                const { icons, manifest } = linkCandidates(html, base)
                candidates.push(...icons)
                if (manifest) candidates.push(...(await manifestCandidates(manifest, base)))
            }
        }
    } catch {
        // Homepage unreachable or not HTML. /favicon.ico below may still answer.
    }

    candidates.push({ url: new URL('/favicon.ico', site).toString(), rank: 0, size: 0 })
    candidates.sort((a, b) => b.rank - a.rank || b.size - a.size)

    const seen = new Set<string>()
    for (const candidate of candidates) {
        if (seen.has(candidate.url)) continue
        seen.add(candidate.url)
        const bytes = await fetchImage(candidate.url)
        if (bytes) return { bytes, blocked: false }
    }
    return { bytes: null, blocked }
}
