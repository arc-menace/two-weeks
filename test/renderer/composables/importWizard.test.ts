// The import wizard's calls to main: a run the user leaves is stopped in main and
// its late answer is dropped here, progress listeners go away with their run, and
// closing lets main drop a file only while it still holds one.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cliMessage } from '../helpers/models'
import { useImportWizard } from '../../../src/composables/importWizard'
import type {
    ImportFile,
    ImportPreview,
    ImportRewriteResult,
} from '../../../src/shared/applicationImport'
import { fakeApi, type FakeApi } from '../helpers/api'

const FILE: ImportFile = {
    token: 'token-1',
    fileName: 'jobs.csv',
    sheets: [
        {
            name: 'Sheet1',
            width: 2,
            topRows: [
                { row: 1, cells: ['Title', 'Company'] },
                { row: 2, cells: ['Engineer', 'Acme'] },
            ],
            rowNumbers: [1, 2],
        },
    ],
}

const PREVIEW: ImportPreview = {
    rows: [
        {
            row: 2,
            jobTitle: 'Engineer',
            companyName: 'Acme',
            companyIsNew: true,
            url: null,
            dateApplied: null,
            status: null,
            location: null,
            pay: null,
            errors: [],
            warnings: [],
            duplicate: null,
        },
    ],
    statusValues: [],
}

const REWRITTEN: ImportRewriteResult = { rows: 1, total: 1, failed: 0, stopped: false, error: null }

function deferred<T>() {
    let resolve!: (value: T) => void
    const promise = new Promise<T>((r) => (resolve = r))
    return { promise, resolve }
}

let api: FakeApi

beforeEach(() => {
    api = fakeApi()
    api.openImportFile.mockResolvedValue(FILE)
    api.previewImport.mockResolvedValue(PREVIEW)
    api.discardImport.mockResolvedValue()
    api.stopImportRewrite.mockResolvedValue()
    api.stopImportListings.mockResolvedValue()
})

async function onColumns() {
    const wizard = useImportWizard()
    wizard.reset('search-1')
    await wizard.chooseFile()
    void wizard.next()
    await Promise.resolve()
    return wizard
}

describe('useImportWizard', () => {
    it('stops a rewrite on Back, and shows nothing when it answers late', async () => {
        const wizard = await onColumns()
        const answer = deferred<ImportRewriteResult>()
        api.rewriteImportRows.mockReturnValue(answer.promise)

        const running = wizard.startRewrite()
        expect(wizard.state.value.step).toBe('rewrite')
        api.emit('onImportRewriteProgress', { token: FILE.token, done: 1, total: 1 })
        expect(wizard.state.value.rewrite?.progress.done).toBe(1)

        wizard.back()
        expect(api.stopImportRewrite).toHaveBeenCalledWith(FILE.token)
        expect(wizard.state.value.step).toBe('columns')

        answer.resolve({ ...REWRITTEN, stopped: true, error: cliMessage('The CLI quit.') })
        await running
        expect(wizard.state.value).toMatchObject({ step: 'columns', rewrite: null, error: null })
    })

    it('stops listening for progress when a run ends', async () => {
        const wizard = await onColumns()
        api.rewriteImportRows.mockResolvedValue(REWRITTEN)
        await wizard.startRewrite()
        api.emit('onImportRewriteProgress', { token: FILE.token, done: 9, total: 9 })
        expect(wizard.state.value.rewrite).toMatchObject({
            status: 'done',
            progress: { done: 0, total: 1 },
            result: REWRITTEN,
        })
    })

    it('ignores progress for another file', async () => {
        const wizard = await onColumns()
        const answer = deferred<ImportRewriteResult>()
        api.rewriteImportRows.mockReturnValue(answer.promise)
        const running = wizard.startRewrite()
        api.emit('onImportRewriteProgress', { token: 'other', done: 1, total: 1 })
        expect(wizard.state.value.rewrite?.progress.done).toBe(0)
        answer.resolve(REWRITTEN)
        await running
    })

    it('lets main drop the open file on close', async () => {
        const wizard = await onColumns()
        wizard.close()
        expect(api.discardImport).toHaveBeenCalledWith(FILE.token)
        expect(wizard.state.value.file).toBeNull()
    })

    it('does not discard again after a commit dropped the file', async () => {
        const wizard = await onColumns()
        api.commitImport.mockResolvedValue({ created: 1, skipped: 0, failed: [] })
        void wizard.next()
        await vi.waitFor(() => expect(wizard.state.value.step).toBe('review'))
        void wizard.next()
        await vi.waitFor(() => expect(wizard.state.value.step).toBe('summary'))

        wizard.close()
        expect(api.discardImport).not.toHaveBeenCalled()
    })

    it('discards the old file when another is chosen', async () => {
        const wizard = await onColumns()
        wizard.back()
        api.openImportFile.mockResolvedValue({ ...FILE, token: 'token-2' })
        await wizard.chooseFile()
        expect(api.discardImport).toHaveBeenCalledWith(FILE.token)
        expect(wizard.state.value.file?.token).toBe('token-2')
    })
})
