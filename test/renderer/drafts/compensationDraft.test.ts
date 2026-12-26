// The compensation editor's draft: what the parser and the database hand it
// must come back unchanged, typed figures become hundredths and basis points,
// and only what the row shows is ever written.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setLanguage } from '../../../src/i18n'
import {
    compensationDraftOf,
    compensationDraftProblem,
    compensationFromDraft,
    compensationItemProblem,
    currencyProblem,
    hoursProblem,
    itemDraftOf,
    itemFromDraft,
    newItemDraft,
    nextKind,
    plain,
    readFigure,
    setItemKind,
    type CompensationDraft,
    type CompensationItemDraft,
} from '../../../src/drafts/compensationDraft'
import type { NewCompensation } from '../../../src/models'
import { blankCompensationItem, BENEFIT_KINDS, PAY_KINDS } from '../../../src/shared/compensation'

const pkg = (items: NewCompensation['items'], fields: Partial<NewCompensation> = {}) => ({
    currency: 'USD',
    hoursPerWeek: null,
    notes: null,
    annualOverrideMin: null,
    annualOverrideMax: null,
    items,
    ...fields,
})

const roundTrip = (value: NewCompensation) => compensationFromDraft(compensationDraftOf(value))

/** A row as the editor would hold it, with fields typed over the kind's defaults. */
function row(
    kind: string,
    fields: Partial<CompensationItemDraft> = {},
    category: 'pay' | 'benefit' = 'pay',
): CompensationItemDraft {
    return { ...newItemDraft(category, kind), ...fields }
}

const draftWith = (...items: CompensationItemDraft[]): CompensationDraft => ({
    currency: '',
    hoursPerWeek: '',
    notes: '',
    overrideMin: '',
    overrideMax: '',
    items,
})

