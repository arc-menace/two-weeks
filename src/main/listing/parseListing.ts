/**
 * Reads a pasted listing url into a ParsedListing. Runs in main because the
 * renderer's CSP and CORS would block the requests, and is cancelled by an id the
 * renderer picked, since an AbortSignal cannot cross IPC.
 *
 * Layers, highest priority first: a board-specific source, the page's JSON-LD,
 * then heuristics on the page text, then the merged title's level words. Each
 * field takes the first non-null value, except pay, where each kind does: a
 * board's salary and the prose's benefits both land in one package.
 */
import { hasOnsiteDays } from '../../shared/jobListing'
import { toSiteUrl } from '../../shared/externalLink'
import { EMPTY_PARSED_LISTING, type ParsedListing } from '../../shared/listingImport'
import { AppError } from '../handlers/shared'
import { RateLimitedError } from '../http'
import { track } from '../telemetry/telemetry'
import { assertReadable, createFetcher, MAX_HTML_BYTES, type Fetcher } from './fetcher'
import { fromDescription, fromPage } from './heuristics'
import { fromJsonLd } from './jsonLd'
import { seniorityFromTitle } from './normalize'
import { mergeCompensation } from './pay'
import { adp } from './sources/adp'
import { avature } from './sources/avature'
import { florecruit } from './sources/florecruit'
import { greenhouse } from './sources/greenhouse'
import { jobright } from './sources/jobright'
import { lever } from './sources/lever'
import type { ListingSource } from './sources/source'
import { workable } from './sources/workable'
import { workday } from './sources/workday'
import { htmlToMarkdown } from './toMarkdown'
import { trimListingHtml } from './trimListingHtml'

const REQUEST_TIMEOUT_MS = 10_000

const SOURCES: ListingSource[] = [
    adp,
    avature,
    florecruit,
    greenhouse,
    jobright,
    lever,
    workable,
    workday,
]

export function mergeListings(parts: (Partial<ParsedListing> | null | undefined)[]): ParsedListing {
    const merged: Record<string, unknown> = { ...EMPTY_PARSED_LISTING }
    for (const part of parts) {
        if (!part) continue
        for (const key of Object.keys(EMPTY_PARSED_LISTING)) {
            if (key === 'compensation') continue
            const value = part[key as keyof ParsedListing]
            if (merged[key] === null && value != null) merged[key] = value
        }
        merged.compensation = mergeCompensation(
            merged.compensation as ParsedListing['compensation'],
            part.compensation ?? null,
        )
    }
    const listing = merged as ParsedListing
    if (!hasOnsiteDays(listing.workplaceType)) listing.onsiteDaysPerWeek = null
    // Hours alone, with no pay to go with them, aren't worth saving.
    if (!listing.compensation?.items.length) listing.compensation = null
    return listing
}

/**
 * A second reader, asked after the parsers with the page and what they found.
 * Its answer ranks below the structured layers and above the heuristics.
 */
export type ListingAiReader = (
    page: { url: string; html: string },
    found: ParsedListing,
) => Promise<Partial<ParsedListing>>

function finish(parts: (Partial<ParsedListing> | null | undefined)[]): ParsedListing {
    const merged = mergeListings(parts)
    const listing = mergeListings([
        merged,
        fromDescription(merged.description),
        // From whichever layer's title won, and below every layer's own level.
        { seniority: seniorityFromTitle(merged.jobTitle) },
    ])
    // Last, so every layer above reads the HTML.
    return { ...listing, description: htmlToMarkdown(listing.description) }
}

export async function readListing(
    url: URL,
    fetcher: Fetcher,
    now: Date,
    readWithAi?: ListingAiReader,
): Promise<ParsedListing> {
    assertReadable(url)
    const source = SOURCES.find((s) => s.matches(url))
    const read = source ? await source.read(url, fetcher, now) : null
    const page = read ? read.page : await fetcher.page(url)
    const structured = [read?.listing, page && fromJsonLd(page.structuredData, page.url)]
    const heuristic = page && fromPage(page, now)
    if (heuristic && read?.notRemote && heuristic.workplaceType === 'remote')
        heuristic.workplaceType = null
    const found = finish([...structured, heuristic])
    if (!readWithAi) return found

    // A source that never fetched the page (Greenhouse) still has its description.
    const html = page?.html || mergeListings(structured).description
    if (!html) throw new AppError('errors.listing.parseListing.nothingToRead')
    const ai = await readWithAi({ url: page?.url ?? url.toString(), html }, found)
    // The model's skills carry the years the text asks for, which no structured layer has.
    return finish([ai.skills ? { skills: ai.skills } : null, ...structured, ai, heuristic])
}

const inFlight = new Map<string, AbortController>()

/** Resolves null when cancelled; anything else that goes wrong is an AppError. */
export function ParseListingUrl(requestId: string, rawUrl: string): Promise<ParsedListing | null> {
    return trackListingRead('parser', parseUrl(requestId, rawUrl))
}

/** Counts a read once it settles. A cancelled one says nothing about the board and LinkedIn is never asked,
 *  so neither is counted. */
