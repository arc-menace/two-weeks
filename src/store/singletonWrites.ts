// How the user and device settings stores write their rows: each write sends only the
// columns it changes, and only the keys it changes of a JSON column; main sets only
// those (sc-537, sc-729).
import { useSaveStatusStore } from './saveStatus'

interface Writes {
    /** The row as main last sent it. */
    latest: object
    pending: object[]
}

/** Lays a patch over a row, as main does (`shared/settingsPatch.ts`). */
type Apply<T, P> = (row: T, patch: P) => T

// Per store instance, so a test's fresh pinia starts with nothing in flight.
const inFlight = new WeakMap<object, Writes>()

const withPending = <T, P>(writes: Writes, apply: Apply<T, P>) =>
    (writes.pending as P[]).reduce(apply, writes.latest as T)

/** Keeps `row` as the latest from main, and returns it with the store's patches still in flight laid over it. */
export function rowFromMain<T extends object, P extends object>(
    store: object,
    row: T,
    apply: Apply<T, P>,
): T {
    const writes = inFlight.get(store)
    if (!writes) return row
    writes.latest = row
    return withPending(writes, apply)
}

/**
 * Shows `patch` at once, then sends it. Each row main sends back meanwhile keeps the
 * patches still in flight laid over it. A failed patch drops out; since a patch names
 * only what it changes, one built while another is in flight never carries that one.
 */
export async function writePatch<T extends object, P extends object>(
    store: object,
    row: T,
    patch: P,
    apply: Apply<T, P>,
    send: (patch: P) => Promise<T>,
    take: (row: T) => void,
): Promise<T> {
    const writes = inFlight.get(store) ?? { latest: row, pending: [] }
    inFlight.set(store, writes)
    writes.pending.push(patch)
    take(apply(row, patch))
    try {
        const saved = await useSaveStatusStore().track(send(patch))
        writes.latest = saved
        return saved
    } finally {
        writes.pending.splice(writes.pending.indexOf(patch), 1)
        take(withPending(writes, apply))
        if (!writes.pending.length) inFlight.delete(store)
    }
}
