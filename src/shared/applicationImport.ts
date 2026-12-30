// Spreadsheet import (sc-68): the fields a column can fill, the headers each is
// known by, and the shapes the import channels pass. The first header of each
// field is the one Data Export (sc-67) writes, so an export imports cleanly.
// Same import rules as ipcContract.ts.
import { t, type Message } from '../i18n'
import type { APPLICATION_ORIGINS } from './applicationTracker'

export const IMPORT_FIELDS = [
    {
        key: 'jobTitle',
        get label() {
            return t('shared.applicationImport.fields.jobTitle')
        },
        headers: ['Job title', 'Title', 'Position', 'Role', 'Job', 'Job name'],
    },
    {
        key: 'company',
        get label() {
            return t('shared.applicationImport.fields.company')
        },
        headers: ['Company', 'Company name', 'Employer', 'Organization', 'Organisation'],
    },
    {
        key: 'url',
        get label() {
            return t('shared.applicationImport.fields.url')
        },
        headers: ['Listing URL', 'URL', 'Link', 'Job URL', 'Job link', 'Posting', 'Posting URL'],
    },
    {
        key: 'dateApplied',
        get label() {
            return t('shared.applicationImport.fields.dateApplied')
        },
        headers: ['Date applied', 'Applied', 'Applied on', 'Application date', 'Date'],
    },
    {
        key: 'status',
        get label() {
            return t('shared.applicationImport.fields.status')
        },
        headers: ['Current status', 'Status', 'Stage', 'Application status'],
    },
    {
        key: 'location',
        get label() {
            return t('shared.applicationImport.fields.location')
        },
        headers: ['Location', 'City', 'Place'],
    },
    {
        key: 'pay',
        get label() {
            return t('shared.applicationImport.fields.pay')
        },
        headers: ['Pay', 'Salary', 'Compensation', 'Pay range', 'Salary range', 'Wage', 'Rate'],
    },
    {
        key: 'description',
        get label() {
            return t('shared.applicationImport.fields.description')
        },
        headers: ['Description', 'Job description', 'Details'],
    },
    {
        key: 'notes',
        get label() {
            return t('shared.applicationImport.fields.notes')
        },
        headers: ['Notes', 'Note', 'Comments'],
    },
    {
        key: 'employmentType',
        get label() {
            return t('shared.applicationImport.fields.employmentType')
        },
        headers: ['Employment type', 'Job type', 'Type', 'Employment'],
    },
    {
        key: 'workplaceType',
        get label() {
            return t('shared.applicationImport.fields.workplaceType')
        },
        headers: ['Workplace type', 'Workplace', 'Remote', 'Work mode', 'Arrangement'],
    },
    {
        key: 'datePosted',
        get label() {
            return t('shared.applicationImport.fields.datePosted')
        },
        headers: ['Date posted', 'Posted', 'Posted on', 'Posting date'],
    },
    {
        key: 'travelPercent',
        get label() {
            return t('shared.applicationImport.fields.travelPercent')
        },
        headers: ['Travel', 'Travel percent', 'Travel percentage', 'Travel required'],
    },
    {
        key: 'seniority',
        get label() {
            return t('shared.applicationImport.fields.seniority')
        },
        headers: ['Seniority', 'Seniority level', 'Level', 'Experience level', 'Career level'],
    },
    {
        key: 'origin',
        get label() {
            return t('shared.applicationImport.fields.origin')
        },
        headers: ['Origin', 'Source', 'Found via', 'How found', 'Referral source'],
    },
] as const

export type ImportFieldKey = (typeof IMPORT_FIELDS)[number]['key']

/** Field → column index. A field left out is not imported. */
export type ImportMapping = Partial<Record<ImportFieldKey, number>>

/** The English name the export writes for an origin the app offers, which the import reads back. */
export const ORIGIN_NAMES: Record<(typeof APPLICATION_ORIGINS)[number]['value'], string> = {
    jobBoard: 'Online job board',
    recruiter: 'Recruiter',
    referral: 'Referral',
    event: 'Event',
    coldEmailSent: 'Cold email sent',
    coldEmailReceived: 'Cold email received',
}

export const MAX_IMPORT_BYTES = 20 * 1024 * 1024
export const MAX_IMPORT_ROWS = 5000
export const IMPORT_EXTENSIONS = ['csv', 'xlsx', 'xls', 'ods'] as const
/** The first rows the AI mapping help is shown, which the wizard's notice names. */
export const IMPORT_SAMPLE_ROWS = 20

/** Lowercase words only, so "Job_Title " finds "Job title". */
export function headerKey(header: string): string {
    return header
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim()
}

