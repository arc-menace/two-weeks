// Pay rules shared by main and the renderer: the known values, money
// conversion and formatting, the yearly estimate, which package an
// application's summary shows, and its pay history on the timeline.
//
// Same import rules as ipcContract.ts: no electron, no node, no drizzle.
import type {
    ApplicationTracker,
    ApplicationTrackerStatus,
    Compensation,
    CompensationCategory,
    CompensationItemDetails,
    NewCompensationItem,
} from '../models'
import { formatCurrency, formatNumber, t, type Message, type MessageKey } from '../i18n'
import { compareStatuses, isStatusComplete, statusSortKey } from './applicationStatus'
import { option } from './labels'

export const COMPENSATION_CATEGORIES = ['pay', 'benefit'] as const satisfies CompensationCategory[]

export const PAY_KINDS = [
    option('base', 'shared.compensation.payKinds.base'),
    option('bonus', 'shared.compensation.payKinds.bonus'),
    option('signOn', 'shared.compensation.payKinds.signOn'),
    option('equity', 'shared.compensation.payKinds.equity'),
    option('commission', 'shared.compensation.payKinds.commission'),
    option('tips', 'shared.compensation.payKinds.tips'),
    option('overtime', 'shared.compensation.payKinds.overtime'),
    option('retirementMatch', 'shared.compensation.payKinds.retirementMatch'),
    option('stipend', 'shared.compensation.payKinds.stipend'),
    option('relocation', 'shared.compensation.payKinds.relocation'),
] as const

export const BENEFIT_KINDS = [
    option('health', 'shared.compensation.benefitKinds.health'),
    option('dental', 'shared.compensation.benefitKinds.dental'),
    option('vision', 'shared.compensation.benefitKinds.vision'),
    option('pto', 'shared.compensation.benefitKinds.pto'),
    option('sickLeave', 'shared.compensation.benefitKinds.sickLeave'),
    option('parentalLeave', 'shared.compensation.benefitKinds.parentalLeave'),
    option('hsa', 'shared.compensation.benefitKinds.hsa'),
    option('lifeInsurance', 'shared.compensation.benefitKinds.lifeInsurance'),
    option('tuition', 'shared.compensation.benefitKinds.tuition'),
] as const

export const PAY_PERIODS = [
    option('hour', 'shared.compensation.periods.hour'),
    option('day', 'shared.compensation.periods.day'),
    option('week', 'shared.compensation.periods.week'),
    option('month', 'shared.compensation.periods.month'),
    option('year', 'shared.compensation.periods.year'),
    option('oneTime', 'shared.compensation.periods.oneTime'),
] as const

/** An amount with its period, "$25/hr"; one-time pay is the amount alone. */
const PER_PERIOD: Record<string, MessageKey> = {
    hour: 'shared.compensation.perPeriod.hour',
    day: 'shared.compensation.perPeriod.day',
    week: 'shared.compensation.perPeriod.week',
    month: 'shared.compensation.perPeriod.month',
    year: 'shared.compensation.perPeriod.year',
}

export const PERCENT_BASES = [
    option('base', 'shared.compensation.percentBases.base'),
    option('revenue', 'shared.compensation.percentBases.revenue'),
    option('premium', 'shared.compensation.percentBases.premium'),
] as const

/** A base on its own, for a sentence; `PERCENT_BASES` reads after a figure. */
const PERCENT_BASE_NAMES: Record<string, MessageKey> = {
    revenue: 'shared.compensation.percentBaseNames.revenue',
    premium: 'shared.compensation.percentBaseNames.premium',
}

export const MAX_HOURS_PER_WEEK = 168
export const DEFAULT_HOURS_PER_WEEK = 40
const WEEKS_PER_YEAR = 52
const PER_YEAR: Record<string, number> = {
    day: 5 * WEEKS_PER_YEAR,
    week: WEEKS_PER_YEAR,
    month: 12,
    year: 1,
}

// ---- money ----

/** Money is stored as integer hundredths of the currency, whatever the currency. */
export function toHundredths(amount: number): number {
    return Math.round(amount * 100)
}

