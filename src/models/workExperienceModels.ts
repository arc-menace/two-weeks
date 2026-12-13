import type { Company, NewCompany } from './companyModels'
import type { JournalEntry, NewJournalEntry } from './journalEntryModels'
import type { DeletableDbModel, NewDeletableDbModel } from './modelAbstractions'
import type { WorkExperienceReference } from './workExperienceReferenceModels'

export interface WorkExperience extends DeletableDbModel {
    company: Company | null
    title: string
    /** Markdown. */
    description: string | null
    /** 'yyyy-mm'. Kept as a string end to end — see shared/journal.ts. */
    startMonth: string | null
    /** 'yyyy-mm', or null for a current role. */
    endMonth: string | null
    tags: string[]

    /** By their position key, so the order added unless one moved in later. */
    entries: JournalEntry[]
    references: WorkExperienceReference[]
}

/** Entries and references have their own channels; only the two saves below nest entries. */
export type NewWorkExperience = Omit<
    NewDeletableDbModel<WorkExperience>,
    'company' | 'entries' | 'references'
> & {
    companyId: string | null
    /** Created in the same transaction and linked; leave `companyId` null. */
    newCompany?: NewCompany | null
}

export type WorkExperienceUpdate = NewWorkExperience & { id: string }

/** An entry written with its job, which supplies the job's id. */
export type NewOwnJournalEntry = Omit<NewJournalEntry, 'workExperienceId'>

/** A new job and its entries, written in one transaction: one Save, one write. */
export type NewWorkExperienceWithEntries = NewWorkExperience & { entries: NewOwnJournalEntry[] }

/** An interview's changes to one owner's entries: a job's, or those outside any job. */
export interface EntryChanges {
    created: NewOwnJournalEntry[]
    updated: (NewOwnJournalEntry & { id: string })[]
    /** Ids of the owner's entries. One already deleted is skipped. */
    removed: string[]
}

export interface EntryChangesSaved {
    /** In the order given, for undo. */
    createdIds: string[]
    /** Only the entries this save deleted, so undo restores no more. */
    removedIds: string[]
}

/** A saved job's interview save: the job and each entry change, in one transaction. */
export interface WorkExperienceSave extends EntryChanges {
    experience: WorkExperienceUpdate
}

export interface WorkExperienceSaved extends EntryChangesSaved {
    experience: WorkExperience
}

/** The outside-work interview's save: highlights that belong to no job, after the batch. */
export interface StandaloneEntriesSaved extends EntryChangesSaved {
    entries: JournalEntry[]
}
