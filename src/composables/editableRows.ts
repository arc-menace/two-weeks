// The rows of an editable list (a link per row) keyed by row object rather than by
// index, so a moved row keeps its own inputs and focus can follow it (sc-705). Keys
// live in a WeakMap, so the rows stay the saved shape and nothing has to add or strip one.
import { nextTick, toRaw } from 'vue'

import { keyedRefs, type KeyedRef } from './keyedRefs'

/** A row control's `data-row-control` value, by which `focusRow` finds it. */
export type RowControl = 'up' | 'down' | 'remove'

type Focusable = { focus: () => void } | null | undefined

/** `fallback` takes focus when the last row is removed: the list's add control. */
export function useEditableRows<T extends object>(fallback: () => Focusable) {
    const keys = new WeakMap<T, string>()
    let next = 0
    // Raw, since the same row comes back as a fresh proxy from a reactive list.
    function keyOf(row: T): string {
        const raw = toRaw(row)
        let key = keys.get(raw)
        if (key === undefined) {
            key = String(next++)
            keys.set(raw, key)
        }
        return key
    }

    const elements = new Map<string, HTMLElement>()
    const refOf = keyedRefs(elements)
    const rowRef = (row: T): KeyedRef => refOf(keyOf(row))

    /** After the next render, focuses the first of `controls` in `row` that isn't disabled. */
    async function focusRow(row: T | undefined, controls: readonly RowControl[]) {
        await nextTick()
        const element = row && elements.get(keyOf(row))
        for (const name of controls) {
            const control = element?.querySelector<HTMLElement>(
                `[data-row-control="${name}"]:not(:disabled)`,
            )
            if (control) {
                control.focus()
                return true
            }
        }
        return false
    }

    /**
     * Takes the row at `index` out of `rows` now; after the render, focuses the remove
     * button of the row in its place, else of the one before, else `fallback`.
     */
    function removeAt(rows: T[], index: number) {
        rows.splice(index, 1)
        void focusRow(rows[index] ?? rows[index - 1], ['remove']).then(
            (done) => done || fallback()?.focus(),
        )
    }

    return { keyOf, rowRef, focusRow, removeAt }
}
