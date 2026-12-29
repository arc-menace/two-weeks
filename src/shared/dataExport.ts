// Data Export (sc-67): what the dialog can ask for and what it hears back.
// Same import rules as ipcContract.ts.

export const EXPORT_TABLES = ['applications', 'companies', 'contacts'] as const
export type ExportTable = (typeof EXPORT_TABLES)[number]

/** One workbook with a sheet per table, or a folder with a csv per table. */
export const EXPORT_FORMATS = ['xlsx', 'csv'] as const
export type ExportFormat = (typeof EXPORT_FORMATS)[number]

export type DataExportOptions = {
    tables: ExportTable[]
    format: ExportFormat
    /** Only this search's applications; null for every search's. Companies and contacts belong to none. */
    jobSearchId: string | null
    /** Descriptions and notes, which are most of the file. */
    longText: boolean
}

/** Rows written per table asked for. */
export type DataExportCounts = Partial<Record<ExportTable, number>>
