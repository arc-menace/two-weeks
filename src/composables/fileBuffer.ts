// One Monaco model over one file on disk (sc-385): whether it is saved, outside
// changes and their conflicts, and the save queue. openDocuments.ts and
// openStyles.ts each hold one per open file, so the two can't drift (sc-384).
import { markRaw, reactive } from 'vue'
import type * as Monaco from 'monaco-editor/editor/editor.api'
import * as transition from './documentSync'
import { CLEAN, isDirty, type Sync } from './documentSync'
import type { EditSource } from '../shared/documents'
import { createEditLog, type EditLog } from './editLog'
import { ipcErrorMessage } from './ipcError'
import { lineHunks } from './editProposal'

/** The file as read. `otherFile`: a different file now sits there (a style's kind switch). */
export type Disk = { content: string; otherFile?: boolean }

export type SaveOptions<F extends Disk> = {
    /** The text the buffer should become after the write (the document's new id), or null to leave it. */
    adopt?: (written: F, sent: string) => string | null
    /** Write even a clean buffer, as save as does. */
    force?: boolean
}

export type FileBuffer = {
    readonly model: Monaco.editor.ITextModel
    readonly sync: Sync
    readonly dirty: boolean
    /** The file's new text, when `sync` is a conflict. */
    readonly conflict: string | null
    /** The conflict's text is another file (a style's kind switch), so it can only be taken. */
    readonly otherFileConflict: boolean
    readonly missing: boolean
    /** The save attempt's own state, apart from `sync`. */
    readonly saving: boolean
    readonly saveError: string | null
    /** Who made the edits since the last save. */
    readonly edits: EditLog
    /** False when the write failed; the error is in `saveError`. `write` also gets whose edits it holds. */
    save<F extends Disk>(
        write: (text: string, edits: EditSource[]) => Promise<F>,
        options?: SaveOptions<F>,
    ): Promise<boolean>
    /** Another program changed the file: a clean buffer takes it, a dirty one holds it as a conflict. */
    changedOutside(disk: Disk): void
    /** Puts the saved file back in the buffer. False when the read failed. */
    revert(read: () => Promise<Disk>): Promise<boolean>
    /** The edits stay and the next save overwrites the other program's. Not over another file. */
    keepMine(): void
    /** Swaps the edits for the file's new text, as one undoable edit. */
    takeTheirs(): void
    /** The file is gone: the buffer counts as unsaved until saved again, here or elsewhere. */
    markMissing(): void
    /** Edits only the span that differs, as one undo step. False when nothing did. `source` is whose edit it is, if any. */
    replace(text: string, source?: EditSource): boolean
}

