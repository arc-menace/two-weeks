// Bonus, equity, benefits and hours read off prose. The failure that matters is
// a confident wrong reading: "pay equity" as a stock grant, the EEOC as
// commission, a salary as a bonus. Those must come back as nothing.
import { describe, expect, it, vi } from 'vitest'
import { readPayExtras } from '../../../src/main/listing/payExtras'
import type { NewCompensationItem } from '../../../src/models'
import { blankCompensationItem as item } from '../../../src/shared/compensation'

const items = (text: string) => readPayExtras(text)?.items ?? []
const kinds = (text: string) => items(text).map((i) => i.kind)
const only = (text: string): NewCompensationItem | undefined => {
    const found = items(text)
    expect(found).toHaveLength(1)
    return found[0]
}

describe('pay kinds', () => {
    it.each([
        ['15% target bonus', { percentMin: 1500, percentMax: 1500 }],
        ['an annual bonus of up to 20%', { percentMin: 2000, percentMax: 2000 }],
        ['Bonus: 10-15%', { percentMin: 1000, percentMax: 1500 }],
        ['15% of base salary as an annual bonus', { percentMin: 1500, percentMax: 1500 }],
    ])('reads %j as a percent-of-base bonus', (text, percent) => {
        expect(only(text)).toEqual(
            item('pay', 'bonus', {
                ...percent,
                percentOf: 'base',
                period: 'year',
                isGuaranteed: false,
            }),
        )
    })

    it('reads a bonus stated as money', () => {
        expect(only('A $10,000 annual bonus')).toEqual(
            item('pay', 'bonus', {
                amountMin: 1_000_000,
                amountMax: 1_000_000,
                period: 'year',
                isGuaranteed: false,
            }),
        )
    })

    it.each([
        ['$20K sign-on bonus'],
        ['a signing bonus of $20,000'],
        ['Sign on bonus: $20,000'],
        ['a signon bonus of $20,000'],
    ])('reads %j as a one-time sign-on bonus, not a yearly one', (text) => {
        expect(only(text)).toEqual(
            item('pay', 'signOn', {
                amountMin: 2_000_000,
                amountMax: 2_000_000,
                period: 'oneTime',
            }),
        )
    })

    it.each([
        ['RSUs'],
        ['an RSU grant'],
        ['restricted stock'],
        ['restricted stock units'],
        ['a restricted stock unit'],
        ['stock options'],
        ['a stock option'],
        ['stock grants'],
        ['equity grants'],
        ['an annual equity refresher'],
        ['a competitive equity package'],
        ['generous equity'],
        ['meaningful equity'],
    ])('reads %j as equity with no amount', (text) => {
        expect(only(text)).toEqual(item('pay', 'equity'))
    })

    it.each([['base plus uncapped commission'], ['$150K OTE'], ['on-target earnings of $150K']])(
        'reads %j as commission, not guaranteed',
        (text) => {
            expect(only(text)).toEqual(item('pay', 'commission', { isGuaranteed: false }))
        },
    )

    it('reads tips, not guaranteed', () => {
        expect(only('$15/hr plus tips')).toEqual(item('pay', 'tips', { isGuaranteed: false }))
    })

    it.each([
        ['401(k) match up to 4%'],
        ['4% 401(k) match'],
        ['a 401k with a 4% company match'],
        ['company matching up to 4% on your 401(k)'],
        ['403(b) match of 4%'],
        ['pension matching up to 4%'],
        ['retirement match of 4%'],
    ])('reads %j as a percent-of-base retirement match', (text) => {
        expect(only(text)).toEqual(
            item('pay', 'retirementMatch', {
                percentMin: 400,
                percentMax: 400,
                percentOf: 'base',
                period: 'year',
            }),
        )
    })
})

