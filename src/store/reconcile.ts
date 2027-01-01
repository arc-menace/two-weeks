// Swaps a re-read row in for the copy a store holds (sc-351). The push re-reads
// after the window's own writes too, so a re-read usually matches: this keeps
// every object that didn't change, and a match changes nothing.

import { isPlainObject, sameValue } from '../shared/sameValue'

type Row = { id: string }

/** Past this many ids in one push, one read of the whole list beats a read each (an import). */
export const MAX_SINGLE_READS = 25

const isRows = (value: unknown[]): value is Row[] =>
    value.every((v) => isPlainObject(v) && typeof v.id === 'string')

/** `fresh`, reusing `held` and each part of it that matches, so only what
 *  changed gets a new identity. Arrays of rows are matched by id. Never writes
 *  into `held`: a draft may still point at its parts. */
export function reconcile<T>(held: T, fresh: T): T {
    if (sameValue(held, fresh)) return held
    if (Array.isArray(held) && Array.isArray(fresh)) {
        const [heldRows, freshRows]: unknown[][] = [held, fresh]
        if (!isRows(heldRows) || !isRows(freshRows)) return fresh
        const byId = new Map(heldRows.map((row) => [row.id, row]))
        return freshRows.map((row) => {
            const old = byId.get(row.id)
            return old ? reconcile(old, row) : row
        }) as T
    }
    if (isPlainObject(held) && isPlainObject(fresh)) {
        const merged: Record<string, unknown> = {}
        for (const key of Object.keys(fresh)) merged[key] = reconcile(held[key], fresh[key])
        return merged as T
    }
    return fresh
}

/** Swaps `fresh` into `rows` by id: in place when held, appended when new,
 *  removed when null (the api no longer returns it). */
export function placeRow<T extends Row>(rows: T[], id: string, fresh: T | null) {
    const index = rows.findIndex((row) => row.id === id)
    if (!fresh) {
        if (index !== -1) rows.splice(index, 1)
    } else if (index === -1) {
        rows.push(fresh)
    } else {
        rows[index] = reconcile(rows[index], fresh)
    }
}
