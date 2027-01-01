// Pros and cons: weights, the auto rules' conditions, and evaluating them
// against an application.
//
// Same import rules as ipcContract.ts: no electron, no node, no drizzle.
import { formatNumber, t } from '../i18n'
import type { ApplicationProCon, Company, JobListing, ProConRule, ProConSide } from '../models'
import { formatRating, isValidRating } from './companyRating'
import { BENEFIT_KINDS, PAY_KINDS, formatMoney, summaryCompensation } from './compensation'
import { EMPLOYMENT_TYPES, ENGAGEMENT_TYPES, MAX_ONSITE_DAYS, WORKPLACE_TYPES } from './jobListing'
import { option } from './labels'

export const PRO_CON_SIDES = ['pro', 'con'] as const satisfies ProConSide[]

export const MIN_WEIGHT = 1
export const MAX_WEIGHT = 5
export const DEFAULT_WEIGHT = 3

export function isValidWeight(value: number): boolean {
    return Number.isInteger(value) && value >= MIN_WEIGHT && value <= MAX_WEIGHT
}

// ---- conditions ----

/**
 * What an auto rule tests. Missing data never matches: a listing that states
 * no pay is neither over nor under a threshold. The exception is `noBenefits`,
 * which is about the listing saying nothing.
 */
export type ProConCondition =
    /** Hundredths a year, against the summary package's cached yearly max. */
    | { type: 'payAtLeast'; amount: number }
    | { type: 'payBelow'; amount: number }
    /** Any pay or benefit kind in the summary package. */
    | { type: 'hasItem'; kind: string }
    | { type: 'unlimitedPto' }
    | { type: 'noBenefits' }
    | { type: 'workplaceIs'; value: string }
    | { type: 'engagementIs'; value: string }
    | { type: 'employmentIs'; value: string }
    | { type: 'onsiteDaysAtLeast'; days: number }
    /** Tenths, against the company's review rating. */
    | { type: 'ratingAtLeast'; rating: number }
    | { type: 'ratingBelow'; rating: number }
    /** Case-insensitive substring of the listing's location. */
    | { type: 'locationContains'; text: string }

export type ProConConditionType = ProConCondition['type']

export const CONDITION_TYPES = [
    option('payAtLeast', 'shared.prosCons.conditionTypes.payAtLeast'),
    option('payBelow', 'shared.prosCons.conditionTypes.payBelow'),
    option('hasItem', 'shared.prosCons.conditionTypes.hasItem'),
    option('unlimitedPto', 'shared.prosCons.conditionTypes.unlimitedPto'),
    option('noBenefits', 'shared.prosCons.conditionTypes.noBenefits'),
    option('workplaceIs', 'shared.prosCons.conditionTypes.workplaceIs'),
    option('engagementIs', 'shared.prosCons.conditionTypes.engagementIs'),
    option('employmentIs', 'shared.prosCons.conditionTypes.employmentIs'),
    option('onsiteDaysAtLeast', 'shared.prosCons.conditionTypes.onsiteDaysAtLeast'),
    option('ratingAtLeast', 'shared.prosCons.conditionTypes.ratingAtLeast'),
    option('ratingBelow', 'shared.prosCons.conditionTypes.ratingBelow'),
    option('locationContains', 'shared.prosCons.conditionTypes.locationContains'),
] as const satisfies readonly { value: ProConConditionType; label: string }[]

export const ITEM_KINDS = [...PAY_KINDS, ...BENEFIT_KINDS]

const labelOf = (list: readonly { value: string; label: string }[], value: string) =>
    list.find((o) => o.value === value)?.label ?? value

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''
const isWhole = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)