describe('round trip', () => {
    it.each([
        [
            'base pay',
            blankCompensationItem('pay', 'base', {
                amountMin: 12_000_000,
                amountMax: 15_000_050,
                period: 'year',
            }),
        ],
        [
            'a percent of base bonus',
            blankCompensationItem('pay', 'bonus', {
                percentMin: 1000,
                percentMax: 1500,
                percentOf: 'base',
                period: 'year',
                isGuaranteed: false,
            }),
        ],
        [
            'a count',
            blankCompensationItem('benefit', 'parentalLeave', {
                quantity: 16,
                quantityUnit: 'weeks',
            }),
        ],
        [
            'unlimited PTO',
            blankCompensationItem('benefit', 'pto', { details: { unlimited: true } }),
        ],
        ['a bare benefit', blankCompensationItem('benefit', 'health')],
        ['bare equity', blankCompensationItem('pay', 'equity')],
        [
            'equity with details',
            blankCompensationItem('pay', 'equity', {
                amountMin: 40_000_000,
                period: 'oneTime',
                details: { vestingYears: 4, cliffMonths: 12, shares: 2000, strikePrice: 1250 },
            }),
        ],
        [
            'a label and notes',
            blankCompensationItem('pay', 'stipend', {
                label: 'Home office',
                amountMin: 50_000,
                period: 'month',
                notes: 'First year only',
            }),
        ],
    ])('keeps %s unchanged', (_name, item) => {
        const value = pkg([item], { hoursPerWeek: 37, notes: 'Union scale' })
        expect(roundTrip(value)).toEqual(value)
    })

    it('keeps an item id, and adds none to a new item', () => {
        const draft = compensationDraftOf({
            ...pkg([]),
            items: [{ ...blankCompensationItem('pay', 'base'), id: 'item-1' }],
        })
        draft.items.push(newItemDraft('pay', 'bonus'))
        const [saved, added] = compensationFromDraft(draft)!.items
        expect(saved?.id).toBe('item-1')
        expect(added).not.toHaveProperty('id')
    })

    it('keeps unknown kinds, periods and units', () => {
        const value = pkg([
            blankCompensationItem('pay', 'shiftDifferential', {
                amountMin: 300,
                period: 'biweekly',
            }),
            blankCompensationItem('benefit', 'sabbatical', { quantity: 3, quantityUnit: 'months' }),
        ])
        expect(roundTrip(value)).toEqual(value)
    })

    it('reads a lone quantity as a count whatever the kind defaults to', () => {
        const item = blankCompensationItem('pay', 'bonus', { quantity: 2, quantityUnit: 'days' })
        expect(itemDraftOf(item).measure).toBe('quantity')
    })

    it.each([
        ['a lone high amount', 'bonus', { amountMax: 500_000 }, 'amount'],
        ['a lone low amount', 'bonus', { amountMin: 500_000 }, 'amount'],
        ['a lone high percent', 'base', { percentMax: 1000 }, 'percent'],
        ['a lone low percent', 'base', { percentMin: 1000 }, 'percent'],
        [
            'unlimited on a kind that cannot be',
            'bonus',
            { details: { unlimited: true } },
            'percent',
        ],
        ['unlimited sick leave', 'sickLeave', { details: { unlimited: true } }, 'unlimited'],
    ] as const)('reads %s by its figure, not its kind', (_name, kind, fields, measure) => {
        expect(itemDraftOf(blankCompensationItem('pay', kind, fields)).measure).toBe(measure)
    })

    it('fills a missing base from the kind, and keeps a saved one', () => {
        expect(itemDraftOf(blankCompensationItem('pay', 'commission')).percentOf).toBe('revenue')
        const saved = blankCompensationItem('pay', 'bonus', { percentOf: 'revenue' })
        expect(itemDraftOf(saved).percentOf).toBe('revenue')
    })

    it('trims the kind it writes', () => {
        expect(itemFromDraft(row(' base ')).kind).toBe('base')
    })

    it('marks only an unlimited row as unlimited', () => {
        expect(itemFromDraft(row('pto', { quantity: '15' }, 'benefit')).details).toBeNull()
    })

    it('saves nothing for an empty package', () => {
        expect(compensationFromDraft(compensationDraftOf(null))).toBeNull()
    })

    it('saves nothing for a lone currency', () => {
        expect(compensationFromDraft({ ...draftWith(), currency: 'USD' })).toBeNull()
    })

    it('saves a package with only hours or notes', () => {
        expect(compensationFromDraft({ ...draftWith(), hoursPerWeek: '30' })).toMatchObject({
            hoursPerWeek: 30,
            items: [],
        })
        expect(compensationFromDraft({ ...draftWith(), notes: ' DOE ' })).toMatchObject({
            notes: 'DOE',
        })
    })
})

describe('yearly override', () => {
    it('round-trips through the draft', () => {
        const saved = pkg([], { annualOverrideMin: 9_500_000, annualOverrideMax: 11_000_000 })
        expect(compensationFromDraft(compensationDraftOf(saved))).toEqual(saved)
    })

    it('saves a package with only an override, as hundredths', () => {
        const draft = { ...draftWith(), overrideMin: '95k', overrideMax: '110,000' }
        expect(compensationFromDraft(draft)).toMatchObject({
            annualOverrideMin: 9_500_000,
            annualOverrideMax: 11_000_000,
            items: [],
        })
    })

    it.each([
        ['', '80k'],
        ['80k', ''],
    ])('reads one end alone as both (%j to %j)', (overrideMin, overrideMax) => {
        expect(compensationFromDraft({ ...draftWith(), overrideMin, overrideMax })).toMatchObject({
            annualOverrideMin: 8_000_000,
            annualOverrideMax: 8_000_000,
        })
    })

    it.each([
        ['80k', '90k'],
        ['80k', '80k'],
        ['80k', ''],
        ['', '90k'],
    ])('passes %j to %j', (overrideMin, overrideMax) => {
        expect(compensationDraftProblem({ ...draftWith(), overrideMin, overrideMax })).toBeNull()
    })

    it.each([
        [' x ', '', "Your yearly estimate: 'x' isn't a number."],
        ['x', '', "Your yearly estimate: 'x' isn't a number."],
        ['90k', '80k', 'Your yearly estimate: The low end is above the high end.'],
    ])('reports %j to %j', (overrideMin, overrideMax, problem) => {
        const draft = { ...draftWith(), overrideMin, overrideMax }
        expect(compensationDraftProblem(draft)).toBe(problem)
    })
})

