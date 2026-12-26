// The shape the compensation editor edits, and the conversions to and from the
// model. Figures are strings in the units a person types: whole currency rather
// than hundredths, percents rather than basis points.
//
// An item with no figure is still an item ("health insurance", no number). Its
// figure fields are written null whatever the selects show, so a measure or
// period picked by default never reaches the model.
import type {
    CompensationCategory,
    CompensationItemDetails,
    CompensationUpdate,
    NewCompensation,
    NewCompensationItem,
} from '../models'
import {
    BENEFIT_KINDS,
    PAY_KINDS,
    isValidCurrency,
    isValidHoursPerWeek,
    MAX_HOURS_PER_WEEK,
    type MoneyRange,
} from '../shared/compensation'
import { decimalMark, t } from '../i18n'
import { option } from '../shared/labels'

/** Which figure the item states. `unlimited` is PTO with no count. */
export type CompensationMeasure = 'amount' | 'percent' | 'quantity' | 'unlimited'

export type CompensationItemDraft = {
    /** For v-for only. */
    key: number
    /** A saved item's id, so an update keeps the row. */
    id: string | null
    category: CompensationCategory
    kind: string
    label: string
    measure: CompensationMeasure
    /** An amount or a percent, whichever `measure` says. */
    min: string
    max: string
    period: string
    percentOf: string
    quantity: string
    quantityUnit: string
    isGuaranteed: boolean
    vestingYears: string
    cliffMonths: string
    shares: string
    strikePrice: string
    notes: string
}

export type CompensationDraft = {
    currency: string
    hoursPerWeek: string
    notes: string
    /** The user's yearly range, as typed. Blank leaves it to the estimate. */
    overrideMin: string
    overrideMax: string
    items: CompensationItemDraft[]
}

/** What a draft saves as. Items keep their ids, so `{ id, ...this }` is an update. */
export type CompensationFromDraft = Omit<CompensationUpdate, 'id'>

export const QUANTITY_UNITS = [
    option('days', 'drafts.compensationDraft.units.days'),
    option('weeks', 'drafts.compensationDraft.units.weeks'),
    option('hours', 'drafts.compensationDraft.units.hours'),
] as const

export const EQUITY_KINDS: readonly string[] = ['equity']
export const UNLIMITED_KINDS: readonly string[] = ['pto', 'sickLeave']

type KindDefaults = Pick<
    CompensationItemDraft,
    'measure' | 'period' | 'percentOf' | 'quantityUnit' | 'isGuaranteed'
>

const DEFAULTS: KindDefaults = {
    measure: 'amount',
    period: 'year',
    percentOf: 'base',
    quantityUnit: 'days',
    isGuaranteed: true,
}

const KIND_DEFAULTS: Record<string, Partial<KindDefaults>> = {
    bonus: { measure: 'percent', isGuaranteed: false },
    signOn: { period: 'oneTime' },
    commission: { measure: 'percent', percentOf: 'revenue', isGuaranteed: false },
    tips: { period: 'hour', isGuaranteed: false },
    overtime: { period: 'hour', isGuaranteed: false },
    retirementMatch: { measure: 'percent' },
    stipend: { period: 'month' },
    relocation: { period: 'oneTime' },
    health: { measure: 'percent', percentOf: 'premium' },
    dental: { measure: 'percent', percentOf: 'premium' },
    vision: { measure: 'percent', percentOf: 'premium' },
    pto: { measure: 'quantity' },
    sickLeave: { measure: 'quantity' },
    parentalLeave: { measure: 'quantity', quantityUnit: 'weeks' },
}

const kindDefaults = (kind: string): KindDefaults => ({ ...DEFAULTS, ...KIND_DEFAULTS[kind] })

let nextKey = 0

export function newItemDraft(category: CompensationCategory, kind: string): CompensationItemDraft {
    return {
        key: nextKey++,
        id: null,
        category,
        kind,
        label: '',
        min: '',
        max: '',
        quantity: '',
        vestingYears: '',
        cliffMonths: '',
        shares: '',
        strikePrice: '',
        notes: '',
        ...kindDefaults(kind),
    }
}

