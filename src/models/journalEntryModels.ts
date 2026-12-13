import type { DeletableDbModel, NewDeletableDbModel, Open } from './modelAbstractions'

/** Presets live in shared/journal.ts; the user can type anything. */
export type JournalEntryType = Open<'project' | 'accomplishment' | 'shoutout'>

/** A number or outcome worth highlighting, e.g. `{ value: '40%', label: 'faster CI builds' }`. */
export interface KeyMetric {
    value: string
    label: string
}

export interface JournalEntry extends DeletableDbModel {
    /** Null for an entry that belongs to no job. */
    workExperienceId: string | null
    type: JournalEntryType
    title: string
    /** Markdown. */
    description: string | null
    /** 'yyyy-mm'. Either, both or neither may be set. */
    startMonth: string | null
    endMonth: string | null
    keyMetrics: KeyMetric[]
    tags: string[]
}

export type NewJournalEntry = NewDeletableDbModel<JournalEntry>

export type JournalEntryUpdate = NewJournalEntry & { id: string }