/** `compact` gives "$120K" for yearly figures; otherwise up to two decimals. */
export function formatMoney(hundredths: number, currency: string | null, compact = false): string {
    const options: Intl.NumberFormatOptions = compact
        ? { notation: 'compact', maximumFractionDigits: 1 }
        : { minimumFractionDigits: 0, maximumFractionDigits: 2 }
    // formatCurrency shows an unrecognised code after the number
    return currency
        ? formatCurrency(hundredths / 100, currency, options)
        : formatNumber(hundredths / 100, options)
}

export type MoneyRange = { min: number; max: number }

export function formatMoneyRange(
    range: MoneyRange,
    currency: string | null,
    compact = false,
): string {
    const low = formatMoney(range.min, currency, compact)
    return range.min === range.max ? low : `${low}–${formatMoney(range.max, currency, compact)}`
}

/** A min and max where either may be missing; a lone figure is both ends. */
function rangeOf(min: number | null, max: number | null): MoneyRange | null {
    const low = min ?? max
    const high = max ?? min
    return low === null || high === null ? null : { min: low, max: high }
}

function add(total: MoneyRange | null, part: MoneyRange): MoneyRange {
    return total ? { min: total.min + part.min, max: total.max + part.max } : { ...part }
}

// ---- validation ----

export function isValidCurrency(code: string): boolean {
    return /^[A-Z]{3}$/.test(code)
}

export function isValidHoursPerWeek(hours: number): boolean {
    return Number.isInteger(hours) && hours >= 1 && hours <= MAX_HOURS_PER_WEEK
}

const isCount = (value: unknown) =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0

/** Why an item can't be saved, or null. A caller bug, reported rather than clamped. */
export function compensationItemError(item: NewCompensationItem): Message | null {
    const errors = 'shared.compensation.itemErrors'
    if (!COMPENSATION_CATEGORIES.includes(item.category)) {
        return { key: `${errors}.category`, params: { category: String(item.category) } }
    }
    if (typeof item.kind !== 'string' || !item.kind.trim()) return { key: `${errors}.kind` }
    const pairs = [
        ['amount', item.amountMin, item.amountMax],
        ['percent', item.percentMin, item.percentMax],
    ] as const
    for (const [name, min, max] of pairs) {
        for (const value of [min, max]) {
            if (value !== null && !isCount(value))
                return { key: `${errors}.${name}NotCount`, params: { value: String(value) } }
        }
        if (min !== null && max !== null && min > max)
            return { key: `${errors}.${name}MinAboveMax`, params: { min, max } }
    }
    if (item.quantity !== null && !isCount(item.quantity)) {
        return { key: `${errors}.quantityNotCount`, params: { value: String(item.quantity) } }
    }
    return null
}

/** Why a yearly override can't be saved, or null. Both ends or neither. */
export function annualOverrideError(min: number | null, max: number | null): Message | null {
    const errors = 'shared.compensation.overrideErrors'
    if ((min === null) !== (max === null)) return { key: `${errors}.bothEnds` }
    for (const value of [min, max]) {
        if (value !== null && !isCount(value))
            return { key: `${errors}.notCount`, params: { value: String(value) } }
    }
    if (min !== null && max !== null && min > max)
        return { key: `${errors}.minAboveMax`, params: { min, max } }
    return null
}

/** Keeps only the known keys with the right types. Anything else reads as null. */
export function normalizeItemDetails(value: unknown): CompensationItemDetails | null {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
    const raw = value as Record<string, unknown>
    const details: CompensationItemDetails = {}
    for (const key of ['vestingYears', 'cliffMonths', 'shares', 'strikePrice'] as const) {
        const n = raw[key]
        if (typeof n === 'number' && Number.isFinite(n) && n >= 0) details[key] = n
    }
    if (typeof raw.unlimited === 'boolean') details.unlimited = raw.unlimited
    return Object.keys(details).length ? details : null
}

// ---- building ----

/** An item with every optional field empty. */
export function blankCompensationItem(
    category: CompensationCategory,
    kind: string,
    fields: Partial<NewCompensationItem> = {},
): NewCompensationItem {
    return {
        category,
        kind,
        label: null,
        amountMin: null,
        amountMax: null,
        period: null,
        percentMin: null,
        percentMax: null,
        percentOf: null,
        quantity: null,
        quantityUnit: null,
        isGuaranteed: true,
        details: null,
        notes: null,
        ...fields,
    }
}

// ---- estimate ----

