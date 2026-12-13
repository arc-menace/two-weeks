// The one change announcement main sends the renderer (sc-351). See docs.md,
// "Change announcements".
import type { DocumentChange } from './documents'

/** The records the renderer re-reads on their own. A write to a row they own (a
 *  package, a journal entry) is announced as the record that owns it. */
export const CHANGE_TABLES = [
    'user',
    'deviceSettings',
    'jobSearch',
    'company',
    'companyLocation',
    'applicationTracker',
    /** A tracker's parts (sc-451); written with the tracker itself, they are announced as it. */
    'jobListing',
    'applicationTrackerStatus',
    'applicationProCon',
    'applicationQuestion',
    'applicationDocument',
    'applicationContact',
    'applicationStatusOption',
    'proConRule',
    'workExperience',
    /** Only entries with no work experience; a job's own are announced as the job. */
    'journalEntry',
    'contact',
    'skill',
    'education',
    'certification',
    'award',
    'navigatorFolder',
    'jobSearchActivity',
] as const

export type ChangeTable = (typeof CHANGE_TABLES)[number]

/** Ids per table that a write created, changed or deleted, and what other
 *  programs changed in the resume folder. */
export type DataChanges = { [T in ChangeTable]?: string[] } & { documents?: DocumentChange[] }

export function isEmptyChanges(changes: DataChanges) {
    return !changes.documents?.length && CHANGE_TABLES.every((table) => !changes[table]?.length)
}

/** `from` added into `into`, ids kept unique and folder changes in order. */
export function mergeChanges(into: DataChanges, from: DataChanges): DataChanges {
    for (const table of CHANGE_TABLES) {
        const ids = from[table]
        if (ids?.length) into[table] = [...new Set([...(into[table] ?? []), ...ids])]
    }
    if (from.documents?.length) into.documents = [...(into.documents ?? []), ...from.documents]
    return into
}
