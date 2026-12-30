// One spreadsheet row → the values an application is created from. Pure, so
// preview and commit read every row the same way.
import { tm, type Message, type MessageKey } from '../../i18n'
import type { NewCompensation } from '../../models'
import {
    ORIGIN_NAMES,
    type ImportFieldKey,
    type ImportMapping,
} from '../../shared/applicationImport'
import { originFromText } from '../../shared/applicationTracker'
import { isAfterToday } from '../../shared/applicationStats'
import { companyNameKey } from '../../shared/companyName'
import { hasOnsiteDays, isValidTravelPercent } from '../../shared/jobListing'
import {
    CODE,
    SYMBOLS,
    basePackage,
    parsePayText,
    payFromNumbers,
    type ParsedPay,
} from '../listing/pay'
import {
    mapEmployment,
    mapSeniority,
    mapWorkplace,
    parseDate,
    parseTravel,
} from '../listing/normalize'
import type { Cell, ListingRead, TableRow } from './session'
import { cellDisplay } from './table'

export type ImportRow = {
    row: number
    jobTitle: string | null
    companyName: string | null
    url: string | null
    /** The day to write; null when blank, unreadable or in the future. */
    dateApplied: Date | null
    /** Gets an Applied step: a date, or a future one whose step goes undated. */
    applied: boolean
    /** As written, or null when blank. */
    status: string | null
    location: string | null
    pay: ParsedPay | null
    description: string | null
    notes: string | null
    employmentType: string | null
    engagementType: string | null
    workplaceType: string | null
    datePosted: Date | null
    travelPercent: number | null
    /** An app level, or the text as written when it names none. */
    seniority: string | null
    /** As the Origin field stores it. */
    origin: string | null
    errors: Message[]
    warnings: Message[]
}

const text = (cell: Cell | undefined): string | null => cellDisplay(cell ?? null) || null

/** Local midnight of the cell's day. Null for a blank cell, undefined for one that isn't a date. */
export function cellDate(cell: Cell | undefined): Date | null | undefined {
    if (cell instanceof Date) {
        return Number.isNaN(cell.getTime())
            ? undefined
            : new Date(cell.getFullYear(), cell.getMonth(), cell.getDate())
    }
    const value = text(cell)
    if (!value) return null
    if (typeof cell !== 'string') return undefined
    return parseDate(value) ?? undefined
}

const MONEY_MARK = new RegExp(String.raw`[$£€]|\b${CODE}\b`, 'i')
const CODE_MATCH = new RegExp(String.raw`\b(${CODE})\b`, 'i')
const FIGURE = String.raw`(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(k)?`
const BARE_PAY = new RegExp(
    String.raw`^${FIGURE}(?:\s*(?:-|–|—|to)\s*${FIGURE})?\s*(?:(?:\/|per|an?|each)\s*)?([a-z]+)?$`,
    'i',
)

const figure = (digits: string | undefined, k: string | undefined) =>
    digits === undefined ? undefined : Number(digits.replace(/,/g, '')) * (k ? 1000 : 1)

/** "120000", "120k-150k", "$45 / hr", "92,000 USD". The column is pay, so bare numbers count. */
function numericPay(value: string): ParsedPay | null {
    const symbol = value.match(/[$£€]/)?.[0]
    const currency = CODE_MATCH.exec(value)?.[1]?.toUpperCase() ?? (symbol ? SYMBOLS[symbol] : null)
    const upTo = /^up\s+to\s+/i
    const stripped = value.replace(upTo, '').replace(/[$£€]/g, '').replace(CODE_MATCH, '').trim()
    const match = BARE_PAY.exec(stripped)
    if (!match) return null
    const low = figure(match[1], match[2])
    const high = figure(match[3], match[4]) ?? low
    const pay = payFromNumbers(low, high, currency, match[5] ?? null)
    return pay && upTo.test(value) && match[3] === undefined ? { ...pay, min: null } : pay
}

/** Null for a blank cell, undefined for one that can't be read as pay. */
export function cellPay(cell: Cell | undefined): ParsedPay | null | undefined {
    if (typeof cell === 'number') return payFromNumbers(cell, cell, null, null) ?? undefined
    const value = text(cell)
    if (!value) return null
    const pay = (MONEY_MARK.test(value) ? parsePayText(value) : null) ?? numericPay(value)
    return pay ?? undefined
}

// The column is known to be travel, so a cell can drop the % and the word "travel".
const BARE_TRAVEL =
    /^(?:up\s*to|max(?:imum)?|about|around|approx(?:imately|\.)?|less\s+than|under|~|<=?)?\s*(\d{1,3}(?:\.\d+)?)\s*(?:%|percent)?\s*(?:(?:-|–|—|to)\s*(\d{1,3}(?:\.\d+)?)\s*(?:%|percent)?)?(?:\s*(?:or\s+less|of\s+(?:the\s+)?time|\(?(?:domestic|international)\)?|travel))*\s*\.?$/i
const NO_TRAVEL_CELL = /^(?:none|no|no travel|not required)$/i
// Placeholders say the value is unknown, not that it is zero or a level.
const NOT_STATED = /^(?:n\.?\/?a\.?|unknown|tbd|[-–—]+|\?+)$/i

const stated = (cell: Cell | undefined) => {
    const value = text(cell)
    return value && !NOT_STATED.test(value) ? value : null
}

const travelOf = (percent: number) => {
    if (percent < 0) return undefined
    const rounded = Math.round(percent)
    return isValidTravelPercent(rounded) ? rounded : undefined
}

// A sheet that stores 25% as an unformatted 0.25 means a share, not a quarter percent.
const shareOf = (value: number) => (value > 0 && value < 1 ? value * 100 : value)