export async function trackListingRead<T extends ParsedListing | null>(
    via: 'parser' | 'ai',
    read: Promise<T>,
): Promise<T> {
    try {
        const listing = await read
        if (listing) track('listing read', { with: via, result: 'ok' })
        return listing
    } catch (err) {
        if (err instanceof AppError && err.key === 'errors.listing.parseListing.linkedIn') throw err
        const result = err instanceof RateLimitedError ? 'rate_limited' : 'failed'
        track('listing read', { with: via, result })
        throw err
    }
}

/** Shares ParseListingUrl's request ids, so CancelParseListingUrl stops either. */
export function ParseListingUrlWithAi(
    requestId: string,
    rawUrl: string,
    makeReader: (signal: AbortSignal) => ListingAiReader,
): Promise<ParsedListing | null> {
    return parseUrl(requestId, rawUrl, makeReader)
}

async function parseUrl(
    requestId: string,
    rawUrl: string,
    makeReader?: (signal: AbortSignal) => ListingAiReader,
): Promise<ParsedListing | null> {
    const url = toSiteUrl(rawUrl)
    if (!url) throw new AppError('errors.listing.parseListing.notWebAddress')

    const controller = new AbortController()
    inFlight.get(requestId)?.abort()
    inFlight.set(requestId, controller)
    // The timeout runs per request from when it leaves the host's queue, so a read spaced behind others doesn't time out waiting
    const fetcher = createFetcher(controller.signal, { timeoutMs: REQUEST_TIMEOUT_MS })

    try {
        const listing = await readListing(url, fetcher, new Date(), makeReader?.(controller.signal))
        return controller.signal.aborted ? null : listing
    } catch (err) {
        if (controller.signal.aborted) return null
        throw readFailure(url, err)
    } finally {
        if (inFlight.get(requestId) === controller) inFlight.delete(requestId)
    }
}

/**
 * Reads the listing a browser has open (the extension's tab). A board with a source is
 * read as a pasted url is: its API or signed-out page is what the source knows, and a
 * signed-in page often lacks it. Any other site is read from the page sent, with no
 * request, and so is a board whose own read fails. A page of a board's app (`appHost`)
 * never is: it fails when its own read does, or when its url names no listing. LinkedIn
 * isn't read from the page sent either.
 */
export async function readSentPage(
    url: URL,
    html: string,
    fetcher: Fetcher,
    now: Date,
): Promise<ParsedListing> {
    assertReadable(url)
    const source = SOURCES.find((s) => s.matches(url))
    if (source) {
        try {
            return await readListing(url, fetcher, now)
        } catch (err) {
            if (source.appHost) throw err
            console.warn('[listing] read only the sent page for', url.href, err)
        }
    }
    if (SOURCES.some((s) => s.appHost?.test(url.hostname)))
        throw new AppError('errors.listing.parseListing.unreadable')
    // Cut in characters, near enough to the fetcher's byte cap for the same reason.
    const page = trimListingHtml(html.slice(0, MAX_HTML_BYTES), url.href)
    return finish([fromJsonLd(page.structuredData, page.url), fromPage(page, now)])
}

export function ParseListingPage(rawUrl: string, html: string): Promise<ParsedListing> {
    return trackListingRead('parser', parsePage(rawUrl, html))
}

async function parsePage(rawUrl: string, html: string): Promise<ParsedListing> {
    const url = toSiteUrl(rawUrl)
    if (!url) throw new AppError('errors.listing.parseListing.notWebAddress')
    // Saves come in a row from one board, so a rate limit is waited out once rather than failing the save.
    const fetcher = createFetcher(new AbortController().signal, {
        timeoutMs: REQUEST_TIMEOUT_MS,
        onRateLimit: 'wait',
        retries: 1,
    })
    try {
        return await readSentPage(url, html, fetcher, new Date())
    } catch (err) {
        throw readFailure(url, err)
    }
}

/** A failed read as the AppError to show for it. */
function readFailure(url: URL, err: unknown): AppError {
    if (err instanceof AppError) return err
    if (err instanceof DOMException && err.name === 'TimeoutError')
        return new AppError('errors.listing.parseListing.timedOut')
    if (isNetworkError(err)) return new AppError('errors.listing.parseListing.unreachable')
    console.error('[listing] could not read a page:', err, url.href)
    return new AppError('errors.listing.parseListing.unreadable')
}

/** What fetch throws when the request or its body fails, as opposed to a
 *  page that arrived and couldn't be read. */
export function isNetworkError(err: unknown): boolean {
    return (
        err instanceof TypeError && (err.message === 'fetch failed' || err.message === 'terminated')
    )
}

/** A no-op once the read has settled. */
export function CancelParseListingUrl(requestId: string): Promise<void> {
    inFlight.get(requestId)?.abort()
    return Promise.resolve()
}

/** On quit, so no AI read's CLI process outlives the app. */
export function cancelAllListingReads() {
    for (const controller of inFlight.values()) controller.abort()
}
