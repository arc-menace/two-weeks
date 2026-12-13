// The import wizard as one value and a pure reducer, so step moves and late-answer checks share one place (sc-359).
import { assignColumn, defaultIncluded } from '../drafts/importDraft'
import { formatNumber, t, tm } from '../i18n'
import {
    autoMapHeaders,
    dataRowCount,
    defaultFirstDataRow,
    defaultHeaderRow,
    headerNames,
    MAX_IMPORT_ROWS,
    type ImportChoices,
    type ImportFieldKey,
    type ImportFile,
    type ImportListingsProgress,
    type ImportListingsResult,
    type ImportMapping,
    type ImportMappingSuggestion,
    type ImportPreview,
    type ImportResult,
    type ImportRewriteProgress,
    type ImportRewriteResult,
    type ImportStatusChoice,
} from '../shared/applicationImport'

export type ImportStep =
    'file' | 'columns' | 'rewrite' | 'listings' | 'statuses' | 'review' | 'summary'

export type ImportFilter = 'all' | 'errors' | 'duplicates'

export type RunProgress = { done: number; total: number }

/**
 * A rewrite or listing read. Only running while its own step shows: leaving the step
 * drops or stops it, so a run's late answer never lands on another step. `result` is
 * null when main refused the run.
 */
export type ImportRun<R> =
    | { id: number; status: 'running'; progress: RunProgress }
    | { id: number; status: 'done'; progress: RunProgress; result: R | null }

export type ImportWizardState = {
    step: ImportStep
    file: ImportFile | null
    sheetName: string
    headerRow: number
    /** As typed, so a cleared field shows its hint instead of snapping back. */
    firstDataRowText: string | number | null
    jobSearchId: string
    mapping: ImportMapping
    statuses: Record<string, ImportStatusChoice>
    preview: ImportPreview | null
    included: ReadonlySet<number>
    filter: ImportFilter
    result: ImportResult | null
    error: string | null
    /** The mapping on screen came from the AI. */
    suggested: boolean
    /** Fill empty fields from each row's listing url (sc-165). */
    readListings: boolean
    /** Non-null is rewrite mode: preview and review read the AI's rows instead of the mapped columns. */
    rewrite: ImportRun<ImportRewriteResult> | null
    listings: ImportRun<ImportListingsResult> | null
    /** The preview load whose answer counts; `advance` moves on to Statuses or Review once it lands. */
    pendingPreview: { id: number; advance: boolean } | null
    /** The mapping suggestion whose answer counts. */
    pendingSuggestion: number | null
    /** Next id for a run, preview or suggestion, so a late answer can be told from the current one. */
    nextId: number
}

export type ImportWizardAction =
    | { type: 'reset'; jobSearchId: string }
    | { type: 'error'; error: string | null }
    | { type: 'fileOpened'; file: ImportFile }
    | { type: 'sheetChosen'; name: string }
    | { type: 'headerRowChosen'; row: number }
    | { type: 'firstDataRowSet'; text: string | number | null }
    | { type: 'jobSearchChosen'; id: string }
    | { type: 'fieldSet'; column: number; field: ImportFieldKey | '' }
    | { type: 'statusSet'; key: string; choice: ImportStatusChoice }
    | { type: 'readListingsSet'; value: boolean }
    | { type: 'includedSet'; included: ReadonlySet<number> }
    | { type: 'filterSet'; filter: ImportFilter }
    | { type: 'toColumns' }
    | { type: 'back' }
    | { type: 'previewStart'; advance: boolean }
    | { type: 'previewLoaded'; id: number; preview: ImportPreview }
    | { type: 'previewFailed'; id: number; error: string }
    | { type: 'suggestStart' }
    | { type: 'suggested'; id: number; suggestion: ImportMappingSuggestion }
    | { type: 'suggestFailed'; id: number; error: string }
    | { type: 'rewriteStart' }
    | { type: 'rewriteProgress'; id: number; progress: ImportRewriteProgress }
    | { type: 'rewriteDone'; id: number; result: ImportRewriteResult }
    | { type: 'rewriteFailed'; id: number; error: string }
    | { type: 'listingsStart' }
    | { type: 'listingsProgress'; id: number; progress: ImportListingsProgress }
    | { type: 'listingsDone'; id: number; result: ImportListingsResult }
    | { type: 'listingsFailed'; id: number; error: string }
    | { type: 'committed'; result: ImportResult }

