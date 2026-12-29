// Reads an import file into memory under a token, so the renderer never holds a
// path: it only names the token and a sheet. Cells stay as SheetJS gives them
// (string, number, boolean or Date) until rows.ts normalizes them.
import { randomUUID } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import * as XLSX from 'xlsx'
import {
    HEADER_ROW_CHOICES,
    headerNames,
    IMPORT_EXTENSIONS,
    MAX_IMPORT_BYTES,
    type ImportChoices,
    type ImportFile,
    type ImportSheet,
} from '../../shared/applicationImport'
import { AppError } from '../handlers/shared'
import {
    openSession,
    sessionOf,
    type Cell,
    type ImportSession,
    type RewrittenRow,
    type Sheet,
    type TableRow,
} from './session'

export type Table = { header: string[]; rows: TableRow[] }

const isBlank = (cells: Cell[]) =>
    cells.every((cell) => cell === null || (typeof cell === 'string' && !cell.trim()))

/** A cell as text: dates as yyyy-mm-dd, line breaks as \n. */
export function cellDisplay(cell: Cell): string {
    if (cell === null) return ''
    if (cell instanceof Date) {
        const pad = (n: number) => String(n).padStart(2, '0')
        return `${cell.getFullYear()}-${pad(cell.getMonth() + 1)}-${pad(cell.getDate())}`
    }
    return String(cell).replace(/\r\n?/g, '\n').trim()
}

/** Drops the ' our csv export puts before text a spreadsheet would run as a formula (export/exportFiles.ts). */
const withoutTextMark = (cell: Cell): Cell =>
    typeof cell === 'string' ? cell.replace(/^'(?=[=+\-@\t\r])/, '') : cell

/** SheetJS fills `!data` only on a dense read; a sparse sheet keeps cells under A1 keys. */
function sheetCell(sheet: XLSX.WorkSheet, r: number, c: number): XLSX.CellObject | undefined {
    const dense = sheet['!data']
    if (dense) return dense[r]?.[c]
    return sheet[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined
}

function readSheet(sheet: XLSX.WorkSheet): Sheet {
    const start = sheet['!ref'] ? XLSX.utils.decode_range(sheet['!ref']).s : { r: 0, c: 0 }
    const grid = XLSX.utils.sheet_to_json<Cell[]>(sheet, {
        header: 1,
        raw: true,
        defval: null,
        blankrows: true,
    })
    // A 100% cell's raw value is 1, which can't be told from a plain 1, so it keeps its "100%" text.
    for (const [i, cells] of grid.entries()) {
        cells.forEach((cell, j) => {
            if (typeof cell !== 'number') return
            const source = sheetCell(sheet, start.r + i, start.c + j)
            if (source?.z && /%/.test(String(source.z)) && source.w) cells[j] = source.w
        })
    }
    const rows = grid
        .map((cells, i) => ({ row: start.r + i + 1, cells }))
        .filter((r) => !isBlank(r.cells))
    return { width: Math.max(0, ...rows.map((r) => r.cells.length)), rows }
}

const displayCells = (cells: Cell[]) => cells.map(cellDisplay)

function importExtension(name: string) {
    const extension = extname(name).slice(1).toLowerCase()
    if (!(IMPORT_EXTENSIONS as readonly string[]).includes(extension)) {
        throw new AppError('errors.import.table.wrongExtension')
    }
    return extension
}

function checkImportSize(bytes: number) {
    if (bytes > MAX_IMPORT_BYTES) throw new AppError('errors.import.table.tooLarge')
}

/** Parses `path` and keeps it under a new token until `CloseImport`. */
export async function OpenImportFile(path: string): Promise<ImportFile> {
    importExtension(path)
    checkImportSize((await stat(path)).size)
    return OpenImportBytes(basename(path), await readFile(path))
}

/**
 * A dropped file: the renderer sends its bytes, never a path, so main still
 * reads nothing the user didn't hand over. Only the name's last segment is kept.
 */
export function OpenImportBytes(name: unknown, bytes: unknown): ImportFile {
    // IPC payloads aren't trusted.
    if (typeof name !== 'string' || !(bytes instanceof Uint8Array)) {
        throw new AppError('errors.import.table.unreadable')
    }
    const fileName = basename(name.replace(/\\/g, '/'))
    const extension = importExtension(fileName)
    checkImportSize(bytes.byteLength)
    let workbook: XLSX.WorkBook
    try {
        // A csv stays text, so "$120k" and "2026-05-03" reach the normalizer as written.
        // 'array' covers both a Buffer from disk and a plain Uint8Array over IPC.
        workbook = XLSX.read(bytes, {
            type: 'array',
            cellDates: true,
            // Number formats, so readSheet can tell a percent cell.
            cellNF: true,
            raw: extension === 'csv',
            dense: true,
        })
    } catch (err) {
        console.warn('[import] could not read a spreadsheet:', err)
        throw new AppError('errors.import.table.unreadable')
    }

    const sheets = new Map<string, Sheet>()
    const summaries: ImportSheet[] = []
    for (const name of workbook.SheetNames) {
        const sheet = readSheet(workbook.Sheets[name]!)
        if (extension === 'csv') {
            for (const row of sheet.rows) row.cells = row.cells.map(withoutTextMark)
        }
        sheets.set(name, sheet)
        summaries.push({
            name,
            width: sheet.width,
            topRows: sheet.rows
                .slice(0, HEADER_ROW_CHOICES)
                .map((r) => ({ row: r.row, cells: displayCells(r.cells) })),
            rowNumbers: sheet.rows.map((r) => r.row),
        })
    }
    const token = randomUUID()
    openSession(token, sheets)
    return { token, fileName, sheets: summaries }
}

/** The chosen header and the rows from `firstDataRow` on. */
export function importTable(
    token: string,
    choices: Pick<ImportChoices, 'sheet' | 'headerRow' | 'firstDataRow'>,
): Table {
    const sheet = sessionOf(token).sheets.get(choices.sheet)
    if (!sheet) throw new AppError('errors.import.session.closed')
    const { headerRow, firstDataRow } = choices
    const header = sheet.rows.find((r) => r.row === headerRow)
    if (!Number.isInteger(headerRow) || !header)
        throw new AppError('errors.import.table.blankHeaderRow', { row: headerRow })
    if (!Number.isInteger(firstDataRow) || firstDataRow <= headerRow)
        throw new AppError('errors.import.table.dataAboveHeader')
    return {
        header: headerNames(displayCells(header.cells), sheet.width),
        rows: sheet.rows.filter((r) => r.row >= firstDataRow),
    }
}

export function saveRewrite(
    session: ImportSession,
    choices: Pick<ImportChoices, 'sheet' | 'headerRow' | 'firstDataRow'>,
    rows: RewrittenRow[],
) {
    const { sheet, headerRow, firstDataRow } = choices
    session.rewrite = { sheet, headerRow, firstDataRow, rows }
}

/** The rewrite made from these choices; a changed sheet or row range needs a new one. */
export function rewrittenRows(
    token: string,
    choices: Pick<ImportChoices, 'sheet' | 'headerRow' | 'firstDataRow'>,
): RewrittenRow[] {
    const { rewrite } = sessionOf(token)
    if (
        !rewrite ||
        rewrite.sheet !== choices.sheet ||
        rewrite.headerRow !== choices.headerRow ||
        rewrite.firstDataRow !== choices.firstDataRow
    ) {
        throw new AppError('errors.import.table.notRewritten')
    }
    return rewrite.rows
}
