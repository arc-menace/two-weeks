import { describe, expect, it } from 'vitest'
import { tm } from '../../src/i18n'
import type { ApplicationTrackerStatus, Compensation, JobListing } from '../../src/models'
import {
    annualOverrideError,
    blankCompensationItem as item,
    compensationItemError,
    estimateCompensation,
    expectedAnnual,
    formatMoney,
    formatMoneyRange,
    hasStatedPay,
    isValidHoursPerWeek,
    normalizeItemDetails,
    payHeadline,
    payHistory,
    priorPackage,
    summaryCompensation,
    yearlyLine,
} from '../../src/shared/compensation'

const usd = (dollars: number) => dollars * 100

describe('estimateCompensation', () => {
    it('multiplies hourly pay by the hours a week, 52 weeks a year', () => {
        const estimate = estimateCompensation({
            hoursPerWeek: 30,
            items: [
                item('pay', 'base', { amountMin: usd(20), amountMax: usd(25), period: 'hour' }),
            ],
        })
        expect(estimate.expected).toEqual({ min: usd(20 * 30 * 52), max: usd(25 * 30 * 52) })
        expect(estimate.warnings).toEqual([])
    })

    it('assumes 40 hours for hourly pay with none given, and says so', () => {
        const estimate = estimateCompensation({
            hoursPerWeek: null,
            items: [item('pay', 'base', { amountMin: usd(20), period: 'hour' })],
        })
        expect(estimate.expected).toEqual({ min: usd(41600), max: usd(41600) })
        expect(estimate.warnings).toEqual(['Assumes 40 hours a week for hourly pay'])
    })

    it('resolves a percent of base against the base range', () => {
        const estimate = estimateCompensation({
            hoursPerWeek: null,
            items: [
                item('pay', 'base', {
                    amountMin: usd(100000),
                    amountMax: usd(120000),
                    period: 'year',
                }),
                item('pay', 'bonus', { percentMin: 1000, percentMax: 1500, percentOf: 'base' }),
            ],
        })
        expect(estimate.expected).toEqual({ min: usd(110000), max: usd(138000) })
    })

    it('keeps one-time pay out of the yearly figures', () => {
        const estimate = estimateCompensation({
            hoursPerWeek: null,
            items: [
                item('pay', 'base', { amountMin: usd(100000), period: 'year' }),
                item('pay', 'signOn', { amountMin: usd(10000), period: 'oneTime' }),
                item('pay', 'relocation', {
                    percentMin: 500,
                    percentOf: 'base',
                    period: 'oneTime',
                }),
            ],
        })
        expect(estimate.expected).toEqual({ min: usd(100000), max: usd(100000) })
        expect(estimate.oneTime).toEqual({ min: usd(15000), max: usd(15000) })
    })

    it('spreads an equity grant over its vesting years', () => {
        const estimate = estimateCompensation({
            hoursPerWeek: null,
            items: [
                item('pay', 'equity', {
                    amountMin: usd(200000),
                    period: 'oneTime',
                    details: { vestingYears: 4 },
                }),
            ],
        })
        expect(estimate.expected).toEqual({ min: usd(50000), max: usd(50000) })
        expect(estimate.oneTime).toBeNull()
    })

    it('counts variable pay toward expected but not the floor', () => {
        const estimate = estimateCompensation({
            hoursPerWeek: 40,
            items: [
                item('pay', 'base', { amountMin: usd(15), period: 'hour' }),
                item('pay', 'tips', { amountMin: usd(5), period: 'hour', isGuaranteed: false }),
            ],
        })
        expect(estimate.floor).toEqual({ min: usd(31200), max: usd(31200) })
        expect(estimate.expected).toEqual({ min: usd(41600), max: usd(41600) })
    })

    it('counts commission on unknown revenue as nothing, with a warning', () => {
        const estimate = estimateCompensation({
            hoursPerWeek: null,
            items: [
                item('pay', 'base', { amountMin: usd(50000), period: 'year' }),
                item('pay', 'commission', {
                    percentMin: 500,
                    percentOf: 'revenue',
                    isGuaranteed: false,
                }),
            ],
        })
        expect(estimate.expected).toEqual({ min: usd(50000), max: usd(50000) })
        expect(estimate.warnings).toEqual(["Commission is a percent of revenue, which isn't known"])
    })

    it('reports benefits apart from pay', () => {
        const estimate = estimateCompensation({
            hoursPerWeek: null,
            items: [
                item('pay', 'base', { amountMin: usd(80000), period: 'year' }),
                item('benefit', 'hsa', { amountMin: usd(1000), period: 'year' }),
                item('benefit', 'pto', { quantity: 20, quantityUnit: 'days' }),
            ],
        })
        expect(estimate.expected).toEqual({ min: usd(80000), max: usd(80000) })
        expect(estimate.benefits).toEqual({ min: usd(1000), max: usd(1000) })
        expect(estimate.warnings).toEqual([])
    })
})

