// SEC EDGAR: matched by ticker when Wikidata has one, by a unique exact name otherwise.
// The SEC ticker table is cached per module (and on disk once initSec is called), so each
// test imports a fresh copy. The site's ticker mirror is unrouted (404) unless a test serves it. The gap between SEC requests is recorded, not waited out.
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeWeb, fixture, fixtureJson, type Reply } from './fakeWeb'
import { unspaceFreshSiteQueue } from '../helpers/siteQueue'

vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn(() => Promise.resolve()) }))
const slept = vi.mocked(sleep)

const TICKERS = 'https://www.sec.gov/files/company_tickers.json'
const MIRROR = 'https://two-weeks.net/data/sec/company_tickers.json'
const APPLE = 'https://data.sec.gov/submissions/CIK0000320193.json'

let registries: typeof import('../../../src/main/company/registries')
beforeEach(async () => {
    vi.resetModules()
    await unspaceFreshSiteQueue()
    slept.mockClear()
    // Fallback notices ("asking sec.gov") are expected here; keep output quiet.
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    registries = await import('../../../src/main/company/registries')
})
afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
    vi.restoreAllMocks()
})

const json = (value: unknown): Reply => ({ type: 'application/json', body: JSON.stringify(value) })
const readSec = (tickers: string[], names: string[], host = 'apple.com') =>
    registries.readSec(host, tickers, names)
const appleWithWebsite = (website: string) =>
    json({ ...(fixtureJson('sec-submissions.json') as object), website })

const APPLE_SEC = {
    cik: '0000320193',
    name: 'Apple Inc.',
    industry: 'Electronic Computers',
    sic: '3571',
    tickers: ['AAPL'],
    exchanges: ['Nasdaq'],
    incorporatedIn: 'CA',
    address: 'CUPERTINO, CA',
    fiscalYearEnd: '09-26',
    filerCategory: 'Large accelerated filer',
}

describe('SEC', () => {
    it("matches by Wikidata's US ticker and sends the project's contact, not the user's", async () => {
        const web = fakeWeb({
            [TICKERS]: fixture('sec-tickers.json'),
            [APPLE]: fixture('sec-submissions.json'),
        })
        expect(await readSec(['Nasdaq:AAPL'], ['Some Other Name'])).toEqual(APPLE_SEC)
        expect(web.headersOf(APPLE)?.['user-agent']).toBe('two-weeks contact@two-weeks.net')
        expect(web.headersOf(TICKERS)?.['user-agent']).toBe('two-weeks contact@two-weeks.net')
    })

    it('names the app version in the User-Agent once initialized', async () => {
        const web = fakeWeb({
            [TICKERS]: fixture('sec-tickers.json'),
            [APPLE]: fixture('sec-submissions.json'),
        })
        const dir = await mkdtemp(path.join(tmpdir(), 'sec-ua-'))
        const http = await import('../../../src/main/http')
        http.initUserAgent('1.4.2')
        registries.initSec(dir)
        await readSec(['Nasdaq:AAPL'], [])
        expect(web.headersOf(APPLE)?.['user-agent']).toBe('two-weeks/1.4.2 contact@two-weeks.net')
        await rm(dir, { recursive: true, force: true })
    })

    it("reads the ticker table from the site's mirror, not sec.gov", async () => {
        const web = fakeWeb({
            [MIRROR]: fixture('sec-tickers.json'),
            [APPLE]: fixture('sec-submissions.json'),
        })
        expect((await readSec(['Nasdaq:AAPL'], []))?.cik).toBe('0000320193')
        expect(web.requested).toEqual([MIRROR, APPLE])
    })

    it('falls back to sec.gov when the mirror fails or serves something else', async () => {
        for (const reply of [{ status: 503, body: '' }, json({ blocked: true })]) {
            vi.resetModules()
            await unspaceFreshSiteQueue()
            registries = await import('../../../src/main/company/registries')
            const web = fakeWeb({
                [MIRROR]: reply,
                [TICKERS]: fixture('sec-tickers.json'),
                [APPLE]: fixture('sec-submissions.json'),
            })
            expect((await readSec(['Nasdaq:AAPL'], []))?.cik).toBe('0000320193')
            expect(web.requested).toEqual([MIRROR, TICKERS, APPLE])
        }
    })

    it.each(['New York Stock Exchange:AAPL', 'NYSE American:AAPL', 'Nasdaq Stock Market:AAPL'])(
        'takes a ticker on a US exchange (%s)',
        async (ticker) => {
            fakeWeb({
                [TICKERS]: fixture('sec-tickers.json'),
                [APPLE]: fixture('sec-submissions.json'),
            })
            expect((await readSec([ticker], []))?.cik).toBe('0000320193')
        },
    )

    it("ignores another market's ticker that a US filer shares", async () => {
        // Airbus is AIR on Euronext Paris; AIR on NYSE is AAR Corp.
        const web = fakeWeb({
            [TICKERS]: json({ 0: { cik_str: 1750, ticker: 'AIR', title: 'AAR CORP' } }),
        })
        expect(await readSec(['Euronext Paris:AIR'], ['Airbus'], 'airbus.com')).toBeNull()
        expect(await readSec(['AIR'], ['Airbus'], 'airbus.com')).toBeNull()
        expect(web.requested).toEqual([MIRROR, TICKERS])
    })

    it('matches a unique exact name, ignoring legal suffixes, when the filings name this site', async () => {
        fakeWeb({
            [TICKERS]: fixture('sec-tickers.json'),
            [APPLE]: appleWithWebsite('www.apple.com'),
        })
        expect((await readSec([], ['apple']))?.cik).toBe('0000320193')
    })

    it('refuses a name match whose filings name no website', async () => {
        fakeWeb({
            [TICKERS]: fixture('sec-tickers.json'),
            [APPLE]: fixture('sec-submissions.json'),
        })
        expect(await readSec([], ['apple'])).toBeNull()
    })

    it('still checks the website of a name match when Wikidata has only foreign tickers', async () => {
        fakeWeb({
            [TICKERS]: fixture('sec-tickers.json'),
            [APPLE]: appleWithWebsite('apple-farms.com'),
        })
        expect(await readSec(['London Stock Exchange:APL'], ['Apple'])).toBeNull()
    })

    it('refuses a name two filers share', async () => {
        const web = fakeWeb({
            [TICKERS]: json({
                0: { cik_str: 1, ticker: 'ACME', title: 'Acme Corp' },
                1: { cik_str: 2, ticker: 'ACMX', title: 'ACME, Inc.' },
            }),
        })
        expect(await readSec([], ['Acme'], 'acme.com')).toBeNull()
        expect(web.requested).toEqual([MIRROR, TICKERS])
    })

    it('refuses a name match whose filings name another website', async () => {
        fakeWeb({
            [TICKERS]: fixture('sec-tickers.json'),
            [APPLE]: appleWithWebsite('apple-farms.com'),
        })
        expect(await readSec([], ['Apple'])).toBeNull()
        expect((await readSec(['NASDAQ:AAPL'], []))?.cik).toBe('0000320193')
    })

    it('fetches the ticker table once, and again after a failure', async () => {
        const web = fakeWeb({ [TICKERS]: { status: 503, body: '' } })
        await expect(readSec(['Nasdaq:AAPL'], [])).rejects.toThrow('503')
        web.routes[TICKERS] = fixture('sec-tickers.json')
        web.routes[APPLE] = fixture('sec-submissions.json')
        await readSec(['Nasdaq:AAPL'], [])
        await readSec(['Nasdaq:AAPL'], [])
        expect(web.requested.filter((url) => url === TICKERS)).toHaveLength(2)
    })
})

