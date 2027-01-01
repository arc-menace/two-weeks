// Turns the many ways sites spell a listing's facts into the app's values. Every
// extractor goes through these, so "FULL_TIME", "Full-time" and "Full time" all
// land as the same `fullTime`. Unrecognised input reads as null, never a guess.
import { TextNode } from 'node-html-parser'
import { toSiteUrl } from '../../shared/externalLink'
import { isValidOnsiteDays, isValidTravelPercent, SENIORITY_LEVELS } from '../../shared/jobListing'
import type { ParsedListing } from '../../shared/listingImport'
import { cleanHtml, escapeText, parseHtml } from './trimListingHtml'

export type Obj = Record<string, unknown>
export const isObj = (value: unknown): value is Obj =>
    typeof value === 'object' && value !== null && !Array.isArray(value)

/** Decodes entities and collapses whitespace; null when nothing is left. */
export function cleanText(value: unknown): string | null {
    if (typeof value !== 'string') return null
    const text = new TextNode(value).text.replace(/\s+/g, ' ').trim()
    return text || null
}

/** An http(s) site, or null. `notHost` drops a link back to the board itself. */
export function siteUrl(value: unknown, notHost?: string): string | null {
    const url = toSiteUrl(cleanText(value))
    if (!url || (notHost && url.hostname === notHost)) return null
    // A bare origin, as a user would type it, rather than with a trailing slash.
    return url.pathname === '/' && !url.search ? url.origin : url.href
}

/** Each place's parts ("Austin", "TX", "US") as one text, several joined as the
 *  location column writes them. */
export function joinPlaces(places: unknown[][]): string | null {
    const texts = places.map((parts) =>
        [...new Set(parts.map(cleanText).filter(Boolean))].join(', '),
    )
    return [...new Set(texts.filter(Boolean))].join('; ') || null
}

// Adecco escapes every symbol by number (`&#60;p&#62;`).
const ESCAPED_TAG = /&(?:lt|#0*60|#x0*3c);[a-z]/i

const BLOCK_TAG = String.raw`<\/?(?:p|div|br|hr|ul|ol|li|h[1-6]|table|section|blockquote)\b[^<>]*>`
// Lever writes an escaped line break, a backslash and an n, as text of its own beside a block or at the end.
const STRAY_NEWLINE = new RegExp(
    String.raw`(${BLOCK_TAG}\s*)(?:\\n\s*)+(?=<)|(<[^<>]*>\s*)(?:\\n\s*)+(?=${BLOCK_TAG}|$)`,
    'gi',
)

/**
 * A description as cleaned HTML, whatever it arrived as: markup, markup with
 * its entities escaped (Greenhouse), or plain text (Workday), which becomes a
 * paragraph per line.
 */
export function descriptionHtml(value: unknown, base: string): string | null {
    if (typeof value !== 'string' || !value.trim()) return null
    let source = value
    if (!/<[a-z]/i.test(source) && ESCAPED_TAG.test(source)) source = new TextNode(source).text
    if (!/<[a-z]/i.test(source)) {
        const paragraphs = source
            .split(/\n+/)
            .map((line) => line.trim())
            .filter(Boolean)
        return paragraphs.map((line) => `<p>${escapeText(line)}</p>`).join('\n') || null
    }
    return cleanHtml(parseHtml(source.replace(STRAY_NEWLINE, '$1$2')), base) || null
}

type Employment = Pick<ParsedListing, 'employmentType' | 'engagementType'>

// Checked in order against each part as lowercase words. A match is cut out
// before the next rule, so "Full Time Contract" yields both halves and
// "contract" can't claim "Contract to hire" again.
const EMPLOYMENT_RULES: [RegExp, Partial<Employment>][] = [
    [/\bcontract ?to ?hire\b/, { engagementType: 'contractToHire' }],
    [/\bfull ?time\b/, { employmentType: 'fullTime' }],
    [/\bpart ?time\b/, { employmentType: 'partTime' }],
    [/\bper ?diem\b/, { employmentType: 'perDiem' }],
    [/\binterns?(?:hips?)?\b/, { engagementType: 'internship' }],
    [/\bapprentice(?:s|ships?)?\b/, { engagementType: 'apprenticeship' }],
    [/\bseasonal\b/, { engagementType: 'seasonal' }],
    [/\btemp(?:orary)?\b/, { engagementType: 'temporary' }],
    [/\bcontract(?:s|or|ors)?\b/, { engagementType: 'contract' }],
    [/\bpermanent\b/, { engagementType: 'permanent' }],
    [/\bregular\b/, { engagementType: 'permanent' }],
]

/** One value or a list ("FULL_TIME", ["FULL_TIME", "CONTRACTOR"], "Full-time, Contract"). */
export function mapEmployment(value: unknown): Employment {
    const result: Employment = { employmentType: null, engagementType: null }
    const values = (Array.isArray(value) ? value : [value]).filter(
        (v): v is string => typeof v === 'string',
    )
    for (const part of values.flatMap((v) => v.split(/[,/|;]|\band\b/i))) {
        let key = part.toLowerCase().replace(/[^a-z]+/g, ' ')
        for (const [pattern, mapped] of EMPLOYMENT_RULES) {
            if (!pattern.test(key)) continue
            key = key.replace(pattern, ' ')
            result.employmentType ??= mapped.employmentType ?? null
            result.engagementType ??= mapped.engagementType ?? null
        }
    }
    return result
}

export function mapWorkplace(value: unknown): string | null {
    const values = (Array.isArray(value) ? value : [value]).filter(
        (v): v is string => typeof v === 'string',
    )
    const key = values
        .join(' ')
        .toLowerCase()
        .replace(/[^a-z]/g, '')
    if (!key) return null
    if (key.includes('hybrid')) return 'hybrid'
    if (/remote|telecommute|workfromhome|wfh/.test(key)) return 'remote'
    if (/onsite|inoffice|inperson|office/.test(key)) return 'onsite'
    return null
}

const localDate = (year: number, month: number, day: number): Date | null => {
    const date = new Date(year, month - 1, day)
    // Date rolls 2026-13-40 over into a real day; that is a bad input, not a date.
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day)
        return null
    return date
}

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())

