// Dates, numbers, money, lists and sorting in the app's format locale. Never pass a locale of your own
// (`'en-US'`, `undefined`) to Intl or toLocale*: text the user reads goes through here (docs/i18n.md).
import { formatLocale } from './locale'

const cache = new Map<string, unknown>()

// Building an Intl formatter is slow next to using one, and lists format hundreds of rows
function cached<T>(
    kind: string,
    options: object | undefined,
    make: (locale: string) => T,
    locale = formatLocale(),
): T {
    const key = `${kind}|${locale}|${JSON.stringify(options ?? {})}`
    let formatter = cache.get(key) as T | undefined
    if (!formatter) {
        formatter = make(locale)
        cache.set(key, formatter)
    }
    return formatter
}

export const numberFormatter = (options?: Intl.NumberFormatOptions) =>
    cached('number', options, (l) => new Intl.NumberFormat(l, options))

export const dateFormatter = (options?: Intl.DateTimeFormatOptions) =>
    cached('date', options, (l) => new Intl.DateTimeFormat(l, options))

export const relativeTimeFormatter = (options?: Intl.RelativeTimeFormatOptions) =>
    cached('relative', options, (l) => new Intl.RelativeTimeFormat(l, options))

/** `1,234`; pass options for compact, percent or fixed digits. */
export const formatNumber = (value: number, options?: Intl.NumberFormatOptions) =>
    numberFormatter(options).format(value)

/** What the format locale writes before decimals: `.`, or `,` in German and French. */
export const decimalMark = () =>
    numberFormatter()
        .formatToParts(1.5)
        .find((part) => part.type === 'decimal')?.value ?? '.'

/** `$1,234.50`, or `1,234.50 XYZ` for a code Intl doesn't know. */
export function formatCurrency(
    amount: number,
    currency: string,
    options?: Intl.NumberFormatOptions,
) {
    try {
        return numberFormatter({ ...options, style: 'currency', currency }).format(amount)
    } catch {
        return `${formatNumber(amount, options)} ${currency}`
    }
}

/** `Mar 4, 2026` by default; pass options for other shapes. */
export const formatDate = (
    date: Date,
    options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' },
) => dateFormatter(options).format(date)

/** `3:05 PM`. */
export const formatTime = (
    date: Date,
    options: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' },
) => dateFormatter(options).format(date)

/** `yesterday`, `in 3 days`. */
export const formatRelativeTime = (
    value: number,
    unit: Intl.RelativeTimeFormatUnit,
    options: Intl.RelativeTimeFormatOptions = { numeric: 'auto' },
) => relativeTimeFormatter(options).format(value, unit)

/** `a, b, and c` (or `a, b, or c`), where a sentence would otherwise join its own commas and "and". */
export const formatList = (items: string[], type: Intl.ListFormatType = 'conjunction') =>
    cached('list', { type }, (l) => new Intl.ListFormat(l, { type })).format(items)

/**
 * A style setting's choices as `a, b, or c`, always in en-US: two-weeks.lua's refusals carry this
 * list generated in en-US, so the form pins it too and both word a refusal alike (sc-702).
 */
export const formatChoiceList = (items: string[]) =>
    cached(
        'list',
        { type: 'disjunction' },
        (l) => new Intl.ListFormat(l, { type: 'disjunction' }),
        'en-US',
    ).format(items)

/** A sort comparer for text the user reads. */
export const compareText = (options?: Intl.CollatorOptions) =>
    cached('collator', options, (l) => new Intl.Collator(l, options)).compare

/** For text written into a document file, which follows the document's language, not the app's (docs/i18n.md). */
export const DOCUMENT_LOCALE = 'en-US'
