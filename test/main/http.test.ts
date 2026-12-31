// The per-host site queue behind siteFetch (sc-463): spacing within a host, hosts in parallel, the
// hold a 429 puts on its host, and how `fail` and `wait` callers meet it. A fake clock and fetch, so
// gaps are exact rather than wall time under load (as listingReads.test.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { configureSiteQueue, RateLimitedError, siteFetch } from '../../src/main/http'

type Answer = { status: number; headers?: Record<string, string> }

/** Every request fetch was asked for, with when; `answers` are used in order, then 200s. */
function stubFetch(answers: Answer[] = []) {
    const sent: { url: string; at: number }[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
        sent.push({ url: input instanceof Request ? input.url : String(input), at: Date.now() })
        const answer = answers.shift() ?? { status: 200 }
        return Promise.resolve(new Response(null, answer))
    })
    return sent
}

/** A ms at a time, so the queue's own awaits land between timers. */
async function settle<T>(run: Promise<T>): Promise<T> {
    let settled = false
    run.then(
        () => (settled = true),
        () => (settled = true),
    )
    while (!settled) await vi.advanceTimersByTimeAsync(1)
    return run
}

const failure = (run: Promise<unknown>) =>
    settle(run).then(
        () => {
            throw new Error('expected a rejection')
        },
        (err: unknown) => err,
    )

const gaps = (sent: { at: number }[]) => sent.slice(1).map((s, i) => s.at - sent[i]!.at)

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    configureSiteQueue({
        pageSpacingMs: 100,
        lightSpacingMs: 10,
        defaultHoldMs: 500,
        maxHoldMs: 1000,
    })
})

afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
})

describe('asking before each redirect', () => {
    const to = (location: string, status = 302) => ({ status, headers: { location } })
    const START = 'https://short.example/a'

    it('follows them to the page, resolving a relative one, in one turn of the queue', async () => {
        const sent = stubFetch([to('/b', 301), to('https://jobs.example/1', 307)])
        const asked: string[] = []
        const onRedirect = (url: URL) => void asked.push(url.href)
        expect((await settle(siteFetch(START, {}, { onRedirect }))).status).toBe(200)
        expect(asked).toEqual(['https://short.example/b', 'https://jobs.example/1'])
        expect(sent.map((s) => s.url)).toEqual([START, ...asked])
        expect(gaps(sent)).toEqual([0, 0])
    })

    it('never requests one that is refused', async () => {
        const sent = stubFetch([to('https://refused.example/')])
        const refused = new Error('refused')
        const onRedirect = () => {
            throw refused
        }
        expect(await failure(siteFetch(START, {}, { onRedirect, onRateLimit: 'wait' }))).toBe(
            refused,
        )
        expect(sent.map((s) => s.url)).toEqual([START])
    })

    it.each([
        ['a scheme that is not the web', 'file:///etc/passwd', 1],
        ['an address that is not one', 'https://', 1],
        ['a loop', START, 21],
    ])('fails as fetch does on %s', async (_what, location, requests) => {
        const sent = stubFetch(Array.from({ length: 30 }, () => to(location)))
        const err = await failure(siteFetch(START, {}, { onRedirect: () => {} }))
        expect(err).toEqual(new TypeError('fetch failed'))
        expect(sent).toHaveLength(requests)
    })
})

describe('spacing', () => {
    it("spaces one host's requests by each caller's gap", async () => {
        const sent = stubFetch()
        const pages = ['a', 'b', 'c'].map((p) =>
            siteFetch(`https://jobs.example/${p}`, {}, { spacing: 'page' }),
        )
        await settle(Promise.all(pages))
        expect(gaps(sent)).toEqual([100, 100])

        sent.length = 0
        await vi.advanceTimersByTimeAsync(1000)
        await settle(Promise.all([1, 2, 3].map((n) => siteFetch(`https://api.example/${n}`))))
        expect(gaps(sent)).toEqual([10, 10])
    })

    it('runs different hosts at once', async () => {
        const sent = stubFetch()
        const hosts = ['a.example', 'b.example', 'c.example']
        await settle(
            Promise.all(hosts.map((h) => siteFetch(`https://${h}/`, {}, { spacing: 'page' }))),
        )
        expect(gaps(sent)).toEqual([0, 0])
    })

    it('counts www. and the bare host as one site', async () => {
        const sent = stubFetch()
        await settle(
            Promise.all([
                siteFetch('https://www.jobs.example/', {}, { spacing: 'page' }),
                siteFetch('https://jobs.example/', {}, { spacing: 'page' }),
            ]),
        )
        expect(gaps(sent)).toEqual([100])
    })

    it('starts the per-request timeout when the request leaves the queue', async () => {
        stubFetch()
        const started: number[] = []
        const timeout = AbortSignal.timeout.bind(AbortSignal)
        vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
            started.push(Date.now())
            return timeout(ms)
        })
        const at = Date.now()
        const options = { spacing: 'page', timeoutMs: 50 } as const
        await settle(
            Promise.all([
                siteFetch('https://jobs.example/a', {}, options),
                siteFetch('https://jobs.example/b', {}, options),
            ]),
        )
        expect(started.map((t) => t - at)).toEqual([0, 100])
    })

    it('drops a request cancelled while it waits, without sending it', async () => {
        const sent = stubFetch()
        const controller = new AbortController()
        const first = siteFetch('https://jobs.example/a', {}, { spacing: 'page' })
        const second = siteFetch(
            'https://jobs.example/b',
            { signal: controller.signal },
            { spacing: 'page' },
        )
        await vi.advanceTimersByTimeAsync(50)
        controller.abort()
        await expect(failure(second)).resolves.toMatchObject({ name: 'AbortError' })
        await first
        expect(sent.map((s) => s.url)).toEqual(['https://jobs.example/a'])
    })
})

