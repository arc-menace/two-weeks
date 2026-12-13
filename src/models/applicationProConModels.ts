import type { DeletableDbModel, NewDeletableDbModel } from './modelAbstractions'

export type ProConSide = 'pro' | 'con'

/** A pro or con the user wrote on one application. Rule matches are not stored; see ProConRule. */
export interface ApplicationProCon extends DeletableDbModel {
    side: ProConSide
    title: string
    notes: string | null
    /** 1 to 5. Pros add it to the score, cons subtract it. */
    weight: number
}

export type NewApplicationProCon = NewDeletableDbModel<ApplicationProCon> & {
    applicationTrackerId: string
}
