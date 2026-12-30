// The requests a listing read makes, all under one signal so a cancel or the
// timeout stops whichever is in flight. A bad answer becomes an AppError with a
// message the renderer can show (a 429 is the queue's RateLimitedError); a network
// failure or abort is left as-is for the caller to name, since only it knows which
// of the two happened.
import { readCapped, siteFetch, userAgent, type SiteFetchOptions, type Spacing } from '../http'
import type { MessageKey, MessageParams } from '../../i18n'
import { AppError } from '../handlers/shared'
import { trimListingHtml, type ListingPage } from './trimListingHtml'

// Truncated rather than rejected: a page past this is mostly scripts, and the
// listing itself comes before the footer. Parsing is synchronous on main's
// thread, about 0.35s per MB of markup.
export const MAX_HTML_BYTES = 2 * 1024 * 1024
// JSON can't be read truncated, so past this it is refused.
export const MAX_JSON_BYTES = 2 * 1024 * 1024

export type Fetcher = {
    /** The raw markup, and where the redirects landed. `optional` is for a page the read can
     *  do without: a rate limit fails it at once, whatever the fetcher does for the others. */
    html(url: URL, optional?: 'optional'): Promise<{ source: string; url: string }>
    page(url: URL): Promise<ListingPage>
    json(url: URL): Promise<unknown>
}

function statusError(status: number): [MessageKey, MessageParams?] {
    // LinkedIn answers a request it takes for a bot with a nonstandard 999.
    if (status === 401 || status === 403 || status === 999)
        return ['errors.listing.fetcher.blocked']
    if (status === 404 || status === 410) return ['errors.listing.fetcher.gone']
    return ['errors.listing.fetcher.status', { status }]
}

/** Decodes by the header's charset, else a <meta> near the top, else UTF-8.
 *  Older career sites still serve windows-1252 and Shift_JIS. */
export function decodeHtml(bytes: Uint8Array, type: string | null): string {
    const isUtf8Bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf
    const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024))
    const label = isUtf8Bom
        ? 'utf-8'
        : (type?.match(/charset=["']?([\w-]+)/i)?.[1] ??
          head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1])
    try {
        return new TextDecoder(label ?? 'utf-8').decode(bytes)
    } catch {
        return new TextDecoder().decode(bytes) // an unknown label
    }
}

async function discard(response: Response) {
    await response.body?.cancel().catch(() => {})
}

/** `options` pick how the queue treats a rate limit; pages are spaced as pages, board APIs as light. */
export function createFetcher(
    signal: AbortSignal,
    options: Omit<SiteFetchOptions, 'spacing'> = {},
): Fetcher {
    async function get(url: URL, accept: string, spacing: Spacing, optional = false) {
        const response = await siteFetch(
            url,
            { redirect: 'follow', signal, headers: { accept, 'user-agent': userAgent() } },
            { ...options, spacing, ...(optional ? { onRateLimit: 'fail' as const } : {}) },
        )
        if (!response.ok) {
            await discard(response)
            throw new AppError(...statusError(response.status))
        }
        return response
    }

    async function html(url: URL, optional?: 'optional') {
        const response = await get(url, 'text/html,application/xhtml+xml', 'page', !!optional)
        const type = response.headers.get('content-type')
        if (type && !/html/i.test(type)) {
            await discard(response)
            throw new AppError('errors.listing.fetcher.notWebPage')
        }
        const bytes = await readCapped(response, MAX_HTML_BYTES, 'truncate')
        if (!bytes) throw new AppError('errors.listing.fetcher.emptyPage')
        return { source: decodeHtml(bytes, type), url: response.url || url.toString() }
    }

    return {
        html,
        async page(url) {
            const { source, url: landed } = await html(url)
            return trimListingHtml(source, landed)
        },
        async json(url) {
            const response = await get(url, 'application/json', 'light')
            const bytes = await readCapped(response, MAX_JSON_BYTES, 'reject')
            if (!bytes) throw new AppError('errors.listing.fetcher.tooLarge')
            try {
                return JSON.parse(new TextDecoder().decode(bytes)) as unknown
            } catch (err) {
                console.warn('[listing] an answer was not JSON:', err)
                throw new AppError('errors.listing.fetcher.unreadableAnswer')
            }
        },
    }
}
