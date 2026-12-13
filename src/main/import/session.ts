// One open import per token, so closing stops its runs and drops what was read in one place (sc-359).
import type { ImportChoices } from '../../shared/applicationImport'
import type { ParsedListing } from '../../shared/listingImport'
import type { Message } from '../../i18n'
import { AppError } from '../handlers/shared'

export type Cell = string | number | boolean | Date | null

export type TableRow = {
    /** The row's number in the sheet, as the spreadsheet shows it. */
    row: number
    cells: Cell[]
}

/** A sheet's non-blank rows. */
export type Sheet = { width: number; rows: TableRow[] }

/** An AI-rewritten row (sc-164): cells in IMPORT_FIELDS order, or why it has none. */
export type RewrittenRow = { row: number; cells: Cell[]; error: Message | null }

/** The latest rewrite, kept with the choices it was made from. */
export type Rewrite = Pick<ImportChoices, 'sheet' | 'headerRow' | 'firstDataRow'> & {
    rows: RewrittenRow[]
}

/** A listing url's read (sc-165): what it found, or why it found nothing. */
export type ListingRead = { listing: ParsedListing } | { error: Message }

/** A running rewrite or listing read. */
export type ImportRun = { stop: () => void }

export type ImportSession = {
    sheets: Map<string, Sheet>
    rewrite: Rewrite | null
    /** By url, so a changed mapping or a rewrite reuses what was read. */
    listingReads: Map<string, ListingRead>
    rewriteRun: ImportRun | null
    listingsRun: ImportRun | null
}

const sessions = new Map<string, ImportSession>()

export function openSession(token: string, sheets: Map<string, Sheet>) {
    sessions.set(token, {
        sheets,
        rewrite: null,
        listingReads: new Map(),
        rewriteRun: null,
        listingsRun: null,
    })
}

export function sessionOf(token: string): ImportSession {
    const session = sessions.get(token)
    if (!session) throw new AppError('errors.import.session.closed')
    return session
}

/** A closed or unknown token has nothing to stop. */
export function stopRun(token: string, run: 'rewriteRun' | 'listingsRun') {
    sessions.get(token)?.[run]?.stop()
}

/** Stops both runs and drops the token. Also called after a commit, when neither runs. */
export function CloseImport(token: string): Promise<void> {
    const session = sessions.get(token)
    sessions.delete(token)
    session?.rewriteRun?.stop()
    session?.listingsRun?.stop()
    return Promise.resolve()
}
