// The spreadsheet import wizard's reducer against its own step table, and the run
// ids that decide whether a late answer still counts. A move the table lacks is a
// screen the UI was never designed for; a late answer that lands writes a run the
// user left into the step they are on.
import { describe, expect, it } from 'vitest'
import { cliMessage } from '../helpers/models'
import {
    blankImportWizard,
    choicesOf,
    hintOf,
    IMPORT_STEP_TRANSITIONS,
    importWizardReducer,
    nextMove,
    stepsOf,
    type ImportWizardAction,
    type ImportWizardState,
} from '../../../src/composables/importWizardState'
import type {
    ImportFile,
    ImportListingsResult,
    ImportPreview,
    ImportPreviewRow,
    ImportRewriteResult,
} from '../../../src/shared/applicationImport'

const SEARCH = 'search-1'

const FILE: ImportFile = {
    token: 'token-1',
    fileName: 'jobs.xlsx',
    sheets: [
        {
            name: 'Jobs',
            width: 4,
            topRows: [
                { row: 1, cells: ['Title', 'Company', 'URL', 'Status'] },
                { row: 2, cells: ['Engineer', 'Acme', 'https://a.example/1', 'Applied'] },
                { row: 3, cells: ['Designer', 'Initech', '', 'Applied'] },
                { row: 4, cells: ['', 'Globex', '', ''] },
            ],
            rowNumbers: [1, 2, 3, 4],
        },
        {
            name: 'Notes',
            width: 2,
            topRows: [
                { row: 3, cells: ['My tracker', ''] },
                { row: 5, cells: ['Role', 'Where'] },
                { row: 6, cells: ['Engineer', 'Acme'] },
            ],
            rowNumbers: [3, 5, 6],
        },
    ],
}

const OTHER_FILE: ImportFile = { ...FILE, token: 'token-2', fileName: 'other.csv' }

const row = (n: number, extra: Partial<ImportPreviewRow> = {}): ImportPreviewRow => ({
    row: n,
    jobTitle: 'Engineer',
    companyName: 'Acme',
    companyIsNew: false,
    url: null,
    dateApplied: null,
    status: 'Applied',
    location: null,
    pay: null,
    errors: [],
    warnings: [],
    duplicate: null,
    ...extra,
})

const PREVIEW: ImportPreview = {
    rows: [
        row(2),
        row(3, {
            duplicate: { key: 'main.import.applicationImport.sameAsRow', params: { row: 2 } },
        }),
        row(4, { errors: [{ key: 'main.import.rows.noJobTitle' }] }),
    ],
    statusValues: [{ key: 'applied', value: 'Applied', count: 2, matchId: null }],
}

const NO_STATUSES: ImportPreview = { ...PREVIEW, statusValues: [] }

const REWRITTEN: ImportRewriteResult = { rows: 3, total: 3, failed: 0, stopped: false, error: null }

const READ: ImportListingsResult = { total: 1, read: 1, failed: 0, stopped: false }

const apply = (state: ImportWizardState, ...actions: ImportWizardAction[]) =>
    actions.reduce(importWizardReducer, state)

const onFile = () =>
    apply(
        blankImportWizard(),
        { type: 'reset', jobSearchId: SEARCH },
        { type: 'fileOpened', file: FILE },
    )

const onColumns = () => apply(onFile(), { type: 'toColumns' })

/** Loads the preview and moves on, as Next does. */
function advance(state: ImportWizardState, preview = PREVIEW) {
    const started = apply(state, { type: 'previewStart', advance: true })
    return apply(started, { type: 'previewLoaded', id: started.pendingPreview!.id, preview })
}

function rewriting(state = onColumns()) {
    const next = apply(state, { type: 'rewriteStart' })
    return { state: next, id: next.rewrite!.id }
}

function reading(state: ImportWizardState) {
    const next = apply(state, { type: 'listingsStart' })
    return { state: next, id: next.listings!.id }
}

const onStatuses = () => advance(onColumns())
const onReview = () => advance(onStatuses())
const rewritten = () => {
    const { state, id } = rewriting()
    return apply(state, { type: 'rewriteDone', id, result: REWRITTEN })
}
const withListings = () => apply(onColumns(), { type: 'readListingsSet', value: true })

