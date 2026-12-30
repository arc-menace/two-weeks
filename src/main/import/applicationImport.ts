// Preview and commit for a spreadsheet import (sc-68). Both re-read the table
// with the renderer's choices, so commit never trusts what preview returned.
import { writeTransaction } from '../../db'
import { formatNumber, type Message } from '../../i18n'
import * as schema from '../../db/schema'
import type { ApplicationStatusOption, NewCompensation } from '../../models'
import {
    MAX_IMPORT_ROWS,
    statusValueKey,
    type ImportChoices,
    type ImportPreview,
    type ImportResult,
    type ImportStatusChoice,
    type ImportStatusValue,
} from '../../shared/applicationImport'
import { APPLIED_STATUS, guessStatusKind } from '../../shared/applicationStatus'
import { companyNameKey } from '../../shared/companyName'
import { formatMoneyRange } from '../../shared/compensation'
import {
    CreateApplicationStatusOption,
    GetAllApplicationStatusOptions,
} from '../handlers/applicationStatusOptionHandler'
import { GetAllApplicationTrackers, insertApplication } from '../handlers/applicationTrackerHandler'
import { GetAllCompanies } from '../handlers/companyHandler'
import { GetJobSearch } from '../handlers/jobSearchHandler'
import { AppError, type Tx } from '../handlers/shared'
import { readImportRow, titleKey, withListing, type FilledRow, type ImportRow } from './rows'
import { CloseImport, sessionOf } from './session'
import { urlKey } from '../../shared/externalLink'
import { importTable, rewrittenRows } from './table'
import { REWRITE_MAPPING } from '../ai/importReply'
import type { PayPeriod } from '../listing/pay'
import { bucket, USAGE_EVENTS, yesNo } from '../telemetry/events'
import { track } from '../telemetry/telemetry'

/** What a timeline step copies from its option. */
type Step = Pick<ApplicationStatusOption, 'status' | 'icon' | 'color' | 'kind'>

type Prepared = {
    rows: FilledRow[]
    statusValues: ImportStatusValue[]
    choiceOf: (status: string | null) => ImportStatusChoice | null
    options: ApplicationStatusOption[]
    companies: Map<string, string>
    duplicates: Map<number, Message>
}

/** Distinct status values in first-seen order, each with the option it matches. */
function statusValuesOf(rows: ImportRow[], options: ApplicationStatusOption[]) {
    const values = new Map<string, ImportStatusValue>()
    for (const { status } of rows) {
        if (!status) continue
        const key = statusValueKey(status)
        const seen = values.get(key)
        if (seen) {
            seen.count++
            continue
        }
        const match = options.find((o) => statusValueKey(o.status) === key)
        values.set(key, { key, value: status.trim(), count: 1, matchId: match?.id ?? null })
    }
    return [...values.values()]
}

function duplicateKeys(url: string | null, companyName: string | null, jobTitle: string | null) {
    const keys: string[] = []
    try {
        if (url) keys.push(`url:${urlKey(url)}`)
    } catch {
        // A stored url that doesn't parse can't match one that does.
    }
    const title = titleKey(companyName, jobTitle)
    if (title) keys.push(`title:${title}`)
    return keys
}

/** Against the target search first, then earlier rows in the file. */
async function findDuplicates(rows: ImportRow[], jobSearchId: string, searchName: string) {
    const known = new Map<string, Message>()
    for (const tracker of await GetAllApplicationTrackers()) {
        if (tracker.jobSearchId !== jobSearchId) continue
        const { jobListing } = tracker
        const keys = duplicateKeys(
            jobListing.jobListingUrl,
            jobListing.company?.name ?? null,
            jobListing.jobTitle,
        )
        for (const key of keys)
            known.set(key, {
                key: 'main.import.applicationImport.alreadyIn',
                params: { search: searchName },
            })
    }

    const duplicates = new Map<number, Message>()
    for (const row of rows) {
        if (row.errors.length) continue
        const keys = duplicateKeys(row.url, row.companyName, row.jobTitle)
        const match = keys.map((key) => known.get(key)).find(Boolean)
        if (match) duplicates.set(row.row, match)
        for (const key of keys)
            if (!known.has(key))
                known.set(key, {
                    key: 'main.import.applicationImport.sameAsRow',
                    params: { row: row.row },
                })
    }
    return duplicates
}

