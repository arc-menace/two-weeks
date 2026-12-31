// What every outbound request main makes to a site shares: the User-Agent, a body reader
// with a hard cap, and one per-host queue. Nothing here trusts the remote side.
import { networkDelay } from './app/devThrottle'
import { AppError } from './handlers/shared'
import { formatNumber } from '../i18n'

/** How hard a caller leans on a host: `page` for listing pages, which boards rate-limit (some
 *  answer 429 after 3-4 quick requests), `light` for APIs and logo reads. */
export type Spacing = 'page' | 'light'

export type SiteFetchOptions = {
    spacing?: Spacing
    /** `fail` (interactive reads): a 429 or a held host throws at once with the wait.
     *  `wait` (the import, logos): waits the hold out and retries, `retries` times. */
    onRateLimit?: 'fail' | 'wait'
    retries?: number
    /** Per attempt, from when it leaves the queue, so time spent waiting doesn't count. */
    timeoutMs?: number
    /** Called with each redirect's target before it is requested; throwing stops there. */
    onRedirect?: (to: URL) => void
}

export type SiteQueueTiming = {
    pageSpacingMs: number
    lightSpacingMs: number
    /** After a 429 that names no wait. */
    defaultHoldMs: number
    maxHoldMs: number
}

const DEFAULT_TIMING: SiteQueueTiming = {
    pageSpacingMs: 2000,
    lightSpacingMs: 250,
    defaultHoldMs: 20_000,
    maxHoldMs: 60_000,
}
const DEFAULT_RETRIES = 3
// Past this many hosts, ones with nothing pending are forgotten.
const MAX_TRACKED_HOSTS = 500

let timing = { ...DEFAULT_TIMING }
/** When each host last took a request, and until when a 429 holds it. */
const hosts = new Map<string, { lastSent: number; heldUntil: number }>()

/** For tests, which run with no spacing. */
export function configureSiteQueue(next: Partial<SiteQueueTiming>) {
    timing = { ...timing, ...next }
}

export function resetSiteQueue() {
    timing = { ...DEFAULT_TIMING }
    hosts.clear()
}

/** www.linkedin.com and linkedin.com limit as one site. */
export const hostKey = (url: URL) => url.host.replace(/^www\./, '')

/** A 429, now or still held from an earlier one, with how long the host asked us to wait. */
export class RateLimitedError extends AppError {
    constructor(
        readonly host: string,
        readonly retryAfterMs: number,
    ) {
        const seconds = Math.max(1, Math.ceil(retryAfterMs / 1000))
        super('errors.http.rateLimited', {
            host,
            wait: formatNumber(seconds, { style: 'unit', unit: 'second', unitDisplay: 'long' }),
        })
    }
}

/** Retry-After as a wait in ms, from either its seconds or its HTTP-date form. */
function retryAfterMs(response: Response): number | null {
    const header = response.headers.get('retry-after')?.trim()
    if (!header) return null
    const seconds = Number(header)
    if (Number.isFinite(seconds)) return seconds > 0 ? seconds * 1000 : null
    const retryAt = Date.parse(header)
    // A date already past means the site will take a request now.
    return Number.isNaN(retryAt) ? null : Math.max(0, retryAt - Date.now())
}

/** Resolves early on abort; the caller checks the signal. */
function sleep(ms: number, signal: AbortSignal | undefined) {
    return new Promise<void>((resolve) => {
        if (signal?.aborted) return resolve()
        const done = () => {
            clearTimeout(timer)
            signal?.removeEventListener('abort', done)
            resolve()
        }
        const timer = setTimeout(done, ms)
        signal?.addEventListener('abort', done)
    })
}

function stateOf(host: string) {
    let state = hosts.get(host)
    if (!state) {
        if (hosts.size >= MAX_TRACKED_HOSTS) forgetIdleHosts()
        state = { lastSent: -Infinity, heldUntil: 0 }
        hosts.set(host, state)
    }
    return state
}

function forgetIdleHosts() {
    const now = Date.now()
    const longest = Math.max(timing.pageSpacingMs, timing.lightSpacingMs)
    for (const [host, state] of hosts)
        if (state.heldUntil <= now && state.lastSent + longest <= now) hosts.delete(host)
}

/** Waits until `host` is free for a request `spacingMs` after its last one, then claims it. */
async function slot(host: string, spacingMs: number, failIfHeld: boolean, signal?: AbortSignal) {
    for (;;) {
        signal?.throwIfAborted()
        const state = stateOf(host)
        const now = Date.now()
        const held = state.heldUntil - now
        if (held > 0 && failIfHeld) throw new RateLimitedError(host, held)
        // Rechecked on waking: a timer can fire a ms early, and a hold or another request may move the mark
        const ms = Math.max(held, state.lastSent + spacingMs - now)
        if (ms <= 0) {
            // Stamped at the send, not the ask: a timer that fires late would otherwise shorten the next gap
            state.lastSent = now
            return
        }
        await sleep(ms, signal)
    }
}

/** Holds `host` for the wait a 429 asked for, capped; returns the wait to report, which a site
 *  asking longer than the cap gets uncapped, so a script doesn't come back too soon. */