describe('the step table', () => {
    const states: Record<string, () => ImportWizardState> = {
        blank: () => blankImportWizard(SEARCH),
        file: onFile,
        columns: onColumns,
        rewriting: () => rewriting().state,
        rewritten,
        reading: () => reading(withListings()).state,
        statuses: onStatuses,
        review: onReview,
        summary: () =>
            apply(onReview(), {
                type: 'committed',
                result: { created: 1, skipped: 2, failed: [] },
            }),
    }

    const actions = (state: ImportWizardState): ImportWizardAction[] => {
        const id = state.nextId - 1
        return [
            { type: 'reset', jobSearchId: SEARCH },
            { type: 'error', error: 'Nope' },
            { type: 'fileOpened', file: OTHER_FILE },
            { type: 'sheetChosen', name: 'Notes' },
            { type: 'headerRowChosen', row: 2 },
            { type: 'firstDataRowSet', text: 3 },
            { type: 'jobSearchChosen', id: 'search-2' },
            { type: 'fieldSet', column: 1, field: 'jobTitle' },
            { type: 'statusSet', key: 'applied', choice: { action: 'ignore' } },
            { type: 'readListingsSet', value: true },
            { type: 'includedSet', included: new Set([2]) },
            { type: 'filterSet', filter: 'errors' },
            { type: 'toColumns' },
            { type: 'back' },
            { type: 'previewStart', advance: true },
            { type: 'previewStart', advance: false },
            { type: 'previewLoaded', id, preview: PREVIEW },
            { type: 'previewFailed', id, error: 'Nope' },
            { type: 'suggestStart' },
            { type: 'suggested', id, suggestion: { mapping: { jobTitle: 1 }, statuses: {} } },
            { type: 'suggestFailed', id, error: 'Nope' },
            { type: 'rewriteStart' },
            { type: 'rewriteProgress', id, progress: { token: FILE.token, done: 1, total: 3 } },
            { type: 'rewriteDone', id, result: REWRITTEN },
            { type: 'rewriteFailed', id, error: 'Nope' },
            { type: 'listingsStart' },
            { type: 'listingsProgress', id, progress: { token: FILE.token, done: 1, total: 1 } },
            { type: 'listingsDone', id, result: READ },
            { type: 'listingsFailed', id, error: 'Nope' },
            { type: 'committed', result: { created: 1, skipped: 0, failed: [] } },
        ]
    }

    for (const [name, build] of Object.entries(states)) {
        it(`moves only as the table allows from ${name}`, () => {
            const state = build()
            for (const action of actions(state)) {
                const next = importWizardReducer(state, action)
                expect(IMPORT_STEP_TRANSITIONS[state.step]).toContain(next.step)
            }
        })
    }

    it('keeps a run running only while its own step shows', () => {
        for (const [name, build] of Object.entries(states)) {
            const state = build()
            for (const action of actions(state)) {
                const next = importWizardReducer(state, action)
                if (next.rewrite?.status === 'running') expect(next.step, name).toBe('rewrite')
                if (next.listings?.status === 'running') expect(next.step, name).toBe('listings')
            }
        }
    })

    it('returns the same state for an action that does not apply', () => {
        const state = onFile()
        expect(apply(state, { type: 'fieldSet', column: 0, field: 'company' })).toBe(state)
        expect(apply(state, { type: 'back' })).toBe(state)
    })
})