describe('typed figures', () => {
    it.each([
        ['120000', 120000],
        ['120,000', 120000],
        ['$120k', 120000],
        ['1.5m', 1500000],
        ['10%', 10],
        [' 40 ', 40],
        ['.5', 0.5],
        ['€55K', 55000],
    ])('reads %j as %d', (text, expected) => {
        expect(readFigure(text)).toBe(expected)
    })

    it('reads blank as null', () => {
        expect(readFigure('  ')).toBeNull()
    })

    describe.each(['de', 'fr'] as const)('in %s', (language) => {
        beforeEach(() => setLanguage(language))
        afterEach(() => setLanguage(null))

        it.each([
            ['60.000', 60000],
            ['1.234.567', 1234567],
            ['60.000,50 €', 60000.5],
            ['60 000', 60000],
            ['7,5', 7.5],
            ['7.5', 7.5],
            ['1,5m', 1500000],
            ['60.5k', 60500],
            ['.5', 0.5],
        ])('reads %j as %d', (text, expected) => {
            expect(readFigure(text)).toBe(expected)
        })

        // 60 there, but far likelier the English 60000: refused rather than saved a thousandth the size
        it.each(['60,000', '60,000,000', '1,2,3', '1.2.3'])('reads %j as not a number', (text) => {
            expect(readFigure(text)).toBeNaN()
        })

        it('fills a saved figure in as it reads one', () => {
            for (const value of [7.5, 60000, 1234567.89])
                expect(readFigure(plain(value))).toBe(value)
            expect(plain(7.5)).toBe('7,5')
        })
    })

    it.each(['1o', '12k5', '-5', 'k', '1.2.3'])('reads %j as not a number', (text) => {
        expect(readFigure(text)).toBeNaN()
    })

    it('saves amounts as hundredths and percents as basis points', () => {
        const saved = compensationFromDraft(
            draftWith(
                row('base', { min: '19.99', max: '150k', period: 'hour' }),
                row('bonus', { min: '2.555', max: '10%' }),
            ),
        )!
        expect(saved.items[0]).toMatchObject({ amountMin: 1999, amountMax: 15_000_000 })
        expect(saved.items[1]).toMatchObject({ percentMin: 256, percentMax: 1000 })
    })

    it('saves an unreadable figure as null so the estimate keeps working', () => {
        const saved = compensationFromDraft(draftWith(row('base', { min: '1o', max: '90000' })))!
        expect(saved.items[0]).toMatchObject({ amountMin: null, amountMax: 9_000_000 })
    })

    it('uppercases the currency', () => {
        const saved = compensationFromDraft({ ...draftWith(row('base')), currency: ' cad ' })
        expect(saved!.currency).toBe('CAD')
    })
})

describe('only the shown measure is written', () => {
    it('writes typed numbers as a percent after switching from amount', () => {
        const item = row('bonus', { measure: 'amount', min: '10', max: '15', period: 'year' })
        item.measure = 'percent'
        expect(itemFromDraft(item)).toMatchObject({
            amountMin: null,
            amountMax: null,
            percentMin: 1000,
            percentMax: 1500,
            percentOf: 'base',
        })
    })

    it('writes no period, base or unit for a row with no figure', () => {
        for (const kind of ['base', 'bonus', 'pto', 'health']) {
            expect(itemFromDraft(row(kind))).toMatchObject({
                period: null,
                percentOf: null,
                quantityUnit: null,
            })
        }
    })

    it('drops equity details once the kind is not equity', () => {
        const item = row('equity', { vestingYears: '4', shares: '100' })
        setItemKind(item, 'bonus')
        expect(itemFromDraft(item).details).toBeNull()
    })

    it('drops unlimited for a kind that cannot be unlimited', () => {
        const item = row('bonus', { measure: 'unlimited' })
        expect(itemFromDraft(item)).toMatchObject({ details: null, period: null })
    })

    it('writes no count or period for unlimited PTO', () => {
        const item = row('pto', { measure: 'unlimited', quantity: '15', period: 'year' }, 'benefit')
        expect(itemFromDraft(item)).toMatchObject({
            quantity: null,
            quantityUnit: null,
            period: null,
            details: { unlimited: true },
        })
    })
})

