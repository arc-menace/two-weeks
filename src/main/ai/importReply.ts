// Parses the AI import replies (sc-164; formats in prompts/application-import/).
// The model is untrusted: unknown fields, columns, options and rows are dropped,
// and every value still goes through rows.ts like a cell from the sheet.
import type { ApplicationStatusOption } from '../../models'
import {
    IMPORT_FIELDS,
    statusValueKey,
    type ImportFieldKey,
    type ImportMapping,
    type ImportMappingSuggestion,
    type ImportStatusChoice,
} from '../../shared/applicationImport'
import type { Cell, RewrittenRow, TableRow } from '../import/session'
import { readTaggedJson, type BlockRead } from './aiTurns'

export const MAPPING_TAG = 'import_mapping'
export const ROWS_TAG = 'import_rows'

const FIELD_KEYS = IMPORT_FIELDS.map((f) => f.key) as readonly string[]
const isFieldKey = (key: unknown): key is ImportFieldKey =>
    typeof key === 'string' && FIELD_KEYS.includes(key)

const isObject = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v)

/** `{ columns: { "<index>": field | null }, statuses: { "<value>": option | null } }` */
export function parseMappingReply(
    reply: string,
    width: number,
    options: readonly Pick<ApplicationStatusOption, 'id' | 'status'>[],
): BlockRead<ImportMappingSuggestion> {
    const read = readTaggedJson(reply, MAPPING_TAG)
    if ('error' in read) return read
    if (!isObject(read.value)) return { error: 'The block must be a JSON object.' }
    const { columns, statuses } = read.value
    if (!isObject(columns)) return { error: 'The object has no "columns" object.' }

    const mapping: ImportMapping = {}
    const taken = new Set<number>()
    for (const [index, field] of Object.entries(columns)) {
        const column = Number(index)
        if (!Number.isInteger(column) || column < 0 || column >= width) continue
        if (!isFieldKey(field) || mapping[field] !== undefined || taken.has(column)) continue
        mapping[field] = column
        taken.add(column)
    }

    const choices: Record<string, ImportStatusChoice> = {}
    for (const [value, option] of Object.entries(isObject(statuses) ? statuses : {})) {
        const key = statusValueKey(value)
        if (!key || choices[key]) continue
        if (option === null) {
            choices[key] = { action: 'create' }
            continue
        }
        const match =
            typeof option === 'string'
                ? options.find((o) => statusValueKey(o.status) === statusValueKey(option))
                : undefined
        if (match) choices[key] = { action: 'option', optionId: match.id }
    }
    return { value: { mapping, statuses: choices } }
}

/** Each field's column in a rewritten row. */
export const REWRITE_MAPPING: ImportMapping = Object.fromEntries(
    IMPORT_FIELDS.map((f, i) => [f.key, i]),
)

const MAX_VALUE = 20_000

/**
 * `[{ row, skip?, <field>: string | null | { column } }]`. `{ column }` copies
 * that cell of the source row as it is, so long text needn't be echoed back.
 */
export function parseRewriteReply(
    reply: string,
    batch: readonly TableRow[],
): BlockRead<RewrittenRow[]> {
    const read = readTaggedJson(reply, ROWS_TAG)
    if ('error' in read) return read
    if (!Array.isArray(read.value)) return { error: 'The block must be a JSON array.' }

    const sources = new Map(batch.map((r) => [r.row, r]))
    const answers = new Map<number, Record<string, unknown>>()
    for (const item of read.value) {
        if (!isObject(item) || typeof item.row !== 'number') continue
        if (sources.has(item.row) && !answers.has(item.row)) answers.set(item.row, item)
    }
    if (!answers.size && batch.length) {
        return { error: 'None of the objects has the "row" number of a row that was sent.' }
    }

    return {
        value: batch.map((source) => {
            const answer = answers.get(source.row)
            if (!answer) {
                return {
                    row: source.row,
                    cells: [],
                    error: { key: 'errors.ai.importReply.rowLeftOut' },
                }
            }
            if (answer.skip === true) {
                return {
                    row: source.row,
                    cells: [],
                    error: { key: 'errors.ai.importReply.notApplication' },
                }
            }
            const cells = IMPORT_FIELDS.map(({ key }): Cell => {
                const value = answer[key]
                if (typeof value === 'string') return value.trim().slice(0, MAX_VALUE) || null
                if (typeof value === 'number' && Number.isFinite(value)) return String(value)
                if (isObject(value) && Number.isInteger(value.column)) {
                    return source.cells[value.column as number] ?? null
                }
                return null
            })
            return { row: source.row, cells, error: null }
        }),
    }
}