describe('a 429', () => {
    it('fails a `fail` caller with the host and the wait the site asked for', async () => {
        stubFetch([{ status: 429, headers: { 'retry-after': '1' } }])
        const err = await failure(siteFetch('https://www.jobs.example/a'))
        expect(err).toBeInstanceOf(RateLimitedError)
        expect(err).toMatchObject({ host: 'jobs.example', retryAfterMs: 1000 })
        expect((err as Error).message).toBe(
            'jobs.example is limiting requests. Try again in 1 second.',
        )
    })

    const retryAfter = (value?: string) => (): Record<string, string> =>
        value ? { 'retry-after': value } : {}
    it.each([
        ['the seconds form', retryAfter('0.3'), 300],
        ['no header', retryAfter(), 500],
        ['a zero wait', retryAfter('0'), 500],
        ['a garbage value', retryAfter('soon'), 500],
        ['a wait past the cap, reporting the wait asked', retryAfter('3600'), 3_600_000],
    ])('holds the host for %s', async (_case, headers, held) => {
        stubFetch([{ status: 429, headers: headers() }])
        const err = await failure(siteFetch('https://jobs.example/a'))
        expect((err as RateLimitedError).retryAfterMs).toBe(held)
    })

    it('reads the wait from the HTTP-date form', async () => {
        // On a whole second, since the date form has no milliseconds
        vi.setSystemTime(new Date('2026-12-06T12:00:00Z'))
        stubFetch([{ status: 429, headers: { 'retry-after': 'Sun, 06 Dec 2026 12:00:03 GMT' } }])
        const err = await failure(siteFetch('https://jobs.example/a'))
        // Give or take the ms the answer took to settle
        expect((err as RateLimitedError).retryAfterMs).toBeGreaterThan(2990)
        expect((err as RateLimitedError).retryAfterMs).toBeLessThanOrEqual(3000)
    })

    it('holds for nothing when the HTTP date has passed', async () => {
        stubFetch([{ status: 429, headers: { 'retry-after': 'Wed, 21 Oct 2015 07:28:00 GMT' } }])
        const err = await failure(siteFetch('https://jobs.example/a'))
        expect((err as RateLimitedError).retryAfterMs).toBe(0)
    })

    it('fails a `fail` caller at once while the host is held, sending nothing', async () => {
        const sent = stubFetch([{ status: 429, headers: { 'retry-after': '1' } }])
        await failure(siteFetch('https://jobs.example/a'))
        await vi.advanceTimersByTimeAsync(400)
        const err = await failure(siteFetch('https://jobs.example/b'))
        expect(err).toMatchObject({ host: 'jobs.example' })
        // What is left of the hold, give or take the ms the first answer took to settle
        expect((err as RateLimitedError).retryAfterMs).toBeGreaterThan(590)
        expect((err as RateLimitedError).retryAfterMs).toBeLessThanOrEqual(600)
        expect(sent).toHaveLength(1)
    })

    it('makes the requests queued behind it wait out the hold', async () => {
        const sent = stubFetch([{ status: 429, headers: { 'retry-after': '1' } }])
        const start = Date.now()
        const wait = { spacing: 'page', onRateLimit: 'wait' } as const
        await settle(
            Promise.all([
                siteFetch('https://jobs.example/a', {}, wait),
                siteFetch('https://jobs.example/b', {}, wait),
                siteFetch('https://other.example/', {}, wait),
            ]),
        )
        const host = sent.filter((s) => s.url.includes('jobs.example')).map((s) => s.at - start)
        // a is limited at the start; b (due at 100) and a's retry both wait out the hold, still spaced
        expect(host).toHaveLength(3)
        expect(host[1]).toBeGreaterThanOrEqual(1000)
        expect(host[2]! - host[1]!).toBe(100)
        expect(sent.find((s) => s.url.includes('other.example'))!.at - start).toBe(0)
    })

    it('gives a `wait` caller up after its retries', async () => {
        const limited = { status: 429, headers: { 'retry-after': '0.2' } }
        const sent = stubFetch([limited, limited, limited])
        const err = await failure(
            siteFetch('https://jobs.example/a', {}, { onRateLimit: 'wait', retries: 2 }),
        )
        expect(err).toBeInstanceOf(RateLimitedError)
        expect(gaps(sent)).toEqual([200, 200])
    })
})