describe('expectedAnnual', () => {
    const items = [item('pay', 'base', { amountMin: usd(80000), period: 'year' })]

    it('is the estimate without an override', () => {
        expect(expectedAnnual({ hoursPerWeek: null, items })).toEqual({
            min: usd(80000),
            max: usd(80000),
        })
    })

    it('is the override when set', () => {
        const pkg = { hoursPerWeek: null, items, annualOverrideMin: 1, annualOverrideMax: 2 }
        expect(expectedAnnual(pkg)).toEqual({ min: 1, max: 2 })
    })
})

describe('annualOverrideError', () => {
    it.each([
        [null, null],
        [0, 0],
        [100, 200],
    ])('accepts %s to %s', (min, max) => {
        expect(annualOverrideError(min, max)).toBeNull()
    })

    it.each([
        [100, null],
        [null, 100],
        [200, 100],
        [-1, 100],
        [1.5, 100],
    ])('refuses %s to %s', (min, max) => {
        expect(annualOverrideError(min, max)).not.toBeNull()
    })
})

// Shared by the summary, history and prior-package tests.
const NOW = new Date(2026, 9, 14, 12)
const day = (offset: number) => new Date(NOW.getTime() + offset * 86_400_000)

function pkg(base: number | null): Compensation {
    return {
        id: crypto.randomUUID(),
        objectCreated: NOW,
        objectUpdated: null,
        currency: 'USD',
        hoursPerWeek: null,
        notes: null,
        annualOverrideMin: null,
        annualOverrideMax: null,
        estimatedAnnualMin: null,
        estimatedAnnualMax: null,
        items:
            base === null
                ? []
                : [
                      {
                          ...item('pay', 'base', { amountMin: base, period: 'year' }),
                          id: crypto.randomUUID(),
                      },
                  ],
    }
}

function event(
    compensation: Compensation,
    eventDate: Date,
    extra: Partial<ApplicationTrackerStatus> = {},
): ApplicationTrackerStatus {
    return {
        id: crypto.randomUUID(),
        objectCreated: NOW,
        position: 'a0',
        status: 'Offer Received',
        title: null,
        eventDate,
        eventHasTime: false,
        eventDateSetAt: null,
        durationMinutes: null,
        location: null,
        contactMethod: null,
        completed: null,
        icon: null,
        color: null,
        kind: 'offer',
        compensation,
        compensationFromCompany: true,
        ...extra,
    }
}

function tracker(statuses: ApplicationTrackerStatus[], listing: Pick<JobListing, 'compensation'>) {
    return { statuses, jobListing: listing as JobListing }
}

