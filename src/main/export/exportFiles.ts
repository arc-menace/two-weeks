// The export's sheets as file bytes (sc-67).
import * as XLSX from 'xlsx'
import { localDate } from '../../shared/calendar'
import type { ExportCell, ExportSheet } from './exportTables'
import { STATUS_SHEET, styleWorkbook, type SheetStyle } from './workbookStyle'

/** The most text an Excel cell holds; SheetJS throws on more. */
export const MAX_CELL_TEXT = 32_767

const DATE_FORMAT = 'yyyy-mm-dd'

const startOfLocalDay = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate())

function workbookCell(cell: ExportCell): ExportCell {
    if (cell instanceof Date) return startOfLocalDay(cell)
    if (typeof cell === 'string' && cell.length > MAX_CELL_TEXT)
        return `${cell.slice(0, MAX_CELL_TEXT - 1)}…`
    return cell
}

/** Wide enough for the values, within reason: a description would push the rest off screen. */
function columnWidths({ header, rows }: ExportSheet) {
    return header.map((name, i) => {
        const longest = rows.reduce((max, row) => {
            const cell = row[i]
            const length = cell instanceof Date ? DATE_FORMAT.length : String(cell ?? '').length
            return Math.max(max, length)
        }, name.length)
        return { wch: Math.min(longest, 40) + 2 }
    })
}

function sheetStyle({ header, statuses }: ExportSheet): SheetStyle {
    if (!statuses) return {}
    const column = XLSX.utils.encode_col(header.indexOf(statuses.header))
    return { status: { column, colors: statuses.colors, optionCount: statuses.options.length } }
}

export function workbookBytes(sheets: ExportSheet[]): Uint8Array {
    const workbook = XLSX.utils.book_new()
    for (const source of sheets) {
        const rows = [source.header, ...source.rows.map((row) => row.map(workbookCell))]
        const sheet = XLSX.utils.aoa_to_sheet(rows, { dateNF: DATE_FORMAT })
        sheet['!cols'] = columnWidths(source)
        if (sheet['!ref']) sheet['!autofilter'] = { ref: sheet['!ref'] }
        XLSX.utils.book_append_sheet(workbook, sheet, source.name)
    }
    const options = sheets.find((s) => s.statuses)?.statuses?.options ?? []
    if (options.length) {
        const list = XLSX.utils.aoa_to_sheet(options.map((status) => [status]))
        XLSX.utils.book_append_sheet(workbook, list, STATUS_SHEET)
        workbook.Workbook = {
            Sheets: [...sheets.map(() => ({ Hidden: 0 as const })), { Hidden: 1 }],
        }
    }
    const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
    return styleWorkbook(new Uint8Array(bytes), sheets.map(sheetStyle))
}

// A listing's text comes from a website, and a spreadsheet runs a csv cell starting with one of these as a
// formula. A leading ' marks it as text; the import drops it again (`withoutTextMark`). Phone numbers are left alone.
const FORMULA_START = /^[=+\-@\t\r]/
const PHONE_LIKE = /^\+[\d\s().-]+$/

function csvText(cell: ExportCell): string {
    if (cell === null) return ''
    if (cell instanceof Date) return localDate(cell, '-')
    if (typeof cell === 'number') return String(cell)
    return FORMULA_START.test(cell) && !PHONE_LIKE.test(cell) ? `'${cell}` : cell
}

const csvField = (text: string) => (/[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text)

/** With a BOM, without which Excel reads the file as the system's old code page and garbles accents. */
export function csvContent({ header, rows }: ExportSheet): string {
    const lines = [header, ...rows].map((row) => row.map((c) => csvField(csvText(c))).join(','))
    return `\uFEFF${lines.join('\r\n')}\r\n`
}
