// What one kind of interview (a job, outside work, ...) brings to the shared engine in
// interview.ts: its AI task and prompts, how its working copy changes, and how it starts
// from what is saved or from the new item's form. Methods, not function properties, so a
// spec for one kind's fields still fits the engine's table of every kind.
import type { AiPromptTaskId } from '../../shared/aiPrompts'
import type { InterviewForm, InterviewWorkingCopy } from '../../shared/ai'
import type { InterviewTranscript } from './interviewTranscripts'
import type { UpdateRules } from './interviewUpdate'

/** How a new item's interview starts from its form and follows it. */
export type InterviewFormSpec<S> = {
    /** The renderer's form, re-checked: IPC payloads are not trusted. */
    draftOf(raw: unknown): InterviewForm
    copyOfDraft(draft: InterviewForm): InterviewWorkingCopy<S>
    /**
     * Stores the form as the transcript's draft, and makes what changed there since main last
     * saw it the user's edit, so the AI hears of it. True if it made an edit.
     */
    takeForm(
        transcript: InterviewTranscript & { workingCopy: InterviewWorkingCopy<S> | null },
        raw: unknown,
    ): boolean
    /** The chat note for an edit takeForm made. */
    note(copy: InterviewWorkingCopy<S>): string
}

export type InterviewKindSpec<S> = {
    /** The AI task it runs as; its prompts are in prompts/<task>/. */
    task: AiPromptTaskId
    update: UpdateRules<S>
    /** Prompt parts left out of the system prompt, for a new item or a saved one. */
    skipPromptParts(saved: boolean): string[]
    /**
     * Interviews a whole section, never one item: its target's id is always null and it
     * always starts from what is saved, so it has no `form`.
     */
    section?: true
    /** What is saved, as the working copy starts; an AppError when the item is gone. */
    savedCopy(id: string | null): Promise<InterviewWorkingCopy<S>>
    /** Absent for a section, which has no form. */
    form?: InterviewFormSpec<S>
    /** The chat note for the user's edit to the item's own fields. */
    subjectEditNote: string
}