/** `extra`'s fields and getters land on the buffer itself, so callers keep one object per file. */
export function createBuffer<T extends object>(
    model: Monaco.editor.ITextModel,
    diskContent: string,
    extra: T,
): FileBuffer & T {
    const state = reactive({
        sync: CLEAN,
        saving: false,
        saveError: null as string | null,
        /** The conflict's text is another file. */
        otherFile: false,
    })
    /** The model version whose text is the file's; -1 when none is. */
    let savedVersion = model.getAlternativeVersionId()
    /** The file's text as last read or written, to tell a real outside change from a touch. */
    let disk = diskContent
    let queue: Promise<boolean> | null = null

    const atSaved = () => model.getAlternativeVersionId() === savedVersion
    const edits = markRaw(createEditLog(model))
    const replace = (text: string, source: EditSource | null = null) =>
        edits.as(source, () => replaceChanged(model, text))

    model.onDidChangeContent(() => {
        state.sync = transition.edited(state.sync, atSaved())
    })

    /** The buffer takes the file; another file starts a fresh undo. */
    function take({ content, otherFile }: Disk) {
        if (otherFile) model.setValue(content)
        else replace(content)
        edits.clear()
        savedVersion = model.getAlternativeVersionId()
        state.saveError = null
        state.otherFile = false
    }

    async function write<F extends Disk>(
        send: (text: string, edits: EditSource[]) => Promise<F>,
        { adopt, force }: SaveOptions<F>,
    ): Promise<boolean> {
        if (!force && !isDirty(state.sync) && !state.saveError) return true
        const sentVersion = model.getAlternativeVersionId()
        const sent = model.getValue()
        state.saving = true
        try {
            const file = await send(sent, edits.pending())
            // The tab closed while the write ran; the file is saved and nothing shows the buffer.
            if (model.isDisposed()) return true
            edits.saved(sentVersion)
            const next = adopt?.(file, sent)
            // An adopted edit is undoable, so undoing it leaves no version matching the file.
            const edited = next != null && replace(next)
            savedVersion =
                model.getValue() === file.content
                    ? model.getAlternativeVersionId()
                    : edited
                      ? -1
                      : sentVersion
            disk = file.content
            state.saveError = null
            state.otherFile = false
            state.sync = transition.written(state.sync, atSaved())
            return true
        } catch (err) {
            state.saveError = ipcErrorMessage(err)
            return false
        } finally {
            state.saving = false
        }
    }

    const buffer: FileBuffer = {
        get model() {
            return model
        },
        edits,
        get sync() {
            return state.sync
        },
        get dirty() {
            return isDirty(state.sync)
        },
        get conflict() {
            return state.sync.kind === 'conflict' ? state.sync.theirs : null
        },
        get otherFileConflict() {
            return state.sync.kind === 'conflict' && state.otherFile
        },
        get missing() {
            return state.sync.kind === 'missing'
        },
        get saving() {
            return state.saving
        },
        get saveError() {
            return state.saveError
        },
        save(send, options = {}) {
            // A second save while one runs waits for it, then saves whatever is newer.
            // Otherwise it writes now, taking the text as it is at the keypress.
            const run = queue ? queue.then(() => write(send, options)) : write(send, options)
            queue = run
            void run.finally(() => {
                if (queue === run) queue = null
            })
            return run
        },
        changedOutside(file) {
            const next = transition.changedOutside(state.sync, {
                theirs: file.content,
                matchesBuffer: !file.otherFile && model.getValue() === file.content,
                sameAsLastRead: !file.otherFile && file.content === disk,
            })
            if (next.kind === 'clean') take(file)
            else state.otherFile = next.kind === 'conflict' && !!file.otherFile
            disk = file.content
            state.sync = next
        },
        async revert(read) {
            try {
                const file = await read()
                if (model.isDisposed()) return true
                take(file)
                disk = file.content
                state.sync = transition.reverted(state.sync)
                return true
            } catch (err) {
                state.saveError = ipcErrorMessage(err)
                return false
            }
        },
        keepMine() {
            // Another file's kind can't take this text (sc-388).
            if (state.sync.kind !== 'conflict' || state.otherFile) return
            // The file is theirs now, so no version of the buffer matches it.
            savedVersion = -1
            state.sync = transition.keptMine(state.sync)
        },
        takeTheirs() {
            if (state.sync.kind !== 'conflict') return
            // Another file starts a fresh undo, so undo can't bring the old kind's text back.
            take({ content: state.sync.theirs, otherFile: state.otherFile })
            state.sync = transition.tookTheirs(state.sync)
        },
        markMissing() {
            state.sync = transition.deletedOutside(state.sync, atSaved())
        },
        replace,
    }
    return Object.defineProperties(buffer, Object.getOwnPropertyDescriptors(extra)) as FileBuffer &
        T
}

/**
 * `next` (`\n` line ends; the model keeps its own) as one undo step that edits only the lines that
 * differ, one edit per changed region, so folds and the cursor between them survive (sc-291).
 */
export function replaceLines(model: Monaco.editor.ITextModel, next: string): boolean {
    const current = model.getValue().replace(/\r\n/g, '\n')
    if (current === next) return false
    const eol = model.getEOL()
    const lines = next.split('\n')
    const last = model.getLineCount()
    const end = (line: number) => model.getLineMaxColumn(line)
    const range = (fromLine: number, fromColumn: number, toLine: number, toColumn: number) => ({
        startLineNumber: fromLine,
        startColumn: fromColumn,
        endLineNumber: toLine,
        endColumn: toColumn,
    })
    const edits = lineHunks(current, next).map(({ from, to }) => {
        const added = lines.slice(to.start, to.end)
        // Monaco's lines are 1-based, so line i here starts at i + 1.
        if (from.start === last) {
            return { range: range(last, end(last), last, end(last)), text: eol + added.join(eol) }
        }
        if (from.end < last) {
            return {
                range: range(from.start + 1, 1, from.end + 1, 1),
                text: added.map((line) => line + eol).join(''),
            }
        }
        if (added.length || from.start === 0) {
            return { range: range(from.start + 1, 1, last, end(last)), text: added.join(eol) }
        }
        // The last lines go, with the break before them.
        return { range: range(from.start, end(from.start), last, end(last)), text: '' }
    })
    model.pushStackElement()
    model.pushEditOperations([], edits, () => null)
    model.pushStackElement()
    return true
}

/** Edits only the span that differs, so the cursor and undo stay put. False when nothing did. */
export function replaceChanged(model: Monaco.editor.ITextModel, next: string): boolean {
    const current = model.getValue()
    if (current === next) return false
    let start = 0
    while (start < current.length && current[start] === next[start]) start++
    let end = 0
    while (
        end < current.length - start &&
        end < next.length - start &&
        current[current.length - 1 - end] === next[next.length - 1 - end]
    )
        end++
    const from = model.getPositionAt(start)
    const to = model.getPositionAt(current.length - end)
    // Its own undo step, not merged into the typing before it.
    model.pushStackElement()
    model.pushEditOperations(
        [],
        [
            {
                range: {
                    startLineNumber: from.lineNumber,
                    startColumn: from.column,
                    endLineNumber: to.lineNumber,
                    endColumn: to.column,
                },
                text: next.slice(start, next.length - end),
            },
        ],
        () => null,
    )
    model.pushStackElement()
    return true
}
