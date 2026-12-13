// Undo and redo, one history per page (see setUndoScope). Store actions record an
// entry after each undoable change through the `RecordUndo` they are given; an
// entry reverses itself through the same actions, passing `noUndo`. Session-only.
import { shallowRef } from 'vue'

export interface UndoEntry {
    /** Each resolves false when the change can no longer be reversed, e.g. the row
     *  was deleted from another page since. The entry is then dropped. */
    undo: () => boolean | Promise<boolean>
    redo: () => boolean | Promise<boolean>
}

/** Where a store action puts its entry: the page's history by default, a batch, or nowhere. */
export type RecordUndo = (entry: UndoEntry) => void

/** What an entry passes to the actions it replays through. */
export const noUndo: RecordUndo = () => {}

/** What the toast shows: the last press, and whether it did anything. */
export interface UndoSignal {
    direction: 'undo' | 'redo'
    ok: boolean
    /** New per press, so the same outcome twice still replays the toast. */
    id: number
}

interface History {
    done: UndoEntry[]
    undone: UndoEntry[]
}

type Direction = 'undo' | 'redo'

export const UNDO_LIMIT = 100

const histories = new Map<string, History>()
let scopeOf: () => string | null = () => null
let busy = false
let pressCount = 0

export const undoSignal = shallowRef<UndoSignal | null>(null)

/** Names the history the next change goes into and the next press reads from:
 *  the page on screen. Returns the release, for onBeforeUnmount. */
export function setUndoScope(scope: () => string | null): () => void {
    scopeOf = scope
    return () => {
        if (scopeOf === scope) scopeOf = () => null
    }
}

function history(): History | null {
    const key = scopeOf()
    if (key === null) return null
    let h = histories.get(key)
    if (!h) histories.set(key, (h = { done: [], undone: [] }))
    return h
}

export const recordUndo: RecordUndo = (entry) => {
    const h = history()
    if (!h) return
    h.done.push(entry)
    if (h.done.length > UNDO_LIMIT) h.done.shift()
    h.undone = []
}

/** One entry for everything `run` records through the recorder it is handed, so one
 *  press undoes a multi-step change. Nothing if `run` throws: the caller rolls back
 *  what it wrote. */
export async function undoBatch<T>(
    run: (record: RecordUndo) => Promise<T>,
    record: RecordUndo = recordUndo,
): Promise<T> {
    const entries: UndoEntry[] = []
    const result = await run((entry) => entries.push(entry))
    if (entries.length === 1) record(entries[0])
    else if (entries.length > 1) record(composite(entries))
    return result
}

/** All or nothing: a step that can't be reversed puts back the ones before it. */
function composite(entries: UndoEntry[]): UndoEntry {
    const run = async (steps: UndoEntry[], direction: Direction) => {
        const back = direction === 'undo' ? 'redo' : 'undo'
        for (const [i, step] of steps.entries()) {
            if (await attempt(step, direction)) continue
            for (const done of steps.slice(0, i).reverse()) await attempt(done, back)
            return false
        }
        return true
    }
    return {
        undo: () => run([...entries].reverse(), 'undo'),
        redo: () => run(entries, 'redo'),
    }
}

async function attempt(entry: UndoEntry, direction: Direction): Promise<boolean> {
    try {
        return await entry[direction]()
    } catch (err) {
        console.error(`[undo] ${direction} failed:`, err)
        return false
    }
}

export function undo() {
    return replay('undo')
}

export function redo() {
    return replay('redo')
}

/** Resolves to whether it reversed something; false also when there was nothing to,
 *  or another press is still running. */
async function replay(direction: Direction): Promise<boolean> {
    const h = history()
    if (busy || !h) return false
    const [from, to] = direction === 'undo' ? [h.done, h.undone] : [h.undone, h.done]
    const entry = from.pop()
    if (!entry) return false

    busy = true
    const ok = await attempt(entry, direction)
    busy = false
    if (ok) to.push(entry)
    undoSignal.value = { direction, ok, id: ++pressCount }
    return ok
}

/** For tests. */
export function resetUndo() {
    histories.clear()
    busy = false
    undoSignal.value = null
}
