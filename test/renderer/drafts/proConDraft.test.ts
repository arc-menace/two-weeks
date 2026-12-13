// The pros/cons forms: which input each condition uses, a rule's round trip
// through its draft, and the messages an incomplete draft shows.
import { describe, expect, it } from 'vitest'
import type { ProConRule } from '../../../src/models'
import {
    conditionFromDraft,
    conditionInput,
    newProConDraft,
    newProConRuleDraft,
    proConRuleDraftOf,
    proConRuleDraftProblem,
    proConRuleFromDraft,
    type ProConRuleDraft,
} from '../../../src/drafts/proConDraft'
import { MAX_ONSITE_DAYS } from '../../../src/shared/jobListing'
import { CONDITION_TYPES, type ProConCondition } from '../../../src/shared/prosCons'

function rule(condition: ProConCondition | null, overrides: Partial<ProConRule> = {}): ProConRule {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        side: 'pro',
        title: null,
        weight: 3,
        condition,
        ...overrides,
    }
}

const draft = (fields: Partial<ProConRuleDraft>) => ({ ...newProConRuleDraft(), ...fields })

describe('conditionInput', () => {
    it.each([
        ['payAtLeast', 'amount'],
        ['payBelow', 'amount'],
        ['hasItem', 'kind'],
        ['workplaceIs', 'workplace'],
        ['engagementIs', 'engagement'],
        ['employmentIs', 'employment'],
        ['onsiteDaysAtLeast', 'days'],
        ['ratingAtLeast', 'rating'],
        ['ratingBelow', 'rating'],
        ['locationContains', 'text'],
        ['unlimitedPto', null],
        ['noBenefits', null],
    ] as const)('%s uses %s', (type, input) => {
        expect(conditionInput(type)).toBe(input)
    })
})

describe('new drafts', () => {
    it('starts an item at the default weight', () => {
        expect(newProConDraft()).toEqual({ title: '', notes: '', weight: 3 })
    })

    it('starts a rule as a pro on pay, with every picker on its first option', () => {
        expect(newProConRuleDraft()).toEqual({
            side: 'pro',
            title: '',
            weight: 3,
            type: 'payAtLeast',
            amount: '',
            kind: 'base',
            workplace: 'onsite',
            engagement: 'permanent',
            employment: 'fullTime',
            days: '',
            rating: '',
            text: '',
        })
    })

    it('takes the side it is given', () => {
        expect(newProConRuleDraft('con').side).toBe('con')
    })
})

describe('proConRuleDraftOf', () => {
    it('shows amounts in whole currency and ratings in stars', () => {
        expect(proConRuleDraftOf(rule({ type: 'payAtLeast', amount: 15_000_000 })).amount).toBe(
            '150000',
        )
        expect(proConRuleDraftOf(rule({ type: 'ratingBelow', rating: 35 })).rating).toBe('3.5')
    })

    it('copies side, title and weight', () => {
        const d = proConRuleDraftOf(
            rule({ type: 'noBenefits' }, { side: 'con', title: 'Thin', weight: 5 }),
        )
        expect(d).toMatchObject({ side: 'con', title: 'Thin', weight: 5, type: 'noBenefits' })
    })

    it('leaves the defaults for a rule that cannot be read', () => {
        expect(proConRuleDraftOf(rule(null, { title: 'Old' }))).toEqual({
            ...newProConRuleDraft(),
            title: 'Old',
        })
    })

    it('fills only the input its condition uses', () => {
        const d = proConRuleDraftOf(rule({ type: 'locationContains', text: 'Denver' }))
        expect(d).toEqual({ ...newProConRuleDraft(), type: 'locationContains', text: 'Denver' })
        expect(proConRuleDraftOf(rule({ type: 'hasItem', kind: 'dental' }))).toEqual({
            ...newProConRuleDraft(),
            type: 'hasItem',
            kind: 'dental',
        })
    })
})