describe('steps', () => {
    it('shows File, Columns and Review on their own', () => {
        expect(stepsOf(apply(onColumns(), { type: 'fieldSet', column: 3, field: '' }))).toEqual([
            { key: 'file', label: 'File' },
            { key: 'columns', label: 'Columns' },
            { key: 'review', label: 'Review' },
        ])
    })

    it('adds AI rewrite while rewriting, Listings when reading, Statuses when there are values', () => {
        const { state } = rewriting(withListings())
        const keys = (s: ImportWizardState) => stepsOf(s).map((step) => step.key)
        expect(keys(state)).toEqual(['file', 'columns', 'rewrite', 'listings', 'review'])
        expect(keys(onStatuses())).toEqual(['file', 'columns', 'statuses', 'review'])
    })

    it('reads listings only with a URL column mapped or rewritten rows', () => {
        const noUrl = apply(withListings(), { type: 'fieldSet', column: 2, field: '' })
        expect(stepsOf(noUrl).map((s) => s.key)).not.toContain('listings')
        expect(choicesOf(noUrl).readListings).toBe(false)
        const { state } = rewriting(noUrl)
        expect(choicesOf(state)).toMatchObject({ rewritten: true, readListings: true })
    })
})

describe('hints', () => {
    it('explains each disabled Next, and Next does nothing meanwhile', () => {
        const blank = blankImportWizard(SEARCH)
        expect(hintOf(blank)).toBe('Choose a file to import.')
        expect(nextMove(blank)).toBeNull()

        const above = apply(onFile(), { type: 'firstDataRowSet', text: 1 })
        expect(hintOf(above)).toBe('The data must start below the header row.')
        expect(hintOf(apply(onFile(), { type: 'firstDataRowSet', text: 9 }))).toBe(
            'There are no rows from that row on.',
        )
        expect(hintOf(apply(onFile(), { type: 'jobSearchChosen', id: '' }))).toBe(
            'Add a job search first.',
        )
        expect(apply(above, { type: 'toColumns' })).toBe(above)

        const untitled = apply(onColumns(), { type: 'fieldSet', column: 0, field: '' })
        expect(hintOf(untitled)).toBe('Choose the job title column.')

        expect(hintOf(rewriting().state)).toBe('Rewriting rows…')
        const { state, id } = rewriting()
        const none = apply(state, { type: 'rewriteDone', id, result: { ...REWRITTEN, rows: 0 } })
        expect(hintOf(none)).toBe('No rows were rewritten.')

        expect(hintOf(reading(withListings()).state)).toBe('Reading listings…')

        const nothing = apply(onReview(), { type: 'includedSet', included: new Set() })
        expect(hintOf(nothing)).toBe('No rows to import.')
        expect(nextMove(nothing)).toBeNull()
    })

    it('counts the sheet over the row limit', () => {
        const big: ImportFile = {
            ...FILE,
            sheets: [
                { ...FILE.sheets[0], rowNumbers: Array.from({ length: 5002 }, (_, i) => i + 1) },
            ],
        }
        const state = apply(onFile(), { type: 'fileOpened', file: big })
        expect(hintOf(state)).toBe("Sheets over 5,000 rows can't be imported.")
    })
})

describe('next', () => {
    it('goes from File to Columns with the headers auto-mapped', () => {
        const state = onColumns()
        expect(state.step).toBe('columns')
        expect(state.mapping).toEqual({ jobTitle: 0, company: 1, url: 2, status: 3 })
    })

    it('starts the listing reads from Columns when reading listings', () => {
        expect(nextMove(withListings())).toBe('listings')
        const { state } = reading(withListings())
        expect(state.step).toBe('listings')
        expect(state.listings).toMatchObject({ status: 'running', progress: { done: 0, total: 0 } })
    })

    it('loads the preview, then goes to Statuses when there are values', () => {
        expect(nextMove(onColumns())).toBe('preview')
        const state = onStatuses()
        expect(state.step).toBe('statuses')
        expect(state.preview).toBe(PREVIEW)
    })

    it('skips Statuses with no values, and starts Review on the default rows', () => {
        const state = advance(onColumns(), NO_STATUSES)
        expect(state.step).toBe('review')
        expect([...state.included]).toEqual([2])
        expect(state.filter).toBe('all')
    })

    it('goes from Statuses to Review on a fresh preview', () => {
        const filtered = apply(onReview(), { type: 'filterSet', filter: 'errors' })
        expect(filtered.filter).toBe('errors')
        const state = onReview()
        expect(state.step).toBe('review')
        expect([...state.included]).toEqual([2])
    })

    it('stays put with the error when the preview fails', () => {
        const started = apply(onColumns(), { type: 'previewStart', advance: true })
        const id = started.pendingPreview!.id
        const failed = apply(started, { type: 'previewFailed', id, error: 'Row 1 is blank.' })
        expect(failed).toMatchObject({ step: 'columns', error: 'Row 1 is blank.' })
    })

    it('commits from Review to the summary and lets go of the file', () => {
        const result = { created: 1, skipped: 2, failed: [] }
        const state = apply(onReview(), { type: 'committed', result })
        expect(state).toMatchObject({ step: 'summary', result, file: null })
    })
})

