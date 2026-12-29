// Who made the edits a save holds (docs/telemetry.md): only the buffer knows, and usage events are sent from main.
import type * as Monaco from 'monaco-editor/editor/editor.api'
import type { EditSource } from '../shared/documents'

export type EditLog = {
    /** Runs `edit`, whose changes count as `source`'s, or as nobody's when null. */
    as<T>(source: EditSource | null, edit: () => T): T
    /** Whose edits the buffer holds since the last save, leaving out what undo took back. */
    pending(): EditSource[]
    /** The chat's Undo is putting `text` back, as a new edit: the AI's edits made since it no longer count. */
    tookBack(text: string): void
    /** A save landed holding every edit up to this model version. */
    saved(version: number): void
    /** The buffer took the file's text, so no edit in it is the user's. */
    clear(): void
}

/** A change made outside `as` is the user's: typing, a paste, the editor's toolbar. */
export function createEditLog(model: Monaco.editor.ITextModel): EditLog {
    let source: EditSource | null = 'hand'
    /** Undo returns the model to an older version number, so an entry above it isn't in the text. */
    let version = model.getAlternativeVersionId()
    let entries: { source: EditSource; version: number; before?: string }[] = []
    /** The text an AI edit under way started from. */
    let before: string | undefined

    model.onDidChangeContent(({ isUndoing, isRedoing }) => {
        const from = version
        version = model.getAlternativeVersionId()
        if (isUndoing || isRedoing) return
        // A new edit ends redo, so what was undone can't come back.
        while (entries.length && entries.at(-1)!.version > from) entries.pop()
        if (source) entries.push({ source, version, before })
    })

    return {
        as(next, edit) {
            const outer = source
            source = next
            before = next === 'ai' ? model.getValue() : undefined
            try {
                return edit()
            } finally {
                source = outer
                before = undefined
            }
        },
        pending: () => [
            ...new Set(entries.filter((e) => e.version <= version).map((e) => e.source)),
        ],
        tookBack(text) {
            // One reply can hold several edits, and its Undo takes them all back.
            const first = entries.findLastIndex((e) => e.before === text)
            if (first !== -1) entries = entries.slice(0, first)
        },
        saved(upTo) {
            entries = entries.filter((e) => e.version > upTo)
        },
        clear() {
            entries = []
        },
    }
}