describe('summaryCompensation', () => {
    const listed = pkg(1)
    const both = { compensation: listed }

    it('prefers a company offer to the listing', () => {
        const offer = pkg(3)
        const summary = summaryCompensation(tracker([event(offer, day(-1))], both), true, NOW)
        expect(summary).toEqual({ compensation: offer, source: 'offer' })
    })

    it('falls back to the listing', () => {
        expect(summaryCompensation(tracker([], both), true, NOW)).toEqual({
            compensation: listed,
            source: 'listing',
        })
    })

    it('counts a listing package that has only a yearly override', () => {
        const yours = { ...pkg(null), annualOverrideMin: 100, annualOverrideMax: 200 }
        const summary = summaryCompensation(tracker([], { compensation: yours }), true, NOW)
        expect(summary).toEqual({ compensation: yours, source: 'listing' })
    })

    it('skips a counter and uses the earlier company offer', () => {
        const offer = pkg(3)
        const counter = event(pkg(4), day(-1), { compensationFromCompany: false })
        const summary = summaryCompensation(
            tracker([event(offer, day(-5)), counter], both),
            true,
            NOW,
        )
        expect(summary?.compensation).toBe(offer)
    })

    it('ignores an offer that has not happened yet', () => {
        const summary = summaryCompensation(tracker([event(pkg(3), day(3))], both), true, NOW)
        expect(summary?.source).toBe('listing')
    })

    it('ignores a past offer not marked done when auto-complete is off', () => {
        const summary = summaryCompensation(tracker([event(pkg(3), day(-3))], both), false, NOW)
        expect(summary?.source).toBe('listing')
    })

    it('takes the newest of several offers', () => {
        const revised = pkg(5)
        const summary = summaryCompensation(
            tracker([event(revised, day(-1)), event(pkg(3), day(-6))], both),
            true,
            NOW,
        )
        expect(summary?.compensation).toBe(revised)
    })

    it('falls through a package with no pay figures', () => {
        const summary = summaryCompensation(
            tracker([event(pkg(null), day(-1))], { compensation: listed }),
            true,
            NOW,
        )
        expect(summary).toEqual({ compensation: listed, source: 'listing' })
    })

    it('is null with no pay anywhere', () => {
        expect(summaryCompensation(tracker([], { compensation: null }), true, NOW)).toBeNull()
    })
})

describe('payHistory', () => {
    it('lists the listing, then each event with pay in timeline order', () => {
        const listed = pkg(1)
        const offer = event(pkg(3), day(-5), { id: 'offer', position: 'a0' })
        const counter = event(pkg(4), day(-2), {
            id: 'counter',
            title: 'My ask',
            position: 'a2',
            compensationFromCompany: false,
        })
        const noPay = event(pkg(0), day(-3), { id: 'call', position: 'a1', compensation: null })
        const history = payHistory(tracker([counter, noPay, offer], { compensation: listed }))
        expect(history.map((s) => [s.id, s.label, s.source])).toEqual([
            [null, 'Listed', 'listing'],
            ['offer', 'Offer Received', 'offer'],
            ['counter', 'My ask', 'counter'],
        ])
    })

    it('leaves the listing out when it states no package', () => {
        const history = payHistory(tracker([event(pkg(3), day(-1))], { compensation: null }))
        expect(history.map((s) => s.source)).toEqual(['offer'])
    })
})

describe('priorPackage', () => {
    const listed = pkg(1)
    const offer = event(pkg(3), day(-5), { id: 'offer', position: 'a0' })
    const call = event(pkg(0), day(-3), { id: 'call', position: 'a1', compensation: null })
    const later = event(pkg(5), day(-1), { id: 'later', position: 'a2' })

    it('takes the closest earlier package on the timeline', () => {
        expect(priorPackage([later, call, offer], 'call', listed)).toBe(offer.compensation)
    })

    it("falls back to the listing's when nothing earlier has pay", () => {
        expect(priorPackage([later, offer], 'offer', listed)).toBe(listed)
    })

    it('is null with no pay before it and none listed', () => {
        expect(priorPackage([offer], 'offer', null)).toBeNull()
    })
})

// Output follows the machine's locale, so expectations are built with Intl too.
const plain = { minimumFractionDigits: 0, maximumFractionDigits: 2 }
const compact = { notation: 'compact', maximumFractionDigits: 1 } as const
const intl = (dollars: number, options: Intl.NumberFormatOptions, currency?: string) =>
    new Intl.NumberFormat(
        undefined,
        currency ? { ...options, style: 'currency', currency } : options,
    ).format(dollars)