/** Four digits, or the year of "5/4/26". */
const HAS_YEAR = /\b\d{4}\b|\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2}\b/

/**
 * An absolute date as local midnight of the day the site wrote. The time and
 * offset are dropped rather than converted: "2026-10-13T23:00-05:00" was posted
 * on the 13th, wherever the reader is. A date with no year ("May 6", "5/3") is
 * the latest one not after `now`; V8 would make it 2001.
 */
export function parseDate(value: unknown, now = new Date()): Date | null {
    if (typeof value === 'number') {
        return Number.isFinite(value) && value > 0 ? startOfDay(new Date(value)) : null
    }
    if (typeof value !== 'string') return null
    const iso = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (iso) return localDate(Number(iso[1]), Number(iso[2]), Number(iso[3]))
    const parsed = Date.parse(value)
    if (Number.isNaN(parsed)) return null
    if (HAS_YEAR.test(value)) return startOfDay(new Date(parsed))

    // Appended rather than set after, so "Feb 29" reads in a leap year.
    const inYear = (year: number) => {
        const time = Date.parse(`${value} ${year}`)
        return Number.isNaN(time) ? null : startOfDay(new Date(time))
    }
    const thisYear = inYear(now.getFullYear())
    if (thisYear && thisYear <= now) return thisYear
    return inYear(now.getFullYear() - 1)
}

const NUMBER_WORDS: Record<string, number> = { a: 1, an: 1, one: 1 }

/** "1 week ago", "30+ Days Ago", "Posted today", "yesterday", as local midnight. */
export function parseRelativeDate(value: unknown, now: Date): Date | null {
    if (typeof value !== 'string') return null
    const text = value.toLowerCase()
    const today = startOfDay(now)
    if (/\b(today|just now)\b/.test(text)) return today
    if (/\byesterday\b/.test(text))
        return new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)

    const match = text.match(
        /\b(\d+|an?|one)\+?\s*(second|minute|hour|day|week|month|year)s?\s+ago\b/,
    )
    if (!match) return null
    const count = NUMBER_WORDS[match[1]!] ?? Number(match[1])
    const [y, m, d] = [today.getFullYear(), today.getMonth(), today.getDate()]
    switch (match[2]) {
        case 'day':
            return new Date(y, m, d - count)
        case 'week':
            return new Date(y, m, d - count * 7)
        case 'month':
            return new Date(y, m - count, d)
        case 'year':
            return new Date(y - count, m, d)
        default:
            return today // seconds, minutes, hours
    }
}

