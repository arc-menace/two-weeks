// Pros and cons: condition parsing, the text a rule shows, matching a rule
// against an application, and how entries are ordered and scored.
import { describe, expect, it } from 'vitest'
import type {
    ApplicationProCon,
    ApplicationTrackerStatus,
    Compensation,
    CompensationItem,
    JobListing,
    ProConRule,
} from '../../src/models'
import { blankCompensationItem, formatMoney } from '../../src/shared/compensation'
import { MAX_ONSITE_DAYS } from '../../src/shared/jobListing'
import {
    conditionMatches,
    describeCondition,
    isValidWeight,
    normalizeCondition,
    proConCounts,
    proConScore,
    prosConsFor,
    prosConsWeighed,
    ruleTitle,
    signedScore,
    type ProConCondition,
    type ProConSubject,
} from '../../src/shared/prosCons'

const K = 100_000 // a thousand, in hundredths

function item(
    category: 'pay' | 'benefit',
    kind: string,
    fields: Partial<CompensationItem> = {},
): CompensationItem {
    return {
        ...blankCompensationItem(category, kind),
        id: crypto.randomUUID(),
        ...fields,
    }
}

/** A package with a stated base and the given cached yearly max. */
function pay(
    annualMax: number,
    extra: CompensationItem[] = [],
    currency: string | null = 'USD',
): Compensation {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        currency,
        hoursPerWeek: null,
        notes: null,
        annualOverrideMin: null,
        annualOverrideMax: null,
        estimatedAnnualMin: annualMax,
        estimatedAnnualMax: annualMax,
        items: [item('pay', 'base', { amountMin: 1, period: 'year' }), ...extra],
    }
}

/** A completed company offer carrying `compensation`. */
function offer(compensation: Compensation): ApplicationTrackerStatus {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        position: 'a0',
        status: 'Offer Received',
        title: null,
        eventDate: null,
        eventHasTime: false,
        eventDateSetAt: null,
        durationMinutes: null,
        location: null,
        contactMethod: null,
        completed: true,
        icon: null,
        color: null,
        kind: 'offer',
        compensation,
        compensationFromCompany: true,
    }
}

function subject(
    listing: Partial<JobListing> = {},
    opts: {
        rating?: number | null
        company?: boolean
        offer?: Compensation
        currency?: string | null
    } = {},
): ProConSubject {
    const jobListing = {
        workplaceType: null,
        onsiteDaysPerWeek: null,
        engagementType: null,
        employmentType: null,
        location: null,
        compensation: null,
        ...listing,
    } as JobListing
    return {
        tracker: { jobListing, statuses: opts.offer ? [offer(opts.offer)] : [] },
        company: opts.company === false ? null : { reviewsRating: opts.rating ?? null },
        autoComplete: true,
        currency: opts.currency === undefined ? 'USD' : opts.currency,
    }
}

const matches = (condition: ProConCondition, s: ProConSubject) => conditionMatches(condition, s)

function rule(overrides: Partial<ProConRule> = {}): ProConRule {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        side: 'pro',
        title: null,
        weight: 3,
        condition: { type: 'unlimitedPto' },
        ...overrides,
    }
}

function proCon(overrides: Partial<ApplicationProCon> = {}): ApplicationProCon {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        side: 'pro',
        title: 'Nice team',
        notes: null,
        weight: 3,
        ...overrides,
    }
}

describe('isValidWeight', () => {
    it('accepts 1 to 5', () => {
        expect(isValidWeight(1)).toBe(true)
        expect(isValidWeight(5)).toBe(true)
    })

    it('rejects out of range and fractions', () => {
        expect(isValidWeight(0)).toBe(false)
        expect(isValidWeight(6)).toBe(false)
        expect(isValidWeight(2.5)).toBe(false)
    })
})