describe('back', () => {
    it('goes to the step before, from every step', () => {
        const back = (s: ImportWizardState) => apply(s, { type: 'back' }).step
        expect(back(onColumns())).toBe('file')
        expect(back(onStatuses())).toBe('columns')
        expect(back(onReview())).toBe('statuses')
        expect(back(advance(onColumns(), NO_STATUSES))).toBe('columns')
        expect(back(rewritten())).toBe('columns')
        const { state, id } = reading(withListings())
        const read = apply(state, { type: 'listingsDone', id, result: READ })
        expect(back(read)).toBe('columns')
        expect(back(advance(read))).toBe('listings')
    })

    it('during a rewrite returns to the mapping, and the late result never lands', () => {
        const { state, id } = rewriting(
            apply(onColumns(), { type: 'statusSet', key: 'x', choice: { action: 'ignore' } }),
        )
        const progressed = apply(state, {
            type: 'rewriteProgress',
            id,
            progress: { token: FILE.token, done: 1, total: 3 },
        })
        const back = apply(progressed, { type: 'back' })
        expect(back).toMatchObject({ step: 'columns', rewrite: null, statuses: {}, preview: null })
        expect(choicesOf(back).rewritten).toBe(false)

        expect(
            apply(back, {
                type: 'rewriteDone',
                id,
                result: { ...REWRITTEN, error: cliMessage('Late') },
            }),
        ).toBe(back)
        expect(apply(back, { type: 'rewriteFailed', id, error: 'Late' })).toBe(back)
        expect(
            apply(back, {
                type: 'rewriteProgress',
                id,
                progress: { token: FILE.token, done: 3, total: 3 },
            }),
        ).toBe(back)
        expect(stepsOf(back).map((s) => s.key)).not.toContain('rewrite')
    })

    it('during a listing read drops the run, and its late result never lands', () => {
        const { state, id } = reading(withListings())
        const back = apply(state, { type: 'back' })
        expect(back).toMatchObject({ step: 'columns', listings: null })
        expect(apply(back, { type: 'listingsDone', id, result: READ })).toBe(back)
        expect(apply(back, { type: 'listingsFailed', id, error: 'Late' })).toBe(back)
    })
})

