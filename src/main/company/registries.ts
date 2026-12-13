// SEC EDGAR, for US public companies: the ticker table's cache, the request queue and the pause
// after a block. Matching and the filer's fields are in secRecords.ts; GLEIF is in gleif.ts.
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import type { SecProfile } from '../../shared/companyProfile'
import { writeAtomic } from '../atomicWrite'
import { appTag } from '../http'
import { getJson, RequestFailed } from './request'
import { filerUrl, findFiler, secProfile, tickerRows, type TickerRow } from './secRecords'
import { sourceRule } from './sourceSwitch'
import { isObj } from './values'

type TickerTable = { rows: TickerRow[]; fetchedAt: number }

const HOUR_MS = 60 * 60 * 1000
// The table is ~800KB and the same for every company. Every install sends the same contact, so
// it is kept on disk for a day rather than fetched each session.
const TICKER_MAX_AGE_MS = 24 * HOUR_MS
// When a refetch fails, the stale copy serves this long before trying again.
const TICKER_RETRY_MS = HOUR_MS
// The site rebuilds a copy daily, so installs don't each pull it from sec.gov.
const TICKER_MIRROR_URL = 'https://two-weeks.net/data/sec/company_tickers.json'
const SEC_TICKER_URL = 'https://www.sec.gov/files/company_tickers.json'
// EDGAR's fair-access limit is 10 a second; the launch pass could burst. One a second is plenty.
const SEC_REQUEST_GAP_MS = 1000
// The site's switch can slow requests down, never speed them up, and never past this.
const SEC_MAX_GAP_MS = 60_000
// A 403 or 429 is EDGAR throttling or blocking us. Its rate blocks lift after about ten minutes;
// waiting longer also covers a block on the User-Agent.
const SEC_PAUSE_MS = HOUR_MS

let cacheDir: string | null = null
let tickers: { table: Promise<TickerTable>; expires: number } | null = null
let secQueue: Promise<unknown> = Promise.resolve()
let lastSecRequest = 0
let pausedUntil: Promise<number> | null = null
// The pause's write, kept so a quit or a test can wait for it instead of exiting mid-rename.
let pauseSaved: Promise<void> = Promise.resolve()

/** Where the ticker table and a pause live between launches. Unset (the CLI, tests), the table is
 *  fetched once a session and a pause is forgotten. */
export function initSec(dir: string) {
    cacheDir = dir
}

const tickerFile = () => cacheDir && path.join(cacheDir, 'sec-tickers.json')
const pauseFile = () => cacheDir && path.join(cacheDir, 'sec-pause.json')

// EDGAR refuses a User-Agent with no contact. The project's address, not the user's: the user's
// would tie them to every company they look up, and the app's code is what the SEC would complain
// about. The version tells a complaint which release it is about.
const secHeaders = () => ({
    'user-agent': `${appTag()} contact@two-weeks.net`,
})

const writeJson = (file: string, data: unknown) =>
    writeAtomic(file, JSON.stringify(data), { makeFolder: true })

function readPause(): Promise<number> {
    pausedUntil ??= (async () => {
        const file = pauseFile()
        if (!file) return 0
        try {
            const data: unknown = JSON.parse(await readFile(file, 'utf8'))
            return isObj(data) && typeof data.until === 'number' ? data.until : 0
        } catch {
            return 0
        }
    })()
    return pausedUntil
}

function pause() {
    const until = Date.now() + SEC_PAUSE_MS
    pausedUntil = Promise.resolve(until)
    console.warn(`[sec] blocked or throttled; no requests until ${new Date(until).toISOString()}`)
    const file = pauseFile()
    if (!file) return
    pauseSaved = pauseSaved
        .then(() => writeJson(file, { until }))
        .catch((err: unknown) => console.warn('[sec] could not save the pause:', err))
}

/** Resolves once a pause being saved is on disk (or failed), so quitting doesn't leave a temp file. */
export function flushSec(): Promise<void> {
    return pauseSaved
}

