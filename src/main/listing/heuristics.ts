// The last resort, read off the trimmed page itself. Lowest priority in the
// merge, so it only fills what no structured source had. Workplace, employment
// and posted date are looked for only near the top, where a listing states them;
// further down "remote" and "contract" are as likely to be about something else.
import { TextNode } from 'node-html-parser'
import type { ParsedListing } from '../../shared/listingImport'
import {
    cleanText,
    mapEmployment,
    mapWorkplace,
    parseDate,
    parseOnsiteDays,
    parseRelativeDate,
    parseTravel,
} from './normalize'
import { mergeCompensation } from './pay'
import { readPayExtras } from './payExtras'
import { payFromText } from './payNotes'
import type { ListingPage } from './trimListingHtml'

const HEAD_CHARS = 1500
// "Remote Eligible No" is a label with its answer. "Remote: No experience needed" isn't.
const WORKPLACE = /\b(remote|hybrid|on-?site|in[- ]office)\b(?! eligible:? no\b)/i

// Tags become spaces: `.text` would run "Remote</p><p>Full-time" together.
const textOf = (html: string) => cleanText(html.replace(/<[^>]*>/g, ' ')) ?? ''

const INLINE_TAG = /<\/?(?:a|strong|b|em|i)\b[^>]*>/g
/** The same text with a line per block. */
const linesOf = (html: string) =>
    new TextNode(html.replace(INLINE_TAG, ' ').replace(/<[^>]*>/g, '\n')).text
        .replace(/[^\S\n]+/g, ' ')
        .replace(/ ?\n[ \n]*/g, '\n')
        .trim()

// page.html is trimListingHtml's own output, so an <h1> there has no attributes
// and holds only inline tags; no need to parse it again.
const heading = (html: string) =>
    cleanText(
        html
            .match(/<h1>([\s\S]*?)<\/h1>/)?.[1]
            ?.replace(/<br>/g, ' ')
            .replace(/<[^>]*>/g, ''),
    )

// Not seniority: "work with senior engineers" in the prose is no level.
function fromProse(html: string): Partial<ParsedListing> {
    const text = textOf(html)
    const onsiteDays = parseOnsiteDays(text)
    return {
        // Naming onsite days means the job isn't remote; five is every workday.
        workplaceType: onsiteDays === null ? null : onsiteDays < 5 ? 'hybrid' : 'onsite',
        onsiteDaysPerWeek: onsiteDays,
        travelPercent: parseTravel(text),
        compensation: mergeCompensation(payFromText(linesOf(html)), readPayExtras(text)),
    }
}

export function fromPage(page: ListingPage, now: Date): Partial<ParsedListing> {
    const text = textOf(page.html)
    const head = text.slice(0, HEAD_CHARS)

    const posted = head.match(/\bposted:?\s+([^.|]{1,40})/i)?.[1]
    const workplace = head.match(WORKPLACE)?.[1]
    const employment = head.match(
        /\b(full[- ]time|part[- ]time|per diem|contract[- ]to[- ]hire|contract|internship|temporary)\b/i,
    )?.[1]
    const prose = fromProse(page.html)

    return {
        jobTitle: heading(page.html) ?? page.title,
        companyName: page.siteName,
        description: page.html || null,
        datePosted: posted ? (parseRelativeDate(posted, now) ?? parseDate(posted, now)) : null,
        ...mapEmployment(employment),
        ...prose,
        workplaceType: mapWorkplace(workplace) ?? prose.workplaceType,
    }
}

/** The chosen description read the same way, for a source whose page body is
 *  empty (Workday) or never fetched (Greenhouse). */
export const fromDescription = (html: string | null): Partial<ParsedListing> =>
    html ? fromProse(html) : {}
