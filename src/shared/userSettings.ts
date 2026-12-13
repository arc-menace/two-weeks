// Bounds on the user's numeric settings, shared by the forms that edit them and
// UpdateUser, which enforces them. Same import rules as profile.ts: no
// electron, no node, no drizzle.

export const MAX_GHOSTED_AFTER_DAYS = 365
export const MAX_GOAL_COUNT = 999
/** In hundredths: a billion a year. */
export const MAX_TARGET_ANNUAL_PAY = 1_000_000_000_00

function isWholeNumberIn(value: string | number | null, max: number) {
    if (value === null || value === '') return false
    const n = Number(value)
    return Number.isInteger(n) && n >= 1 && n <= max
}

export function isValidGoalCount(count: string | number | null) {
    return isWholeNumberIn(count, MAX_GOAL_COUNT)
}

export function isValidGhostDays(days: string | number | null) {
    return isWholeNumberIn(days, MAX_GHOSTED_AFTER_DAYS)
}

/** In hundredths. */
export function isValidTargetAnnualPay(amount: number) {
    return Number.isInteger(amount) && amount >= 1 && amount <= MAX_TARGET_ANNUAL_PAY
}
