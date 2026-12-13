// Application questions (sc-429): the character limit and how an answer is
// counted against it. Same import rules as ipcContract.ts: no electron, no node, no drizzle.
import { formatNumber } from '../i18n'

/** Longest question text; forms that ask more than this are rare. */
export const MAX_QUESTION_LENGTH = 5_000
/** Longest answer; also what the AI chat accepts as the draft. */
export const MAX_ANSWER_LENGTH = 50_000
/** The largest limit a user can set, so a typo can't make the limit meaningless. */
export const MAX_CHARACTER_LIMIT = MAX_ANSWER_LENGTH

export function isValidCharacterLimit(value: unknown): value is number {
    return (
        typeof value === 'number' &&
        Number.isInteger(value) &&
        value >= 1 &&
        value <= MAX_CHARACTER_LIMIT
    )
}

/**
 * The answer's length as a form's character counter sees it. UTF-16 units,
 * like `maxlength`, which is what most application forms enforce.
 */
export function characterCount(text: string): number {
    return text.length
}

/** "123", or "123 / 500" with a limit; `tight` drops the spaces for a narrow row. */
export function countAgainstLimit(text: string, limit: number | null, tight = false): string {
    const count = formatNumber(characterCount(text))
    if (limit === null) return count
    return `${count}${tight ? '/' : ' / '}${formatNumber(limit)}`
}

/** Characters past the limit; 0 with no limit or under it. */
export function charactersOver(text: string, limit: number | null): number {
    return limit === null ? 0 : Math.max(0, characterCount(text) - limit)
}