describe('kind defaults', () => {
    it.each([
        ['bonus', { measure: 'percent', isGuaranteed: false }],
        ['signOn', { measure: 'amount', period: 'oneTime' }],
        ['health', { measure: 'percent', percentOf: 'premium' }],
        ['parentalLeave', { measure: 'quantity', quantityUnit: 'weeks' }],
        ['somethingNew', { measure: 'amount', period: 'year', isGuaranteed: true }],
        ['tips', { measure: 'amount', period: 'hour', isGuaranteed: false }],
        ['overtime', { measure: 'amount', period: 'hour', isGuaranteed: false }],
        ['retirementMatch', { measure: 'percent', percentOf: 'base' }],
        ['stipend', { measure: 'amount', period: 'month' }],
        ['relocation', { measure: 'amount', period: 'oneTime' }],
        ['dental', { measure: 'percent', percentOf: 'premium' }],
        ['vision', { measure: 'percent', percentOf: 'premium' }],
        ['pto', { measure: 'quantity', quantityUnit: 'days' }],
        ['sickLeave', { measure: 'quantity', quantityUnit: 'days' }],
    ])('starts a new %s row with its defaults', (kind, expected) => {
        expect(newItemDraft('pay', kind)).toMatchObject(expected)
    })

    it('re-defaults a row with no figure when its kind changes', () => {
        const item = row('base')
        setItemKind(item, 'commission')
        expect(item).toMatchObject({
            kind: 'commission',
            measure: 'percent',
            percentOf: 'revenue',
            isGuaranteed: false,
        })
    })

    it('keeps a typed figure when the kind changes', () => {
        const item = row('base', { min: '50000', period: 'month' })
        setItemKind(item, 'stipend')
        expect(item).toMatchObject({
            kind: 'stipend',
            measure: 'amount',
            min: '50000',
            period: 'month',
        })
    })

    it('re-defaults an unlimited row moved to a kind that cannot be unlimited', () => {
        const item = row('pto', { measure: 'unlimited' }, 'benefit')
        setItemKind(item, 'parentalLeave')
        expect(item).toMatchObject({ measure: 'quantity', quantityUnit: 'weeks' })
    })

    it('keeps the typed measure and period when the new kind defaults to others', () => {
        const item = row('base', { min: '20', period: 'week' })
        setItemKind(item, 'commission')
        expect(item).toMatchObject({ measure: 'amount', period: 'week', percentOf: 'base' })
    })

    // Blank-looking input is no figure, so it must not pin the old defaults.
    it.each([
        ['an amount', row('base', { min: '  ', max: ' ' })],
        ['a count', row('pto', { quantity: '  ' }, 'benefit')],
    ])('re-defaults a row whose %s is only spaces', (_name, item) => {
        setItemKind(item, 'commission')
        expect(item).toMatchObject({ measure: 'percent', percentOf: 'revenue' })
    })

    it('keeps an unlimited row moved to another kind that can be unlimited', () => {
        const item = row('pto', { measure: 'unlimited' }, 'benefit')
        setItemKind(item, 'sickLeave')
        expect(item.measure).toBe('unlimited')
    })

    it('picks the first kind the category does not have yet', () => {
        expect(nextKind(draftWith(), 'pay')).toBe('base')
        expect(nextKind(draftWith(row('base'), row('bonus')), 'pay')).toBe('signOn')
        expect(nextKind(draftWith(row('base')), 'benefit')).toBe('health')
    })

    it('starts over once every kind is used', () => {
        const all = draftWith(...PAY_KINDS.map((k) => row(k.value)))
        expect(nextKind(all, 'pay')).toBe('base')
        const benefits = draftWith(...BENEFIT_KINDS.map((k) => row(k.value, {}, 'benefit')))
        expect(nextKind(benefits, 'benefit')).toBe('health')
    })
})