describe('SEC ticker cache', () => {
    let dir: string
    let file: string
    beforeEach(async () => {
        vi.useFakeTimers({ toFake: ['Date'] })
        vi.setSystemTime(new Date(2026, 9, 1, 12))
        dir = await mkdtemp(path.join(tmpdir(), 'sec-cache-'))
        file = path.join(dir, 'cache', 'sec-tickers.json')
    })
    afterEach(() => rm(dir, { recursive: true, force: true }))

    /** A fresh copy of the module, as after a relaunch, pointed at the same cache file. */
    async function relaunch() {
        vi.resetModules()
        await unspaceFreshSiteQueue()
        registries = await import('../../../src/main/company/registries')
        registries.initSec(path.dirname(file))
    }
    const hours = (n: number) => vi.setSystemTime(Date.now() + n * 3_600_000)
    const tickerFetches = (web: { requested: string[] }) =>
        web.requested.filter((url) => url === TICKERS).length

    it('reuses the table from disk after a relaunch within a day', async () => {
        const web = fakeWeb({
            [TICKERS]: fixture('sec-tickers.json'),
            [APPLE]: fixture('sec-submissions.json'),
        })
        await relaunch()
        await readSec(['Nasdaq:AAPL'], [])
        const saved = JSON.parse(await readFile(file, 'utf8')) as { rows: unknown[] }
        expect(saved.rows).toHaveLength(3)

        hours(23)
        await relaunch()
        expect((await readSec(['Nasdaq:AAPL'], []))?.cik).toBe('0000320193')
        expect(tickerFetches(web)).toBe(1)
    })

    it('fetches it again once a day old, in a session that stays open too', async () => {
        const web = fakeWeb({
            [TICKERS]: fixture('sec-tickers.json'),
            [APPLE]: fixture('sec-submissions.json'),
        })
        await relaunch()
        await readSec(['Nasdaq:AAPL'], [])
        hours(25)
        await readSec(['Nasdaq:AAPL'], [])
        expect(tickerFetches(web)).toBe(2)
    })

    it('falls back to the stale copy when a refetch fails, and tries again an hour later', async () => {
        const web = fakeWeb({
            [TICKERS]: fixture('sec-tickers.json'),
            [APPLE]: fixture('sec-submissions.json'),
        })
        await relaunch()
        await readSec(['Nasdaq:AAPL'], [])
        hours(25)
        web.routes[TICKERS] = { status: 503, body: '' }

        expect((await readSec(['Nasdaq:AAPL'], []))?.cik).toBe('0000320193')
        await readSec(['Nasdaq:AAPL'], [])
        expect(tickerFetches(web)).toBe(2)

        hours(1)
        await readSec(['Nasdaq:AAPL'], [])
        expect(tickerFetches(web)).toBe(3)
    })

    it('fetches it fresh when the cache file is unreadable', async () => {
        const web = fakeWeb({
            [TICKERS]: fixture('sec-tickers.json'),
            [APPLE]: fixture('sec-submissions.json'),
        })
        await relaunch()
        await mkdir(path.dirname(file), { recursive: true })
        await writeFile(file, 'not json')
        expect((await readSec(['Nasdaq:AAPL'], []))?.cik).toBe('0000320193')
        expect(tickerFetches(web)).toBe(1)
    })
})

