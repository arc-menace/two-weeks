// Pay from structured numbers and from prose. The failure that matters is a
// confident wrong figure: a signing bonus read as salary, a year range read as
// money, a monthly rate read as yearly. Those must come back null.
import { describe, expect, it } from 'vitest'
import {
    basePackage,
    mergeCompensation,
    parsePayText,
    payFromNumbers,
} from '../../../src/main/listing/pay'
import type { NewCompensation, NewCompensationItem } from '../../../src/models'
import { blankCompensationItem as item } from '../../../src/shared/compensation'

const year = (min: number, max: number, currency: string | null = 'USD') => ({
    min,
    max,
    currency,
    period: 'year',
})
const hour = (min: number, max: number, currency: string | null = 'USD') => ({
    min,
    max,
    currency,
    period: 'hour',
})

describe('payFromNumbers', () => {
    it.each([['YEAR'], ['year'], ['Annual Salary:'], ['per-year-salary'], ['annum']])(
        'reads unit %j as yearly',
        (unit) => {
            expect(payFromNumbers(120000, 150000, 'USD', unit)).toEqual(year(120000, 150000))
        },
    )

    it.each([['HOUR'], ['Hourly'], ['per-hour-wage'], ['hr']])(
        'reads unit %j as hourly',
        (unit) => {
            expect(payFromNumbers(40, 55, 'USD', unit)).toEqual(hour(40, 55))
        },
    )

    it.each([
        ['MONTH', 'month'],
        ['per-month-salary', 'month'],
        ['WEEK', 'week'],
        ['weekly', 'week'],
        ['DAY', 'day'],
        ['per-day-wage', 'day'],
    ])('reads unit %j as %s', (unit, period) => {
        expect(payFromNumbers(2000, 3000, 'USD', unit)).toEqual({
            min: 2000,
            max: 3000,
            currency: 'USD',
            period,
        })
    })

    it('rejects one-time pay', () => {
        expect(payFromNumbers(5000, 6000, 'USD', 'one-time')).toBeNull()
    })

    it('infers the period from the size when no unit is given', () => {
        expect(payFromNumbers(30, 45, 'USD', undefined)).toEqual(hour(30, 45))
        expect(payFromNumbers(90000, 110000, 'USD', undefined)).toEqual(year(90000, 110000))
    })

    it('rejects a figure that is neither plausibly hourly nor yearly', () => {
        expect(payFromNumbers(2000, 3000, 'USD', undefined)).toBeNull()
    })

    it.each([
        ['an hourly rate too small', 1, 3, 'HOUR'],
        ['an hourly rate too large', 900, 5000, 'HOUR'],
        ['a salary too small', 500, 900, 'YEAR'],
        ['a monthly rate too small', 100, 300, 'MONTH'],
        ['a weekly rate too large', 60_000, 70_000, 'WEEK'],
        ['a day rate too small', 10, 20, 'DAY'],
    ])('rejects %s', (_case, min, max, unit) => {
        expect(payFromNumbers(min, max, 'USD', unit)).toBeNull()
    })

    it('takes one figure as both ends', () => {
        expect(payFromNumbers(100000, null, 'USD', 'YEAR')).toEqual(year(100000, 100000))
        expect(payFromNumbers(null, 100000, 'USD', 'YEAR')).toEqual(year(100000, 100000))
    })

    it('swaps a reversed range', () => {
        expect(payFromNumbers(150000, 120000, 'USD', 'YEAR')).toEqual(year(120000, 150000))
    })

    it('reads numbers sent as strings', () => {
        expect(payFromNumbers('120000', '150000', 'usd', 'YEAR')).toEqual(year(120000, 150000))
    })

    it('keeps the currency only when it is a three-letter code', () => {
        expect(payFromNumbers(100000, 120000, 'dollars', 'YEAR')).toEqual(
            year(100000, 120000, null),
        )
    })

    it.each([
        [null, null],
        ['abc', 'def'],
        ['abc', 50000],
        [50000, 'abc'],
        [0, 0],
        [-10, 20],
    ])('rejects %j to %j', (min, max) => {
        expect(payFromNumbers(min, max, 'USD', 'YEAR')).toBeNull()
    })

    // A salary-sized one-off would otherwise fall through to the size guess.
    it.each([['one-time'], ['Onetime']])('rejects one-time pay of salary size (%j)', (unit) => {
        expect(payFromNumbers(50000, 60000, 'USD', unit)).toBeNull()
    })

    it('trusts a stated hourly unit over the size', () => {
        expect(payFromNumbers(20000, 30000, 'USD', 'HOUR')).toBeNull()
    })

    it('reads a wage unit as hourly', () => {
        expect(payFromNumbers(20, 25, 'USD', 'wage')).toEqual(hour(20, 25))
    })

    it('guesses from the size when the unit names no period', () => {
        expect(payFromNumbers(90000, 110000, 'USD', 'Salary')).toEqual(year(90000, 110000))
    })

    it.each([
        ['the lowest hourly rate', 5, 'HOUR', hour(5, 5)],
        ['the highest hourly rate', 1000, 'HOUR', hour(1000, 1000)],
        ['the lowest hourly rate, by size', 5, undefined, hour(5, 5)],
        ['the highest hourly rate, by size', 1000, undefined, hour(1000, 1000)],
        ['the lowest salary, by size', 10_000, undefined, year(10_000, 10_000)],
        ['the highest salary', 10_000_000, 'YEAR', year(10_000_000, 10_000_000)],
    ])('accepts %s', (_case, figure, unit, expected) => {
        expect(payFromNumbers(figure, figure, 'USD', unit)).toEqual(expected)
    })

    it('trims and uppercases the currency', () => {
        expect(payFromNumbers(100000, 120000, ' usd ', 'YEAR')).toEqual(year(100000, 120000))
    })
})

