import type { ProConCondition } from '../shared/prosCons'
import type { ProConSide } from './applicationProConModels'
import type { DeletableDbModel, NewDeletableDbModel } from './modelAbstractions'

/**
 * An auto pro or con: shown on every application its condition matches,
 * evaluated live, so editing a rule changes every application at once.
 */
export interface ProConRule extends DeletableDbModel {
    side: ProConSide
    /** Null shows the condition's own description. */
    title: string | null
    weight: number
    /** Null when the stored JSON can't be read; such a rule never matches. */
    condition: ProConCondition | null
}

export type NewProConRule = Omit<NewDeletableDbModel<ProConRule>, 'condition'> & {
    condition: ProConCondition
}

export type ProConRuleUpdate = NewProConRule & { id: string }