describe('benefit kinds', () => {
    it.each([
        ['Medical, dental and vision insurance', ['health', 'dental', 'vision']],
        ['Health & Dental', ['health', 'dental']],
        ['vision insurance', ['vision']],
        ['healthcare coverage', ['health']],
        ['medical/dental/vision', ['health', 'dental', 'vision']],
        ['a dental plan', ['dental']],
        ['health benefits', ['health']],
    ])('reads %j as coverage', (text, expected) => {
        expect(items(text)).toEqual(expected.map((kind) => item('benefit', kind)))
    })

    it.each([['vision'], ['dental'], ['a dental planner']])(
        'does not read a lone %j as coverage',
        (text) => {
            expect(readPayExtras(text)).toBeNull()
        },
    )

    it.each([
        ['20 days PTO', { quantity: 20, quantityUnit: 'days' }],
        ['20 days of paid time off', { quantity: 20, quantityUnit: 'days' }],
        ['4 weeks of vacation', { quantity: 4, quantityUnit: 'weeks' }],
        ['Unlimited PTO', { details: { unlimited: true } }],
        ['unlimited vacation', { details: { unlimited: true } }],
        ['unlimited  time off', { details: { unlimited: true } }],
        ['Generous PTO', {}],
        ['60 days PTO', { quantity: 60, quantityUnit: 'days' }],
        ['8 weeks of vacation', { quantity: 8, quantityUnit: 'weeks' }],
        // 10 weeks is 70 days, past what PTO plausibly is.
        ['10 weeks of vacation', {}],
    ])('reads %j as PTO', (text, fields) => {
        expect(only(text)).toEqual(item('benefit', 'pto', fields))
    })

    it.each([
        ['16 weeks paid parental leave', { quantity: 16, quantityUnit: 'weeks' }],
        ['paid maternity leave', {}],
        ['paid  family leave', {}],
        ['caregiver leave', {}],
        ['bonding leave', {}],
        ['52 weeks of parental leave', { quantity: 52, quantityUnit: 'weeks' }],
        ['53 weeks of parental leave', {}],
    ])('reads %j as parental leave', (text, fields) => {
        expect(only(text)).toEqual(item('benefit', 'parentalLeave', fields))
    })

    it.each([
        ['10 days paid sick leave', { quantity: 10, quantityUnit: 'days' }],
        ['sick time', {}],
        ['sick days', {}],
        ['a sick day', {}],
        ['sick pay', {}],
        ['paid  sick  leave', {}],
        ['30 days sick leave', { quantity: 30, quantityUnit: 'days' }],
        ['31 days sick leave', {}],
    ])('reads %j as sick leave', (text, fields) => {
        expect(only(text)).toEqual(item('benefit', 'sickLeave', fields))
    })

    it.each([
        ['HSA with employer contribution', 'hsa'],
        ['a health savings account', 'hsa'],
        ['life insurance', 'lifeInsurance'],
        ['tuition reimbursement', 'tuition'],
        ['education assistance', 'tuition'],
        ['educational  support', 'tuition'],
        ['education benefits', 'tuition'],
    ])('reads %j', (text, kind) => {
        expect(items(text)).toEqual([item('benefit', kind)])
    })
})

describe('hours a week', () => {
    it('reads a single figure', () => {
        expect(readPayExtras('This role is 30 hours per week.')).toEqual({
            currency: null,
            hoursPerWeek: 30,
            notes: null,
            annualOverrideMin: null,
            annualOverrideMax: null,
            items: [],
        })
    })

    it('skips a range', () => {
        expect(readPayExtras('20-30 hours a week')).toBeNull()
    })
})

