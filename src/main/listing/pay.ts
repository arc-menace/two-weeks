// Base pay as a range per period. Structured sources give numbers and a unit;
// page text gives "$120,000 - $150,000" or "$45/hr". One-time pay, and a lone
// weekly, monthly or daily figure in text (too often a stipend), read as null
// rather than a wrong figure.
import type { NewCompensation, NewCompensationItem } from '../../models'
import {
    BENEFIT_KINDS,
    PAY_KINDS,
    blankCompensationItem,
    toHundredths,
} from '../../shared/compensation'

export type PayPeriod = 'hour' | 'day' | 'week' | 'month' | 'year'

/** A single figure has `min === max`. "Up to $X" has no min. */
export type ParsedPay = {
    min: number | null
    max: number
    currency: string | null
    period: PayPeriod
}

const SANE: Record<PayPeriod, [number, number]> = {
    hour: [5, 1000],
    day: [40, 10_000],
    week: [200, 50_000],
    month: [800, 1_000_000],
    year: [10_000, 10_000_000],
}

/** Keyed uppercase. The prefixed dollars come first in `SYMBOL` so "CA$" isn't read as "$". */
export const SYMBOLS: Record<string, string> = {
    US$: 'USD',
    CA$: 'CAD',
    C$: 'CAD',
    AU$: 'AUD',
    A$: 'AUD',
    NZ$: 'NZD',
    HK$: 'HKD',
    SG$: 'SGD',
    S$: 'SGD',
    MX$: 'MXN',
    R$: 'BRL',
    $: 'USD',
    '£': 'GBP',
    '€': 'EUR',
}

/** A currency symbol, as a regex fragment for a case-insensitive pattern. */
export const SYMBOL = String.raw`(?<![a-z])(?:US|CA|C|AU|A|NZ|HK|SG|S|MX|R)\$|[$£€]`

export const currencyOfSymbol = (symbol: string) => SYMBOLS[symbol.toUpperCase()] ?? null

/** Currencies written "50.000" for fifty thousand. */
const DOT_THOUSANDS = new Set(['EUR', 'BRL'])

/** A unit as sites write it, or null for one this doesn't support. */
function periodOf(unit: string): PayPeriod | null | undefined {
    const key = unit.toLowerCase()
    if (/one-?time/.test(key)) return null
    if (/hour|\bhr\b/.test(key)) return 'hour'
    if (/year|\byr\b|annum|annual/.test(key)) return 'year'
    if (/month|\bmo\b/.test(key)) return 'month'
    if (/week|\bwk\b/.test(key)) return 'week'
    if (/\bday|daily/.test(key)) return 'day'
    if (/wage/.test(key)) return 'hour'
    return undefined
}

/** No unit given: an hourly rate and a salary are orders of magnitude apart. */
function periodByMagnitude(max: number): PayPeriod | null {
    if (max >= SANE.hour[0] && max <= SANE.hour[1]) return 'hour'
    if (max >= SANE.year[0]) return 'year'
    return null
}

export function payFromNumbers(
    min: unknown,
    max: unknown,
    currency: unknown,
    unit: unknown,
): ParsedPay | null {
    let low = Number(min ?? max)
    let high = Number(max ?? min)
    if (!Number.isFinite(low) || !Number.isFinite(high) || low <= 0 || high <= 0) return null
    if (low > high) [low, high] = [high, low]

    const stated = typeof unit === 'string' ? periodOf(unit) : undefined
    if (stated === null) return null
    const period = stated ?? periodByMagnitude(high)
    if (!period) return null
    const [floor, ceiling] = SANE[period]
    if (low < floor || high > ceiling) return null

    const code = typeof currency === 'string' && /^[a-z]{3}$/i.test(currency.trim())
    return { min: low, max: high, currency: code ? currency.trim().toUpperCase() : null, period }
}

/** `payFromNumbers` where a missing or 0 floor means "up to" the ceiling, not a flat amount. */
export function payUpTo(
    min: unknown,
    max: unknown,
    currency: unknown,
    unit: unknown,
): ParsedPay | null {
    const low = Number(min) || null
    const read = payFromNumbers(low, Number(max) || null, currency, unit)
    return read && low === null ? { ...read, min: null } : read
}