describe('late answers', () => {
    it('ignores a restarted rewrite’s first run', () => {
        const first = rewriting()
        const second = rewriting(apply(first.state, { type: 'back' }))
        expect(second.id).not.toBe(first.id)
        const late = apply(second.state, { type: 'rewriteDone', id: first.id, result: REWRITTEN })
        expect(late).toBe(second.state)
        const done = apply(second.state, { type: 'rewriteDone', id: second.id, result: REWRITTEN })
        expect(done.rewrite).toMatchObject({ status: 'done', result: REWRITTEN })
    })

    it('shows a rewrite’s error and keeps it in the run', () => {
        const { state, id } = rewriting()
        const failed = apply(state, { type: 'rewriteFailed', id, error: 'No AI provider' })
        expect(failed).toMatchObject({
            error: 'No AI provider',
            rewrite: { status: 'done', result: null },
        })
        const ended = apply(state, {
            type: 'rewriteDone',
            id,
            result: { ...REWRITTEN, error: cliMessage('CLI quit') },
        })
        expect(ended.error).toBe('CLI quit')
    })

    it('ignores a run from before the dialog reset onto another file', () => {
        const { state, id } = rewriting()
        const reopened = apply(
            state,
            { type: 'reset', jobSearchId: SEARCH },
            { type: 'fileOpened', file: OTHER_FILE },
            { type: 'toColumns' },
        )
        const again = rewriting(reopened)
        expect(again.id).not.toBe(id)
        expect(apply(again.state, { type: 'rewriteDone', id, result: REWRITTEN })).toBe(again.state)
    })

    it('drops a preview that a newer one replaced', () => {
        const first = apply(onColumns(), { type: 'previewStart', advance: false })
        const second = apply(first, { type: 'previewStart', advance: false })
        const stale = apply(second, {
            type: 'previewLoaded',
            id: first.pendingPreview!.id,
            preview: NO_STATUSES,
        })
        expect(stale).toBe(second)
        const fresh = apply(second, {
            type: 'previewLoaded',
            id: second.pendingPreview!.id,
            preview: PREVIEW,
        })
        expect(fresh).toMatchObject({ step: 'columns', preview: PREVIEW, pendingPreview: null })
    })

    it('applies a suggestion, merging its statuses', () => {
        const start = apply(
            onColumns(),
            { type: 'previewStart', advance: false },
            { type: 'suggestStart' },
        )
        const state = apply(start, {
            type: 'suggested',
            id: start.pendingSuggestion!,
            suggestion: { mapping: { jobTitle: 1 }, statuses: { applied: { action: 'ignore' } } },
        })
        expect(state).toMatchObject({
            mapping: { jobTitle: 1 },
            statuses: { applied: { action: 'ignore' } },
            suggested: true,
            pendingSuggestion: null,
        })
    })

    it('drops a suggestion made for a header row or file the user has left', () => {
        const start = apply(onFile(), { type: 'toColumns' }, { type: 'suggestStart' })
        const id = start.pendingSuggestion!
        const backToFile = apply(
            start,
            { type: 'back' },
            { type: 'headerRowChosen', row: 2 },
            { type: 'toColumns' },
        )
        const suggestion = { mapping: { jobTitle: 3 }, statuses: {} }
        expect(apply(backToFile, { type: 'suggested', id, suggestion })).toBe(backToFile)
    })
})

describe('the file step', () => {
    it('maps the columns again on another header row and clears the AI note', () => {
        const suggested = { ...onFile(), suggested: true }
        const state = apply(suggested, { type: 'headerRowChosen', row: 2 })
        expect(state).toMatchObject({ headerRow: 2, firstDataRowText: 3, suggested: false })
        expect(state.mapping).toEqual({ dateApplied: 3 }) // "Applied" on row 2 is a date applied alias
    })

    it('starts another sheet on its own header and data rows, clearing statuses and preview', () => {
        const state = apply(
            { ...onFile(), statuses: { applied: { action: 'ignore' } }, preview: PREVIEW },
            { type: 'sheetChosen', name: 'Notes' },
        )
        expect(state).toMatchObject({
            sheetName: 'Notes',
            headerRow: 3,
            firstDataRowText: 5,
            statuses: {},
            preview: null,
        })
    })

    it('resets to a blank wizard on the given job search', () => {
        const state = apply(onReview(), { type: 'reset', jobSearchId: 'search-2' })
        expect(state).toMatchObject({ ...blankImportWizard('search-2'), nextId: state.nextId })
    })
})

describe('leaving Columns', () => {
    it('drops a pending suggestion, so Suggest works again on return', () => {
        const start = apply(onColumns(), { type: 'suggestStart' })
        const id = start.pendingSuggestion!
        const back = apply(start, { type: 'back' }, { type: 'toColumns' })
        expect(back.pendingSuggestion).toBeNull()
        const suggestion = { mapping: { jobTitle: 1 }, statuses: {} }
        expect(apply(back, { type: 'suggested', id, suggestion })).toBe(back)
        expect(apply(back, { type: 'suggestStart' }).pendingSuggestion).not.toBeNull()
    })

    it("keeps the user's Next when a mapping refresh replaces its preview", () => {
        const started = apply(onColumns(), { type: 'previewStart', advance: true })
        const refreshed = apply(started, { type: 'previewStart', advance: false })
        const id = refreshed.pendingPreview!.id
        expect(apply(refreshed, { type: 'previewLoaded', id, preview: PREVIEW }).step).toBe(
            'statuses',
        )
    })
})