describe('normalizeCondition', () => {
    it('rejects anything that is not a condition object', () => {
        expect(normalizeCondition(null)).toBeNull()
        expect(normalizeCondition('payAtLeast')).toBeNull()
        expect(normalizeCondition({})).toBeNull()
        expect(normalizeCondition({ type: 'salaryIs', amount: 5 })).toBeNull()
    })

    it.each(['payAtLeast', 'payBelow'] as const)('%s keeps a whole positive amount', (type) => {
        expect(normalizeCondition({ type, amount: 150 * K })).toEqual({ type, amount: 150 * K })
        expect(normalizeCondition({ type, amount: 1 })).toEqual({ type, amount: 1 })
        for (const amount of [0, -1, 1.5, '100', null])
            expect(normalizeCondition({ type, amount })).toBeNull()
    })

    it('hasItem trims its kind and needs one', () => {
        expect(normalizeCondition({ type: 'hasItem', kind: ' health ' })).toEqual({
            type: 'hasItem',
            kind: 'health',
        })
        expect(normalizeCondition({ type: 'hasItem', kind: '  ' })).toBeNull()
        expect(normalizeCondition({ type: 'hasItem', kind: 3 })).toBeNull()
    })

    it.each(['workplaceIs', 'engagementIs', 'employmentIs'] as const)(
        '%s trims its value and needs one',
        (type) => {
            expect(normalizeCondition({ type, value: ' remote ' })).toEqual({
                type,
                value: 'remote',
            })
            expect(normalizeCondition({ type, value: '' })).toBeNull()
            expect(normalizeCondition({ type })).toBeNull()
        },
    )

    it('onsiteDaysAtLeast takes 1 to the max, whole days only', () => {
        const days = (d: unknown) => normalizeCondition({ type: 'onsiteDaysAtLeast', days: d })
        expect(days(1)).toEqual({ type: 'onsiteDaysAtLeast', days: 1 })
        expect(days(MAX_ONSITE_DAYS)).toEqual({ type: 'onsiteDaysAtLeast', days: MAX_ONSITE_DAYS })
        expect(days(0)).toBeNull()
        expect(days(MAX_ONSITE_DAYS + 1)).toBeNull()
        expect(days(2.5)).toBeNull()
    })

    it.each(['ratingAtLeast', 'ratingBelow'] as const)('%s takes 10 to 50 tenths', (type) => {
        expect(normalizeCondition({ type, rating: 10 })).toEqual({ type, rating: 10 })
        expect(normalizeCondition({ type, rating: 50 })).toEqual({ type, rating: 50 })
        for (const rating of [9, 51, 35.5, '35'])
            expect(normalizeCondition({ type, rating })).toBeNull()
    })

    it('locationContains trims its text and needs some', () => {
        expect(normalizeCondition({ type: 'locationContains', text: ' Denver ' })).toEqual({
            type: 'locationContains',
            text: 'Denver',
        })
        expect(normalizeCondition({ type: 'locationContains', text: ' ' })).toBeNull()
    })

    it.each(['unlimitedPto', 'noBenefits'] as const)('%s needs no fields', (type) => {
        expect(normalizeCondition({ type })).toEqual({ type })
    })

    it('drops unknown keys', () => {
        expect(normalizeCondition({ type: 'unlimitedPto', x: 1 })).toEqual({ type: 'unlimitedPto' })
        expect(normalizeCondition({ type: 'payBelow', amount: 5, x: 1 })).toEqual({
            type: 'payBelow',
            amount: 5,
        })
    })
})

describe('describeCondition', () => {
    const money = formatMoney(150 * K, null, true)

    it.each<[ProConCondition, string]>([
        [{ type: 'payAtLeast', amount: 150 * K }, `Pays ${money}+/yr`],
        [{ type: 'payBelow', amount: 150 * K }, `Pays under ${money}/yr`],
        [{ type: 'hasItem', kind: 'health' }, 'Health insurance'],
        [{ type: 'hasItem', kind: 'signOn' }, 'Sign-on bonus'],
        [{ type: 'hasItem', kind: 'gym' }, 'gym'],
        [{ type: 'unlimitedPto' }, 'Unlimited PTO'],
        [{ type: 'noBenefits' }, 'No benefits listed'],
        [{ type: 'workplaceIs', value: 'remote' }, 'Remote'],
        [{ type: 'workplaceIs', value: 'moon' }, 'moon'],
        [{ type: 'engagementIs', value: 'contractToHire' }, 'Contract to hire'],
        [{ type: 'employmentIs', value: 'partTime' }, 'Part-time'],
        [{ type: 'onsiteDaysAtLeast', days: 3 }, 'Onsite 3+ days a week'],
        [{ type: 'ratingAtLeast', rating: 35 }, 'Rated 3.5+'],
        [{ type: 'ratingBelow', rating: 40 }, 'Rated under 4.0'],
        [{ type: 'locationContains', text: 'Denver' }, 'In Denver'],
    ])('%j reads "%s"', (condition, text) => {
        expect(describeCondition(condition)).toBe(text)
    })

    it("names a pay rule's currency when given one", () => {
        const usd = formatMoney(150 * K, 'USD', true)
        expect(describeCondition({ type: 'payAtLeast', amount: 150 * K }, 'USD')).toBe(
            `Pays ${usd}+/yr`,
        )
        expect(describeCondition({ type: 'payBelow', amount: 150 * K }, 'USD')).toBe(
            `Pays under ${usd}/yr`,
        )
        expect(usd).not.toBe(money)
    })

    it('ignores the currency on other rules', () => {
        expect(describeCondition({ type: 'unlimitedPto' }, 'USD')).toBe('Unlimited PTO')
    })
})