/** Every step move, staying put included; the reducer throws on any other. Any step can reset to File. */
export const IMPORT_STEP_TRANSITIONS: Record<ImportStep, readonly ImportStep[]> = {
    file: ['file', 'columns'],
    columns: ['columns', 'file', 'rewrite', 'listings', 'statuses', 'review'],
    rewrite: ['rewrite', 'file', 'columns', 'listings', 'statuses', 'review'],
    listings: ['listings', 'file', 'columns', 'rewrite', 'statuses', 'review'],
    statuses: ['statuses', 'file', 'columns', 'rewrite', 'listings', 'review'],
    review: ['review', 'file', 'columns', 'rewrite', 'listings', 'statuses', 'summary'],
    summary: ['summary', 'file'],
}

export const blankImportWizard = (jobSearchId = ''): ImportWizardState => ({
    step: 'file',
    file: null,
    sheetName: '',
    headerRow: 1,
    firstDataRowText: 2,
    jobSearchId,
    mapping: {},
    statuses: {},
    preview: null,
    included: new Set(),
    filter: 'all',
    result: null,
    error: null,
    suggested: false,
    readListings: false,
    rewrite: null,
    listings: null,
    pendingPreview: null,
    pendingSuggestion: null,
    nextId: 1,
})

export const sheetOf = (state: ImportWizardState) =>
    state.file?.sheets.find((s) => s.name === state.sheetName) ?? null

export const firstDataRowOf = (state: ImportWizardState) => Number(state.firstDataRowText)

export function headersOf(state: ImportWizardState): string[] {
    const sheet = sheetOf(state)
    return headerNames(
        sheet?.topRows.find((r) => r.row === state.headerRow)?.cells ?? [],
        sheet?.width ?? 0,
    )
}

export function rowCountOf(state: ImportWizardState): number {
    const sheet = sheetOf(state)
    const first = firstDataRowOf(state)
    return sheet && Number.isInteger(first) ? dataRowCount(sheet, first) : 0
}

export const readsListingsOf = (state: ImportWizardState) =>
    state.readListings && (!!state.rewrite || state.mapping.url !== undefined)

export const hasStatusStepOf = (state: ImportWizardState) =>
    (!!state.rewrite || state.mapping.status !== undefined) && !!state.preview?.statusValues.length

export function stepsOf(state: ImportWizardState): { key: ImportStep; label: string }[] {
    return [
        { key: 'file', label: t('composables.importWizardState.steps.file') },
        { key: 'columns', label: t('composables.importWizardState.steps.columns') },
        ...(state.rewrite
            ? [{ key: 'rewrite' as const, label: t('composables.importWizardState.steps.rewrite') }]
            : []),
        ...(readsListingsOf(state)
            ? [
                  {
                      key: 'listings' as const,
                      label: t('composables.importWizardState.steps.listings'),
                  },
              ]
            : []),
        ...(hasStatusStepOf(state)
            ? [
                  {
                      key: 'statuses' as const,
                      label: t('composables.importWizardState.steps.statuses'),
                  },
              ]
            : []),
        { key: 'review', label: t('composables.importWizardState.steps.review') },
    ]
}

export function choicesOf(state: ImportWizardState): ImportChoices {
    return {
        sheet: state.sheetName,
        headerRow: state.headerRow,
        firstDataRow: firstDataRowOf(state),
        mapping: { ...state.mapping },
        statuses: { ...state.statuses },
        jobSearchId: state.jobSearchId,
        rewritten: !!state.rewrite,
        readListings: readsListingsOf(state),
    }
}

/** Why Next is disabled, or null. */
export function hintOf(state: ImportWizardState): string | null {
    switch (state.step) {
        case 'file': {
            if (!state.file) return t('composables.importWizardState.hints.chooseFile')
            const first = firstDataRowOf(state)
            if (!Number.isInteger(first) || first <= state.headerRow)
                return t('composables.importWizardState.hints.dataBelowHeader')
            const count = rowCountOf(state)
            if (!count) return t('composables.importWizardState.hints.noRows')
            if (count > MAX_IMPORT_ROWS)
                return t('composables.importWizardState.hints.tooManyRows', {
                    count: formatNumber(MAX_IMPORT_ROWS),
                })
            return state.jobSearchId ? null : t('composables.importWizardState.hints.noJobSearch')
        }
        case 'columns':
            return state.mapping.jobTitle === undefined
                ? t('composables.importWizardState.hints.chooseJobTitle')
                : null
        case 'rewrite':
            if (state.rewrite?.status === 'running')
                return t('composables.importWizardState.hints.rewriting')
            return state.rewrite?.status === 'done' && state.rewrite.result?.rows
                ? null
                : t('composables.importWizardState.hints.nothingRewritten')
        case 'listings':
            return state.listings?.status === 'running'
                ? t('composables.importWizardState.hints.readingListings')
                : null
        case 'review':
            return state.included.size
                ? null
                : t('composables.importWizardState.hints.nothingIncluded')
        default:
            return null
    }
}

