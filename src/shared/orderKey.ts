// Fractional order keys for the stored orderings: the timeline's `position` and the `sortOrder`
// columns. A row goes between two neighbours without touching them, so two devices moving rows
// offline each change only the row they moved. Keys compare as plain strings (SQLite's BINARY
// collation agrees), never with localeCompare.
import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing'

/** `a` before `b`, by code unit, the order the keys are built for. */
export function compareKeys(a: string, b: string): number {
    return a < b ? -1 : a > b ? 1 : 0
}

/** A key between `lower` and `upper`; null for either end. */
export function keyBetween(lower: string | null, upper: string | null): string {
    return generateKeyBetween(lower, upper)
}

/** `n` increasing keys from the start, for a list written whole. */
export function firstKeys(n: number): string[] {
    return generateNKeysBetween(null, null, n)
}

export function isOrderKey(key: unknown): key is string {
    if (typeof key !== 'string') return false
    try {
        // The library validates both bounds; this is its only check that is exported.
        generateKeyBetween(key, null)
        return true
    } catch {
        return false
    }
}

/** Indexes of the longest run of `keys` (nulls skipped) that never goes down. */
function longestNonDecreasing(keys: readonly (string | null)[]): Set<number> {
    const length: number[] = []
    const prev: number[] = []
    let best = -1
    for (const [i, key] of keys.entries()) {
        length[i] = 0
        prev[i] = -1
        if (key === null) continue
        length[i] = 1
        for (let j = 0; j < i; j++) {
            const earlier = keys[j]
            if (earlier === null || earlier! > key || length[j]! + 1 <= length[i]) continue
            length[i] = length[j]! + 1
            prev[i] = j
        }
        if (best === -1 || length[i] > length[best]!) best = i
    }
    const kept = new Set<number>()
    for (let i = best; i !== -1; i = prev[i]!) kept.add(i)
    return kept
}

/**
 * Keys for a list in display order, given each row's current key (null for a new or moved row).
 * Keeps as many current keys as still fit the order, so a single move rewrites one row. Equal
 * keys (two devices inserting at the same spot) are left alone, unless a row has to go between
 * them: then the later one takes a new key too, since nothing fits between equals.
 */
export function keysInOrder(current: readonly (string | null)[]): string[] {
    const kept = longestNonDecreasing(current)
    const out = current.map((key, i) => (kept.has(i) ? key : null))
    let i = 0
    while (i < out.length) {
        if (out[i] !== null) {
            i++
            continue
        }
        let end = i
        while (end < out.length && out[end] === null) end++
        const lower = i > 0 ? out[i - 1]! : null
        const upper = end < out.length ? out[end]! : null
        if (lower !== null && upper === lower) {
            out[end] = null
            continue
        }
        for (const [j, key] of generateNKeysBetween(lower, upper, end - i).entries()) {
            out[i + j] = key
        }
        i = end
    }
    return out as string[]
}
