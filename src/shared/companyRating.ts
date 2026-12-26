// A company's review rating, copied in by the user from any review site. Stored as tenths of a star.
//
// Same import rules as ipcContract.ts: no electron, no node, no drizzle.

import { formatNumber } from '../i18n'

export const MIN_RATING = 10
export const MAX_RATING = 50

export function isValidRating(value: number): boolean {
    return Number.isInteger(value) && value >= MIN_RATING && value <= MAX_RATING
}

export function formatRating(tenths: number): string {
    return formatNumber(tenths / 10, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

/** "3.8" or "3,8" to 38. Null when blank, NaN when not a rating. */
export function readRating(text: string): number | null {
    const trimmed = text.trim().replace(',', '.')
    if (!trimmed) return null
    if (!/^\d(\.\d)?$/.test(trimmed)) return NaN
    const tenths = Math.round(Number(trimmed) * 10)
    return isValidRating(tenths) ? tenths : NaN
}