describe('formatMoney', () => {
    it('gives up to two decimals unless asked for compact', () => {
        expect(formatMoney(usd(1234.5), 'USD')).toBe(intl(1234.5, plain, 'USD'))
        expect(formatMoney(usd(120_000), 'USD', true)).toBe(intl(120_000, compact, 'USD'))
        expect(formatMoney(usd(120_000), 'USD', true)).not.toBe(intl(120_000, plain, 'USD'))
    })

    it('shows a bare number with no currency', () => {
        expect(formatMoney(usd(12.5), null)).toBe(intl(12.5, plain))
    })

    it('shows the number, then the code, for a code Intl refuses', () => {
        expect(formatMoney(usd(12.5), 'XX')).toBe(`${intl(12.5, plain)} XX`)
    })
})

describe('formatMoneyRange', () => {
    it('shows one figure when both ends match', () => {
        expect(formatMoneyRange({ min: usd(50), max: usd(50) }, 'USD')).toBe(intl(50, plain, 'USD'))
    })

    it('joins two ends with a dash', () => {
        expect(formatMoneyRange({ min: usd(50), max: usd(60) }, 'USD')).toBe(
            `${intl(50, plain, 'USD')}–${intl(60, plain, 'USD')}`,
        )
    })
})

describe('payHeadline', () => {
    type Fields = Parameters<typeof item>[2]
    const row = (category: 'pay' | 'benefit', kind: string, fields: Fields) => ({
        ...item(category, kind, fields),
        id: crypto.randomUUID(),
    })
    const yearlyBase = row('pay', 'base', {
        amountMin: usd(120_000),
        amountMax: usd(150_000),
        period: 'year',
    })
    const cachedTotal = { estimatedAnnualMin: usd(104_000), estimatedAnnualMax: usd(104_000) }
    const total = `~${intl(104_000, compact, 'USD')}/yr`

    it('shows a yearly base alone, compact, with no total', () => {
        const pay = { ...pkg(null), ...cachedTotal, items: [yearlyBase] }
        expect(payHeadline(pay)).toEqual({
            base: `${intl(120_000, compact, 'USD')}–${intl(150_000, compact, 'USD')}/yr`,
            total: null,
        })
    })

    it('shows the total beside a yearly base when there is other pay', () => {
        const bonus = row('pay', 'bonus', { amountMin: usd(10_000), period: 'year' })
        const pay = { ...pkg(null), ...cachedTotal, items: [yearlyBase, bonus] }
        expect(payHeadline(pay).total).toBe(total)
    })

    it('shows the total beside a yearly base when the user set one', () => {
        const pay = {
            ...pkg(null),
            ...cachedTotal,
            annualOverrideMin: usd(104_000),
            annualOverrideMax: usd(104_000),
            items: [yearlyBase],
        }
        expect(payHeadline(pay).total).toBe(total)
    })

    it('does not count a benefit with a cash value as more pay', () => {
        const hsa = row('benefit', 'hsa', { amountMin: usd(1_000), period: 'year' })
        const pay = { ...pkg(null), ...cachedTotal, items: [yearlyBase, hsa] }
        expect(payHeadline(pay).total).toBeNull()
    })

    it('shows an hourly base in full, with the total', () => {
        const hourly = row('pay', 'base', { amountMin: usd(50.25), period: 'hour' })
        const pay = { ...pkg(null), ...cachedTotal, items: [hourly] }
        expect(payHeadline(pay)).toEqual({ base: `${intl(50.25, plain, 'USD')}/hr`, total })
    })

    it('gives a base with no period no suffix', () => {
        const pay = { ...pkg(null), items: [row('pay', 'base', { amountMin: usd(50) })] }
        expect(payHeadline(pay).base).toBe(intl(50, plain, 'USD'))
    })

    it('skips base rows with no amount, and benefits named base', () => {
        const pay = {
            ...pkg(null),
            items: [
                row('benefit', 'base', { amountMin: usd(1), period: 'year' }),
                row('pay', 'base', { percentMin: 1000, period: 'year' }),
                row('pay', 'base', { amountMin: usd(50), period: 'hour' }),
            ],
        }
        expect(payHeadline(pay).base).toBe(`${intl(50, plain, 'USD')}/hr`)
    })

    it('with no base, shows only the total', () => {
        const bonus = row('pay', 'bonus', { amountMin: usd(10_000), period: 'year' })
        const pay = { ...pkg(null), ...cachedTotal, items: [bonus] }
        expect(payHeadline(pay)).toEqual({ base: null, total })
    })

    it('with no pay rows, still shows a set total', () => {
        expect(payHeadline({ ...pkg(null), ...cachedTotal })).toEqual({ base: null, total })
    })

    it('has no yearly line without a cached estimate', () => {
        expect(yearlyLine(pkg(null))).toBeNull()
    })
})