describe('problems', () => {
    it.each([
        ['', null],
        ['usd', null],
        ['EUR', null],
        ['US', 'Use a 3-letter code, like USD.'],
        ['US$', 'Use a 3-letter code, like USD.'],
    ])('currency %j', (text, expected) => {
        expect(currencyProblem(text)).toBe(expected)
    })

    it.each([
        ['', null],
        ['40', null],
        ['168', null],
        ['0', 'A whole number from 1 to 168.'],
        ['169', 'A whole number from 1 to 168.'],
        ['37.5', 'A whole number from 1 to 168.'],
        ['forty', 'A whole number from 1 to 168.'],
    ])('hours %j', (text, expected) => {
        expect(hoursProblem(text)).toBe(expected)
    })

    it.each([
        [
            'low above high',
            row('base', { min: '90k', max: '80k' }),
            'The low end is above the high end.',
        ],
        ['not a number', row('base', { max: 'lots' }), "'lots' isn't a number."],
        ['a padded non-number', row('base', { max: ' lots ' }), "'lots' isn't a number."],
        [
            'a padded bad equity detail',
            row('equity', { shares: ' many ' }),
            "'many' isn't a number.",
        ],
        ['a percent not a number', row('bonus', { min: '1o' }), "'1o' isn't a number."],
        ['a fractional count', row('pto', { quantity: '1.5' }, 'benefit'), 'Use a whole number.'],
        ['a bad equity detail', row('equity', { vestingYears: 'four' }), "'four' isn't a number."],
        ['no kind', row(' '), 'Pick a kind.'],
    ])('reports %s', (_name, item, expected) => {
        expect(compensationItemProblem(item)).toBe(expected)
    })

    it.each([
        ['a range', row('base', { min: '80k', max: '90k' })],
        ['a lone figure', row('base', { max: '90k' })],
        ['equal ends', row('bonus', { min: '10', max: '10' })],
        ['a count', row('pto', { quantity: '15' }, 'benefit')],
        ['no figure', row('health', {}, 'benefit')],
        ['equity details', row('equity', { vestingYears: '4', strikePrice: '$1.25' })],
    ])('passes %s', (_name, item) => {
        expect(compensationItemProblem(item)).toBeNull()
    })

    it('ignores a hidden figure the row does not write', () => {
        expect(compensationItemProblem(row('pto', { min: 'junk' }, 'benefit'))).toBeNull()
    })

    it.each([
        ['a fractional count on an amount row', row('base', { quantity: '1.5' })],
        ['equity details on a non-equity row', row('bonus', { vestingYears: 'four' })],
    ])('ignores %s', (_name, item) => {
        expect(compensationItemProblem(item)).toBeNull()
    })

    it('names the item by its kind when the label is blank, or by an unknown kind', () => {
        expect(compensationDraftProblem(draftWith(row('bonus', { label: '  ', min: 'x' })))).toBe(
            "Bonus: 'x' isn't a number.",
        )
        expect(compensationDraftProblem(draftWith(row('shiftDifferential', { min: 'x' })))).toBe(
            "shiftDifferential: 'x' isn't a number.",
        )
    })

    it('names the item, by its label when it has one', () => {
        expect(compensationDraftProblem(draftWith(row('bonus', { min: 'x' })))).toBe(
            "Bonus: 'x' isn't a number.",
        )
        expect(
            compensationDraftProblem(draftWith(row('bonus', { label: 'Holiday bonus', min: 'x' }))),
        ).toBe("Holiday bonus: 'x' isn't a number.")
    })

    it('reports the first problem in the package', () => {
        const draft = {
            ...draftWith(row('base', { min: 'x' })),
            currency: 'dollars',
            hoursPerWeek: '200',
        }
        expect(compensationDraftProblem(draft)).toBe('Currency: Use a 3-letter code, like USD.')
        draft.currency = 'USD'
        expect(compensationDraftProblem(draft)).toBe('Hours a week: A whole number from 1 to 168.')
        draft.hoursPerWeek = ''
        expect(compensationDraftProblem(draft)).toBe("Base pay: 'x' isn't a number.")
        draft.items[0].min = '1'
        expect(compensationDraftProblem(draft)).toBeNull()
    })
})
