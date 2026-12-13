// Shorthand for the packages in the seed, so a listing's pay reads like the posting.
import { blankCompensationItem as item } from '../../shared/compensation'
import type { NewCompensation, NewCompensationItem } from '../../models'

/** Dollars in, hundredths out. */
export const usd = (dollars: number) => Math.round(dollars * 100)
/** Percent in, basis points out. */
const bp = (percent: number) => Math.round(percent * 100)

function usdPackage(
    items: NewCompensationItem[],
    hoursPerWeek: number | null = null,
): NewCompensation {
    return {
        currency: 'USD',
        hoursPerWeek,
        notes: null,
        annualOverrideMin: null,
        annualOverrideMax: null,
        items,
    }
}

export function yearly(min: number, max: number | null, ...extras: NewCompensationItem[]) {
    return usdPackage([
        item('pay', 'base', { amountMin: usd(min), amountMax: max && usd(max), period: 'year' }),
        ...extras,
    ])
}

export function hourly(
    min: number,
    max: number | null,
    hoursPerWeek: number,
    ...extras: NewCompensationItem[]
) {
    return usdPackage(
        [
            item('pay', 'base', {
                amountMin: usd(min),
                amountMax: max && usd(max),
                period: 'hour',
            }),
            ...extras,
        ],
        hoursPerWeek,
    )
}

/** Travel contracts quote a weekly gross. */
export function weekly(amount: number, hoursPerWeek: number, ...extras: NewCompensationItem[]) {
    return usdPackage(
        [item('pay', 'base', { amountMin: usd(amount), period: 'week' }), ...extras],
        hoursPerWeek,
    )
}

export const bonus = (min: number, max = min) =>
    item('pay', 'bonus', {
        percentMin: bp(min),
        percentMax: bp(max),
        percentOf: 'base',
        isGuaranteed: false,
    })

export const signOn = (dollars: number) =>
    item('pay', 'signOn', { amountMin: usd(dollars), period: 'oneTime' })

export const relocation = (dollars: number) =>
    item('pay', 'relocation', { amountMin: usd(dollars), period: 'oneTime' })

/** A grant stated as a total, vesting over `years`. */
export const equity = (total: number, years = 4) =>
    item('pay', 'equity', {
        amountMin: usd(total),
        period: 'oneTime',
        isGuaranteed: false,
        details: { vestingYears: years },
    })

/** Equity mentioned with no number. */
export const someEquity = () => item('pay', 'equity', { isGuaranteed: false })

export const match = (percent: number) =>
    item('pay', 'retirementMatch', {
        percentMin: bp(percent),
        percentMax: bp(percent),
        percentOf: 'base',
    })

/** An open kind: nothing in the known list is a shift differential. */
export const differential = (label: string, dollars: number) =>
    item('pay', 'shiftDifferential', { label, amountMin: usd(dollars), period: 'hour' })

export const stipend = (label: string, dollars: number, period: 'week' | 'month' | 'year') =>
    item('pay', 'stipend', { label, amountMin: usd(dollars), period })

export const benefit = (kind: string) => item('benefit', kind)

export const pto = (days: number) =>
    item('benefit', 'pto', { quantity: days, quantityUnit: 'days' })