describe('parsePayText', () => {
    it.each([
        ['$120,000 - $150,000', year(120000, 150000)],
        ['$120K–$150K', year(120000, 150000)],
        ['$120k to $150k per year', year(120000, 150000)],
        ['$120,000.00/yr - $150,000.00/yr', year(120000, 150000)],
        ['$120,000 - 150,000', year(120000, 150000)],
        ['$140,000 to $220,000 USD', year(140000, 220000)],
        ['92,000 USD - 143,750 USD for Level 3', year(92000, 143750)],
        ['USD 92,000 - 143,750 annually', year(92000, 143750)],
        ['CAD $95,000 - $110,000', year(95000, 110000, 'CAD')],
        ['£45,000 - £55,000', year(45000, 55000, 'GBP')],
        ['€60,000 - €70,000', year(60000, 70000, 'EUR')],
        ['$120.5K - $130K', year(120500, 130000)],
        ['$45/hr', hour(45, 45)],
        ['$45.00 - $55.00 per hour', hour(45, 55)],
        ['$22 an hour', hour(22, 22)],
        ['$30 - $40', hour(30, 40)],
        ['$5,000 - $6,000 per month', { ...year(5000, 6000), period: 'month' }],
        ['$1,500 - $1,800 weekly', { ...year(1500, 1800), period: 'week' }],
        ['$400 - $600/day', { ...year(400, 600), period: 'day' }],
        ['Salary: €50.000 - €60.000', year(50000, 60000, 'EUR')],
        ['€50.000,00 - €60.000,00 EUR', year(50000, 60000, 'EUR')],
        ['$45/hr - 401(k) match', hour(45, 45)],
        ['$45/hr, 401k match', hour(45, 45)],
        ['$120-150K per year', year(120000, 150000)],
        ['$120 - $150K', year(120000, 150000)],
        ['Up to $150,000 per year', { ...year(150000, 150000), min: null }],
        ['up to $150K', { ...year(150000, 150000), min: null }],
        ['CA$90K/yr - CA$110K/yr', year(90000, 110000, 'CAD')],
        ['CA$120,000 - CA$150,000', year(120000, 150000, 'CAD')],
        ['C$90,000 per year', year(90000, 90000, 'CAD')],
        ['A$120,000 per year', year(120000, 120000, 'AUD')],
        ['AU$120K/yr - AU$140K/yr', year(120000, 140000, 'AUD')],
        ['NZ$95K/yr - NZ$105K/yr', year(95000, 105000, 'NZD')],
        ['HK$600K/yr - HK$800K/yr', year(600000, 800000, 'HKD')],
        ['S$70K/yr - S$90K/yr', year(70000, 90000, 'SGD')],
        ['MX$30,000 - MX$40,000', year(30000, 40000, 'MXN')],
        ['R$ 10.000 - R$ 12.000 per month', { ...year(10000, 12000, 'BRL'), period: 'month' }],
        ['US$120K/yr - US$140K/yr', year(120000, 140000)],
        ['SG$70K/yr - SG$90K/yr', year(70000, 90000, 'SGD')],
        ['$45/hr, 401 (k) match', hour(45, 45)],
        ['Teams of up to 10. Salary: $120,000 per year', year(120000, 120000)],
    ])('reads %j', (text, expected) => {
        expect(parsePayText(text)).toEqual(expected)
    })

    it('prefers a range after a pay word over an earlier one', () => {
        const text = 'Team budget of $40 - $60 per seat. Salary: $90 - $110'
        expect(parsePayText(text)).toEqual(hour(90, 110))
    })

    it('prefers a range that states its unit over an earlier one', () => {
        expect(parsePayText('Teams of $30 - $40 and $50 - $60 per hour')).toEqual(hour(50, 60))
    })

    it('reads salary past a company size', () => {
        const text = 'Acme is a $5-10 billion company. Salary: $130,000 - $160,000'
        expect(parsePayText(text)).toEqual(year(130000, 160000))
    })

    it('reads salary with a bonus mentioned around it', () => {
        expect(parsePayText('Base salary plus bonus: $120,000 - $150,000')).toEqual(
            year(120000, 150000),
        )
        expect(parsePayText('$120,000 - $150,000 plus bonus')).toEqual(year(120000, 150000))
    })

    it('reads salary before a company size later on', () => {
        const text = 'Salary: $120,000 - $150,000 at a company worth $5 billion'
        expect(parsePayText(text)).toEqual(year(120000, 150000))
    })

    it('skips a range that is out of bounds for its unit', () => {
        const text = '$1 - $2 per hour in fees, or $90,000 - $110,000 per year'
        expect(parsePayText(text)).toEqual(year(90000, 110000))
    })

    it('reads the first figure in a sentence', () => {
        const text =
            'The base salary range is 92,000 USD - 143,750 USD for Level 3, and 128,000 USD - 195,500 USD for Level 4.'
        expect(parsePayText(text)).toEqual(year(92000, 143750))
    })

    it('skips past figures that are not pay to one that is', () => {
        const text = 'A $500 home office stipend. In 2024 - 2025 we grew. Pay: $90,000 - $110,000.'
        expect(parsePayText(text)).toEqual(year(90000, 110000))
    })

    it.each([
        ['a lone amount', 'Includes a $500 stipend'],
        ['a signing bonus', '$5,000 signing bonus'],
        ['a bare year range', 'Experience from 2020 - 2024'],
        ['a bare number range', 'Lift 20 - 50 pounds'],
        ['a lone monthly figure', 'A $2,000/month housing stipend'],
        ['a lone day rate', '$500 a day'],
        ['a figure that is neither hourly nor yearly', '$2,000 - $3,000'],
        ['no money', 'Competitive pay'],
        ['funding', 'We recently raised $50 - $100 million'],
        ['funding in short form', 'Backed by $50-$100M in funding'],
        ['a referral bonus range', 'Referral bonus of $500 - $1,000'],
        ['a stipend range after the figure', '$500 - $1,000 relocation stipend'],
        ['a reimbursement cap', 'We reimburse up to $50 a month'],
        ['a capitalized stipend range', '$500 - $1,000 Relocation Stipend'],
        ['a lone amount the size of an hourly rate', 'Includes a $50 gift card'],
        ['a lone amount the size of a salary', 'Revenue of $150,000 last quarter'],
        // Dots are thousands only in currencies that write them so.
        ['dollars written with a dot', '$50.000 per year'],
    ])('reads %s as null', (_case, text) => {
        expect(parsePayText(text)).toBeNull()
    })
})