/** "25%", "up to 25%", "10-20%" (the upper bound), "none" → 0. Null for blank, undefined for unreadable. */
export function cellTravel(cell: Cell | undefined): number | null | undefined {
    if (typeof cell === 'number') return travelOf(shareOf(cell))
    // A FALSE under "Travel required" is no travel; TRUE gives no figure.
    if (typeof cell === 'boolean') return cell ? undefined : 0
    const value = stated(cell)
    if (!value) return null
    if (NO_TRAVEL_CELL.test(value)) return 0
    const match = BARE_TRAVEL.exec(value)
    if (match) {
        const high = Math.max(Number(match[1]), Number(match[2] ?? 0))
        // A csv or the AI rewrite writes that cell as the text "0.25".
        return travelOf(/%|percent/i.test(value) ? high : shareOf(high))
    }
    // Prose like "Up to 25% domestic travel" goes through the listing reader's parser.
    return parseTravel(value) ?? undefined
}

/** An http(s) url, scheme added when left off. Null for blank, undefined for unreadable. */
export function cellUrl(cell: Cell | undefined): string | null | undefined {
    const value = text(cell)
    if (!value) return null
    try {
        const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`)
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined
        if (!url.hostname.includes('.')) return undefined
        return url.toString()
    } catch {
        return undefined
    }
}

/** Company and title, when both are known. */
export function titleKey(companyName: string | null, jobTitle: string | null): string | null {
    const company = companyName ? companyNameKey(companyName) : ''
    const title = jobTitle?.trim().toLowerCase()
    return company && title ? `${company}|${title}` : null
}

/** An origin by the export's name for it, else as the Origin field takes typed text. */
function mapOrigin(value: string | null): string | null {
    if (!value) return null
    const key = value.trim().toLowerCase()
    const named = Object.entries(ORIGIN_NAMES).find(([, name]) => name.toLowerCase() === key)
    return named?.[0] ?? originFromText(value)
}

export function readImportRow(source: TableRow, mapping: ImportMapping): ImportRow {
    const cell = (key: ImportFieldKey) => {
        const column = mapping[key]
        return column === undefined ? undefined : (source.cells[column] ?? null)
    }
    const errors: Message[] = []
    const warnings: Message[] = []
    const read = <T>(value: T | undefined, warning: MessageKey): T | null => {
        if (value === undefined) {
            warnings.push({ key: warning })
            return null
        }
        return value
    }

    const jobTitle = text(cell('jobTitle'))
    if (!jobTitle) errors.push({ key: 'main.import.rows.noJobTitle' })
    let dateApplied = read(cellDate(cell('dateApplied')), 'main.import.rows.dateAppliedNotDate')
    const applied = dateApplied !== null
    // A typo'd date shouldn't lose that they applied, so the step stays, undated.
    if (dateApplied && isAfterToday(dateApplied)) {
        warnings.push({ key: 'main.import.rows.dateAppliedInFuture' })
        dateApplied = null
    }
    const employment = mapEmployment(text(cell('employmentType')))
    const seniority = stated(cell('seniority'))

    return {
        row: source.row,
        jobTitle,
        companyName: text(cell('company')),
        url: read(cellUrl(cell('url')), 'main.import.rows.urlNotWebAddress'),
        dateApplied,
        applied,
        status: text(cell('status')),
        location: text(cell('location')),
        pay: read(cellPay(cell('pay')), 'main.import.rows.payUnreadable'),
        description: text(cell('description')),
        notes: text(cell('notes')),
        employmentType: employment.employmentType,
        engagementType: employment.engagementType,
        workplaceType: mapWorkplace(text(cell('workplaceType'))),
        datePosted: read(cellDate(cell('datePosted')), 'main.import.rows.datePostedNotDate'),
        travelPercent: read(cellTravel(cell('travelPercent')), 'main.import.rows.travelUnreadable'),
        // Open text like the listing form, so a level the app doesn't know is kept as written.
        seniority: seniority && (mapSeniority(seniority) ?? seniority),
        origin: mapOrigin(text(cell('origin'))),
        errors,
        warnings,
    }
}

/** A row as saved: its pay as a package, which a listing read may have filled. */
export type FilledRow = ImportRow & {
    compensation: NewCompensation | null
    onsiteDaysPerWeek: number | null
}

/** Rows whose listing read could fill something (sc-165). */
export function needsListing(row: ImportRow): row is ImportRow & { url: string } {
    return (
        !!row.url &&
        !row.errors.length &&
        (!row.description || !row.pay || !row.workplaceType || !row.datePosted)
    )
}

/** Fills only what the sheet left empty; a failed read becomes a warning. */
export function withListing(row: ImportRow, read: ListingRead | undefined): FilledRow {
    const filled: FilledRow = {
        ...row,
        compensation: basePackage(row.pay),
        onsiteDaysPerWeek: null,
    }
    if (!read || !needsListing(row)) return filled
    if ('error' in read) {
        // Message params are plain text, so the nested reason is translated here
        filled.warnings = [
            ...row.warnings,
            { key: 'main.import.rows.listingNotRead', params: { reason: tm(read.error) } },
        ]
        return filled
    }
    const { listing } = read
    filled.description ??= listing.description
    filled.compensation ??= listing.compensation
    filled.datePosted ??= listing.datePosted
    // Not in needsListing: few sheets have them, so they'd send nearly every row to be read.
    filled.travelPercent ??= listing.travelPercent
    filled.seniority ??= listing.seniority
    if (!row.workplaceType && listing.workplaceType) {
        filled.workplaceType = listing.workplaceType
        if (hasOnsiteDays(listing.workplaceType))
            filled.onsiteDaysPerWeek = listing.onsiteDaysPerWeek
    }
    return filled
}
