import { OpenImportFile } from '../../../src/main/import/table'
import {
    autoMapHeaders,
    defaultFirstDataRow,
    defaultHeaderRow,
    headerNames,
    type ImportChoices,
} from '../../../src/shared/applicationImport'

type Pick = { sheet?: string; headerRow?: number; firstDataRow?: number }

/** Opens `file` and makes the dialog's default choices: first sheet, first
 *  non-blank row as header, columns auto-mapped. `pick` overrides them. */
export async function openImport(file: string, jobSearchId: string, pick: Pick = {}) {
    const opened = await OpenImportFile(file)
    const sheet = opened.sheets.find((s) => s.name === pick.sheet) ?? opened.sheets[0]!
    const headerRow = pick.headerRow ?? defaultHeaderRow(sheet)
    const header = sheet.topRows.find((r) => r.row === headerRow)?.cells ?? []
    const choices: ImportChoices = {
        sheet: sheet.name,
        headerRow,
        firstDataRow: pick.firstDataRow ?? defaultFirstDataRow(sheet, headerRow),
        mapping: autoMapHeaders(headerNames(header, sheet.width)),
        statuses: {},
        jobSearchId,
    }
    return { token: opened.token, opened, sheet, choices }
}
