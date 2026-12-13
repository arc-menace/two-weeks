// Per-machine view state in localStorage (sc-356). Every key is JSON, and every read goes through its
// caller's parse, so a missing, corrupt or out-of-date value falls back the same way everywhere.
import { effectScope, ref, watch, type Ref } from 'vue'

/** Turns whatever is stored (null when missing, corrupt or unavailable) into a valid value. */
export type ParseStored<T> = (stored: unknown) => T

/** The stored value as an object to pick fields from; anything else is an empty one. */
export const storedRecord = (stored: unknown): Record<string, unknown> =>
    stored && typeof stored === 'object' ? (stored as Record<string, unknown>) : {}

/** The stored value under `key` through `parse`; storage that is unavailable reads as nothing. */
export function readStored<T>(key: string, parse: ParseStored<T>): T {
    let stored: unknown = null
    try {
        stored = JSON.parse(localStorage.getItem(key) ?? 'null')
    } catch {
        // Corrupt or unavailable: parse gives the fallback.
    }
    return parse(stored)
}

export function writeStored(key: string, value: unknown) {
    try {
        localStorage.setItem(key, JSON.stringify(value))
    } catch {
        // Storage unavailable: the value lasts the session.
    }
}

/** Written synchronously, so a reload straight after a change still keeps it. */
export function persisted<T>(key: string, parse: ParseStored<T>): Ref<T> {
    const value = ref(readStored(key, parse)) as Ref<T>
    // Detached, so a value shared past its first caller keeps saving after that caller unmounts.
    effectScope(true).run(() =>
        watch(value, (next) => writeStored(key, next), { deep: true, flush: 'sync' }),
    )
    return value
}
