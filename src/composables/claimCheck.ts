// Renderer state for "Check claims" (sc-295) on one open document: the claims the
// check flagged, the user's answers to its questions, and the journal entries
// proposed from them until the user saves or drops them. The check runs in main
// as its own task, apart from the chat; nothing reaches the journal without Save.
import { computed, ref, shallowRef } from 'vue'
import type * as Monaco from 'monaco-editor/editor/editor.api'
import { ipcErrorMessage } from './ipcError'
import { recordUndo, undoBatch, type RecordUndo } from './undo'
import { entryChangesFromInterview, entryFromDraft, type EntryChange } from '../drafts/journalDraft'
import type { JournalEntryUpdate, NewJournalEntry } from '../models'
import type { AiUsage } from '../shared/ai'
import type { ClaimCheckFrom, ClaimJournalChange, FlaggedClaim } from '../shared/claimCheck'
import { useJournalStore } from '../store/journal'
import { formatNumber, t } from '../i18n'
import { labelMap } from '../shared/labels'

export type ClaimCheckApi = Pick<
    Window['api'],
    'checkClaims' | 'answerClaimQuestions' | 'stopClaimCheck'
>

/** The writes Save makes, through the journal store by default. */
export type ClaimCheckJournal = {
    createEntry: (input: NewJournalEntry, record: RecordUndo) => Promise<unknown>
    updateEntry: (input: JournalEntryUpdate) => Promise<unknown>
}

export type ClaimRow = FlaggedClaim & { answer: string }

/** A proposed entry change as review shows it; `checked` is whether Save writes it. */
export type ProposedChange = {
    change: Exclude<EntryChange, { kind: 'removed' }>
    workExperienceId: string | null
    /** "Engineer at Acme", or null outside any job. */
    owner: string | null
    checked: boolean
}

export type ClaimCheckOptions = {
    api?: ClaimCheckApi
    /** The document now: its path and its text with `\n` line ends. */
    read: () => { path: string; text: string }
    journal?: () => ClaimCheckJournal
    /** Shows the flagged claims on the document's lines; called with none to clear them. */
    mark?: (claims: FlaggedClaim[]) => void
}

const storeJournal = (): ClaimCheckJournal => {
    const store = useJournalStore()
    return {
        createEntry: (input, record) => store.createJournalEntry(input, record),
        updateEntry: (input) => store.updateJournalEntry(input),
    }
}

/** Main's proposal as review rows; a rewrite that changes nothing drops out here. */
export function proposedChanges(changes: ClaimJournalChange[]): ProposedChange[] {
    return changes.flatMap((c) => {
        const found =
            c.kind === 'new'
                ? entryChangesFromInterview({ entries: [c.entry], removedEntries: [] }, [])
                : entryChangesFromInterview(
                      { entries: [{ id: c.original.id, ...c.entry }], removedEntries: [] },
                      [c.original],
                  )
        return found.flatMap((change) =>
            change.kind === 'removed'
                ? []
                : [
                      {
                          change,
                          workExperienceId: c.workExperienceId,
                          owner: c.owner,
                          checked: true,
                      },
                  ],
        )
    })
}

