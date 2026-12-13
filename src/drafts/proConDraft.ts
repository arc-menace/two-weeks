// The shapes the pros/cons forms edit: an application's own item, and an auto
// rule. A rule's condition inputs each have their own field, so switching the
// condition type keeps what was typed for the others.
import type { NewProConRule, ProConRule, ProConSide } from '../models'
import { formatRating, readRating } from '../shared/companyRating'
import { toHundredths } from '../shared/compensation'
import {
    EMPLOYMENT_TYPES,
    ENGAGEMENT_TYPES,
    MAX_ONSITE_DAYS,
    WORKPLACE_TYPES,
} from '../shared/jobListing'
import {
    DEFAULT_WEIGHT,
    ITEM_KINDS,
    normalizeCondition,
    type ProConCondition,
    type ProConConditionType,
} from '../shared/prosCons'
import { readFigure } from './compensationDraft'
import { t } from '../i18n'

export type ProConDraft = { title: string; notes: string; weight: number }

export function newProConDraft(): ProConDraft {
    return { title: '', notes: '', weight: DEFAULT_WEIGHT }
}

export type ProConRuleDraft = {
    side: ProConSide
    title: string
    weight: number
    type: ProConConditionType
    /** Whole currency a year, as typed ("150k"). */
    amount: string
    kind: string
    workplace: string
    engagement: string
    employment: string
    days: string
    /** Stars, as typed ("3.5"). */
    rating: string
    text: string
}

export type ConditionInput =
    | 'amount'
    | 'kind'
    | 'workplace'
    | 'engagement'
    | 'employment'
    | 'days'
    | 'rating'
    | 'text'
    | null

export function conditionInput(type: ProConConditionType): ConditionInput {
    switch (type) {
        case 'payAtLeast':
        case 'payBelow':
            return 'amount'
        case 'hasItem':
            return 'kind'
        case 'workplaceIs':
            return 'workplace'
        case 'engagementIs':
            return 'engagement'
        case 'employmentIs':
            return 'employment'
        case 'onsiteDaysAtLeast':
            return 'days'
        case 'ratingAtLeast':
        case 'ratingBelow':
            return 'rating'
        case 'locationContains':
            return 'text'
        case 'unlimitedPto':
        case 'noBenefits':
            return null
    }
}

export function newProConRuleDraft(side: ProConSide = 'pro'): ProConRuleDraft {
    return {
        side,
        title: '',
        weight: DEFAULT_WEIGHT,
        type: 'payAtLeast',
        amount: '',
        kind: ITEM_KINDS[0]!.value,
        workplace: WORKPLACE_TYPES[0].value,
        engagement: ENGAGEMENT_TYPES[0].value,
        employment: EMPLOYMENT_TYPES[0].value,
        days: '',
        rating: '',
        text: '',
    }
}

export function proConRuleDraftOf(rule: ProConRule): ProConRuleDraft {
    const draft = { ...newProConRuleDraft(rule.side), title: rule.title ?? '', weight: rule.weight }
    const c = rule.condition
    if (!c) return draft
    draft.type = c.type
    if (c.type === 'payAtLeast' || c.type === 'payBelow') draft.amount = String(c.amount / 100)
    if (c.type === 'hasItem') draft.kind = c.kind
    if (c.type === 'workplaceIs') draft.workplace = c.value
    if (c.type === 'engagementIs') draft.engagement = c.value
    if (c.type === 'employmentIs') draft.employment = c.value
    if (c.type === 'onsiteDaysAtLeast') draft.days = String(c.days)
    if (c.type === 'ratingAtLeast' || c.type === 'ratingBelow')
        draft.rating = formatRating(c.rating)
    if (c.type === 'locationContains') draft.text = c.text
    return draft
}

/** Null when the draft's condition is incomplete or out of range. */
export function conditionFromDraft(draft: ProConRuleDraft): ProConCondition | null {
    const figure = readFigure(draft.amount)
    const days = draft.days.trim() ? Number(draft.days) : NaN
    const raw: Record<ProConConditionType, unknown> = {
        payAtLeast: { amount: figure === null ? NaN : toHundredths(figure) },
        payBelow: { amount: figure === null ? NaN : toHundredths(figure) },
        hasItem: { kind: draft.kind },
        unlimitedPto: {},
        noBenefits: {},
        workplaceIs: { value: draft.workplace },
        engagementIs: { value: draft.engagement },
        employmentIs: { value: draft.employment },
        onsiteDaysAtLeast: { days },
        ratingAtLeast: { rating: readRating(draft.rating) },
        ratingBelow: { rating: readRating(draft.rating) },
        locationContains: { text: draft.text },
    }
    return normalizeCondition({ type: draft.type, ...(raw[draft.type] as object) })
}

export function proConRuleDraftProblem(draft: ProConRuleDraft): string | null {
    if (conditionFromDraft(draft)) return null
    switch (conditionInput(draft.type)) {
        case 'amount':
            return t('drafts.proConDraft.amountRequired')
        case 'days':
            return t('drafts.proConDraft.daysRequired', { max: MAX_ONSITE_DAYS })
        case 'rating':
            return t('drafts.proConDraft.ratingRequired')
        case 'text':
            return t('drafts.proConDraft.textRequired')
        default:
            return t('drafts.proConDraft.conditionRequired')
    }
}

export function proConRuleFromDraft(draft: ProConRuleDraft): NewProConRule | null {
    const condition = conditionFromDraft(draft)
    if (!condition) return null
    return {
        side: draft.side,
        title: draft.title.trim() || null,
        weight: draft.weight,
        condition,
    }
}
