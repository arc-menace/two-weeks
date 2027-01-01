// Renderer state for "Check claims" (sc-295) on one open document: the claims the
// check flagged, the user's answers to its questions, and the journal entries
// proposed from them until the user saves or drops them. The check runs in main
// as its own task, apart from the chat; nothing reaches the journal without Save.
import { computed, ref, shallowRef } from 'vue'
import type * as Monaco from 'monaco-editor/editor/editor.api'
import { ipcErrorMessage } from './ipcError'
import { lineHunks, type LineSpan } from './editProposal'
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

/** What a check flagged, with the text it read, which the claims' lines are in. */
export type CheckedClaims = { text: string; claims: FlaggedClaim[] }

export type ClaimCheckOptions = {
    api?: ClaimCheckApi
    /** The document now: its path and its text with `\n` line ends. */
    read: () => { path: string; text: string }
    journal?: () => ClaimCheckJournal
    /** Shows the flagged claims on the document's lines; called with null to clear them. */
    mark?: (checked: CheckedClaims | null) => void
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
    /** The last check's claims as it gave them, to mark on a text; null with `claims`. */
    const flagged = shallowRef<CheckedClaims | null>(null)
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
        flagged.value = { text: doc.text, claims: result.claims }
        mark(flagged.value)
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
        flagged.value = null
        mark(null)
    }

    return {
        shown,
        claims,
        flagged,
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

/** Where a claim is in a text, as a 1-based line and columns. */
export type PlacedClaim = {
    claim: FlaggedClaim
    line: number
    startColumn: number
    endColumn: number
}

/**
 * Where each claim is in `text`, which may have moved on from the text that was checked or be
 * the other side of a review. A claim counts as the same only at its own place, so equal words
 * elsewhere are never taken for it; one whose words were changed or are gone is left out.
 */
export function placeClaims(
    { text: checkedText, claims }: CheckedClaims,
    text: string,
): PlacedClaim[] {
    const before = checkedText.split('\n')
    const after = text.split('\n')
    const hunks = checkedText === text ? [] : lineHunks(checkedText, text)
    return claims.flatMap((claim) => {
        if (claim.line === null || claim.line > before.length) return []
        const start = claim.line - 1
        const was = before[start]
        const column = was.indexOf(claim.quote)
        // A quote over several lines is marked on its first, but every one of them has to be there.
        const end = start + (column === -1 ? claim.quote.split('\n').length : 1)
        const hunk = hunks.find((h) => h.from.start < end && h.from.end > start)
        if (!hunk) {
            // With a copy of the line added or gone, the diff may have paired this one with another job's.
            if (timesIn(before, was) !== timesIn(after, was)) return []
            const moved = hunks
                .filter((h) => h.from.end <= start)
                .reduce((by, { from, to }) => by + to.end - to.start - (from.end - from.start), 0)
            const line = start + moved
            return [
                column === -1
                    ? placed(claim, line, 0, after[line].length)
                    : placed(claim, line, column, claim.quote.length),
            ]
        }
        // Changed lines pair up from the top, so a line typed under this one doesn't lose it.
        const line = hunk.to.start + start - hunk.from.start
        if (column === -1 || line >= hunk.to.end) return []
        const only = ({ start, end }: LineSpan, lines: string[]) =>
            lines.slice(start, end).join('\n').split(claim.quote).length === 2
        if (!only(hunk.from, before) || !only(hunk.to, after)) return []
        const at = keptAt(was, after[line], column, claim.quote.length)
        return at === null ? [] : [placed(claim, line, at, claim.quote.length)]
    })
}

const timesIn = (lines: string[], line: string) => lines.filter((l) => l === line).length

const placed = (claim: FlaggedClaim, line: number, at: number, length: number): PlacedClaim => ({
    claim,
    line: line + 1,
    startColumn: at + 1,
    endColumn: at + 1 + length,
})

/** Where the words at `at` are once their line reads `now`; null when the change touched them. */
function keptAt(was: string, now: string, at: number, length: number): number | null {
    const shortest = Math.min(was.length, now.length)
    let head = 0
    while (head < shortest && was[head] === now[head]) head++
    let tail = 0
    while (tail < shortest - head && was.at(-1 - tail) === now.at(-1 - tail)) tail++
    const end = at + length
    let nowAt: number
    if (end <= head) nowAt = at
    else if (at >= was.length - tail) nowAt = at + now.length - was.length
    else return null
    // "a team of 12" is not the claim once it reads "a team of 120" or "12.5".
    const nowEnd = nowAt + length
    const startKept = nowAt === 0 || now[nowAt - 1] === was[at - 1] || /\s/.test(now[nowAt - 1])
    const endKept = now[nowEnd] === was[end] || /^[,.;:!?)]*(\s|$)/.test(now.slice(nowEnd))
    return startKept && endKept ? nowAt : null
}

/**
 * Marks a check's claims on `model` as warnings, null for none, and keeps them on their own text
 * as it changes: an accepted edit, an undo and typing all move or remove what was flagged.
 */
export function claimMarker(model: Monaco.editor.ITextModel) {
    let shown: CheckedClaims | null = null
    // Nothing waits on the markers, so a failed editor load is logged here rather than left unhandled
    const update = () =>
        void setClaimMarkers(model, () => shown).catch((err) =>
            console.error('[claimCheck] could not mark the claims:', err),
        )
    model.onDidChangeContent(() => {
        if (shown) update()
    })
    return (checked: CheckedClaims | null) => {
        shown = checked
        update()
    }
}

async function setClaimMarkers(model: Monaco.editor.ITextModel, shown: () => CheckedClaims | null) {
    const { monaco } = await import('./monaco')
    if (model.isDisposed()) return
    const checked = shown()
    // Lines rather than getValue: the check's text has `\n` line ends whatever the file's are.
    const places = checked ? placeClaims(checked, model.getLinesContent().join('\n')) : []
    monaco.editor.setModelMarkers(
        model,
        CLAIM_MARKERS,
        places.map(({ claim, line, startColumn, endColumn }) => ({
            severity: monaco.MarkerSeverity.Warning,
            message: t('composables.claimCheck.marker', {
                verdict: VERDICT_LABELS[claim.verdict],
                reason: claim.reason,
            }),
            startLineNumber: line,
            startColumn,
            endLineNumber: line,
            endColumn,
        })),
    )
}