/**
 * What Next does from here: open Columns, start the listing reads, load the preview
 * and move on, or commit. Null when Next is disabled.
 */
export function nextMove(
    state: ImportWizardState,
): 'columns' | 'listings' | 'preview' | 'commit' | null {
    if (hintOf(state)) return null
    switch (state.step) {
        case 'file':
            return 'columns'
        case 'columns':
        case 'rewrite':
            return readsListingsOf(state) ? 'listings' : 'preview'
        case 'listings':
        case 'statuses':
            return 'preview'
        case 'review':
            return 'commit'
        default:
            return null
    }
}

/**
 * The state after `action`. Returns `state` itself when the action does not apply,
 * a late answer included, so a caller can tell a refusal by identity.
 */
export function importWizardReducer(
    state: ImportWizardState,
    action: ImportWizardAction,
): ImportWizardState {
    const next = reduce(state, action)
    if (next === state) return state
    if (!IMPORT_STEP_TRANSITIONS[state.step].includes(next.step)) {
        throw new Error(`The import can't go from ${state.step} to ${next.step}.`)
    }
    return next
}

/** A new step starts without the last one's error, and a suggestion only lands on the Columns it was asked from. */
const go = (state: ImportWizardState, step: ImportStep): ImportWizardState => ({
    ...state,
    step,
    error: null,
    pendingSuggestion: step === state.step ? state.pendingSuggestion : null,
})

/** Data starts at the next non-blank row, and the columns map again. */
function withHeaderRow(state: ImportWizardState, row: number): ImportWizardState {
    const sheet = sheetOf(state)
    const next = {
        ...state,
        headerRow: row,
        suggested: false,
        pendingSuggestion: null,
        firstDataRowText: sheet ? defaultFirstDataRow(sheet, row) : row + 1,
    }
    return { ...next, mapping: autoMapHeaders(headersOf(next)) }
}

function withSheet(state: ImportWizardState, name: string): ImportWizardState {
    const next = { ...state, sheetName: name, statuses: {}, preview: null, pendingPreview: null }
    const sheet = sheetOf(next)
    return withHeaderRow(next, sheet ? defaultHeaderRow(sheet) : 1)
}

/** The run `id` names, while it is still the one running. */
const liveRun = <R>(run: ImportRun<R> | null, id: number) =>
    run?.id === id && run.status === 'running' ? run : null

/** Moves on from a loaded preview: Statuses when there are values to map, else Review. */
function advanceFrom(state: ImportWizardState): ImportWizardState {
    if (state.step !== 'statuses' && hasStatusStepOf(state)) return go(state, 'statuses')
    return {
        ...go(state, 'review'),
        included: defaultIncluded(state.preview!.rows),
        filter: 'all',
    }
}