export function createClaimCheck({
    api = window.api,
    read,
    journal = storeJournal,
    mark = () => {},
}: ClaimCheckOptions) {
    /** Null until a check has run, and again once cleared. */
    const claims = ref<ClaimRow[] | null>(null)
    const checked = ref(0)
    const changes = ref<ProposedChange[]>([])
    const busy = ref<'checking' | 'answering' | 'saving' | null>(null)
    const error = ref<string | null>(null)
    const notice = ref<string | null>(null)
    const usage = shallowRef<AiUsage | null>(null)
    let requestId: string | null = null
    /** Whether there is anything to show: a run, its result, or why it failed. */
    const shown = computed(() => !!(claims.value || busy.value || error.value || notice.value))

    /** Runs one request; a newer one or a clear makes its answer stale. */
    async function request<T>(
        kind: 'checking' | 'answering',
        call: (id: string) => Promise<T | null>,
    ): Promise<T | null> {
        const id = crypto.randomUUID()
        requestId = id
        busy.value = kind
        error.value = null
        notice.value = null
        try {
            const result = await call(id)
            return requestId === id ? result : null
        } catch (err) {
            if (requestId === id) error.value = ipcErrorMessage(err)
            return null
        } finally {
            if (requestId === id) {
                requestId = null
                busy.value = null
            }
        }
    }

    async function run(from: ClaimCheckFrom = 'button') {
        if (busy.value) return
        const doc = read()
        const result = await request('checking', (id) => api.checkClaims(id, doc, from))
        if (!result) return
        claims.value = result.claims.map((c) => ({ ...c, answer: '' }))
        checked.value = result.checked
        changes.value = []
        usage.value = result.usage
        mark(result.claims)
    }

    async function sendAnswers() {
        if (busy.value || !claims.value) return
        const answers = claims.value
            .filter((c) => c.question && c.answer.trim())
            .map((c) => ({ quote: c.quote, question: c.question!, answer: c.answer.trim() }))
        if (!answers.length) return
        const { text } = read()
        const result = await request('answering', (id) =>
            api.answerClaimQuestions(id, { text, answers }),
        )
        if (!result) return
        usage.value = result.usage
        changes.value = proposedChanges(result.changes)
        if (!changes.value.length) notice.value = t('composables.claimCheck.nothingNew')
    }

    function stop() {
        if (requestId) void api.stopClaimCheck(requestId)
    }

    /** One undo step for the whole save; an update records its own, as the store has none. */
    async function save() {
        const picked = changes.value.filter((c) => c.checked)
        if (busy.value || !picked.length) return
        const writes = journal()
        busy.value = 'saving'
        error.value = null
        const failed: string[] = []
        const done = new Set<ProposedChange>()
        await undoBatch(async (record) => {
            for (const p of picked) {
                try {
                    await write(writes, p, record)
                    done.add(p)
                } catch (err) {
                    failed.push(
                        t('composables.claimCheck.changeFailed', {
                            title: p.change.draft.title,
                            error: ipcErrorMessage(err),
                        }),
                    )
                }
            }
        }, recordUndo)
        changes.value = changes.value.filter((c) => !done.has(c))
        if (failed.length)
            error.value = t('composables.claimCheck.someFailed', { failures: failed.join(' ') })
        else
            notice.value = t(
                'composables.claimCheck.saved',
                { count: formatNumber(done.size) },
                done.size,
            )
        busy.value = null
    }

    function discardChanges() {
        changes.value = []
    }

    function clear() {
        stop()
        requestId = null
        busy.value = null
        claims.value = null
        changes.value = []
        error.value = null
        notice.value = null
        usage.value = null
        mark([])
    }

    return {
        shown,
        claims,
        checked,
        changes,
        busy,
        error,
        notice,
        usage,
        run,
        sendAnswers,
        stop,
        save,
        discardChanges,
        clear,
        dispose: clear,
    }
}

async function write(writes: ClaimCheckJournal, p: ProposedChange, record: RecordUndo) {
    const { change } = p
    if (change.kind === 'new') {
        await writes.createEntry(entryFromDraft(change.draft, p.workExperienceId), record)
        return
    }
    const { original } = change
    const before: JournalEntryUpdate = {
        id: original.id,
        workExperienceId: original.workExperienceId,
        type: original.type,
        title: original.title,
        startMonth: original.startMonth,
        endMonth: original.endMonth,
        description: original.description,
        keyMetrics: original.keyMetrics.map((m) => ({ ...m })),
        tags: [...original.tags],
    }
    const after: JournalEntryUpdate = {
        id: original.id,
        ...entryFromDraft(change.draft, original.workExperienceId),
    }
    await writes.updateEntry(after)
    const replay = (input: JournalEntryUpdate) => async () => {
        await writes.updateEntry(input)
        return true
    }
    record({ undo: replay(before), redo: replay(after) })
}

export type ClaimCheck = ReturnType<typeof createClaimCheck>

export const CLAIM_MARKERS = 'claim-check'

export const VERDICT_LABELS = labelMap<FlaggedClaim['verdict']>({
    unsupported: 'composables.claimCheck.verdict.unsupported',
    overstated: 'composables.claimCheck.verdict.overstated',
})

/** Marks each placed claim on `model` as a warning, over the quote when the line holds it. */
export function claimMarker(model: Monaco.editor.ITextModel) {
    // The check doesn't wait on its markers, so a failed editor load is logged here rather than left unhandled
    return (claims: FlaggedClaim[]) =>
        void setClaimMarkers(model, claims).catch((err) =>
            console.error('[claimCheck] could not mark the claims:', err),
        )
}

async function setClaimMarkers(model: Monaco.editor.ITextModel, claims: FlaggedClaim[]) {
    const { monaco } = await import('./monaco')
    if (model.isDisposed()) return
    const markers = claims.flatMap((c) => {
        if (c.line === null || c.line > model.getLineCount()) return []
        const column = model.getLineContent(c.line).indexOf(c.quote)
        return [
            {
                severity: monaco.MarkerSeverity.Warning,
                message: t('composables.claimCheck.marker', {
                    verdict: VERDICT_LABELS[c.verdict],
                    reason: c.reason,
                }),
                startLineNumber: c.line,
                startColumn: column === -1 ? 1 : column + 1,
                endLineNumber: c.line,
                endColumn:
                    column === -1 ? model.getLineMaxColumn(c.line) : column + 1 + c.quote.length,
            },
        ]
    })
    monaco.editor.setModelMarkers(model, CLAIM_MARKERS, markers)
}