describe('ruleTitle', () => {
    it('uses the trimmed title', () => {
        expect(ruleTitle({ title: '  Big money ', condition: { type: 'noBenefits' } })).toBe(
            'Big money',
        )
    })

    it('falls back to the condition when the title is blank', () => {
        expect(ruleTitle({ title: null, condition: { type: 'noBenefits' } })).toBe(
            'No benefits listed',
        )
        expect(ruleTitle({ title: '   ', condition: { type: 'unlimitedPto' } })).toBe(
            'Unlimited PTO',
        )
    })

    it('passes the currency to a pay condition, not to a title', () => {
        const condition = { type: 'payAtLeast', amount: 150 * K } as const
        expect(ruleTitle({ title: null, condition }, 'EUR')).toBe(
            describeCondition(condition, 'EUR'),
        )
        expect(ruleTitle({ title: 'Big money', condition }, 'EUR')).toBe('Big money')
    })

    it('names a rule whose condition could not be read', () => {
        expect(ruleTitle({ title: null, condition: null })).toBe('Unreadable rule')
    })
})

describe('conditionMatches', () => {
    describe('pay', () => {
        const at = (yearly: number) => subject({ compensation: pay(yearly) })

        it('payAtLeast matches at and above the threshold', () => {
            const c: ProConCondition = { type: 'payAtLeast', amount: 150 * K }
            expect(matches(c, at(150 * K))).toBe(true)
            expect(matches(c, at(200 * K))).toBe(true)
            expect(matches(c, at(150 * K - 1))).toBe(false)
        })

        it('payBelow matches only under the threshold', () => {
            const c: ProConCondition = { type: 'payBelow', amount: 150 * K }
            expect(matches(c, at(150 * K - 1))).toBe(true)
            expect(matches(c, at(150 * K))).toBe(false)
        })

        it("reads a range's top, not its bottom", () => {
            const range = { ...pay(200 * K), estimatedAnnualMin: 100 * K }
            const s = subject({ compensation: range })
            expect(matches({ type: 'payAtLeast', amount: 150 * K }, s)).toBe(true)
            expect(matches({ type: 'payBelow', amount: 150 * K }, s)).toBe(false)
        })

        it('neither matches when no pay is stated', () => {
            const none = subject()
            expect(matches({ type: 'payAtLeast', amount: 1 }, none)).toBe(false)
            expect(matches({ type: 'payBelow', amount: 1_000_000 * K }, none)).toBe(false)
        })

        it("an offer's pay wins over the listing's", () => {
            const s = subject({ compensation: pay(200 * K) }, { offer: pay(100 * K) })
            expect(matches({ type: 'payAtLeast', amount: 150 * K }, s)).toBe(false)
            expect(matches({ type: 'payBelow', amount: 150 * K }, s)).toBe(true)
        })

        it('neither matches pay in another currency', () => {
            const yen = subject({ compensation: pay(10_000_000 * K, [], 'JPY') })
            expect(matches({ type: 'payAtLeast', amount: 150 * K }, yen)).toBe(false)
            expect(matches({ type: 'payBelow', amount: 1_000_000_000 * K }, yen)).toBe(false)
        })

        it('neither matches pay naming no currency when one is in use', () => {
            const unnamed = subject({ compensation: pay(200 * K, [], null) })
            expect(matches({ type: 'payAtLeast', amount: 150 * K }, unnamed)).toBe(false)
        })

        it('matches unnamed pay when no package names a currency', () => {
            const s = subject({ compensation: pay(200 * K, [], null) }, { currency: null })
            expect(matches({ type: 'payAtLeast', amount: 150 * K }, s)).toBe(true)
        })
    })

    describe('items', () => {
        it('hasItem finds a kind in the listing package', () => {
            const s = subject({ compensation: pay(100 * K, [item('benefit', 'dental')]) })
            expect(matches({ type: 'hasItem', kind: 'dental' }, s)).toBe(true)
            expect(matches({ type: 'hasItem', kind: 'vision' }, s)).toBe(false)
        })

        it('reads benefits off the listing when the offer restates only pay', () => {
            const s = subject(
                { compensation: pay(100 * K, [item('benefit', 'health')]) },
                { offer: pay(120 * K) },
            )
            expect(matches({ type: 'hasItem', kind: 'health' }, s)).toBe(true)
            expect(matches({ type: 'noBenefits' }, s)).toBe(false)
        })

        it('unlimitedPto needs PTO marked unlimited', () => {
            const with_ = (i: CompensationItem) => subject({ compensation: pay(100 * K, [i]) })
            const c: ProConCondition = { type: 'unlimitedPto' }
            expect(
                matches(c, with_(item('benefit', 'pto', { details: { unlimited: true } }))),
            ).toBe(true)
            expect(
                matches(c, with_(item('benefit', 'pto', { details: { unlimited: false } }))),
            ).toBe(false)
            expect(matches(c, with_(item('benefit', 'pto')))).toBe(false)
            expect(
                matches(c, with_(item('benefit', 'sickLeave', { details: { unlimited: true } }))),
            ).toBe(false)
        })

        it('noBenefits matches pay-only and empty listings, not one with a benefit', () => {
            const c: ProConCondition = { type: 'noBenefits' }
            expect(
                matches(c, subject({ compensation: pay(100 * K, [item('pay', 'bonus')]) })),
            ).toBe(true)
            expect(matches(c, subject())).toBe(true)
            expect(
                matches(c, subject({ compensation: pay(100 * K, [item('benefit', 'vision')]) })),
            ).toBe(false)
        })
    })

    describe('listing fields', () => {
        it.each([
            ['workplaceIs', 'workplaceType', 'remote', 'onsite'],
            ['engagementIs', 'engagementType', 'contract', 'permanent'],
            ['employmentIs', 'employmentType', 'partTime', 'fullTime'],
        ] as const)('%s compares %s', (type, field, value, other) => {
            const c = { type, value } as ProConCondition
            expect(matches(c, subject({ [field]: value }))).toBe(true)
            expect(matches(c, subject({ [field]: other }))).toBe(false)
            expect(matches(c, subject({ [field]: null }))).toBe(false)
        })

        it('onsiteDaysAtLeast counts onsite as 5 and remote as 0', () => {
            const atLeast = (days: number) => ({ type: 'onsiteDaysAtLeast', days }) as const
            expect(matches(atLeast(5), subject({ workplaceType: 'onsite' }))).toBe(true)
            expect(matches(atLeast(6), subject({ workplaceType: 'onsite' }))).toBe(false)
            expect(matches(atLeast(1), subject({ workplaceType: 'remote' }))).toBe(false)
        })

        it("onsiteDaysAtLeast uses a hybrid listing's stated days", () => {
            const atLeast = (days: number) => ({ type: 'onsiteDaysAtLeast', days }) as const
            const hybrid = (days: number | null) =>
                subject({ workplaceType: 'hybrid', onsiteDaysPerWeek: days })
            expect(matches(atLeast(3), hybrid(3))).toBe(true)
            expect(matches(atLeast(3), hybrid(2))).toBe(false)
            expect(matches(atLeast(1), hybrid(null))).toBe(false)
            expect(
                matches(atLeast(1), subject({ workplaceType: null, onsiteDaysPerWeek: 5 })),
            ).toBe(false)
        })

        it('locationContains ignores case', () => {
            const c: ProConCondition = { type: 'locationContains', text: 'denver' }
            expect(matches(c, subject({ location: 'Denver, CO' }))).toBe(true)
            expect(matches(c, subject({ location: 'Boulder, CO' }))).toBe(false)
            expect(matches(c, subject({ location: null }))).toBe(false)
        })
    })

    describe('rating', () => {
        it('ratingAtLeast matches at and above', () => {
            const c: ProConCondition = { type: 'ratingAtLeast', rating: 35 }
            expect(matches(c, subject({}, { rating: 35 }))).toBe(true)
            expect(matches(c, subject({}, { rating: 34 }))).toBe(false)
        })

        it('ratingBelow matches only under', () => {
            const c: ProConCondition = { type: 'ratingBelow', rating: 35 }
            expect(matches(c, subject({}, { rating: 34 }))).toBe(true)
            expect(matches(c, subject({}, { rating: 35 }))).toBe(false)
        })

        it('never matches without a rating or a company', () => {
            for (const s of [subject({}, { rating: null }), subject({}, { company: false })]) {
                expect(matches({ type: 'ratingAtLeast', rating: 10 }, s)).toBe(false)
                expect(matches({ type: 'ratingBelow', rating: 50 }, s)).toBe(false)
            }
        })
    })
})