const DAY_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5 }
const DAYS = String.raw`([1-5]|one|two|three|four|five)(?:\s*(?:-|to|or)\s*[1-5])?\s*days?\s*(?:a|per|each|\/|every)\s*week`
// "office" needs its preposition ("in the office"); "on-site" and "in person" carry their own.
const PLACE = String.raw`(?:(?:in|at|from)\s+(?:the\s+)?office|on-?site|on site|in[- ]person)`
const ONSITE_DAYS = [
    new RegExp(String.raw`${DAYS}[^.\n]{0,30}?\b${PLACE}`, 'i'),
    new RegExp(String.raw`\b(?:in[- ]office|on-?site|in[- ]person)\b[^.\n]{0,30}?\b${DAYS}`, 'i'),
]

/** "3 days a week in the office", "in-office 2-3 days per week" → the lower figure. */
export function parseOnsiteDays(text: string): number | null {
    for (const pattern of ONSITE_DAYS) {
        const word = text.match(pattern)?.[1]?.toLowerCase()
        if (!word) continue
        const days = DAY_WORDS[word] ?? Number(word)
        if (isValidOnsiteDays(days)) return days
    }
    return null
}

// Titles skip "Manager" and "Executive": a Product Manager or Account Executive is an individual contributor.
const TITLE_SENIORITY: [RegExp, string][] = [
    // No "CRO": in pharma it is a contract research organization, not a chief revenue officer.
    [
        /\b(?:chief|ceo|cto|cfo|coo|cio|ciso|cmo|cpo|cso|cdo|cxo|vp|svp|evp|vice president)\b/,
        'executive',
    ],
    [/\b(?:director|head of)\b/, 'director'],
    // "Lead" is also the metal ("Lead Abatement Technician") and a sales term ("Lead Generation").
    [
        /\blead\b(?! (?:gen|abatement|based|paint|inspect|risk|hazard|remediation|poisoning|safety))/,
        'lead',
    ],
    // Outside tech, a Staff Accountant or Staff Nurse is an ordinary rank.
    [
        /\bprincipal\b|\bstaff\b(?=.*\b(?:engineer|developer|scientist|designer|architect|researcher|sre|swe)\b)/,
        'staff',
    ],
    [/\b(?:senior|sr|snr)\b/, 'senior'],
    [/\b(?:mid ?level|intermediate)\b/, 'mid'],
    [/\b(?:junior|jr|entry ?level|new grad(?:uate)?)\b/, 'entry'],
    [/\binterns?(?:hip)?\b/, 'intern'],
]

// A board's own level label, where "Executive" and "Manager" mean what they say.
const LABEL_SENIORITY: [RegExp, string][] = [
    [/\bexecutive\b/, 'executive'],
    [/\bmanag(?:er|ement)\b/, 'lead'],
    // A label of just "Staff" is the level; only a title can mean a Staff Nurse.
    [/^staff(?: level)?$/, 'staff'],
    ...TITLE_SENIORITY,
]

const SENIORITY_RANK = new Map<string, number>(
    SENIORITY_LEVELS.map((level, index) => [level.value, index]),
)
// Longer than this is a sentence: "work with senior engineers" names no level.
const MAX_SENIORITY_LABEL_WORDS = 4

const seniorityKey = (value: string) =>
    value
        .toLowerCase()
        .replace(/[^a-z]+/g, ' ')
        .trim()

function matchSeniority(key: string, rules: [RegExp, string][]): string | null {
    // "Mid-Senior level" spans two levels, so it names neither.
    if (/\bmid senior\b/.test(key)) return null
    // SENIORITY_LEVELS order decides, so "Senior Director" reads as director.
    let best: string | null = null
    for (const [pattern, level] of rules) {
        if (!pattern.test(key)) continue
        if (best === null || SENIORITY_RANK.get(level)! > SENIORITY_RANK.get(best)!) best = level
    }
    return best
}

