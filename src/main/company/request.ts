// The profile lookup's requests. Unlike a listing read, a miss here is ordinary (most companies
// have no Wikidata entry, plenty of sites block bots), so these never throw: anything but a 2xx
// with a readable body is null, and `failed` says whether that was an answer or a broken request.
import { RateLimitedError, readCapped, siteFetch, userAgent } from '../http'
import { decodeHtml } from '../listing/fetcher'

const TIMEOUT_MS = 8000
const MAX_HTML_BYTES = 1024 * 1024
// Careers pages inline their whole job list in a JSON blob; Ramp's is 4.5MB.
export const MAX_CAREERS_HTML_BYTES = 6 * 1024 * 1024
// Ashby returns every description inline: a 300-role board is ~3MB.
const MAX_JSON_BYTES = 8 * 1024 * 1024

export type RequestOptions = {
    method?: 'GET' | 'POST'
    body?: unknown
    headers?: Record<string, string>
    signal?: AbortSignal
}

/** Thrown inside, caught by the source: a request that never got an answer. */
export class RequestFailed extends Error {
    constructor(
        message: string,
        readonly status?: number,
    ) {
        super(message)
    }
}

async function send(url: string, accept: string, options: RequestOptions) {
    let response: Response
    try {
        response = await siteFetch(
            url,
            {
                method: options.method ?? 'GET',
                redirect: 'follow',
                signal: options.signal,
                headers: {
                    accept,
                    'user-agent': userAgent(),
                    ...(options.body ? { 'content-type': 'application/json' } : {}),
                    ...options.headers,
                },
                body: options.body ? JSON.stringify(options.body) : undefined,
            },
            { spacing: 'light', timeoutMs: TIMEOUT_MS },
        )
    } catch (err) {
        const message = `${url}: ${err instanceof Error ? err.message : String(err)}`
        // Kept as a 429 for SEC's backoff (registries.ts), which pauses longer than the queue's hold.
        throw new RequestFailed(message, err instanceof RateLimitedError ? 429 : undefined)
    }
    if (response.ok) return response
    await response.body?.cancel().catch(() => {})
    // A 404 is an answer ("no such board"); a 5xx or a block is not.
    if (response.status === 404 || response.status === 410) return null
    throw new RequestFailed(`${url}: ${response.status}`, response.status)
}

export async function getHtml(
    url: string,
    limit = MAX_HTML_BYTES,
    signal?: AbortSignal,
): Promise<{ html: string; url: string } | null> {
    const response = await send(url, 'text/html,application/xhtml+xml', { signal })
    if (!response) return null
    const type = response.headers.get('content-type')
    if (type && !/html/i.test(type)) {
        await response.body?.cancel().catch(() => {})
        return null
    }
    const bytes = await readCapped(response, limit, 'truncate')
    return bytes ? { html: decodeHtml(bytes, type), url: response.url || url } : null
}

export async function getJson(url: string, options: RequestOptions = {}): Promise<unknown> {
    const response = await send(url, 'application/json', options)
    if (!response) return null
    const bytes = await readCapped(response, MAX_JSON_BYTES, 'reject')
    if (!bytes) throw new RequestFailed(`${url}: over ${MAX_JSON_BYTES} bytes`)
    try {
        return JSON.parse(new TextDecoder().decode(bytes)) as unknown
    } catch {
        // A JSON endpoint answering with an HTML page is usually a redirect to a marketing site.
        return null
    }
}