/** The sheet through the user's mapping, or the AI's rewrite through the same normalizer. */
function sheetRows(token: string, choices: ImportChoices): ImportRow[] {
    const table = importTable(token, choices)
    if (table.rows.length > MAX_IMPORT_ROWS) {
        throw new AppError('errors.import.applicationImport.tooManyRows', {
            max: formatNumber(MAX_IMPORT_ROWS),
        })
    }
    if (choices.rewritten) {
        return rewrittenRows(token, choices).map((rewritten) => {
            const row = readImportRow(rewritten, REWRITE_MAPPING)
            return rewritten.error ? { ...row, errors: [rewritten.error], warnings: [] } : row
        })
    }
    for (const column of Object.values(choices.mapping)) {
        if (!Number.isInteger(column) || column < 0 || column >= table.header.length)
            throw new AppError('errors.import.applicationImport.notAColumn', { column })
    }
    if (choices.mapping.jobTitle === undefined)
        throw new AppError('errors.import.applicationImport.noJobTitleColumn')
    return table.rows.map((row) => readImportRow(row, choices.mapping))
}

/** With the listing reads filled in, when the user asked for them. */
export function readRows(token: string, choices: ImportChoices): FilledRow[] {
    const reads = choices.readListings ? sessionOf(token).listingReads : null
    return sheetRows(token, choices).map((row) =>
        withListing(row, row.url ? reads?.get(row.url) : undefined),
    )
}

async function prepare(token: string, choices: ImportChoices): Promise<Prepared> {
    const rows = readRows(token, choices)
    const search = await GetJobSearch(choices.jobSearchId)
    if (!search) throw new AppError('errors.import.applicationImport.searchGone')

    const options = await GetAllApplicationStatusOptions()
    const statusValues = statusValuesOf(rows, options)
    const byKey = new Map(statusValues.map((v) => [v.key, v]))
    const choiceOf = (status: string | null): ImportStatusChoice | null => {
        if (!status) return null
        const value = byKey.get(statusValueKey(status))!
        const chosen = choices.statuses[value.key]
        if (chosen?.action === 'option' && options.some((o) => o.id === chosen.optionId))
            return chosen
        if (chosen && chosen.action !== 'option') return chosen
        return value.matchId ? { action: 'option', optionId: value.matchId } : { action: 'create' }
    }

    const companies = new Map<string, string>()
    for (const company of await GetAllCompanies()) {
        const key = companyNameKey(company.name)
        if (key && !companies.has(key)) companies.set(key, company.id)
    }
    const duplicates = await findDuplicates(rows, search.id, search.name)
    return { rows, statusValues, choiceOf, options, companies, duplicates }
}

const PERIODS: readonly (string | null)[] = [
    'hour',
    'day',
    'week',
    'month',
    'year',
] satisfies PayPeriod[]
const isPayPeriod = (period: string | null): period is PayPeriod => PERIODS.includes(period)

function payText(pkg: NewCompensation | null): Message | null {
    const base = pkg?.items.find((i) => i.kind === 'base')
    const min = base?.amountMin ?? null
    const max = base?.amountMax ?? min
    if (!base || max === null) return null
    const range = formatMoneyRange({ min: min ?? max, max }, pkg!.currency)
    // A one-time or unknown period reads as the bare range
    const period = isPayPeriod(base.period) ? base.period : 'none'
    return {
        key: `main.import.applicationImport.${min === null ? 'payUpTo' : 'pay'}.${period}`,
        params: { range },
    }
}

export async function PreviewImport(token: string, choices: ImportChoices): Promise<ImportPreview> {
    const { rows, statusValues, choiceOf, options, companies, duplicates } = await prepare(
        token,
        choices,
    )
    // The step a row with no status of its own ends at, so a future date applied still shows it.
    const appliedText = (options.find((o) => o.kind === 'applied') ?? APPLIED_STATUS).status
    return {
        statusValues,
        rows: rows.map((row) => {
            const choice = choiceOf(row.status)
            const companyKey = row.companyName ? companyNameKey(row.companyName) : ''
            const mapped =
                choice?.action === 'option'
                    ? (options.find((o) => o.id === choice.optionId)?.status ?? null)
                    : choice?.action === 'create'
                      ? row.status!.trim()
                      : null
            return {
                row: row.row,
                jobTitle: row.jobTitle,
                companyName: row.companyName,
                companyIsNew: !!companyKey && !companies.has(companyKey),
                url: row.url,
                dateApplied: row.dateApplied,
                status: mapped ?? (row.applied ? appliedText : null),
                location: row.location,
                pay: payText(row.compensation),
                errors: row.errors,
                warnings: row.warnings,
                duplicate: duplicates.get(row.row) ?? null,
            }
        }),
    }
}