const ROUND_TRIPS: ProConCondition[] = [
    { type: 'payAtLeast', amount: 15_000_000 },
    { type: 'payBelow', amount: 9_050_000 },
    { type: 'hasItem', kind: 'dental' },
    { type: 'unlimitedPto' },
    { type: 'noBenefits' },
    { type: 'workplaceIs', value: 'hybrid' },
    { type: 'engagementIs', value: 'contract' },
    { type: 'employmentIs', value: 'partTime' },
    { type: 'onsiteDaysAtLeast', days: 3 },
    { type: 'ratingAtLeast', rating: 42 },
    { type: 'ratingBelow', rating: 30 },
    { type: 'locationContains', text: 'Denver' },
]

describe('round trip', () => {
    it.each(ROUND_TRIPS)('%j survives the draft', (condition) => {
        expect(conditionFromDraft(proConRuleDraftOf(rule(condition)))).toEqual(condition)
    })

    it('covers every condition type', () => {
        expect(ROUND_TRIPS.map((c) => c.type).sort()).toEqual(
            CONDITION_TYPES.map((t) => t.value).sort(),
        )
    })
})

describe('conditionFromDraft', () => {
    it('reads "150k" as hundredths', () => {
        expect(conditionFromDraft(draft({ amount: '150k' }))).toEqual({
            type: 'payAtLeast',
            amount: 15_000_000,
        })
    })

    it('keeps what was typed for other types when switching', () => {
        const d = draft({ amount: '150k', type: 'locationContains', text: 'Austin' })
        expect(conditionFromDraft(d)).toEqual({ type: 'locationContains', text: 'Austin' })
        expect(conditionFromDraft({ ...d, type: 'payBelow' })).toEqual({
            type: 'payBelow',
            amount: 15_000_000,
        })
    })

    it('is null for a blank or unreadable input', () => {
        expect(conditionFromDraft(draft({ amount: '' }))).toBeNull()
        expect(conditionFromDraft(draft({ amount: 'lots' }))).toBeNull()
        expect(conditionFromDraft(draft({ type: 'onsiteDaysAtLeast', days: '' }))).toBeNull()
        expect(conditionFromDraft(draft({ type: 'onsiteDaysAtLeast', days: ' ' }))).toBeNull()
        expect(conditionFromDraft(draft({ type: 'ratingAtLeast', rating: '5.5' }))).toBeNull()
        expect(conditionFromDraft(draft({ type: 'ratingAtLeast', rating: 'abc' }))).toBeNull()
    })
})

describe('proConRuleDraftProblem', () => {
    it.each([
        ['payAtLeast', 'Enter a yearly amount'],
        ['payBelow', 'Enter a yearly amount'],
        ['onsiteDaysAtLeast', `Enter 1 to ${MAX_ONSITE_DAYS} days`],
        ['ratingAtLeast', 'Enter a rating from 1.0 to 5.0'],
        ['ratingBelow', 'Enter a rating from 1.0 to 5.0'],
        ['locationContains', 'Enter a place to look for'],
        ['hasItem', 'Pick a condition'],
    ] as const)('an empty %s says "%s"', (type, message) => {
        expect(proConRuleDraftProblem(draft({ type, kind: '' }))).toBe(message)
    })

    it('is null for a complete draft', () => {
        expect(proConRuleDraftProblem(draft({ amount: '90000' }))).toBeNull()
        expect(proConRuleDraftProblem(draft({ type: 'noBenefits' }))).toBeNull()
    })
})

describe('proConRuleFromDraft', () => {
    it('saves side, weight, trimmed title and condition', () => {
        expect(
            proConRuleFromDraft(
                draft({
                    side: 'con',
                    weight: 1,
                    title: '  Low pay ',
                    type: 'payBelow',
                    amount: '80k',
                }),
            ),
        ).toEqual({
            side: 'con',
            title: 'Low pay',
            weight: 1,
            condition: { type: 'payBelow', amount: 8_000_000 },
        })
    })

    it('saves a blank title as null', () => {
        expect(proConRuleFromDraft(draft({ type: 'unlimitedPto', title: '  ' }))?.title).toBeNull()
    })

    it('is null when the condition is incomplete', () => {
        expect(proConRuleFromDraft(draft({ amount: '' }))).toBeNull()
    })
})
