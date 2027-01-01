// A draft whose row changes outside the window (the CLI): untouched it follows, edited it raises a bar.
import { computed, ref, shallowRef, watch, type Ref, type ShallowRef } from 'vue'
import { showIfFailed } from './failureNotice'

/** Primitives by text, since a number input hands back a number for a typed string. */
const fieldText = (value: unknown) =>
    typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value)

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value)

/** Whether two drafts hold the same values, field by field. */
export function sameDraftFields(a: unknown, b: unknown): boolean {
    if (!isRecord(a) || !isRecord(b)) return fieldText(a) === fieldText(b)
    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    return [...keys].every((key) => fieldText(a[key]) === fieldText(b[key]))
}

/** `current` with the top-level fields `edited` changed since `start`. */
export function rebaseDraft<D>(edited: D, start: D, current: D): D {
    if (!isRecord(edited) || !isRecord(start) || !isRecord(current)) {
        return fieldText(edited) === fieldText(start) ? current : edited
    }
    const merged: Record<string, unknown> = { ...current }
    for (const key of Object.keys(edited)) {
        if (fieldText(edited[key]) !== fieldText(start[key])) merged[key] = edited[key]
    }
    return merged as D
}

// Drafts are plain data (dates stay strings, see journalDraft), so a JSON copy is exact.
const copy = <D>(draft: D): D => JSON.parse(JSON.stringify(draft)) as D

export function useOutsideChange<D>(options: {
    draft: Ref<D | null>
    /** The draft the row gives now, or null once it has none (deleted). */
    current: () => D | null
    /** Puts a fresh draft in place; by default assigns `draft`. */
    replace?: (fresh: D) => void
    /** While true, a row change is this window's own save landing, not an outside one. */
    saving?: () => boolean
}) {
    const changedOutside = ref(false)
    // The row's draft the edits sit on: as it opened, or as a followed change left it.
    const start = shallowRef(null) as ShallowRef<D | null>
    let startKey: string | null = null
    /** The open draft differs from the row's draft it sits on. */
    const edited = computed(
        () =>
            options.draft.value !== null &&
            start.value !== null &&
            !sameDraftFields(options.draft.value, start.value),
    )

    const replace = options.replace ?? ((fresh: D) => (options.draft.value = fresh))

    /** Call as a draft opens (or is rebuilt after a save), with the draft as built. */
    function opened(draft: D) {
        start.value = copy(draft)
        startKey = JSON.stringify(start.value)
        changedOutside.value = false
    }

    function closed() {
        start.value = null
        startKey = null
        changedOutside.value = false
    }

    /** Drops the edits for the row as it is now. */
    function reload() {
        const fresh = options.current()
        if (fresh === null) return
        replace(fresh)
        opened(fresh)
    }

    /** The draft to save: the user's edits on top of the row as it is now, and that row's draft as the base. */
    function rebased(edited: D): { draft: D; base: D } {
        const current = options.current()
        const base = start.value
        if (base === null || current === null) return { draft: edited, base: base ?? edited }
        return { draft: rebaseDraft(edited, base, current), base: current }
    }

    watch(
        () => {
            if (options.draft.value === null || start.value === null) return null
            const current = options.current()
            return current === null ? null : JSON.stringify(current)
        },
        (key) => {
            const draft = options.draft.value
            if (key === null || draft === null || start.value === null || options.saving?.()) return
            if (key === startKey) {
                changedOutside.value = false
                return
            }
            if (!edited.value) reload()
            else changedOutside.value = true
        },
    )

    return { changedOutside, edited, opened, closed, reload, rebased }
}

/** Fields written as they change: only a held invalid value keeps an outside change from following. */
export function useWrittenFields<V>(options: {
    /** The values as stored. */
    row: () => V
    /** What the fields stand for, or undefined while one holds a value that can't be written. */
    local: () => V | undefined
    /** Puts the stored values in the fields. */
    apply: (row: V) => void
    write: (value: V) => Promise<unknown>
}) {
    const changedOutside = ref(false)

    function reload() {
        options.apply(options.row())
        changedOutside.value = false
    }

    watch(
        () => JSON.stringify(options.row()),
        () => {
            const local = options.local()
            if (local !== undefined && sameDraftFields(local, options.row())) return
            if (local === undefined) changedOutside.value = true
            else reload()
        },
    )

    // Only a value the row doesn't hold yet, so following a change from outside doesn't write it back.
    watch(
        () => JSON.stringify(options.local() ?? null),
        () => {
            const local = options.local()
            if (local === undefined) return
            changedOutside.value = false
            if (!sameDraftFields(local, options.row())) showIfFailed(options.write(local))
        },
    )

    return { changedOutside, reload }
}