describe('SEC request spacing', () => {
    it('waits out the gap between back-to-back requests', async () => {
        fakeWeb({
            [TICKERS]: fixture('sec-tickers.json'),
            [APPLE]: fixture('sec-submissions.json'),
        })
        await readSec(['Nasdaq:AAPL'], [])

        expect(slept).toHaveBeenCalledTimes(1)
        const wait = slept.mock.calls[0]![0] as number
        expect(wait).toBeGreaterThan(900)
        expect(wait).toBeLessThanOrEqual(1000)
    })

    it('runs lookups one request at a time', async () => {
        fakeWeb({
            [TICKERS]: fixture('sec-tickers.json'),
            [APPLE]: fixture('sec-submissions.json'),
        })
        await Promise.all([readSec(['Nasdaq:AAPL'], []), readSec(['Nasdaq:AAPL'], [])])
        // One ticker table shared, then two submissions: each after the one before.
        expect(slept).toHaveBeenCalledTimes(2)
    })
})

describe('SEC backoff', () => {
    let dir: string
    beforeEach(async () => {
        vi.useFakeTimers({ toFake: ['Date'] })
        vi.setSystemTime(new Date(2026, 9, 1, 12))
        dir = await mkdtemp(path.join(tmpdir(), 'sec-pause-'))
        registries.initSec(dir)
    })
    afterEach(async () => {
        await registries.flushSec()
        await rm(dir, { recursive: true, force: true })
    })

    const hours = (n: number) => vi.setSystemTime(Date.now() + n * 3_600_000)
    const secRequests = (web: { requested: string[] }) =>
        web.requested.filter((url) => url.includes('sec.gov')).length

    it.each([403, 429])('stops asking sec.gov for an hour after a %i', async (status) => {
        const web = fakeWeb({
            [TICKERS]: fixture('sec-tickers.json'),
            [APPLE]: { status, body: '' },
        })
        await expect(readSec(['Nasdaq:AAPL'], [])).rejects.toMatchObject({ status })
        web.routes[APPLE] = fixture('sec-submissions.json')
        await expect(readSec(['Nasdaq:AAPL'], [])).rejects.toThrow('paused')
        expect(secRequests(web)).toBe(2)

        hours(1)
        expect((await readSec(['Nasdaq:AAPL'], []))?.cik).toBe('0000320193')
    })

    it('keeps the pause after a relaunch', async () => {
        const web = fakeWeb({
            [TICKERS]: fixture('sec-tickers.json'),
            [APPLE]: { status: 403, body: '' },
        })
        await expect(readSec(['Nasdaq:AAPL'], [])).rejects.toThrow('403')
        await registries.flushSec()
        expect(JSON.parse(await readFile(path.join(dir, 'sec-pause.json'), 'utf8'))).toHaveProperty(
            'until',
        )

        vi.resetModules()
        await unspaceFreshSiteQueue()
        registries = await import('../../../src/main/company/registries')
        registries.initSec(dir)
        web.routes[APPLE] = fixture('sec-submissions.json')
        await expect(readSec(['Nasdaq:AAPL'], [])).rejects.toThrow('paused')
        expect(secRequests(web)).toBe(2)
    })

    it('is not paused by a 503 or a missing filer', async () => {
        const web = fakeWeb({
            [TICKERS]: fixture('sec-tickers.json'),
            [APPLE]: { status: 503, body: '' },
        })
        await expect(readSec(['Nasdaq:AAPL'], [])).rejects.toThrow('503')
        delete web.routes[APPLE]
        expect(await readSec(['Nasdaq:AAPL'], [])).toBeNull()
        web.routes[APPLE] = fixture('sec-submissions.json')
        expect((await readSec(['Nasdaq:AAPL'], []))?.cik).toBe('0000320193')
    })
})