function hold(host: string, asked: number | null): number {
    const state = stateOf(host)
    const until = Date.now() + Math.min(asked ?? timing.defaultHoldMs, timing.maxHoldMs)
    state.heldUntil = Math.max(state.heldUntil, until)
    return Math.max(asked ?? 0, state.heldUntil - Date.now())
}

const REDIRECTS = [301, 302, 303, 307, 308]
// What fetch itself allows.
const MAX_REDIRECTS = 20

/** fetch() following a GET's redirects itself, since fetch can't be stopped between them. Fails as fetch does. */
async function fetchAsking(
    url: string | URL,
    init: RequestInit,
    onRedirect: (to: URL) => void,
): Promise<Response> {
    let at = new URL(url)
    for (let hops = 0; ; hops++) {
        const response = await fetch(at, { ...init, redirect: 'manual' })
        const location = response.headers.get('location')
        if (!REDIRECTS.includes(response.status) || location === null) return response
        await response.body?.cancel().catch(() => {})
        const to = URL.canParse(location, at.href) ? new URL(location, at.href) : null
        if (!to || !/^https?:$/.test(to.protocol) || hops >= MAX_REDIRECTS)
            throw new TypeError('fetch failed')
        onRedirect(to)
        at = to
    }
}

/**
 * fetch() through the per-host queue and the dev throttle's slow network; every request main makes
 * to a site goes through it. Requests to one host are spaced from each other's sends, hosts run in
 * parallel, and a 429 holds its host so the requests behind it wait too. Never resolves to a 429:
 * that is a RateLimitedError.
 */
export async function siteFetch(
    url: string | URL,
    init: RequestInit = {},
    options: SiteFetchOptions = {},
): Promise<Response> {
    const host = hostKey(new URL(url))
    const spacingMs = options.spacing === 'page' ? timing.pageSpacingMs : timing.lightSpacingMs
    const waits = options.onRateLimit === 'wait'
    const retries = waits ? (options.retries ?? DEFAULT_RETRIES) : 0
    const outer = init.signal ?? undefined
    for (let attempt = 0; ; attempt++) {
        await slot(host, spacingMs, !waits, outer)
        const delay = networkDelay(outer)
        if (delay) await delay
        const timeout = options.timeoutMs ? AbortSignal.timeout(options.timeoutMs) : undefined
        const signal = outer && timeout ? AbortSignal.any([outer, timeout]) : (outer ?? timeout)
        // A cancel while in the queue: fetch would reject too, but only after it starts a request
        signal?.throwIfAborted()
        const response = await (options.onRedirect
            ? fetchAsking(url, { ...init, signal }, options.onRedirect)
            : fetch(url, { ...init, signal }))
        if (response.status !== 429) return response
        await response.body?.cancel().catch(() => {})
        const held = hold(host, retryAfterMs(response))
        if (attempt >= retries) throw new RateLimitedError(host, held)
    }
}

let appVersion: string | null = null

/** The version every User-Agent names. Unset (the CLI, tests, dev scripts), they name none. */
export function initUserAgent(version: string) {
    appVersion = version
}

/** `two-weeks/<version>`, the product token both this UA and SEC's share. */
export const appTag = () => `two-weeks${appVersion ? `/${appVersion}` : ''}`

// Some sites answer a request with no User-Agent with a 403. The link is for a site owner
// checking what's hitting them; the version tells them which release. No browser tokens
// (AppleWebKit etc.): sites that wall bots check deeper than this, and Workday limited the fake.
export const userAgent = () => `Mozilla/5.0 (compatible; ${appTag()}; +https://two-weeks.net)`

/**
 * Reads a response body with a hard cap, so a server that ignores its own
 * content-length cannot stream us into memory pressure.
 *
 * `'truncate'` keeps the first `limit` bytes, for documents where the start is
 * the useful part. `'reject'` returns null past the cap, for files that are
 * useless partial.
 */
export async function readCapped(
    response: Response,
    limit: number,
    overflow: 'reject' | 'truncate',
): Promise<Uint8Array | null> {
    const declared = Number(response.headers.get('content-length'))
    if (overflow === 'reject' && Number.isFinite(declared) && declared > limit) {
        await response.body?.cancel().catch(() => {})
        return null
    }
    if (!response.body) return null

    const chunks: Uint8Array[] = []
    let total = 0
    // Annotated because the ambient ReadableStream here types its chunks as
    // `any`, which quietly turns every use of `value` below into unchecked code.
    const reader = (response.body as ReadableStream<Uint8Array>).getReader()
    try {
        for (;;) {
            const { done, value } = await reader.read()
            if (done || !value) break
            total += value.byteLength
            if (total > limit) {
                if (overflow === 'reject') return null
                chunks.push(value)
                break
            }
            chunks.push(value)
        }
    } finally {
        await reader.cancel().catch(() => {})
    }

    const merged = new Uint8Array(Math.min(total, limit))
    let offset = 0
    for (const chunk of chunks) {
        if (offset >= merged.length) break
        merged.set(chunk.subarray(0, merged.length - offset), offset)
        offset += chunk.byteLength
    }
    return merged
}