describe('isValidHoursPerWeek', () => {
    it.each([1, 40, 168])('accepts %s', (hours) => {
        expect(isValidHoursPerWeek(hours)).toBe(true)
    })

    it.each([0, 169, 1.5])('refuses %s', (hours) => {
        expect(isValidHoursPerWeek(hours)).toBe(false)
    })
})

describe('compensationItemError', () => {
    it('accepts a valid item', () => {
        expect(
            compensationItemError(item('pay', 'base', { amountMin: 1, amountMax: 2, quantity: 0 })),
        ).toBeNull()
    })

    it.each([
        [item('perk' as 'pay', 'base'), "'perk' is not a compensation category"],
        [item('pay', '  '), 'a compensation item needs a kind'],
        [item('pay', 5 as unknown as string), 'a compensation item needs a kind'],
        [item('pay', 'equity', { quantity: -1 }), 'quantity -1 must be a whole number, 0 or more'],
        [
            item('pay', 'equity', { quantity: 1.5 }),
            'quantity 1.5 must be a whole number, 0 or more',
        ],
        [
            item('pay', 'bonus', { percentMin: 20, percentMax: 10 }),
            'percent min 20 is above max 10',
        ],
    ])('refuses %o', (bad, message) => {
        expect(tm(compensationItemError(bad)!)).toBe(message)
    })
})

describe('annualOverrideError messages', () => {
    it('names a bad end', () => {
        expect(tm(annualOverrideError(-1, 100)!)).toBe(
            'yearly override -1 must be a whole number, 0 or more',
        )
    })
})

describe('normalizeItemDetails', () => {
    it.each(['4 years', null, [4], 4])('reads %o as null', (value) => {
        expect(normalizeItemDetails(value)).toBeNull()
    })

    it('keeps known keys with the right types, 0 included', () => {
        expect(
            normalizeItemDetails({
                vestingYears: 4,
                cliffMonths: 0,
                shares: -1,
                strikePrice: Number.NaN,
                unlimited: false,
                other: 1,
            }),
        ).toEqual({ vestingYears: 4, cliffMonths: 0, unlimited: false })
    })

    it('is null when nothing is kept', () => {
        expect(
            normalizeItemDetails({ shares: '10', strikePrice: Infinity, unlimited: 'yes' }),
        ).toBeNull()
    })
})

