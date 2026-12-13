// AI help for the spreadsheet import (sc-164): a suggested column and status
// mapping, and a rewrite of messy rows into the import's own fields. Nothing is
// written here; both feed the dialog's usual review step.
import { GetAllApplicationStatusOptions } from '../handlers/applicationStatusOptionHandler'
import { AppError } from '../handlers/shared'
import { formatNumber, type Message } from '../../i18n'
import { sessionOf, stopRun, type RewrittenRow, type TableRow } from '../import/session'
import { cellDisplay, importTable, saveRewrite } from '../import/table'
import {
    IMPORT_FIELDS,
    IMPORT_SAMPLE_ROWS,
    MAX_IMPORT_ROWS,
    type ImportChoices,
    type ImportMappingSuggestion,
    type ImportRewriteProgress,
    type ImportRewriteResult,
} from '../../shared/applicationImport'
import { prepareAiTask } from './aiTask'
import { appErrorMessage } from './provider'
import { askParsed, AiTurns, TurnsClosedError, UnreadableReplyError } from './aiTurns'
import { MAPPING_TAG, parseMappingReply, parseRewriteReply, ROWS_TAG } from './importReply'
import { fillPrompt, readPrompt } from './prompts'
import { nowDate } from '../../db/clock'

const PROMPT_DIR = 'application-import'
export const REWRITE_BATCH = 50
/** Longer cells are cut in the prompt; the model copies them with `{ "column": n }`. */
const MAX_CELL_TEXT = 300

type SheetChoices = Pick<ImportChoices, 'sheet' | 'headerRow' | 'firstDataRow'>

const openTurns = async (task: 'import-mapping' | 'import-rewrite') =>
    AiTurns.open(await prepareAiTask(task))

function cellText(cell: TableRow['cells'][number] | undefined) {
    const text = cellDisplay(cell ?? null)
    return text.length > MAX_CELL_TEXT ? `${text.slice(0, MAX_CELL_TEXT)}…` : text
}

/** Rows as the model reads them: `{ row, cells: [text per column] }`. */
function rowsJson(rows: readonly TableRow[], width: number) {
    return JSON.stringify(
        rows.map((r) => ({
            row: r.row,
            cells: Array.from({ length: width }, (_, i) => cellText(r.cells[i])),
        })),
    )
}

const headerJson = (header: readonly string[]) =>
    JSON.stringify(header.map((name, column) => ({ column, name })))

// The export's English header, not the UI label: prompts stay English (docs/i18n.md)
const fieldsJson = () =>
    JSON.stringify(IMPORT_FIELDS.map((f) => ({ field: f.key, label: f.headers[0] })))

export async function SuggestImportMapping(
    token: string,
    choices: SheetChoices,
): Promise<ImportMappingSuggestion> {
    const table = importTable(token, choices)
    const [request, statusOptions] = await Promise.all([
        readPrompt(PROMPT_DIR, 'mapping.md'),
        GetAllApplicationStatusOptions(),
    ])
    const turns = await openTurns('import-mapping')
    try {
        return await askParsed(
            turns,
            fillPrompt(request, {
                fields: fieldsJson(),
                header: headerJson(table.header),
                rows: rowsJson(table.rows.slice(0, IMPORT_SAMPLE_ROWS), table.header.length),
                statusOptions: JSON.stringify(statusOptions.map((o) => o.status)),
            }),
            MAPPING_TAG,
            (reply) => parseMappingReply(reply, table.header.length, statusOptions),
        )
    } catch (err) {
        if (err instanceof UnreadableReplyError) {
            throw new AppError('errors.ai.importAssist.mappingUnreadable', { detail: err.detail })
        }
        throw err
    } finally {
        turns.close()
    }
}

type Run = { turns: AiTurns | null; stopped: boolean; stop: () => void }

const failedBatch = (batch: readonly TableRow[]): RewrittenRow[] =>
    batch.map((r) => ({
        row: r.row,
        cells: [],
        error: { key: 'errors.ai.importAssist.replyUnreadable' },
    }))

/**
 * Sends the rows in batches on one session, saving each batch's rows for review
 * as it lands. A stop keeps what is done; an AI error ends the run the same way.
 */
export async function RewriteImportRows(
    token: string,
    choices: SheetChoices,
    onProgress: (progress: ImportRewriteProgress) => void,
): Promise<ImportRewriteResult> {
    const session = sessionOf(token)
    if (session.rewriteRun) throw new AppError('errors.ai.importAssist.alreadyRewriting')
    const table = importTable(token, choices)
    if (table.rows.length > MAX_IMPORT_ROWS) {
        throw new AppError('errors.ai.importAssist.tooManyRows', {
            max: formatNumber(MAX_IMPORT_ROWS),
        })
    }
    const run: Run = {
        turns: null,
        stopped: false,
        stop() {
            run.stopped = true
            run.turns?.close()
        },
    }
    session.rewriteRun = run
    const done: RewrittenRow[] = []
    const total = table.rows.length
    const result = (error: Message | null): ImportRewriteResult => ({
        rows: done.length,
        total,
        failed: done.filter((r) => r.error).length,
        stopped: run.stopped,
        error,
    })
    saveRewrite(session, choices, done)
    try {
        const request = await readPrompt(PROMPT_DIR, 'rewrite.md')
        if (run.stopped) return result(null)
        run.turns = await openTurns('import-rewrite')
        if (run.stopped) return result(null)

        const header = headerJson(table.header)
        const fields = fieldsJson()
        const today = cellDisplay(nowDate())
        for (let start = 0; start < total && !run.stopped; start += REWRITE_BATCH) {
            const batch = table.rows.slice(start, start + REWRITE_BATCH)
            let rows: RewrittenRow[]
            try {
                rows = await askParsed(
                    run.turns,
                    fillPrompt(request, {
                        fields,
                        header,
                        today,
                        rows: rowsJson(batch, table.header.length),
                    }),
                    ROWS_TAG,
                    (reply) => parseRewriteReply(reply, batch),
                )
            } catch (err) {
                if (err instanceof TurnsClosedError) break
                if (!(err instanceof UnreadableReplyError)) throw err
                rows = failedBatch(batch)
            }
            done.push(...rows)
            saveRewrite(session, choices, done)
            onProgress({ token, done: done.length, total })
        }
        return result(null)
    } catch (err) {
        if (err instanceof AppError) return result(appErrorMessage(err))
        throw err
    } finally {
        run.turns?.close()
        if (session.rewriteRun === run) session.rewriteRun = null
    }
}

export function StopImportRewrite(token: string): Promise<void> {
    stopRun(token, 'rewriteRun')
    return Promise.resolve()
}
