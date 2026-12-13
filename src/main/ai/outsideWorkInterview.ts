// The outside-work interview: every highlight that belongs to no job, as one list.
// There is no item and no form: it always starts from what is saved, and its history is
// every earlier outside-work interview.
import { GetStandaloneJournalEntries } from '../handlers/journalEntryHandler'
import type { InterviewKindSpec } from './interviewKind'
import { workingEntriesOf, type UpdateRules } from './interviewUpdate'

export const OUTSIDE_WORK_UPDATE_RULES: UpdateRules<null> = {
    tag: 'outside_work_update',
    subjectName: 'outsideWork',
    subject: null,
    maxEntries: 100,
}

export const OUTSIDE_WORK_INTERVIEW: InterviewKindSpec<null> = {
    task: 'outside-work-interview',
    update: OUTSIDE_WORK_UPDATE_RULES,
    skipPromptParts: () => [],
    section: true,
    async savedCopy() {
        return { subject: null, entries: workingEntriesOf(await GetStandaloneJournalEntries()) }
    },
    subjectEditNote: '',
}
