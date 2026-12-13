// Reads each row's listing url (sc-165) so preview and commit can fill what the
// sheet left empty. The site queue (http.ts) spaces each host's requests, and a
// 429 waits and retries rather than failing the row. Reads are kept per url under the token,
// so a stop keeps what was read and a second run only reads the rest.
import type {
    ImportChoices,
    ImportListingsProgress,
    ImportListingsResult,
} from '../../shared/applicationImport'
import type { Message } from '../../i18n'
import { AppError } from '../handlers/shared'
import { hostKey } from '../http'
import { createFetcher } from '../listing/fetcher'
import { isNetworkError, readListing } from '../listing/parseListing'
import { readRows } from './applicationImport'
import { needsListing } from './rows'
import { sessionOf, stopRun, type ListingRead } from './session'

export type ListingTiming = { requestTimeoutMs: number }

const TIMING: ListingTiming = { requestTimeoutMs: 10_000 }
// A 429 holds its host in the queue (http.ts); the import waits it out this many times before failing the row.
const RATE_LIMIT_RETRIES = 3
/** Hosts read at once; each host's urls go one at a time. */
const HOST_WORKERS = 4

/** The same sentences a single read shows. */
function readError(err: unknown): Message {
    if (err instanceof AppError && err.key) return { key: err.key, params: err.params }
    if (err instanceof DOMException && err.name === 'TimeoutError')
        return { key: 'errors.listing.parseListing.timedOut' }
    if (isNetworkError(err)) return { key: 'errors.listing.parseListing.unreachable' }
    return { key: 'errors.listing.parseListing.unreadable' }
}

export async function ReadImportListings(
    token: string,
    choices: ImportChoices,
    onProgress: (progress: ImportListingsProgress) => void,
    timing: ListingTiming = TIMING,
): Promise<ImportListingsResult> {
    const session = sessionOf(token)
    if (session.listingsRun) throw new AppError('errors.import.listingReads.alreadyReading')
    const reads = session.listingReads
    const urls = [
        ...new Set(
            readRows(token, { ...choices, readListings: false }).flatMap((row) =>
                needsListing(row) ? [row.url] : [],
            ),
        ),
    ]
    const pending = urls.filter((url) => !reads.has(url) || 'error' in reads.get(url)!)
    const total = urls.length
    let done = total - pending.length

    const controller = new AbortController()
    const run = { stop: () => controller.abort() }
    session.listingsRun = run
    const { signal } = controller
    const fetcher = createFetcher(signal, {
        onRateLimit: 'wait',
        retries: RATE_LIMIT_RETRIES,
        timeoutMs: timing.requestTimeoutMs,
    })

    const byHost = new Map<string, string[]>()
    for (const url of pending) {
        const host = hostKey(new URL(url))
        byHost.set(host, [...(byHost.get(host) ?? []), url])
    }
    const queues = [...byHost.values()]

    async function work() {
        for (let queue = queues.shift(); queue; queue = queues.shift()) {
            for (const url of queue) {
                if (signal.aborted) return
                let read: ListingRead
                try {
                    read = { listing: await readListing(new URL(url), fetcher, new Date()) }
                } catch (err) {
                    if (signal.aborted) return
                    read = { error: readError(err) }
                }
                reads.set(url, read)
                onProgress({ token, done: ++done, total })
            }
        }
    }

    try {
        await Promise.all(Array.from({ length: Math.min(HOST_WORKERS, queues.length) }, work))
    } finally {
        if (session.listingsRun === run) session.listingsRun = null
    }
    const results = urls.map((url) => reads.get(url)).filter((read) => read !== undefined)
    return {
        total,
        read: results.filter((read) => 'listing' in read).length,
        failed: results.filter((read) => 'error' in read).length,
        stopped: signal.aborted,
    }
}

/** Keeps what was read. */
export function StopImportListings(token: string): Promise<void> {
    stopRun(token, 'listingsRun')
    return Promise.resolve()
}