/** The first known kind of the category the draft doesn't have yet. */
export function nextKind(draft: CompensationDraft, category: CompensationCategory): string {
    const kinds = (category === 'pay' ? PAY_KINDS : BENEFIT_KINDS).map((k) => k.value)
    return kinds.find((k) => !draft.items.some((i) => i.kind === k)) ?? kinds[0]!
}

export function hasFigure(item: CompensationItemDraft): boolean {
    if (item.measure === 'quantity') return !!item.quantity.trim()
    if (item.measure === 'unlimited') return true
    return !!(item.min.trim() || item.max.trim())
}

/** A new kind takes its own defaults, unless the user has already typed a figure. */
export function setItemKind(item: CompensationItemDraft, kind: string) {
    item.kind = kind
    if (!hasFigure(item) || (item.measure === 'unlimited' && !UNLIMITED_KINDS.includes(kind))) {
        Object.assign(item, kindDefaults(kind))
    }
}

// ---- reading what was typed ----

/**
 * `7,5` and `60.000` as `7.5` and `60000`, for a locale that writes them so. A lone point that can't
 * be grouping ("7.5") is still a decimal. "60,000" is left unreadable: here it means 60, and whoever
 * types it more likely means the English 60000.
 */
function fromCommaDecimals(text: string): string {
    if (/^\d{1,3},\d{3}$/.test(text)) return NaN.toString()
    if (/^\d{1,3}(\.\d{3})+(,\d+)?[km]?$/.test(text) || text.includes(','))
        return text.replaceAll('.', '').replace(',', '.')
    return text
}

/**
 * A typed figure, in the format locale: grouping marks, spaces, a currency symbol or a % are
 * ignored and a trailing k or m multiplies. Null when blank, NaN when not a number.
 */
