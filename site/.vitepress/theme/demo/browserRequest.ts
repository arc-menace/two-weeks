// The browser's stand-in for src/main/company/request.ts (swapped in by ../../appLookup.ts), with
// the same contract: a 404 is an answer (null), anything else that isn't a 2xx throws.
// A page can't name itself in a User-Agent or read another site's HTML, so neither is tried.

const TIMEOUT_MS = 8000

// Never read: getHtml below finds no page.
export const MAX_CAREERS_HTML_BYTES = 0

export type RequestOptions = {
    method?: 'GET' | 'POST'
    body?: unknown
    headers?: Record<string, string>
    signal?: AbortSignal
}

export class RequestFailed extends Error {
    constructor(
        message: string,
        readonly status?: number,
    ) {
        super(message)
    }
}

export async function getJson(url: string, options: RequestOptions = {}): Promise<unknown> {
    let response: Response
    try {
        response = await fetch(url, {
            method: options.method ?? 'GET',
            signal: options.signal
                ? AbortSignal.any([options.signal, AbortSignal.timeout(TIMEOUT_MS)])
                : AbortSignal.timeout(TIMEOUT_MS),
            // Only `accept`: any other header would add a CORS preflight these APIs don't answer.
            headers: { accept: options.headers?.accept ?? 'application/json' },
            body: options.body ? JSON.stringify(options.body) : undefined,
        })
    } catch (err) {
        throw new RequestFailed(`${url}: ${err instanceof Error ? err.message : String(err)}`)
    }
    if (response.status === 404 || response.status === 410) return null
    if (!response.ok) throw new RequestFailed(`${url}: ${response.status}`, response.status)
    try {
        return (await response.json()) as unknown
    } catch {
        return null
    }
}

/** Cross-origin HTML is closed to a page, so the careers page scan reads as "no page". */
export function getHtml(): Promise<{ html: string; url: string } | null> {
    return Promise.resolve(null)
}