// A current status of a starting step's kind is that step, so it takes the mapped option's look.
function startingKindOf(current: Step | null, applied: boolean): 'saved' | 'applied' | null {
    if (current?.kind === 'saved') return 'saved'
    return current?.kind === 'applied' && applied ? 'applied' : null
}

// Undated: the sheet only says the row is at this status now, not since when.
async function insertCurrentStep(tx: Tx, trackerId: string, current: Step, position: string) {
    await tx.insert(schema.applicationTrackerStatusTable).values({
        status: current.status,
        kind: current.kind,
        icon: current.icon,
        color: current.color,
        eventDate: null,
        completed: true,
        position,
        applicationTrackerId: trackerId,
    })
}

export async function CommitImport(
    token: string,
    choices: ImportChoices,
    skipRows: number[],
): Promise<ImportResult> {
    const prepared = await prepare(token, choices)
    const skip = new Set(skipRows)
    const importing = prepared.rows.filter((row) => !skip.has(row.row) && !row.errors.length)

    // Each new option once, before any row needs it.
    const created = new Map<string, Step>()
    for (const row of importing) {
        if (prepared.choiceOf(row.status)?.action !== 'create') continue
        const key = statusValueKey(row.status!)
        if (created.has(key)) continue
        const option = {
            status: row.status!.trim(),
            icon: null,
            color: null,
            kind: guessStatusKind(row.status!),
        }
        // No sortOrder: the handler appends each after the last.
        await CreateApplicationStatusOption(option)
        created.set(key, option)
    }

    const stepFor = (status: string | null): Step | null => {
        const choice = prepared.choiceOf(status)
        if (choice?.action === 'create') return created.get(statusValueKey(status!))!
        if (choice?.action !== 'option') return null
        return prepared.options.find((o) => o.id === choice.optionId) ?? null
    }
    const result: ImportResult = { created: 0, skipped: 0, failed: [] }
    for (const row of prepared.rows) {
        if (skip.has(row.row)) {
            result.skipped++
            continue
        }
        if (row.errors.length) {
            result.failed.push({ row: row.row, messages: row.errors })
            continue
        }
        const companyKey = row.companyName ? companyNameKey(row.companyName) : ''
        try {
            const companyId = await writeTransaction(async (tx) => {
                let companyId = companyKey ? (prepared.companies.get(companyKey) ?? null) : null
                if (companyKey && !companyId) {
                    const [company] = await tx
                        .insert(schema.companyTable)
                        .values({ name: row.companyName! })
                        .returning({ id: schema.companyTable.id })
                    if (!company) throw new Error('company insert returned no row')
                    companyId = company.id
                }
                const current = stepFor(row.status)
                const starts = startingKindOf(current, row.applied)
                const { id, nextPosition } = await insertApplication(
                    tx,
                    {
                        jobSearchId: choices.jobSearchId,
                        applied: row.applied ? { eventDate: row.dateApplied } : null,
                        notes: row.notes,
                        origin: row.origin,
                        compensation: row.compensation,
                        jobListing: {
                            jobTitle: row.jobTitle!,
                            companyId,
                            hirerId: null,
                            description: row.description,
                            jobListingUrl: row.url,
                            datePosted: row.datePosted,
                            employmentType: row.employmentType,
                            engagementType: row.engagementType,
                            contractLengthMonths: null,
                            workplaceType: row.workplaceType,
                            onsiteDaysPerWeek: row.onsiteDaysPerWeek,
                            location: row.location,
                            travelPercent: row.travelPercent,
                            seniority: row.seniority,
                            companyLocationId: null,
                            skills: [],
                            compensationId: null,
                        },
                    },
                    starts ? { [starts]: current } : {},
                )
                if (current && !starts) await insertCurrentStep(tx, id, current, nextPosition)
                return companyId
            })
            if (companyKey && companyId) prepared.companies.set(companyKey, companyId)
            result.created++
        } catch (err) {
            const message: Message =
                err instanceof AppError && err.key
                    ? { key: err.key, params: err.params }
                    : { key: 'main.import.applicationImport.saveFailed' }
            result.failed.push({ row: row.row, messages: [message] })
        }
    }
    // The rows are written, so a second commit of the same token would duplicate them.
    await CloseImport(token)
    const count = bucket(result.created, USAGE_EVENTS['applications imported'].count)
    if (count) {
        track('applications imported', {
            count,
            failed: result.failed.length ? 'some' : 'none',
            ai_rewrite: yesNo(choices.rewritten),
            read_listings: yesNo(choices.readListings),
        })
    }
    return result
}