describe('what it must not read', () => {
    it.each([
        ['diversity, equity and inclusion'],
        ['We are committed to pay equity'],
        ['Equal Employment Opportunity Commission'],
        ['Our vision is a world without paperwork'],
        ['A dental office in Austin'],
        ['Tips and tricks for new hires'],
        ['A 401(k) plan'],
        ['Health and safety training'],
        ['Referral bonus program'],
    ])('%j', (text) => {
        expect(readPayExtras(text)).toBeNull()
    })

    it('reads a bonus with no figure as the kind alone, not a wrong amount', () => {
        expect(only('Bonus eligible')).toEqual(item('pay', 'bonus', { isGuaranteed: false }))
    })

    it('does not read the base salary as a bonus', () => {
        expect(only('$120,000 - $150,000 plus bonus')).toEqual(
            item('pay', 'bonus', { isGuaranteed: false }),
        )
    })

    it('reads a sign-on amount as sign-on and the bonus percent as the bonus', () => {
        expect(items('A 10% annual bonus and a $20K sign-on bonus')).toEqual([
            expect.objectContaining({ kind: 'bonus', percentMin: 1000, amountMin: null }),
            expect.objectContaining({ kind: 'signOn', amountMin: 2_000_000, percentMin: null }),
        ])
    })

    it('does not give a figure to a kind across other words', () => {
        expect(items('Annual bonus, 401(k) with 4% match')).toEqual([
            expect.objectContaining({ kind: 'bonus', percentMin: null }),
            expect.objectContaining({ kind: 'retirementMatch', percentMin: 400 }),
        ])
    })

    it.each([
        ['a waiting period', 'PTO begins after 90 days'],
        ['a count too large to be PTO', '90 days PTO'],
    ])('does not read %s as a PTO count', (_case, text) => {
        expect(only(text)).toEqual(item('benefit', 'pto'))
    })
})

describe('which figure a kind takes', () => {
    const bonus = (text: string) => items(text).find((i) => i.kind === 'bonus')

    it.each([
        ['a reversed money range', '$20K - $10K sign-on bonus', 'signOn'],
        ['zero money', '$0 sign-on bonus', 'signOn'],
        ['a reversed percent range', '20-10% bonus', 'bonus'],
        ['zero percent', '0% bonus', 'bonus'],
        ['a percent over 100', '150% bonus', 'bonus'],
        ['a percent for a money-only kind', '10% sign-on bonus', 'signOn'],
        ['money for a percent-only kind', '$5,000 401(k) match', 'retirementMatch'],
        ['a count for a bonus', '2 weeks bonus', 'bonus'],
    ])('drops %s', (_case, text, kind) => {
        expect(only(text)).toMatchObject({
            kind,
            amountMin: null,
            amountMax: null,
            percentMin: null,
            percentMax: null,
        })
    })

    it('takes a percent up to 100', () => {
        expect(bonus('100% bonus')).toMatchObject({ percentMin: 10_000, percentMax: 10_000 })
    })

    it('takes a figure 40 characters of filler away, but no further', () => {
        expect(bonus('15% as your potential discretionary annual bonus')).toMatchObject({
            percentMin: 1500,
        })
        expect(bonus('15% as your potential discretionary annually bonus')).toMatchObject({
            percentMin: null,
        })
    })

    it('gives a figure to the nearest kind that fits it', () => {
        expect(items('Bonus 6% annual 401(k) match')).toEqual([
            expect.objectContaining({ kind: 'bonus', percentMin: 600 }),
            expect.objectContaining({ kind: 'retirementMatch', percentMin: null }),
        ])
    })

    it('gives a figure to a nearer kind found later in the text', () => {
        expect(items('401(k) match annual 6% bonus')).toEqual([
            expect.objectContaining({ kind: 'bonus', percentMin: 600 }),
            expect.objectContaining({ kind: 'retirementMatch', percentMin: null }),
        ])
    })

    it('passes over a nearer kind the figure does not fit', () => {
        expect(items('RSUs 10% bonus')).toEqual([
            expect.objectContaining({ kind: 'bonus', percentMin: 1000 }),
            expect.objectContaining({ kind: 'equity', percentMin: null }),
        ])
    })

    it('reaches a figure after a mention longer than the gap allowed', () => {
        expect(
            only('401(k) retirement savings plan with employer matching up to 4%'),
        ).toMatchObject({ kind: 'retirementMatch', percentMin: 400 })
    })

    it('keeps the first figure a mention takes', () => {
        expect(bonus('15% bonus up to 20%')).toMatchObject({ percentMin: 1500, percentMax: 1500 })
    })
})