/** Every sec.gov request, one at a time and at least SEC_REQUEST_GAP_MS apart, and none while
 *  paused after a block. */
function secJson(url: string): Promise<unknown> {
    const run = secQueue.then(async () => {
        const until = await readPause()
        if (Date.now() < until)
            throw new RequestFailed(`${url}: paused until ${new Date(until).toISOString()}`)
        const gap = Math.min(
            Math.max(SEC_REQUEST_GAP_MS, (await sourceRule('sec'))?.minGapMs ?? 0),
            SEC_MAX_GAP_MS,
        )
        const wait = lastSecRequest + gap - Date.now()
        if (wait > 0) await sleep(wait)
        lastSecRequest = Date.now()
        try {
            return await getJson(url, { headers: secHeaders() })
        } catch (err) {
            if (err instanceof RequestFailed && (err.status === 403 || err.status === 429)) pause()
            throw err
        }
    })
    secQueue = run.catch(() => {})
    return run
}

/** The site's copy, else sec.gov's. */
async function fetchTickers(): Promise<TickerRow[]> {
    try {
        const rows = tickerRows(await getJson(TICKER_MIRROR_URL))
        if (rows) return rows
        console.warn('[sec] the ticker mirror had no table; asking sec.gov')
    } catch (err) {
        console.warn(
            '[sec] no ticker mirror; asking sec.gov:',
            err instanceof Error ? err.message : err,
        )
    }
    const rows = tickerRows(await secJson(SEC_TICKER_URL))
    if (!rows) throw new Error('SEC ticker table unreadable')
    return rows
}

async function readCachedTickers(): Promise<TickerTable | null> {
    const cacheFile = tickerFile()
    if (!cacheFile) return null
    try {
        const data: unknown = JSON.parse(await readFile(cacheFile, 'utf8'))
        if (!isObj(data) || typeof data.fetchedAt !== 'number' || !Array.isArray(data.rows))
            return null
        return { rows: data.rows as TickerRow[], fetchedAt: data.fetchedAt }
    } catch {
        return null // never written, or unreadable: fetch it again
    }
}

async function writeCachedTickers(table: TickerTable) {
    const cacheFile = tickerFile()
    if (cacheFile) await writeJson(cacheFile, table)
}

/** The disk copy while fresh, else a fetch; a failed fetch falls back to any older copy. */
async function tickerTable(): Promise<{ table: TickerTable; expires: number }> {
    const cached = await readCachedTickers()
    if (cached && Date.now() - cached.fetchedAt < TICKER_MAX_AGE_MS)
        return { table: cached, expires: cached.fetchedAt + TICKER_MAX_AGE_MS }
    try {
        const table = { rows: await fetchTickers(), fetchedAt: Date.now() }
        await writeCachedTickers(table).catch((err) =>
            console.warn('[sec] could not cache the ticker table:', err),
        )
        return { table, expires: table.fetchedAt + TICKER_MAX_AGE_MS }
    } catch (err) {
        if (!cached) throw err
        return { table: cached, expires: Date.now() + TICKER_RETRY_MS }
    }
}

/** Lookups running together share one load. It is kept until it expires, or dropped if it
 *  fails so the next lookup tries again. */
function loadTickers(): Promise<TickerRow[]> {
    if (!tickers || Date.now() >= tickers.expires) {
        const loading = tickerTable()
        const entry = { table: loading.then((t) => t.table), expires: Infinity }
        loading.then(
            (t) => (entry.expires = t.expires),
            () => {
                if (tickers === entry) tickers = null
            },
        )
        tickers = entry
    }
    return tickers.table.then((t) => t.rows)
}

export async function readSec(
    host: string,
    tickers: string[],
    names: string[],
): Promise<SecProfile | null> {
    const found = findFiler(await loadTickers(), tickers, names)
    return found && secProfile(await secJson(filerUrl(found)), found, host)
}