/** The currency codes pay text is read with, as a regex fragment. */
export const CODE = '(?:USD|CAD|AUD|NZD|GBP|EUR|CHF|SGD|INR|HKD|MXN|BRL)'
const PERIOD = String.raw`\s*(?:\/\s*|per\s+|an?\s+|each\s+)?(hourly|hour|hr|yearly|year|yr|annum|annually|annual|monthly|month|mo|weekly|week|wk|daily|day)\b`
// Comma thousands, dot thousands ("50.000,00", read as such only for DOT_THOUSANDS
// currencies), or plain. Never stopped short of a digit.
const DIGITS = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:\.\d+)?`
const amountPart = (n: string) =>
    String.raw`(?<${n}Digits>${DIGITS})(?!\d|[.,]\d)\s?(?<${n}K>[kK](?![a-z]))?` +
    String.raw`(?:\s?(?<${n}Code>${CODE})\b)?(?:${PERIOD.replace('(hourly', `(?<${n}Unit>hourly`)})?`
// [code] [symbol] amount [code] [period], then optionally the same again after a
// separator: "$120k - $150k", "$45/hr", "92,000 USD - 143,750 USD", "CA$90K/yr - CA$110K/yr".
const MONEY = new RegExp(
    String.raw`(?:\b(?<codeBefore>${CODE})\s?)?(?<symbol>${SYMBOL})?\s?${amountPart('low')}` +
        String.raw`(?:\s*(?:-|–|—|to)\s*(?:${CODE}\s?)?(?:${SYMBOL})?\s?${amountPart('high')})?`,
    'gi',
)

// A plan name, not money: kept out so "401(k)" can't end a range.
const RETIREMENT_PLAN = /\b(?:401|403|457)\s?\(?[kb]\)?/gi
// Company size or funding: "$50 - $100 million".
const SCALE_AFTER = /^\s*(?:(?:[Mm]illion|[Bb]illion|[Tt]rillion|mn|bn)\b|[MB](?![\w-]))/
// One-off or side pay: "Referral bonus of $500 - $1,000", "$2,000 relocation stipend".
// Only with filler between, so "salary plus bonus: $120k" and "$120k plus bonus" still count.
const SIDE_PAY = String.raw`bonus(?:es)?|stipends?|allowances?|reimburse(?:ment|ments|d)?`
const SIDE_PAY_BEFORE = new RegExp(
    String.raw`\b(?:${SIDE_PAY})(?:\s+(?:of|up\s+to|is|are|ranges?|from|between|amounts?|worth))*\s*$`,
    'i',
)
const SIDE_PAY_AFTER = new RegExp(
    String.raw`^\s*(?:(?:referral|sign(?:ing|[- ]?on)|relocation|retention|one-?time|home[- ]office)\s+)?(?:${SIDE_PAY})\b`,
    'i',
)
const PAY_WORD_BEFORE = /\b(?:salary|salaries|pay|compensation|wages?|base|rate)\b[^.;]{0,60}$/i
const UP_TO_BEFORE = /\bup\s+to\s*$/i

const amount = (digits: string, k: string | undefined, currency: string | null) => {
    const plain =
        currency && DOT_THOUSANDS.has(currency) && /^\d{1,3}(?:\.\d{3})+/.test(digits)
            ? digits.replace(/\./g, '').replace(',', '.')
            : digits.replace(/,/g, '')
    return Number(plain) * (k ? 1000 : 1)
}

/** A pay figure and where it sits in the text. */
export type PayFigure = {
    pay: ParsedPay
    start: number
    end: number
    isRange: boolean
    afterPayWord: boolean
    hasUnit: boolean
}

/** Every pay figure in some text that is a range or states its period, in order. */
export function payFigures(text: string): PayFigure[] {
    const scanned = text.replace(RETIREMENT_PLAN, (plan) => 'x'.repeat(plan.length))
    const figures: PayFigure[] = []
    for (const match of scanned.matchAll(MONEY)) {
        const g = match.groups!
        const code = g.codeBefore ?? g.lowCode ?? g.highCode
        // A bare number is a year, a count, anything; money says so.
        if (!g.symbol && !code) continue
        const before = scanned.slice(Math.max(0, match.index - 80), match.index)
        const after = scanned.slice(match.index + match[0].length)
        if (SCALE_AFTER.test(after) || SIDE_PAY_BEFORE.test(before) || SIDE_PAY_AFTER.test(after))
            continue
        const unit = g.lowUnit ?? g.highUnit
        const upTo = !g.highDigits && UP_TO_BEFORE.test(before)
        // A lone amount with no period is too often a stipend or a bonus.
        if (!g.highDigits && !unit && !upTo) continue

        const currency = code?.toUpperCase() ?? currencyOfSymbol(g.symbol!)
        // "$120-150K": the K is meant for both ends.
        const sharedK = !g.lowK && g.highK && amount(g.lowDigits!, undefined, currency) < 1000
        const low = amount(g.lowDigits!, g.lowK ?? (sharedK ? g.highK : undefined), currency)
        const high = g.highDigits ? amount(g.highDigits, g.highK, currency) : low
        const pay = payFromNumbers(low, high, currency, unit ?? null)
        if (!pay) continue
        // So is a lone weekly, monthly or daily one.
        if (!g.highDigits && pay.period !== 'hour' && pay.period !== 'year') continue
        if (upTo) pay.min = null

        figures.push({
            pay,
            start: match.index,
            end: match.index + match[0].trimEnd().length,
            isRange: Boolean(g.highDigits),
            afterPayWord: PAY_WORD_BEFORE.test(before),
            hasUnit: Boolean(unit),
        })
    }
    return figures
}

const scoreOf = (figure: PayFigure) => (figure.afterPayWord ? 2 : 0) + (figure.hasUnit ? 1 : 0)

/** One after a pay word ("Salary:") over one that states its unit, over the first. */
export function bestFigure(figures: PayFigure[]): PayFigure | null {
    let best: PayFigure | null = null
    for (const figure of figures) {
        if (!best || scoreOf(figure) > scoreOf(best)) best = figure
    }
    return best
}

export const parsePayText = (text: string): ParsedPay | null =>
    bestFigure(payFigures(text))?.pay ?? null

/** Base pay as a package of one item, in hundredths. */
export function basePackage(
    pay: ParsedPay | null,
    notes: string | null = null,
): NewCompensation | null {
    if (!pay) return null
    return {
        currency: pay.currency,
        hoursPerWeek: null,
        notes: null,
        annualOverrideMin: null,
        annualOverrideMax: null,
        items: [
            blankCompensationItem('pay', 'base', {
                amountMin: pay.min === null ? null : toHundredths(pay.min),
                amountMax: toHundredths(pay.max),
                period: pay.period,
                notes,
            }),
        ],
    }
}

const KIND_ORDER: string[] = [...PAY_KINDS, ...BENEFIT_KINDS].map((k) => k.value)
const rank = (kind: string) => {
    const i = KIND_ORDER.indexOf(kind)
    return i < 0 ? KIND_ORDER.length : i
}

const sameAmounts = (a: NewCompensationItem, b: NewCompensationItem) =>
    a.amountMin === b.amountMin && a.amountMax === b.amountMax && a.period === b.period

/** `first` outranks `second`: it keeps any kind both name, and the package
 *  whose base pay wins gives the currency. When both give the same amounts, the
 *  notes of either are kept: a board's own range may lack the text's heading. */
export function mergeCompensation(
    first: NewCompensation | null,
    second: NewCompensation | null,
): NewCompensation | null {
    if (!first || !second) return first ?? second
    const hasBase = (pkg: NewCompensation) => pkg.items.some((i) => i.kind === 'base')
    const winner = !hasBase(first) && hasBase(second) ? second : first
    const items = first.items.map((item) => {
        const same = second.items.find((i) => i.kind === item.kind && sameAmounts(i, item))
        return same?.notes && !item.notes ? { ...item, notes: same.notes } : item
    })
    for (const item of second.items) {
        if (!items.some((i) => i.kind === item.kind)) items.push(item)
    }
    return {
        currency: winner.currency ?? first.currency ?? second.currency,
        hoursPerWeek: first.hoursPerWeek ?? second.hoursPerWeek,
        notes: null,
        annualOverrideMin: null,
        annualOverrideMax: null,
        items: items.sort((a, b) => rank(a.kind) - rank(b.kind)),
    }
}
