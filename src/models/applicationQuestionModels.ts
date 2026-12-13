import type { DeletableDbModel, NewDeletableDbModel } from './modelAbstractions'

/** A question an application's form asks, and the user's answer (sc-429). */
export interface ApplicationQuestion extends DeletableDbModel {
    question: string
    /** As typed, whitespace and all, since it is counted against the limit. */
    answer: string
    /** Null when the limit is off. */
    characterLimit: number | null
    /** Typing stops at the limit; otherwise characters past it are highlighted. */
    blockOverLimit: boolean
}

export type NewApplicationQuestion = Omit<
    NewDeletableDbModel<ApplicationQuestion>,
    'answer' | 'characterLimit' | 'blockOverLimit'
> &
    Partial<Pick<ApplicationQuestion, 'answer' | 'characterLimit' | 'blockOverLimit'>> & {
        applicationTrackerId: string
    }