export function readFigure(text: string): number | null {
    const bare = text.replace(/[\s'’$€£¥₹%]/g, '').toLowerCase()
    const cleaned = decimalMark() === ',' ? fromCommaDecimals(bare) : bare.replaceAll(',', '')
    if (!cleaned) return null
    const match = /^(\d*\.?\d+)([km]?)$/.exec(cleaned)
    if (!match) return NaN
    return Number(match[1]) * (match[2] === 'k' ? 1e3 : match[2] === 'm' ? 1e6 : 1)
}

/** `readFigure` scaled and rounded, or null when blank or unreadable. */
function scaled(text: string, scale: number): number | null {
    const n = readFigure(text)
    // toPrecision first: 2.555 * 100 is 255.49999999999997, which rounds down.
    return n === null || Number.isNaN(n) ? null : Math.round(Number((n * scale).toPrecision(12)))
}

const orNull = (text: string) => text.trim() || null
/** Hundredths or basis points back to what a person types. */
const unscaled = (value: number | null, scale = 100) => plain(value === null ? null : value / scale)
/** A number as `readFigure` reads it back, with no grouping to edit around. */
export const plain = (value: number | null | undefined) =>
    value == null ? '' : String(value).replace('.', decimalMark())

// ---- conversions ----

type ItemIn = NewCompensationItem & { id?: string }

function measureOf(item: ItemIn): CompensationMeasure {
    if (item.amountMin !== null || item.amountMax !== null) return 'amount'
    if (item.percentMin !== null || item.percentMax !== null) return 'percent'
    if (item.quantity !== null) return 'quantity'
    if (item.details?.unlimited && UNLIMITED_KINDS.includes(item.kind)) return 'unlimited'
    return kindDefaults(item.kind).measure
}

export function itemDraftOf(item: ItemIn): CompensationItemDraft {
    const measure = measureOf(item)
    const defaults = kindDefaults(item.kind)
    return {
        key: nextKey++,
        id: item.id ?? null,
        category: item.category,
        kind: item.kind,
        label: item.label ?? '',
        measure,
        min: measure === 'percent' ? unscaled(item.percentMin) : unscaled(item.amountMin),
        max: measure === 'percent' ? unscaled(item.percentMax) : unscaled(item.amountMax),
        period: item.period ?? defaults.period,
        percentOf: item.percentOf ?? defaults.percentOf,
        quantity: plain(item.quantity),
        quantityUnit: item.quantityUnit ?? defaults.quantityUnit,
        isGuaranteed: item.isGuaranteed,
        vestingYears: plain(item.details?.vestingYears),
        cliffMonths: plain(item.details?.cliffMonths),
        shares: plain(item.details?.shares),
        strikePrice: unscaled(item.details?.strikePrice ?? null),
        notes: item.notes ?? '',
    }
}

export function compensationDraftOf(
    pkg: (Omit<NewCompensation, 'items'> & { items: ItemIn[] }) | null,
    /** A new package's currency: the user's, which it saves in anyway. */
    newCurrency: string | null = null,
): CompensationDraft {
    return {
        currency: (pkg ? pkg.currency : newCurrency) ?? '',
        hoursPerWeek: plain(pkg?.hoursPerWeek),
        notes: pkg?.notes ?? '',
        overrideMin: unscaled(pkg?.annualOverrideMin ?? null),
        overrideMax: unscaled(pkg?.annualOverrideMax ?? null),
        items: (pkg?.items ?? []).map(itemDraftOf),
    }
}

/** A draft of `pkg` that saves as a new package, its items without ids. */
export function compensationCopyDraftOf(
    pkg: Parameters<typeof compensationDraftOf>[0],
): CompensationDraft {
    const draft = compensationDraftOf(pkg)
    for (const item of draft.items) item.id = null
    return draft
}

function detailsFromDraft(item: CompensationItemDraft): CompensationItemDetails | null {
    const details: CompensationItemDetails = {}
    if (EQUITY_KINDS.includes(item.kind)) {
        const vestingYears = readFigure(item.vestingYears)
        const cliffMonths = readFigure(item.cliffMonths)
        const shares = scaled(item.shares, 1)
        const strikePrice = scaled(item.strikePrice, 100)
        if (vestingYears && !Number.isNaN(vestingYears)) details.vestingYears = vestingYears
        if (cliffMonths !== null && !Number.isNaN(cliffMonths)) details.cliffMonths = cliffMonths
        if (shares !== null) details.shares = shares
        if (strikePrice !== null) details.strikePrice = strikePrice
    }
    if (item.measure === 'unlimited' && UNLIMITED_KINDS.includes(item.kind)) {
        details.unlimited = true
    }
    return Object.keys(details).length ? details : null
}

export function itemFromDraft(item: CompensationItemDraft): NewCompensationItem & { id?: string } {
    const amount = item.measure === 'amount'
    const percent = item.measure === 'percent'
    const quantity = item.measure === 'quantity' ? scaled(item.quantity, 1) : null
    const figured = hasFigure(item)
    return {
        ...(item.id ? { id: item.id } : {}),
        category: item.category,
        kind: item.kind.trim(),
        label: orNull(item.label),
        amountMin: amount ? scaled(item.min, 100) : null,
        amountMax: amount ? scaled(item.max, 100) : null,
        period: figured && (amount || percent) ? orNull(item.period) : null,
        percentMin: percent ? scaled(item.min, 100) : null,
        percentMax: percent ? scaled(item.max, 100) : null,
        percentOf: percent && figured ? orNull(item.percentOf) : null,
        quantity,
        quantityUnit: quantity !== null ? orNull(item.quantityUnit) : null,
        isGuaranteed: item.isGuaranteed,
        details: detailsFromDraft(item),
        notes: orNull(item.notes),
    }
}

/**
 * Null when there is nothing to save. Unreadable figures read as null, so the
 * estimate can follow along while the user types; check `compensationDraftProblem`
 * before saving. Returns fresh plain objects, safe for IPC.
 */
export function compensationFromDraft(draft: CompensationDraft): CompensationFromDraft | null {
    const hours = scaled(draft.hoursPerWeek, 1)
    const notes = orNull(draft.notes)
    const override = overrideOf(draft)
    if (!draft.items.length && hours === null && notes === null && !override) return null
    return {
        currency: orNull(draft.currency)?.toUpperCase() ?? null,
        hoursPerWeek: hours,
        notes,
        annualOverrideMin: override?.min ?? null,
        annualOverrideMax: override?.max ?? null,
        items: draft.items.map(itemFromDraft),
    }
}

// ---- problems ----

export function currencyProblem(text: string): string | null {
    const code = text.trim().toUpperCase()
    return code && !isValidCurrency(code) ? t('drafts.compensationDraft.currencyInvalid') : null
}

export function hoursProblem(text: string): string | null {
    const hours = readFigure(text)
    return hours !== null && !isValidHoursPerWeek(hours)
        ? t('drafts.compensationDraft.hoursInvalid', { max: MAX_HOURS_PER_WEEK })
        : null
}

export function itemName(item: CompensationItemDraft): string {
    const known = [...PAY_KINDS, ...BENEFIT_KINDS].find((k) => k.value === item.kind)
    return item.label.trim() || known?.label || item.kind
}

/** Why the item can't be saved, or null. */
export function compensationItemProblem(item: CompensationItemDraft): string | null {
    if (!item.kind.trim()) return t('drafts.compensationDraft.kindRequired')
    const notNumber = (text: string) => Number.isNaN(readFigure(text))
    if (item.measure === 'amount' || item.measure === 'percent') {
        const bad = [item.min, item.max].find(notNumber)
        if (bad !== undefined)
            return t('drafts.compensationDraft.notANumber', { value: bad.trim() })
        const min = readFigure(item.min)
        const max = readFigure(item.max)
        if (min !== null && max !== null && min > max)
            return t('drafts.compensationDraft.lowAboveHigh')
    }
    if (item.measure === 'quantity') {
        const n = readFigure(item.quantity)
        if (n !== null && !Number.isInteger(n)) return t('drafts.compensationDraft.wholeNumber')
    }
    if (EQUITY_KINDS.includes(item.kind)) {
        const bad = [item.vestingYears, item.cliffMonths, item.shares, item.strikePrice].find(
            notNumber,
        )
        if (bad !== undefined)
            return t('drafts.compensationDraft.notANumber', { value: bad.trim() })
    }
    return null
}

/** The typed yearly range in hundredths. One end alone stands for both. */
function overrideOf(draft: CompensationDraft): MoneyRange | null {
    const min = scaled(draft.overrideMin, 100)
    const max = scaled(draft.overrideMax, 100)
    if (min === null && max === null) return null
    return { min: min ?? max!, max: max ?? min! }
}

export function overrideProblem(draft: CompensationDraft): string | null {
    const bad = [draft.overrideMin, draft.overrideMax].find((text) =>
        Number.isNaN(readFigure(text)),
    )
    if (bad !== undefined) return t('drafts.compensationDraft.notANumber', { value: bad.trim() })
    const min = readFigure(draft.overrideMin)
    const max = readFigure(draft.overrideMax)
    if (min !== null && max !== null && min > max) return t('drafts.compensationDraft.lowAboveHigh')
    return null
}

export function compensationDraftProblem(draft: CompensationDraft): string | null {
    const currency = currencyProblem(draft.currency)
    if (currency) return t('drafts.compensationDraft.currencyProblem', { problem: currency })
    const hours = hoursProblem(draft.hoursPerWeek)
    if (hours) return t('drafts.compensationDraft.hoursProblem', { problem: hours })
    const override = overrideProblem(draft)
    if (override) return t('drafts.compensationDraft.overrideProblem', { problem: override })
    for (const item of draft.items) {
        const problem = compensationItemProblem(item)
        if (problem)
            return t('drafts.compensationDraft.itemProblem', { item: itemName(item), problem })
    }
    return null
}