describe('prosConsFor', () => {
    const remote = subject({ workplaceType: 'remote' })

    it('turns a matching rule into an entry', () => {
        const r = rule({
            side: 'con',
            weight: 2,
            condition: { type: 'workplaceIs', value: 'remote' },
        })
        expect(prosConsFor([], [r], remote)).toEqual([
            {
                key: `rule:${r.id}`,
                side: 'con',
                title: 'Remote',
                notes: null,
                weight: 2,
                item: null,
            },
        ])
    })

    it("titles a pay rule in the subject's label currency, plain without one", () => {
        const r = rule({ condition: { type: 'payAtLeast', amount: 100 * K } })
        const paid = subject({ compensation: pay(200 * K) })
        const title = (s: ProConSubject) => prosConsFor([], [r], s)[0]?.title
        expect(title(paid)).toBe(describeCondition(r.condition!))
        expect(title({ ...paid, labelCurrency: 'USD' })).toBe(
            describeCondition(r.condition!, 'USD'),
        )
    })

    it('skips rules that do not match or cannot be read', () => {
        const rules = [
            rule({ condition: { type: 'workplaceIs', value: 'onsite' } }),
            rule({ condition: null }),
        ]
        expect(prosConsFor([], rules, remote)).toEqual([])
    })

    it("keeps the user's own items as written", () => {
        const mine = proCon({ side: 'con', title: 'Long commute', notes: 'An hour', weight: 4 })
        expect(prosConsFor([mine], [], remote)).toEqual([
            {
                key: mine.id,
                side: 'con',
                title: 'Long commute',
                notes: 'An hour',
                weight: 4,
                item: mine,
            },
        ])
    })

    it("sorts heaviest first, with the user's items ahead of rules on a tie", () => {
        const light = proCon({ title: 'Light', weight: 1 })
        const mine = proCon({ title: 'Mine', weight: 3 })
        const heavy = rule({ title: 'Heavy', weight: 5, condition: { type: 'noBenefits' } })
        const tied = rule({ title: 'Tied', weight: 3, condition: { type: 'noBenefits' } })
        const titles = prosConsFor([light, mine], [tied, heavy], remote).map((e) => e.title)
        expect(titles).toEqual(['Heavy', 'Mine', 'Tied', 'Light'])
    })
})