describe('basePackage', () => {
    it('makes one base item in hundredths', () => {
        expect(basePackage({ min: 45.5, max: 50, currency: 'CAD', period: 'hour' })).toEqual({
            currency: 'CAD',
            hoursPerWeek: null,
            notes: null,
            annualOverrideMin: null,
            annualOverrideMax: null,
            items: [item('pay', 'base', { amountMin: 4550, amountMax: 5000, period: 'hour' })],
        })
    })

    it('keeps an up-to figure without a low end', () => {
        const [base] = basePackage({ min: null, max: 50, currency: null, period: 'hour' })!.items
        expect(base).toMatchObject({ amountMin: null, amountMax: 5000 })
    })

    it('reads no pay as no package', () => {
        expect(basePackage(null)).toBeNull()
    })
})

describe('mergeCompensation', () => {
    const pkg = (currency: string | null, ...items: NewCompensationItem[]): NewCompensation => ({
        currency,
        hoursPerWeek: null,
        notes: null,
        annualOverrideMin: null,
        annualOverrideMax: null,
        items,
    })

    it('keeps the first package of a kind both name', () => {
        const merged = mergeCompensation(
            pkg('USD', item('pay', 'base', { amountMin: 1 })),
            pkg('USD', item('pay', 'base', { amountMin: 2 }), item('pay', 'equity')),
        )
        expect(merged?.items).toEqual([
            item('pay', 'base', { amountMin: 1 }),
            item('pay', 'equity'),
        ])
    })

    it('orders items by kind, unknown kinds last', () => {
        const merged = mergeCompensation(
            pkg(null, item('benefit', 'pto'), item('pay', 'mystery')),
            pkg(null, item('pay', 'bonus'), item('pay', 'base')),
        )
        expect(merged?.items.map((i) => i.kind)).toEqual(['base', 'bonus', 'pto', 'mystery'])
    })

    it('takes the currency from the package with base pay', () => {
        const merged = mergeCompensation(
            pkg('USD', item('pay', 'bonus')),
            pkg('EUR', item('pay', 'base')),
        )
        expect(merged?.currency).toBe('EUR')
    })

    it('takes the first currency when both or neither have base pay', () => {
        const both = mergeCompensation(
            pkg('USD', item('pay', 'base')),
            pkg('EUR', item('pay', 'base')),
        )
        expect(both?.currency).toBe('USD')
        const mixed = mergeCompensation(
            pkg('USD', item('pay', 'base'), item('pay', 'bonus')),
            pkg('EUR', item('pay', 'base')),
        )
        expect(mixed?.currency).toBe('USD')
        const neither = mergeCompensation(
            pkg('USD', item('pay', 'bonus')),
            pkg('EUR', item('benefit', 'pto')),
        )
        expect(neither?.currency).toBe('USD')
    })

    it('falls back to any currency when the winner has none', () => {
        const merged = mergeCompensation(pkg(null, item('pay', 'base')), pkg('EUR'))
        expect(merged?.currency).toBe('EUR')
    })

    it('takes the notes of the same figure from either side', () => {
        const base = (amountMin: number, notes: string | null) =>
            pkg('USD', item('pay', 'base', { amountMin, notes }))
        const notesOf = (first: NewCompensation, second: NewCompensation) =>
            mergeCompensation(first, second)?.items[0]!.notes
        expect(notesOf(base(1, null), base(1, 'Ontario'))).toBe('Ontario')
        expect(notesOf(base(1, 'Zone A'), base(1, 'Ontario'))).toBe('Zone A')
        expect(notesOf(base(2, null), base(1, 'Ontario'))).toBeNull()
    })

    it('returns either side when the other is missing', () => {
        const only = pkg('USD', item('pay', 'base'))
        expect(mergeCompensation(only, null)).toBe(only)
        expect(mergeCompensation(null, only)).toBe(only)
        expect(mergeCompensation(null, null)).toBeNull()
    })
})