type EstimableItem = Pick<
    NewCompensationItem,
    | 'category'
    | 'kind'
    | 'label'
    | 'amountMin'
    | 'amountMax'
    | 'period'
    | 'percentMin'
    | 'percentMax'
    | 'percentOf'
    | 'isGuaranteed'
    | 'details'
>

export type Estimable = { hoursPerWeek: number | null; items: readonly EstimableItem[] }

type Overridable = Estimable & {
    annualOverrideMin?: number | null
    annualOverrideMax?: number | null
}

/** Every figure is hundredths a year, or null when nothing was counted. */
export type CompensationEstimate = {
    /** Recurring pay from guaranteed items only. */
    floor: MoneyRange | null
    /** Recurring pay, variable pay included. What the package caches. */
    expected: MoneyRange | null
    /** Sign-on, relocation and other one-time pay, kept out of the yearly figures. */
    oneTime: MoneyRange | null
    /** Benefits with a stated cash value. Never folded into pay. */
    benefits: MoneyRange | null
    /** Why a figure may be low: an item that contributed nothing, or an assumption made. */
    warnings: string[]
}

function itemName(item: EstimableItem): string {
    const known = [...PAY_KINDS, ...BENEFIT_KINDS].find((k) => k.value === item.kind)
    return item.label?.trim() || known?.label || item.kind
}

/**
 * Annualizes a package. One-time pay is kept apart, equity stated as a grant is
 * spread over `details.vestingYears`, and a percent of base resolves against
 * the base items. Anything it can't annualize contributes nothing and adds a
 * warning, so the UI can say the figure is incomplete rather than quietly low.
 */
export function estimateCompensation(pkg: Estimable): CompensationEstimate {
    const warnings: string[] = []
    let assumedHours = false

    /** A stated amount per period, as a yearly figure; null for one-time or unknown periods. */
    const perYear = (amount: MoneyRange, period: string | null): MoneyRange | null => {
        let factor = period === null ? undefined : PER_YEAR[period]
        if (period === 'hour') {
            if (pkg.hoursPerWeek === null) assumedHours = true
            factor = (pkg.hoursPerWeek ?? DEFAULT_HOURS_PER_WEEK) * WEEKS_PER_YEAR
        }
        return factor === undefined ? null : { min: amount.min * factor, max: amount.max * factor }
    }

    const pay = pkg.items.filter((i) => i.category === 'pay')

    // Base first, so a percent of base has something to resolve against.
    let base: MoneyRange | null = null
    for (const item of pay) {
        const amount = rangeOf(item.amountMin, item.amountMax)
        const yearly = item.kind === 'base' && amount ? perYear(amount, item.period) : null
        if (yearly) base = add(base, yearly)
    }

    let floor: MoneyRange | null = null
    let expected: MoneyRange | null = null
    let oneTime: MoneyRange | null = null

    for (const item of pay) {
        const name = itemName(item)
        let value = rangeOf(item.amountMin, item.amountMax)
        if (!value) {
            const percent = rangeOf(item.percentMin, item.percentMax)
            if (!percent) {
                warnings.push(t('shared.compensation.warnings.noAmount', { name }))
                continue
            }
            if ((item.percentOf ?? 'base') !== 'base') {
                const of = item.percentOf ?? ''
                const baseName = PERCENT_BASE_NAMES[of]
                warnings.push(
                    t('shared.compensation.warnings.unknownPercentOf', {
                        name,
                        percentOf: baseName ? t(baseName) : of,
                    }),
                )
                continue
            }
            if (!base) {
                warnings.push(t('shared.compensation.warnings.noBasePay', { name }))
                continue
            }
            value = {
                min: Math.round((base.min * percent.min) / 10000),
                max: Math.round((base.max * percent.max) / 10000),
            }
            // A percent of base is already yearly unless it is paid once.
            if (item.period !== 'oneTime') {
                expected = add(expected, value)
                if (item.isGuaranteed) floor = add(floor, value)
                continue
            }
        }

        const vestingYears = item.details?.vestingYears
        if (item.period === 'oneTime' && item.kind === 'equity' && vestingYears) {
            const yearly = {
                min: Math.round(value.min / vestingYears),
                max: Math.round(value.max / vestingYears),
            }
            expected = add(expected, yearly)
            if (item.isGuaranteed) floor = add(floor, yearly)
            continue
        }
        if (item.period === 'oneTime') {
            oneTime = add(oneTime, value)
            continue
        }
        const yearly = perYear(value, item.period)
        if (!yearly) {
            warnings.push(t('shared.compensation.warnings.noPeriod', { name }))
            continue
        }
        expected = add(expected, yearly)
        if (item.isGuaranteed) floor = add(floor, yearly)
    }

    let benefits: MoneyRange | null = null
    for (const item of pkg.items.filter((i) => i.category === 'benefit')) {
        const amount = rangeOf(item.amountMin, item.amountMax)
        const yearly = amount ? perYear(amount, item.period) : null
        if (yearly) benefits = add(benefits, yearly)
    }

    if (assumedHours)
        warnings.push(
            t('shared.compensation.warnings.assumedHours', { hours: DEFAULT_HOURS_PER_WEEK }),
        )
    return { floor, expected, oneTime, benefits, warnings }
}