/** A condition from untrusted JSON, or null when it isn't one. Unknown keys are dropped. */
export function normalizeCondition(value: unknown): ProConCondition | null {
    if (typeof value !== 'object' || value === null) return null
    const v = value as Record<string, unknown>
    switch (v.type) {
        case 'payAtLeast':
        case 'payBelow':
            return isWhole(v.amount) && v.amount > 0 ? { type: v.type, amount: v.amount } : null
        case 'hasItem':
            return isText(v.kind) ? { type: v.type, kind: v.kind.trim() } : null
        case 'unlimitedPto':
        case 'noBenefits':
            return { type: v.type }
        case 'workplaceIs':
        case 'engagementIs':
        case 'employmentIs':
            return isText(v.value) ? { type: v.type, value: v.value.trim() } : null
        case 'onsiteDaysAtLeast':
            return isWhole(v.days) && v.days >= 1 && v.days <= MAX_ONSITE_DAYS
                ? { type: v.type, days: v.days }
                : null
        case 'ratingAtLeast':
        case 'ratingBelow':
            return isWhole(v.rating) && isValidRating(v.rating)
                ? { type: v.type, rating: v.rating }
                : null
        case 'locationContains':
            return isText(v.text) ? { type: v.type, text: v.text.trim() } : null
        default:
            return null
    }
}

/** What a rule with no title of its own is called; `currency` (from `payCurrencyLabel`) names a pay rule's. */
export function describeCondition(
    condition: ProConCondition,
    currency: string | null = null,
): string {
    switch (condition.type) {
        case 'payAtLeast':
            return t('shared.prosCons.describe.payAtLeast', {
                amount: formatMoney(condition.amount, currency, true),
            })
        case 'payBelow':
            return t('shared.prosCons.describe.payBelow', {
                amount: formatMoney(condition.amount, currency, true),
            })
        case 'hasItem':
            return labelOf(ITEM_KINDS, condition.kind)
        case 'unlimitedPto':
            return t('shared.prosCons.conditionTypes.unlimitedPto')
        case 'noBenefits':
            return t('shared.prosCons.conditionTypes.noBenefits')
        case 'workplaceIs':
            return labelOf(WORKPLACE_TYPES, condition.value)
        case 'engagementIs':
            return labelOf(ENGAGEMENT_TYPES, condition.value)
        case 'employmentIs':
            return labelOf(EMPLOYMENT_TYPES, condition.value)
        case 'onsiteDaysAtLeast':
            return t('shared.prosCons.describe.onsiteDaysAtLeast', { days: condition.days })
        case 'ratingAtLeast':
            return t('shared.prosCons.describe.ratingAtLeast', {
                rating: formatRating(condition.rating),
            })
        case 'ratingBelow':
            return t('shared.prosCons.describe.ratingBelow', {
                rating: formatRating(condition.rating),
            })
        case 'locationContains':
            return t('shared.prosCons.describe.locationContains', { text: condition.text })
    }
}

export function ruleTitle(
    rule: Pick<ProConRule, 'title' | 'condition'>,
    currency: string | null = null,
): string {
    return (
        rule.title?.trim() ||
        (rule.condition
            ? describeCondition(rule.condition, currency)
            : t('shared.prosCons.unreadableRule'))
    )
}

// ---- evaluation ----

export type ProConSubject = {
    tracker: Parameters<typeof summaryCompensation>[0]
    /** The listing's company as the store holds it now; the tracker's copy can be stale. */
    company: Pick<Company, 'reviewsRating'> | null
    autoComplete: boolean
    /** What a pay rule's amount is in, from `payCurrency`. */
    currency: string | null
    /** The currency pay rule titles name, from `payCurrencyLabel`. */
    labelCurrency?: string | null
    now?: Date
}

const summaryOf = (subject: ProConSubject) =>
    summaryCompensation(subject.tracker, subject.autoComplete, subject.now)

