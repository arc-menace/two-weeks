// Greenhouse job pages carry no JSON-LD, but the public job board API has
// everything, pay included, so the page itself is never fetched. Jobs embedded on
// a company's own site (?gh_jid=) render in an iframe, so that page is read only
// for the board's slug.
import { detectBoard } from '../../company/jobBoards'
import { AppError } from '../../handlers/shared'
import { RateLimitedError } from '../../http'
import type { Fetcher } from '../fetcher'
import {
    cleanText,
    descriptionHtml,
    isObj,
    mapEmployment,
    mapWorkplace,
    parseDate,
    type Obj,
} from '../normalize'
import { basePackage, payFromNumbers } from '../pay'
import { payLabel, payNotes } from '../payNotes'
import { trimListingHtml } from '../trimListingHtml'
import type { ListingSource, SourceRead } from './source'

const HOST = /^(?:job-boards|boards)(?:\.eu)?\.greenhouse\.io$/i
const GREENHOUSE_URL = /(?:https?:)?\/\/[\w.-]*greenhouse\.io\/[^\s"'<>\\)]*/gi
// Each wrong slug is a request, and a careers page can link several boards.
const MAX_BOARD_TRIES = 3
// Second-level names that aren't the company's, as in acme.co.uk.
const NOT_A_NAME = new Set(['co', 'com', 'org', 'net', 'gov', 'ac', 'edu'])

type Job = { board: string; id: string }

function job(url: URL): Job | null {
    const match = url.hostname.match(HOST)
    if (!match) return null
    const path = url.pathname.match(/^\/([^/]+)\/jobs\/(\d+)/)
    if (path && path[1] !== 'embed') return { board: path[1]!, id: path[2]! }
    // The embedded form: /embed/job_app?for=<board>&token=<id>
    const board = url.searchParams.get('for')
    const id = url.searchParams.get('token')
    return board && id && /^\d+$/.test(id) ? { board, id } : null
}

function embeddedId(url: URL): string | null {
    const id = url.searchParams.get('gh_jid')
    return id && /^\d+$/.test(id) && !HOST.test(url.hostname) ? id : null
}

/** Boards the page links, then the site's own name: job ids are global, so a
 *  wrong guess finds nothing rather than someone else's job. */
function boardsFor(source: string, landed: URL): string[] {
    const boards = [...source.matchAll(GREENHOUSE_URL)]
        .map((m) => detectBoard(m[0].startsWith('//') ? `https:${m[0]}` : m[0]))
        .filter((b) => b?.provider === 'greenhouse')
        .map((b) => b!.slug)
    const name = landed.hostname
        .toLowerCase()
        .split('.')
        .slice(0, -1)
        .findLast((label) => !NOT_A_NAME.has(label))
    if (name && name !== 'www') boards.push(name)
    const seen = new Set<string>()
    return boards.filter((b) => !seen.has(b) && seen.add(b)).slice(0, MAX_BOARD_TRIES)
}

/** A company's custom field, found by a name like "Location Type". */
function metadata(posting: Obj, name: RegExp): unknown {
    const fields = Array.isArray(posting.metadata) ? posting.metadata : []
    const field: unknown = fields.find((f: unknown) => isObj(f) && name.test(String(f.name)))
    return isObj(field) ? field.value : null
}

/** One of the posting's ranges, with the heading shown over it ("Ontario Pay Range"). */
function payRange(range: unknown) {
    if (!isObj(range)) return null
    const pay = payFromNumbers(
        Number(range.min_cents) / 100,
        Number(range.max_cents) / 100,
        range.currency_type,
        range.title,
    )
    return pay && { label: payLabel(cleanText(range.title)), pay }
}

/** Null when the API answers with something other than a posting. */
async function readJob({ board, id }: Job, url: URL, fetcher: Fetcher): Promise<SourceRead | null> {
    // EU boards too: boards-api.eu.greenhouse.io has no DNS record, and this host serves them.
    const api = new URL(
        `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs/${id}`,
    )
    api.searchParams.set('pay_transparency', 'true')
    const posting = await fetcher.json(api)
    if (!isObj(posting)) return null

    const ranges: unknown[] = Array.isArray(posting.pay_input_ranges)
        ? posting.pay_input_ranges
        : []
    const [chosen, ...others] = ranges.map(payRange)
    const notes =
        chosen &&
        payNotes(
            chosen,
            others.filter((range) => range !== null),
        )
    const base = typeof posting.absolute_url === 'string' ? posting.absolute_url : url.toString()

    return {
        listing: {
            jobTitle: cleanText(posting.title),
            companyName: cleanText(posting.company_name),
            description: descriptionHtml(posting.content, base),
            datePosted: parseDate(posting.first_published ?? posting.updated_at),
            ...mapEmployment(metadata(posting, /employment|job type/i)),
            workplaceType: mapWorkplace(metadata(posting, /location type|workplace|remote/i)),
            location: isObj(posting.location) ? cleanText(posting.location.name) : null,
            compensation: basePackage(chosen?.pay ?? null, notes),
        },
        page: null,
    }
}

export const greenhouse: ListingSource = {
    matches: (url) => job(url) !== null || embeddedId(url) !== null,

    async read(url, fetcher) {
        const direct = job(url)
        if (direct) return (await readJob(direct, url, fetcher)) ?? { listing: {}, page: null }

        const id = embeddedId(url)!
        const { source, url: landed } = await fetcher.html(url)
        for (const board of boardsFor(source, new URL(landed))) {
            try {
                const read = await readJob({ board, id }, url, fetcher)
                if (read) return read
            } catch (err) {
                // A 404 is a wrong slug; anything else, like a cancel or a 429, ends the read.
                if (!(err instanceof AppError) || err instanceof RateLimitedError) throw err
            }
        }
        return { listing: {}, page: trimListingHtml(source, landed) }
    },
}