/** The user's yearly range, or null when they left it to the estimate. */
export function annualOverride(pkg: Overridable): MoneyRange | null {
    return rangeOf(pkg.annualOverrideMin ?? null, pkg.annualOverrideMax ?? null)
}

/** The yearly figure a package is sorted and summarised by: the override, else the estimate. */
export function expectedAnnual(pkg: Overridable): MoneyRange | null {
    return annualOverride(pkg) ?? estimateCompensation(pkg).expected
}

// ---- summary ----

/** Whether a package states any pay figure at all. An empty one falls through the summary. */
export function hasStatedPay(pkg: Overridable | null | undefined): boolean {
    if (pkg && annualOverride(pkg)) return true
    return !!pkg?.items.some(
        (i) =>
            i.category === 'pay' &&
            [i.amountMin, i.amountMax, i.percentMin, i.percentMax].some((v) => v !== null),
    )
}

export type CompensationSource = 'offer' | 'listing'

export type CompensationSummary = { compensation: Compensation; source: CompensationSource }

/**
 * The pay an application is summarised by: the latest company offer on the
 * timeline that has happened, else what the listing states.
 * Counters (`compensationFromCompany` false) are the user's ask and are skipped.
 */
export function summaryCompensation(
    tracker: Pick<ApplicationTracker, 'jobListing' | 'statuses'>,
    autoComplete: boolean,
    now: Date = new Date(),
): CompensationSummary | null {
    const offer = tracker.statuses
        .filter(
            (s) =>
                s.compensationFromCompany &&
                hasStatedPay(s.compensation) &&
                isStatusComplete(s, autoComplete, now),
        )
        .sort(
            (a, b) =>
                statusSortKey(b) - statusSortKey(a) ||
                b.objectCreated.getTime() - a.objectCreated.getTime(),
        )[0]
    if (offer?.compensation) return { compensation: offer.compensation, source: 'offer' }

    const { compensation } = tracker.jobListing
    return compensation && hasStatedPay(compensation) ? { compensation, source: 'listing' } : null
}

/** The summary package's cached yearly top figure, in hundredths of its currency. */
export function annualPay(
    tracker: Pick<ApplicationTracker, 'jobListing' | 'statuses'>,
    autoComplete: boolean,
    now: Date,
): { amount: number; currency: string | null } | null {
    const summary = summaryCompensation(tracker, autoComplete, now)
    if (!summary) return null
    const { estimatedAnnualMin: min, estimatedAnnualMax: max, currency } = summary.compensation
    const amount = max ?? min
    return amount === null ? null : { amount, currency }
}

/**
 * The currency pay is compared in: the user's, else the one most applications
 * state. Null only when no package names one, so unnamed pay is then comparable.
 */
export function payCurrency(
    trackers: readonly Pick<ApplicationTracker, 'jobListing' | 'statuses'>[],
    userCurrency: string | null,
    autoComplete: boolean,
    now: Date,
): string | null {
    if (userCurrency) return userCurrency
    const counts = new Map<string, number>()
    let best: string | null = null
    for (const tracker of trackers) {
        const currency = annualPay(tracker, autoComplete, now)?.currency ?? null
        if (currency === null) continue
        const count = (counts.get(currency) ?? 0) + 1
        counts.set(currency, count)
        // Ties go to the first seen, so the pick is stable as the list grows.
        if (best === null || count > counts.get(best)!) best = currency
    }
    return best
}

