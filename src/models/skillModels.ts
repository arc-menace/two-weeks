import type { DeletableDbModel, NewDeletableDbModel } from './modelAbstractions'

/**
 * The user's experience with one skill. Journal tags stay plain strings and
 * read their years from here by name, so a skill tagged in several places has
 * one figure.
 */
export interface Skill extends DeletableDbModel {
    name: string
    yearsOfExperience: number | null
    note: string | null
}

export type NewSkill = NewDeletableDbModel<Skill>

export type SkillUpdate = NewSkill & { id: string }