/** Each field takes the first column one of its headers names; a column fills one field. */
export function autoMapHeaders(header: readonly string[]): ImportMapping {
    const keys = header.map(headerKey)
    const mapping: ImportMapping = {}
    const taken = new Set<number>()
    for (const field of IMPORT_FIELDS) {
        const aliases = field.headers.map(headerKey)
        const column = keys.findIndex((key, i) => !taken.has(i) && aliases.includes(key))
        if (column === -1) continue
        mapping[field.key] = column
        taken.add(column)
    }
    return mapping
}

/** A status value as the applications filter compares it. */
export function statusValueKey(value: string): string {
    return value.trim().toLowerCase()
}

export type ImportStatusChoice =
    { action: 'option'; optionId: string } | { action: 'create' } | { action: 'ignore' }

export type ImportChoices = {
    sheet: string
    /** Spreadsheet row numbers. Rows between the two are skipped. */
    headerRow: number
    firstDataRow: number
    mapping: ImportMapping
    /** By `statusValueKey`. A value left out reads as its default choice. */
    statuses: Record<string, ImportStatusChoice>
    jobSearchId: string
    /** Read the AI's rewritten rows (sc-164) instead of the sheet through `mapping`. */
    rewritten?: boolean
    /** Fill empty fields from the listings read so far (sc-165). */
    readListings?: boolean
}

export type ImportSheetRow = { row: number; cells: string[] }

export type ImportSheet = {
    name: string
    /** Columns in the widest row. */
    width: number
    /** The first non-blank rows as display text: the header row choices and the column samples. */
    topRows: ImportSheetRow[]
    /** Every non-blank row's number, in order. */
    rowNumbers: number[]
}

/** How many of a sheet's first rows can be picked as its header. */
export const HEADER_ROW_CHOICES = 20

/** "A" for 0, "AA" for 26, as spreadsheets name columns. */
export function columnLetter(index: number): string {
    let name = ''
    for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
        name = String.fromCharCode(65 + ((n - 1) % 26)) + name
    }
    return name
}

/** The header row's text per column, "Column C" where it's blank. */
export function headerNames(cells: readonly string[], width: number): string[] {
    return Array.from(
        { length: width },
        (_, i) =>
            cells[i] || t('shared.applicationImport.blankColumn', { letter: columnLetter(i) }),
    )
}

/** The first non-blank row, the header unless the user picks another. */
export function defaultHeaderRow(sheet: Pick<ImportSheet, 'rowNumbers'>) {
    return sheet.rowNumbers[0] ?? 1
}

/** The next non-blank row after the header. */
export function defaultFirstDataRow(sheet: Pick<ImportSheet, 'rowNumbers'>, headerRow: number) {
    return sheet.rowNumbers.find((row) => row > headerRow) ?? headerRow + 1
}

/** Non-blank rows from `firstDataRow` on. */
export function dataRowCount(sheet: Pick<ImportSheet, 'rowNumbers'>, firstDataRow: number) {
    return sheet.rowNumbers.filter((row) => row >= firstDataRow).length
}

export type ImportFile = {
    token: string
    fileName: string
    sheets: ImportSheet[]
}

export type ImportStatusValue = {
    key: string
    /** As first written in the file. */
    value: string
    count: number
    /** The option the value matches, or null. */
    matchId: string | null
}

export type ImportPreviewRow = {
    /** The row's number in the spreadsheet, header included. */
    row: number
    jobTitle: string | null
    companyName: string | null
    /** No company of that name yet; one is created on import. */
    companyIsNew: boolean
    url: string | null
    dateApplied: Date | null
    /** The last step's text: the mapped status, else Applied for a row with a date applied. */
    status: string | null
    location: string | null
    pay: Message | null
    /** Block the row. */
    errors: Message[]
    /** A value that was dropped; the row still imports. */
    warnings: Message[]
    /** Why it looks like an application already there, or null. */
    duplicate: Message | null
}

export type ImportPreview = {
    rows: ImportPreviewRow[]
    statusValues: ImportStatusValue[]
}

export type ImportResult = {
    created: number
    skipped: number
    failed: { row: number; messages: Message[] }[]
}

// AI-assisted import (sc-164)

/** The AI's guess at the column and status mappings, already checked by main. */
export type ImportMappingSuggestion = {
    mapping: ImportMapping
    statuses: Record<string, ImportStatusChoice>
}

/** Pushed after each rewrite batch. */
export type ImportRewriteProgress = { token: string; done: number; total: number }

export type ImportRewriteResult = {
    /** Rows the rewrite reached; the rest were never sent, after a stop. */
    rows: number
    total: number
    /** Rows in batches whose reply couldn't be read. They show as errors in review. */
    failed: number
    stopped: boolean
    /** Why the run ended early: the CLI failed. What was done is kept. */
    error: Message | null
}

// Reading listing urls (sc-165)

/** Pushed after each listing read. */
export type ImportListingsProgress = { token: string; done: number; total: number }

export type ImportListingsResult = {
    /** Distinct urls on rows with a field to fill. */
    total: number
    read: number
    failed: number
    stopped: boolean
}
