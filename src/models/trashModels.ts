import type { PaySlot } from './compensationModels'

/** The tables `trash:list` reads, each by the name its restore channel starts with. */
export const TRASH_ENTITIES = [
    'applicationTracker',
    'applicationTrackerStatus',
    'jobSearch',
    'company',
    'companyLocation',
    'contact',
    'applicationContact',
    'applicationProCon',
    'applicationQuestion',
    'applicationDocument',
    'workExperience',
    'journalEntry',
    'education',
    'certification',
    'award',
    'skill',
    'workExperienceReference',
    'applicationStatusOption',
    'proConRule',
    'compensation',
] as const

export type TrashEntity = (typeof TRASH_ENTITIES)[number]

/** A soft-deleted row its restore can bring back now. */
export interface TrashEntry {
    entity: TrashEntity
    id: string
    /** A few words to tell it by: a name or title, with what it belongs to. */
    label: string
    deletedAt: Date
    /** Pay only: the slot its restore puts it back into. */
    removedFrom: PaySlot | null
    /** Steps only: the live step it goes back after, null when it was first. */
    afterStepId: string | null
}