/** `payCurrency` only when pay is stated in more than one currency: with one, naming it is noise. */
export function payCurrencyLabel(
    trackers: readonly Pick<ApplicationTracker, 'jobListing' | 'statuses'>[],
    userCurrency: string | null,
    autoComplete: boolean,
    now: Date,
): string | null {
    const stated = new Set<string>()
    for (const tracker of trackers) {
        const currency = annualPay(tracker, autoComplete, now)?.currency
        if (currency) stated.add(currency)
    }
    return stated.size > 1 ? payCurrency(trackers, userCurrency, autoComplete, now) : null
}

/** The yearly pay when it is in `currency`, the only figures pay is compared by. */
export function annualPayIn(
    tracker: Pick<ApplicationTracker, 'jobListing' | 'statuses'>,
    currency: string | null,
    autoComplete: boolean,
    now: Date,
): number | null {
    const pay = annualPay(tracker, autoComplete, now)
    return pay && pay.currency === currency ? pay.amount : null
}

/** What a headline reads: a package, or a draft with its estimate filled in. */
export type Headlined = Overridable & {
    currency: string | null
    estimatedAnnualMin: number | null
    estimatedAnnualMax: number | null
}

/**
 * One line for a card: the base pay as stated ("$120K–$150K/yr"), then the
 * cached yearly total ("~$62K/yr") unless it would just repeat a yearly base.
 */
export function payHeadline(pkg: Headlined): { base: string | null; total: string | null } {
    const baseItem = pkg.items.find(
        (i) => i.category === 'pay' && i.kind === 'base' && rangeOf(i.amountMin, i.amountMax),
    )
    let base: string | null = null
    if (baseItem) {
        const range = rangeOf(baseItem.amountMin, baseItem.amountMax)!
        const amount = formatMoneyRange(range, pkg.currency, baseItem.period === 'year')
        const perPeriod = baseItem.period === null ? undefined : PER_PERIOD[baseItem.period]
        base = perPeriod ? t(perPeriod, { amount }) : amount
    }

    // The total adds nothing beside a yearly base and no other pay, unless the user set it.
    const morePay = pkg.items.some(
        (i) => i !== baseItem && hasStatedPay({ hoursPerWeek: null, items: [i] }),
    )
    const worthShowing = morePay || baseItem?.period !== 'year' || !!annualOverride(pkg)
    return { base, total: worthShowing ? yearlyLine(pkg) : null }
}

/** The cached yearly estimate, "~$62K/yr", or null when there is none. */
export function yearlyLine(pkg: Headlined): string | null {
    const cached = rangeOf(pkg.estimatedAnnualMin, pkg.estimatedAnnualMax)
    return cached
        ? t('shared.compensation.yearlyEstimate', {
              amount: formatMoneyRange(cached, pkg.currency, true),
          })
        : null
}

// ---- history ----

export type PayStage = {
    /** The event's id, or null for the listing. */
    id: string | null
    label: string
    /** `counter` is the user's own ask. */
    source: 'listing' | 'offer' | 'counter'
    eventDate: Date | null
    compensation: Compensation
}

/** The listing's stated pay, then every event that carries a package, in timeline order. */
export function payHistory(
    tracker: Pick<ApplicationTracker, 'jobListing' | 'statuses'>,
): PayStage[] {
    const stages: PayStage[] = []
    const listed = tracker.jobListing.compensation
    if (listed) {
        stages.push({
            id: null,
            label: t('shared.compensation.listed'),
            source: 'listing',
            eventDate: null,
            compensation: listed,
        })
    }
    for (const status of [...tracker.statuses].sort(compareStatuses)) {
        if (!status.compensation) continue
        stages.push({
            id: status.id,
            label: status.title ?? status.status,
            source: status.compensationFromCompany ? 'offer' : 'counter',
            eventDate: status.eventDate,
            compensation: status.compensation,
        })
    }
    return stages
}

/** What new pay on an event starts from: the closest earlier package on the
 *  timeline, else the listing's. A counter starts from the offer before it. */
export function priorPackage(
    statuses: readonly ApplicationTrackerStatus[],
    statusId: string,
    listed: Compensation | null,
): Compensation | null {
    const ordered = [...statuses].sort(compareStatuses)
    const index = ordered.findIndex((s) => s.id === statusId)
    const earlier = index === -1 ? ordered : ordered.slice(0, index)
    return earlier.findLast((s) => s.compensation)?.compensation ?? listed
}
