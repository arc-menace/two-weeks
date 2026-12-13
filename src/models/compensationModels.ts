import type { DbModel, Open } from './modelAbstractions'

export type CompensationCategory = 'pay' | 'benefit'

/** Kind-specific extras. Every field is optional; unknown keys are dropped on read. */
export interface CompensationItemDetails {
    /** Equity: a grant stated as a total is spread over this many years. */
    vestingYears?: number
    cliffMonths?: number
    shares?: number
    /** Options, in hundredths. */
    strikePrice?: number
    /** PTO with no fixed count. */
    unlimited?: boolean
}

/**
 * One pay stream or benefit. Money is integer hundredths of the package
 * currency, percents are basis points. Open text fields suggest the values in
 * shared/compensation.ts but accept any string. Read without stamps: nothing reads
 * them, and every package in the tracker read carries several items (sc-731).
 */
export interface CompensationItem {
    id: string
    category: CompensationCategory
    kind: Open<
        | 'base'
        | 'bonus'
        | 'signOn'
        | 'equity'
        | 'commission'
        | 'tips'
        | 'overtime'
        | 'retirementMatch'
        | 'stipend'
        | 'relocation'
        | 'health'
        | 'pto'
        | 'parentalLeave'
        | 'hsa'
    >
    label: string | null
    amountMin: number | null
    amountMax: number | null
    period: Open<'hour' | 'day' | 'week' | 'month' | 'year' | 'oneTime'> | null
    percentMin: number | null
    percentMax: number | null
    percentOf: Open<'base' | 'revenue' | 'premium'> | null
    quantity: number | null
    quantityUnit: string | null
    /** False for variable pay, which counts toward expected but not the floor. */
    isGuaranteed: boolean
    details: CompensationItemDetails | null
    notes: string | null
}

export type NewCompensationItem = Omit<CompensationItem, 'id'>

/**
 * What something pays. Holds no reference to what it describes: a listing and
 * a timeline event each point at their own package. A read only holds live ones,
 * so it carries no `objectDeleted`; the other stamps date the listing's pay for
 * `lastUpdated` and an open draft (sc-731).
 */
export interface Compensation extends DbModel {
    /** ISO 4217. */
    currency: string | null
    hoursPerWeek: number | null
    notes: string | null
    /** The user's yearly range, in hundredths, set together. Replaces the calculated one. */
    annualOverrideMin: number | null
    annualOverrideMax: number | null
    /** Cached `expectedAnnual()`, in hundredths. Written by the handler only. */
    estimatedAnnualMin: number | null
    estimatedAnnualMax: number | null
    /** In display order. */
    items: CompensationItem[]
}

/** A package is written whole, its items nested. Their order becomes the display order. */
export type NewCompensation = Omit<
    Compensation,
    'id' | 'objectCreated' | 'objectUpdated' | 'items' | 'estimatedAnnualMin' | 'estimatedAnnualMax'
> & { items: NewCompensationItem[] }

/** Items with an id are updated, ones without are added, and live ones left out are deleted. */
export type CompensationUpdate = Omit<NewCompensation, 'items'> & {
    id: string
    items: (NewCompensationItem & { id?: string })[]
}

/** Goes over the package the owner holds, else a new one; null removes it. */
export type PayWrite = Omit<CompensationUpdate, 'id'> | null

/** The slot a package hangs off: a listing's stated pay, or a step's offer. `fromCompany`
 *  sets the step's offer-or-counter flag as it relinks; left out, the flag stays. */
export type PaySlot = { listingId: string } | { stepId: string; fromCompany?: boolean }

/** An owner saved with its pay, and the package the save deleted, for the undo. */
export interface PaySaved<T> {
    owner: T
    removedCompensationId: string | null
}