function reduce(state: ImportWizardState, action: ImportWizardAction): ImportWizardState {
    switch (action.type) {
        case 'reset':
            return { ...blankImportWizard(action.jobSearchId), nextId: state.nextId }

        case 'error':
            return state.error === action.error ? state : { ...state, error: action.error }

        case 'fileOpened':
            if (state.step !== 'file') return state
            return withSheet({ ...state, file: action.file }, action.file.sheets[0]?.name ?? '')

        case 'sheetChosen':
            if (state.step !== 'file') return state
            return withSheet(state, action.name)

        case 'headerRowChosen':
            if (state.step !== 'file') return state
            return withHeaderRow(state, action.row)

        case 'firstDataRowSet':
            if (state.step !== 'file') return state
            return { ...state, firstDataRowText: action.text }

        case 'jobSearchChosen':
            if (state.step !== 'file') return state
            return { ...state, jobSearchId: action.id }

        case 'fieldSet':
            if (state.step !== 'columns') return state
            return { ...state, mapping: assignColumn(state.mapping, action.column, action.field) }

        case 'statusSet':
            if (state.step !== 'statuses') return state
            return { ...state, statuses: { ...state.statuses, [action.key]: action.choice } }

        case 'readListingsSet':
            if (state.step !== 'columns') return state
            return { ...state, readListings: action.value }

        case 'includedSet':
            if (state.step !== 'review') return state
            return { ...state, included: new Set(action.included) }

        case 'filterSet':
            if (state.step !== 'review') return state
            return { ...state, filter: action.filter }

        case 'toColumns':
            return nextMove(state) === 'columns' ? go(state, 'columns') : state

        case 'back': {
            if (state.step === 'file' || state.step === 'summary') return state
            const steps = stepsOf(state)
            const index = steps.findIndex((s) => s.key === state.step)
            const to = steps[Math.max(0, index - 1)].key
            // Leaving a run's step drops the run, so its late answer has nowhere to land.
            if (state.step === 'rewrite') {
                return {
                    ...go(state, to),
                    rewrite: null,
                    statuses: {},
                    preview: null,
                    pendingPreview: null,
                }
            }
            if (state.step === 'listings' && state.listings?.status === 'running') {
                return { ...go(state, to), listings: null, pendingPreview: null }
            }
            return { ...go(state, to), pendingPreview: null }
        }

        case 'previewStart': {
            if (!state.file || state.step === 'file' || state.step === 'summary') return state
            if (action.advance && nextMove(state) !== 'preview') return state
            return {
                ...state,
                error: null,
                // A refresh that replaces an advancing load keeps the user's Next.
                pendingPreview: {
                    id: state.nextId,
                    advance: action.advance || !!state.pendingPreview?.advance,
                },
                nextId: state.nextId + 1,
            }
        }

        case 'previewLoaded': {
            const pending = state.pendingPreview
            if (pending?.id !== action.id) return state
            const loaded = { ...state, preview: action.preview, pendingPreview: null }
            return pending.advance ? advanceFrom(loaded) : loaded
        }

        case 'previewFailed':
            if (state.pendingPreview?.id !== action.id) return state
            return { ...state, pendingPreview: null, error: action.error }

        case 'suggestStart':
            if (state.step !== 'columns' || state.pendingSuggestion !== null) return state
            return {
                ...state,
                error: null,
                pendingSuggestion: state.nextId,
                nextId: state.nextId + 1,
            }

        case 'suggested':
            if (state.step !== 'columns' || state.pendingSuggestion !== action.id) return state
            return {
                ...state,
                mapping: action.suggestion.mapping,
                statuses: { ...state.statuses, ...action.suggestion.statuses },
                suggested: true,
                pendingSuggestion: null,
            }

        case 'suggestFailed':
            if (state.pendingSuggestion !== action.id) return state
            return { ...state, pendingSuggestion: null, error: action.error }

        case 'rewriteStart':
            if (state.step !== 'columns' || !state.file) return state
            return {
                ...go(state, 'rewrite'),
                rewrite: {
                    id: state.nextId,
                    status: 'running',
                    progress: { done: 0, total: rowCountOf(state) },
                },
                statuses: {},
                preview: null,
                pendingPreview: null,
                pendingSuggestion: null,
                nextId: state.nextId + 1,
            }

        case 'rewriteProgress': {
            const run = liveRun(state.rewrite, action.id)
            if (!run) return state
            const { done, total } = action.progress
            return { ...state, rewrite: { ...run, progress: { done, total } } }
        }

        case 'rewriteDone': {
            const run = liveRun(state.rewrite, action.id)
            if (!run) return state
            return {
                ...state,
                rewrite: { ...run, status: 'done', result: action.result },
                error: action.result.error && tm(action.result.error),
            }
        }

        case 'rewriteFailed': {
            const run = liveRun(state.rewrite, action.id)
            if (!run) return state
            return {
                ...state,
                rewrite: { ...run, status: 'done', result: null },
                error: action.error,
            }
        }

        case 'listingsStart':
            if (nextMove(state) !== 'listings') return state
            return {
                ...go(state, 'listings'),
                listings: { id: state.nextId, status: 'running', progress: { done: 0, total: 0 } },
                pendingPreview: null,
                nextId: state.nextId + 1,
            }

        case 'listingsProgress': {
            const run = liveRun(state.listings, action.id)
            if (!run) return state
            const { done, total } = action.progress
            return { ...state, listings: { ...run, progress: { done, total } } }
        }

        case 'listingsDone': {
            const run = liveRun(state.listings, action.id)
            if (!run) return state
            return { ...state, listings: { ...run, status: 'done', result: action.result } }
        }

        case 'listingsFailed': {
            const run = liveRun(state.listings, action.id)
            if (!run) return state
            return {
                ...state,
                listings: { ...run, status: 'done', result: null },
                error: action.error,
            }
        }

        case 'committed':
            if (state.step !== 'review') return state
            // Main dropped the token with the commit.
            return { ...go(state, 'summary'), result: action.result, file: null }
    }
}