/** `pay` is the subject's summary package, for a caller matching many rules to work it out once. */
export function conditionMatches(
    condition: ProConCondition,
    subject: ProConSubject,
    pay = summaryOf(subject),
): boolean {
    const listing: JobListing = subject.tracker.jobListing
    // A rule's amount has no rates to other currencies, so pay in one never matches.
    const sameCurrency = pay?.compensation.currency === subject.currency
    const yearly = sameCurrency ? (pay?.compensation.estimatedAnnualMax ?? null) : null
    // Benefits are read off every package: an offer often restates only the pay.
    const items = [pay?.compensation, listing.compensation].flatMap((pkg) => pkg?.items ?? [])
    const rating = subject.company?.reviewsRating ?? null

    switch (condition.type) {
        case 'payAtLeast':
            return yearly !== null && yearly >= condition.amount
        case 'payBelow':
            return yearly !== null && yearly < condition.amount
        case 'hasItem':
            return items.some((i) => i.kind === condition.kind)
        case 'unlimitedPto':
            return items.some((i) => i.kind === 'pto' && i.details?.unlimited === true)
        case 'noBenefits':
            return !items.some((i) => i.category === 'benefit')
        case 'workplaceIs':
            return listing.workplaceType === condition.value
        case 'engagementIs':
            return listing.engagementType === condition.value
        case 'employmentIs':
            return listing.employmentType === condition.value
        case 'onsiteDaysAtLeast': {
            const days = onsiteDays(listing)
            return days !== null && days >= condition.days
        }
        case 'ratingAtLeast':
            return rating !== null && rating >= condition.rating
        case 'ratingBelow':
            return rating !== null && rating < condition.rating
        case 'locationContains':
            return !!listing.location?.toLowerCase().includes(condition.text.toLowerCase())
    }
}

/** Onsite reads as a five-day week and remote as none; hybrid needs its stated count. */
function onsiteDays(listing: JobListing): number | null {
    if (listing.workplaceType === 'onsite') return 5
    if (listing.workplaceType === 'remote') return 0
    return listing.workplaceType === 'hybrid' ? listing.onsiteDaysPerWeek : null
}

/** One row of the list, whether the user wrote it or a rule did. */
export type ProConEntry = {
    key: string
    side: ProConSide
    title: string
    notes: string | null
    weight: number
    /** The item when the user wrote it, null when a rule matched. */
    item: ApplicationProCon | null
}

function matchedRules(rules: readonly ProConRule[], subject: ProConSubject): ProConRule[] {
    const pay = summaryOf(subject)
    return rules.filter((r) => r.condition && conditionMatches(r.condition, subject, pay))
}

export function prosConsFor(
    items: readonly ApplicationProCon[],
    rules: readonly ProConRule[],
    subject: ProConSubject,
): ProConEntry[] {
    const auto: ProConEntry[] = matchedRules(rules, subject).map((r) => ({
        key: `rule:${r.id}`,
        side: r.side,
        title: ruleTitle(r, subject.labelCurrency ?? null),
        notes: null,
        weight: r.weight,
        item: null,
    }))
    const manual: ProConEntry[] = items.map((i) => ({
        key: i.id,
        side: i.side,
        title: i.title,
        notes: i.notes,
        weight: i.weight,
        item: i,
    }))
    // Heaviest first; a tie keeps the user's own items ahead of the rules'.
    return [...manual, ...auto].sort((a, b) => b.weight - a.weight)
}

type Weighed = readonly Pick<ProConEntry, 'side' | 'weight'>[]

/** `prosConsFor` for a count or a score: no titles, which cost a message and a money format per matched rule. */
export function prosConsWeighed(
    items: readonly ApplicationProCon[],
    rules: readonly ProConRule[],
    subject: ProConSubject,
): Weighed {
    return [...items, ...matchedRules(rules, subject)]
}

/** How many entries each side has. */
export function proConCounts(entries: Weighed): { pros: number; cons: number } {
    const pros = entries.filter((e) => e.side === 'pro').length
    return { pros, cons: entries.length - pros }
}

/** Pros add their weight, cons subtract theirs. */
export function proConScore(entries: Weighed): number {
    return entries.reduce((sum, e) => sum + (e.side === 'pro' ? e.weight : -e.weight), 0)
}

export const signedScore = (n: number) =>
    n > 0 ? `+${formatNumber(n)}` : n < 0 ? `−${formatNumber(-n)}` : formatNumber(0)
