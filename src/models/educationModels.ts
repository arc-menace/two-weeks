import type { DeletableDbModel, NewDeletableDbModel } from './modelAbstractions'

export interface Education extends DeletableDbModel {
    school: string
    degree: string | null
    fieldOfStudy: string | null
    /** Free text; scales differ. */
    gpa: string | null
    /** Markdown. */
    description: string | null
    /** 'yyyy-mm'. An end month may be an expected one. */
    startMonth: string | null
    endMonth: string | null
    /** False when the user left without finishing. */
    graduated: boolean
    tags: string[]
}

export type NewEducation = NewDeletableDbModel<Education>

export type EducationUpdate = NewEducation & { id: string }