describe('prosConsWeighed', () => {
    const rules = [
        rule({ side: 'pro', weight: 4, condition: { type: 'payAtLeast', amount: 100 * K } }),
        rule({ side: 'con', weight: 2, condition: { type: 'noBenefits' } }),
        rule({ side: 'con', weight: 5, condition: { type: 'workplaceIs', value: 'onsite' } }),
        rule({ condition: null }),
    ]
    const items = [proCon({ side: 'con', weight: 1 }), proCon({ side: 'pro', weight: 3 })]
    const subjects = [
        subject({ workplaceType: 'remote', compensation: pay(200 * K) }),
        subject({ workplaceType: 'onsite' }),
        subject({ compensation: pay(50 * K) }, { offer: pay(150 * K) }),
    ]

    it('scores and counts as the titled entries do', () => {
        for (const s of subjects) {
            const full = prosConsFor(items, rules, s)
            const weighed = prosConsWeighed(items, rules, s)
            expect(proConScore(weighed)).toBe(proConScore(full))
            expect(proConCounts(weighed)).toEqual(proConCounts(full))
        }
    })

    it('is empty when nothing matches and the user wrote nothing', () => {
        expect(prosConsWeighed([], [rules[2]!], subjects[0]!)).toEqual([])
    })
})

describe('counts and score', () => {
    const entries = [
        { side: 'pro', weight: 5 },
        { side: 'con', weight: 2 },
        { side: 'pro', weight: 1 },
    ] as const

    it('counts each side', () => {
        expect(proConCounts(entries)).toEqual({ pros: 2, cons: 1 })
        expect(proConCounts([])).toEqual({ pros: 0, cons: 0 })
    })

    it('adds pros and subtracts cons', () => {
        expect(proConScore(entries)).toBe(4)
        expect(proConScore([{ side: 'con', weight: 3 }])).toBe(-3)
        expect(proConScore([])).toBe(0)
    })

    it('signs the score with a real minus', () => {
        expect(signedScore(3)).toBe('+3')
        expect(signedScore(-2)).toBe('−2')
        expect(signedScore(0)).toBe('0')
    })
})