/** A job title's level ("Sr. Software Engineer" → senior), or null. */
export function seniorityFromTitle(title: string | null): string | null {
    return title ? matchSeniority(seniorityKey(title), TITLE_SENIORITY) : null
}

/** A short level label ("Entry level", JSON-LD) or one of the app's keys. */
export function mapSeniority(value: unknown): string | null {
    if (typeof value !== 'string') return null
    if (SENIORITY_RANK.has(value.trim())) return value.trim()
    const key = seniorityKey(value)
    if (!key || key.split(' ').length > MAX_SENIORITY_LABEL_WORDS) return null
    return matchSeniority(key, LABEL_SENIORITY)
}

// The lookbehind stops a match starting inside a longer number: "1025%" or "2.5%".
const PERCENT = String.raw`(?<![\d.])(\d{1,3})\s*(?:%|percent)?\s*(?:(?:-|–|to)\s*(\d{1,3}))?\s*(?:%|percent)`
// "travel: 100% reimbursed" is a benefit, not time on the road.
const NOT_COVERED = String.raw`(?!\s+(?:of\s+)?(?:travel\s+)?(?:costs?|expenses?|reimburs\w*|paid|covered|coverage)\b)`
// "100% travel reimbursement" is a benefit too.
const NOT_COSTS = String.raw`(?!\s+(?:costs?|expenses?|reimburs\w*|stipends?|allowances?|budget|insurance|perks?)\b)`
// Only words that can sit in a travel figure, so "Travel Nurse - earn 20% more" doesn't read as 20.
const TRAVEL_FILLER = String.raw`(?:requirements?|required|requires|expected|estimated|is|will|be|may|can|could|of|up|to|approximately|approx|about|around|roughly|averages?|between|percentage|time)`
// Only words that describe the travel, so "100% remote no travel" doesn't read as 100.
const TRAVEL_KIND = String.raw`(?:domestic|international|national|regional|local|overnight|business|client|customer|occasional|required|expected|estimated|annual)`
const TRAVEL_SEP = String.raw`\s*[:(\-–—]?\s*`
const TRAVEL_PERCENT = [
    // "travel: 10-20%", "travel up to 25% of the time"
    new RegExp(
        String.raw`\btravel(?:s|ing|ling)?\b(?:${TRAVEL_SEP}${TRAVEL_FILLER}\b\.?)*${TRAVEL_SEP}${PERCENT}${NOT_COVERED}`,
        'i',
    ),
    // "up to 25% travel", "10-20% domestic travel", "25% or less travel"
    new RegExp(
        String.raw`${PERCENT}\s+(?:or\s+less\s+)?(?:of\s+(?:the\s+)?time\s+)?(?:${TRAVEL_KIND}\s+){0,2}travel\b${NOT_COSTS}`,
        'i',
    ),
]
// "Little to no travel" and its kin give no figure, and "no travel reimbursement" is about pay.
const NO_TRAVEL =
    /(?<!\b(?:little|minimal|limited|occasional|some|light|rare|infrequent|low|moderate)[\s-]+(?:or|to)[\s-]+)\bno[\s-]+travel\b(?!\s+(?:reimburs\w*|costs?|expenses?|stipends?|allowances?|budget|perks?|insurance)\b)|\btravel(?: requirements?| required)?\s*:\s*(?:none|no)\b|\btravel is not required\b/i

/** "up to 25% travel", "travel: 10-20%" (the upper bound), "no travel" → 0. */
export function parseTravel(text: string): number | null {
    // The figure written first wins, whichever pattern finds it.
    const match = TRAVEL_PERCENT.map((pattern) => pattern.exec(text))
        .filter((found) => found !== null)
        .sort((a, b) => a.index - b.index)[0]
    if (match) {
        const percent = Math.max(Number(match[1]), Number(match[2] ?? 0))
        return isValidTravelPercent(percent) ? percent : null
    }
    return NO_TRAVEL.test(text) ? 0 : null
}
