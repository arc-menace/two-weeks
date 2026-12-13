import type { DeletableDbModel, NewDeletableDbModel } from './modelAbstractions'

export interface Award extends DeletableDbModel {
    /** The job it came from. May name a deleted job; read it as none then. */
    workExperienceId: string | null
    name: string
    issuer: string | null
    /** Markdown. */
    description: string | null
    /** 'yyyy-mm'. */
    receivedMonth: string | null
    tags: string[]
}

export type NewAward = NewDeletableDbModel<Award>

export type AwardUpdate = NewAward & { id: string }