describe('estimateCompensation details', () => {
    const base = item('pay', 'base', { amountMin: usd(100_000), period: 'year' })

    it('counts a day rate over 260 working days', () => {
        const day = item('pay', 'base', { amountMin: usd(200), period: 'day' })
        expect(estimateCompensation({ hoursPerWeek: null, items: [day] }).expected).toEqual({
            min: usd(52_000),
            max: usd(52_000),
        })
    })

    it('warns about pay with no period and counts nothing for it', () => {
        const est = estimateCompensation({
            hoursPerWeek: null,
            items: [item('pay', 'base', { amountMin: usd(100) })],
        })
        expect(est.expected).toBeNull()
        expect(est.warnings).toEqual(['Base pay has no period to annualize by'])
    })

    it('names pay with no amount by its label, else its kind', () => {
        const est = estimateCompensation({
            hoursPerWeek: null,
            items: [
                item('pay', 'bonus'),
                item('pay', 'bonus', { label: '  ' }),
                item('pay', 'bonus', { label: ' Retention ' }),
                item('pay', 'perks'),
            ],
        })
        expect(est.warnings).toEqual([
            'Bonus has no amount',
            'Bonus has no amount',
            'Retention has no amount',
            'perks has no amount',
        ])
    })

    it('resolves a percent against base pay only, taking no percentOf as base', () => {
        const bonus = item('pay', 'bonus', { amountMin: usd(10_000), period: 'year' })
        const share = item('pay', 'bonus', { percentMin: 1000, period: 'year' })
        expect(
            estimateCompensation({ hoursPerWeek: null, items: [base, bonus, share] }).expected,
        ).toEqual({ min: usd(120_000), max: usd(120_000) })
    })

    it('warns about a percent of base with no base pay', () => {
        const share = item('pay', 'bonus', { percentMin: 1000, period: 'year' })
        expect(estimateCompensation({ hoursPerWeek: null, items: [share] }).warnings).toEqual([
            'Bonus is a percent of base pay, but there is no base pay',
        ])
    })

    it('counts a percent of base toward the floor only when guaranteed', () => {
        const floorWith = (isGuaranteed: boolean) =>
            estimateCompensation({
                hoursPerWeek: null,
                items: [
                    base,
                    item('pay', 'bonus', { percentMin: 1000, period: 'year', isGuaranteed }),
                ],
            }).floor
        expect(floorWith(true)).toEqual({ min: usd(110_000), max: usd(110_000) })
        expect(floorWith(false)).toEqual({ min: usd(100_000), max: usd(100_000) })
    })

    it('spreads only a one-time equity grant over its vesting years', () => {
        const details = { vestingYears: 4 }
        const est = estimateCompensation({
            hoursPerWeek: null,
            items: [
                item('pay', 'signOn', { amountMin: usd(4_000), period: 'oneTime', details }),
                item('pay', 'equity', { amountMin: usd(4_000), period: 'year', details }),
                item('pay', 'equity', {
                    amountMin: usd(40_000),
                    period: 'oneTime',
                    details,
                    isGuaranteed: false,
                }),
            ],
        })
        expect(est.oneTime).toEqual({ min: usd(4_000), max: usd(4_000) })
        expect(est.expected).toEqual({ min: usd(14_000), max: usd(14_000) })
        expect(est.floor).toEqual({ min: usd(4_000), max: usd(4_000) })
    })

    it('counts a guaranteed equity grant toward the floor', () => {
        const grant = item('pay', 'equity', {
            amountMin: usd(40_000),
            period: 'oneTime',
            details: { vestingYears: 4 },
        })
        expect(estimateCompensation({ hoursPerWeek: null, items: [grant] }).floor).toEqual({
            min: usd(10_000),
            max: usd(10_000),
        })
    })
})

describe('hasStatedPay', () => {
    it('counts pay figures, not benefits or empty pay rows', () => {
        const ofItems = (items: ReturnType<typeof item>[]) => ({ hoursPerWeek: null, items })
        expect(hasStatedPay(ofItems([item('benefit', 'hsa', { amountMin: 1 })]))).toBe(false)
        expect(hasStatedPay(ofItems([item('pay', 'bonus')]))).toBe(false)
        expect(hasStatedPay(ofItems([item('pay', 'bonus', { percentMax: 1 })]))).toBe(true)
    })
})

describe('summaryCompensation order', () => {
    const listed = { compensation: pkg(1) }

    it('takes the newest offer wherever it sits in the list', () => {
        const revised = pkg(5)
        const summary = summaryCompensation(
            tracker([event(pkg(3), day(-6)), event(revised, day(-1))], listed),
            true,
            NOW,
        )
        expect(summary?.compensation).toBe(revised)
    })

    it('takes the later-logged of two offers on the same date', () => {
        const later = pkg(5)
        const summary = summaryCompensation(
            tracker(
                [
                    event(pkg(3), day(-1), { objectCreated: day(-3) }),
                    event(later, day(-1), { objectCreated: day(-2) }),
                ],
                listed,
            ),
            true,
            NOW,
        )
        expect(summary?.compensation).toBe(later)
    })

    it('is null when the listing package states no pay', () => {
        expect(summaryCompensation(tracker([], { compensation: pkg(null) }), true, NOW)).toBeNull()
    })
})

describe('priorPackage for a step not on the timeline', () => {
    it('takes the latest package', () => {
        const offer = event(pkg(3), day(-5), { position: 'a0' })
        const later = event(pkg(5), day(-1), { position: 'a1' })
        expect(priorPackage([later, offer], 'missing', pkg(1))).toBe(later.compensation)
    })
})