describe('one item per kind', () => {
    it('keeps the first mention with a figure', () => {
        expect(items('Annual bonus. Bonus target 15%. Bonus up to 20%.')).toEqual([
            expect.objectContaining({ kind: 'bonus', percentMin: 1500 }),
        ])
    })

    it('takes the currency from the first amount read', () => {
        expect(readPayExtras('£5,000 signing bonus')?.currency).toBe('GBP')
        expect(readPayExtras('CA$5,000 signing bonus')?.currency).toBe('CAD')
        expect(readPayExtras('A$5,000 signing bonus')?.currency).toBe('AUD')
    })

    it('lists pay kinds before benefits, in display order', () => {
        expect(kinds('Dental and vision insurance, unlimited PTO, RSUs, and a 10% bonus.')).toEqual(
            ['bonus', 'equity', 'dental', 'vision', 'pto'],
        )
    })
})

describe('cost on pay-dense pages', () => {
    const DENSE =
        'Salary $120,000 - $150,000 plus a 15% target bonus, 401(k) match up to 4%, medical, dental ' +
        'and vision insurance, 20 days PTO, a $10,000 sign-on bonus and 12 weeks paid parental leave. '

    // Counted, not timed, so a loaded machine can't fail it: each figure-hit pair tried checks `claims`.
    const pairsTried = (copies: number) => {
        const has = vi.spyOn(Map.prototype, 'has')
        try {
            readPayExtras(DENSE.repeat(copies))
            return has.mock.calls.length
        } finally {
            has.mockRestore()
        }
    }

    it('tries each figure only against nearby kinds, so four times the text is about four times the work', () => {
        const small = pairsTried(50)
        expect(small).toBeGreaterThan(0)
        // Every figure against every hit would be sixteen times.
        expect(pairsTried(200)).toBeLessThan(small * 5)
    })
})
// Each kind's wording, beside near misses that only a pattern missing a word boundary would read.
describe('word boundaries', () => {
    it.each([
        ['bonus', 'Annual bonuses', ['Bonusly recognition', 'a retention bonus']],
        ['signOn', 'a signing bonus', ['Redesigning bonus structures']],
        ['equity', 'equity stakes', ['equity stakeholders', 'pay inequity grants']],
        ['commission', 'commissions', ['decommission servers', 'commissioned art', 'NOTE: remote']],
        ['tips', 'with tips', ['Surplus tips', 'with tipsters']],
        ['retirementMatch', '401(k) match', ['401(k) matchmaking', 'suspension matching rules']],
        ['pto', 'paid time off', ['Crypto startup', 'vacationing staff']],
        ['sickLeave', 'sick days', ['homesick days', 'sick timeline']],
        ['parentalLeave', 'family leave', ['The family leaves for camp']],
        ['hsa', 'an HSA', ['the NHSA rules', 'HSAT scores']],
        ['lifeInsurance', 'life insurance', ['wildlife insurance']],
        ['tuition', 'education benefits', ['coeducation benefits', 'education supporters']],
        ['vision', 'vision insurance', ['Supervision insurance', 'vision planners']],
    ])('reads %s from %j, and not from %j', (kind, text, nearMisses) => {
        expect(kinds(text)).toContain(kind)
        for (const nearMiss of nearMisses) expect(kinds(nearMiss)).not.toContain(kind)
    })

    it.each([['1040 hours per week'], ['40 hours a weekend']])(
        'reads no hours a week from %j',
        (text) => {
            expect(readPayExtras(text)).toBeNull()
        },
    )
})
