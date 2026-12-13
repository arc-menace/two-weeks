// The import wizard's calls to main; answers go back tagged with their request's id so stale ones drop (sc-359).
import { computed, ref, shallowRef, watch } from 'vue'
import { MAX_IMPORT_BYTES, type ImportFile } from '../shared/applicationImport'
import { ipcErrorMessage } from './ipcError'
import {
    blankImportWizard,
    choicesOf,
    importWizardReducer,
    nextMove,
    type ImportWizardAction,
} from './importWizardState'
import { t } from '../i18n'

export function useImportWizard() {
    const state = shallowRef(blankImportWizard())
    /** A file pick, preview load or commit is in flight. */
    const busy = ref(false)

    function dispatch(action: ImportWizardAction) {
        state.value = importWizardReducer(state.value, action)
    }

    const token = () => state.value.file?.token ?? null

    async function run(action: () => Promise<void>) {
        busy.value = true
        dispatch({ type: 'error', error: null })
        try {
            await action()
        } catch (err) {
            dispatch({ type: 'error', error: ipcErrorMessage(err) })
        } finally {
            busy.value = false
        }
    }

    async function loadPreview(advance: boolean) {
        dispatch({ type: 'previewStart', advance })
        const pending = state.value.pendingPreview
        if (!pending) return
        busy.value = true
        try {
            const preview = await window.api.previewImport(token()!, choicesOf(state.value))
            dispatch({ type: 'previewLoaded', id: pending.id, preview })
        } catch (err) {
            dispatch({ type: 'previewFailed', id: pending.id, error: ipcErrorMessage(err) })
        } finally {
            if (state.value.pendingPreview === null) busy.value = false
        }
    }

    /** The mapping changed on Columns, so its preview rows are out of date. */
    function refreshPreview() {
        const { step, mapping } = state.value
        if (step === 'columns' && mapping.jobTitle !== undefined) void loadPreview(false)
    }

    function useFile(picked: ImportFile) {
        const old = token()
        if (old) void window.api.discardImport(old)
        dispatch({ type: 'fileOpened', file: picked })
    }

    function chooseFile() {
        return run(async () => {
            const picked = await window.api.openImportFile()
            if (picked) useFile(picked)
        })
    }

    function dropFile(files: FileList | undefined) {
        if (!files?.length || busy.value) return
        if (files.length > 1)
            return dispatch({ type: 'error', error: t('composables.importWizard.oneFile') })
        const dropped = files[0]
        return run(async () => {
            // Checked here too so a huge file isn't copied over IPC only to be refused.
            if (dropped.size > MAX_IMPORT_BYTES)
                throw new Error(t('composables.importWizard.fileTooLarge'))
            const bytes = new Uint8Array(await dropped.arrayBuffer())
            useFile(await window.api.openDroppedImportFile(dropped.name, bytes))
        })
    }

    async function suggestMapping() {
        dispatch({ type: 'suggestStart' })
        const id = state.value.pendingSuggestion
        if (id === null) return
        try {
            const suggestion = await window.api.suggestImportMapping(
                token()!,
                choicesOf(state.value),
            )
            dispatch({ type: 'suggested', id, suggestion })
        } catch (err) {
            dispatch({ type: 'suggestFailed', id, error: ipcErrorMessage(err) })
        }
    }

    async function startRewrite() {
        dispatch({ type: 'rewriteStart' })
        const id = state.value.rewrite?.status === 'running' ? state.value.rewrite.id : null
        if (id === null) return
        const runToken = token()!
        const unsubscribe = window.api.onImportRewriteProgress((progress) => {
            if (progress.token === runToken) dispatch({ type: 'rewriteProgress', id, progress })
        })
        try {
            const result = await window.api.rewriteImportRows(runToken, choicesOf(state.value))
            dispatch({ type: 'rewriteDone', id, result })
        } catch (err) {
            dispatch({ type: 'rewriteFailed', id, error: ipcErrorMessage(err) })
        } finally {
            unsubscribe()
        }
    }

    function stopRewrite() {
        const current = token()
        if (current) void window.api.stopImportRewrite(current)
    }

    async function startListings() {
        dispatch({ type: 'listingsStart' })
        const id = state.value.listings?.status === 'running' ? state.value.listings.id : null
        if (id === null) return
        const runToken = token()!
        const unsubscribe = window.api.onImportListingsProgress((progress) => {
            if (progress.token === runToken) dispatch({ type: 'listingsProgress', id, progress })
        })
        try {
            const result = await window.api.readImportListings(runToken, choicesOf(state.value))
            dispatch({ type: 'listingsDone', id, result })
        } catch (err) {
            dispatch({ type: 'listingsFailed', id, error: ipcErrorMessage(err) })
        } finally {
            unsubscribe()
        }
    }

    function stopListings() {
        const current = token()
        if (current) void window.api.stopImportListings(current)
    }

    async function commit() {
        const { preview, included } = state.value
        const skipRows = preview!.rows.map((r) => r.row).filter((row) => !included.has(row))
        const result = await window.api.commitImport(token()!, choicesOf(state.value), skipRows)
        dispatch({ type: 'committed', result })
    }

    function next() {
        switch (nextMove(state.value)) {
            case 'columns':
                dispatch({ type: 'toColumns' })
                return refreshPreview()
            case 'listings':
                return void startListings()
            case 'preview':
                return void loadPreview(true)
            case 'commit':
                return run(commit)
        }
    }

    function back() {
        const from = state.value.step
        if (from === 'rewrite') stopRewrite()
        if (from === 'listings') stopListings()
        dispatch({ type: 'back' })
        // The user's own mapping is back, so its preview comes back too.
        if (from === 'rewrite') refreshPreview()
    }

    function reset(jobSearchId: string) {
        busy.value = false
        dispatch({ type: 'reset', jobSearchId })
    }

    /** Lets main drop the file, and stops any run on it. */
    function close() {
        const current = token()
        if (current) void window.api.discardImport(current)
        reset(state.value.jobSearchId)
    }

    watch(() => state.value.mapping, refreshPreview)

    return {
        state: computed(() => state.value),
        busy: computed(() => busy.value),
        dispatch,
        chooseFile,
        dropFile,
        suggestMapping,
        startRewrite,
        stopRewrite,
        stopListings,
        next,
        back,
        reset,
        close,
    }
}
