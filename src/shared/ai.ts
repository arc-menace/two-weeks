// What the renderer and main agree on for AI sessions: the model and thinking
// choices, the interview's wire events, and the finished result's shape. Same
// import rules as ipcContract.ts — no electron, no node, no drizzle.
import type { KeyMetric } from '../models'
import type { Message } from '../i18n'

/** The provider a user starts with, and falls back to when theirs is gone. */
export const DEFAULT_AI_PROVIDER = 'claude'

/** The line every reply must open with (main/ai/canary.ts). Here because the dev trace marks it too. */
export const CANARY = '🐤'

/** What a provider can do, so a feature that needs more can hide or explain. */
export type AiCapabilities = {
    /** Takes a thinking level (AI_EFFORTS). */
    effort: boolean
    /** Can be given web search or fetch tools. */
    webTools: boolean
    /**
     * Its web session was tried and held to web tools alone. Without it the app turns the other
     * tools off one by one, unproven, so Settings warns before web search is allowed.
     */
    webToolsOnly: boolean
    /**
     * Can be given read-only file tools held to one folder, so the resume chat can read the
     * user's other documents (sc-290). Only where the CLI itself refuses reads outside it.
     */
    folderTools: boolean
    /** Can run with no tools at all, sandboxed from the user's files and config. */
    toolFreeRun: boolean
    /** Tokens of context the smallest of its models holds. */
    maxContextTokens: number
}

export type AiModelInfo = {
    id: string
    label: string
    supportsEffort: boolean
    /** Ids folded into this one; a setting saved while one was listed on its own still means this model. */
    variantIds?: string[]
    /** A small or auto-picked model that may be too slow or miss the reply format some tasks need; pickers warn. */
    limited?: true
}

/** A provider as the renderer sees it, from `ai:providers`. */
export type AiProviderInfo = {
    id: string
    label: string
    /** Where to get it, for when it isn't installed. */
    installUrl: string
    installed: boolean
    version: string | null
    /** null when not installed or the provider can't tell (sc-391). */
    signedIn: boolean | null
    /** The app can run its sign-in; else the user signs in from a terminal. */
    canSignIn: boolean
    capabilities: AiCapabilities
    /** Empty when `modelsError` is set. */
    models: AiModelInfo[]
    /** Why the models couldn't be listed, e.g. the CLI timed out; null when they were. */
    modelsError: Message | null
    /** For conversations, when the user has not picked one. */
    defaultModel: string
    /** For small extraction jobs like "Read with AI". */
    smallModel: string
    /** For writing a document with the user, like the resume chat. */
    writingModel: string
}

/**
 * From `ai:startSignIn`: the page to finish signing in on, null if the CLI never printed one,
 * whether the card offers a box for a code the page shows, and whether the CLI opened the page.
 */
export type AiSignInStart = { url: string | null; takesCode: boolean; opensPage: boolean }

/** Thinking levels; a provider maps them to its own flag. */
export const AI_EFFORTS = ['low', 'medium', 'high', 'max'] as const
export type AiEffort = (typeof AI_EFFORTS)[number]
export const DEFAULT_AI_EFFORT: AiEffort = 'low'
// Editing a whole document rewards more thought than a quick extraction.
export const DEFAULT_RESUME_AI_EFFORT: AiEffort = 'medium'

export function isAiEffort(value: unknown): value is AiEffort {
    return AI_EFFORTS.includes(value as AiEffort)
}

/**
 * `model` if the provider offers it, or the model it was folded into, else `fallback`, else
 * the provider's first model: a provider may not list its own hardcoded fallback, and a task
 * with no picker (claim check) would otherwise be stuck.
 */
export function modelOrDefault(models: readonly AiModelInfo[], model: unknown, fallback: string) {
    const saved =
        models.find((m) => m.id === model) ??
        models.find((m) => m.variantIds?.some((id) => id === model))
    if (saved) return saved.id
    if (models.some((m) => m.id === fallback)) return fallback
    return models[0]?.id ?? fallback
}

/** What an interview is about. Each kind has its own prompts, draft and save. */
export const INTERVIEW_KINDS = ['job', 'outsideWork', 'education', 'award'] as const
export type InterviewKind = (typeof INTERVIEW_KINDS)[number]

/**
 * Kinds that interview a whole section rather than one item: the target's id is always null,
 * the draft starts as everything saved there, and there is no form.
 */
export const SECTION_INTERVIEW_KINDS = ['outsideWork'] as const satisfies readonly InterviewKind[]
export type SectionInterviewKind = (typeof SECTION_INTERVIEW_KINDS)[number]
export type ItemInterviewKind = Exclude<InterviewKind, SectionInterviewKind>

export const isSectionInterviewKind = (kind: InterviewKind): kind is SectionInterviewKind =>
    (SECTION_INTERVIEW_KINDS as readonly InterviewKind[]).includes(kind)

/** A saved item by id, or the form for a new one when `id` is null. A section's id is always null. */
export type InterviewTarget = { kind: InterviewKind; id: string | null }

export const sameInterviewTarget = (a: InterviewTarget, b: InterviewTarget) =>
    a.kind === b.kind && a.id === b.id

/** What the user had typed into the new-experience form when the interview started. */
export type InterviewDraftContext = InterviewExperienceFields

/** An education's own fields, as its interview and its form have them. */
export type InterviewEducationFields = {
    school: string
    degree: string | null
    fieldOfStudy: string | null
    gpa: string | null
    startMonth: string | null
    endMonth: string | null
    graduated: boolean
    description: string | null
    tags: string[]
}

/** An award's own fields. The job it came from stays the form's, so the AI can't move it. */
export type InterviewAwardFields = {
    name: string
    issuer: string | null
    receivedMonth: string | null
    description: string | null
    tags: string[]
}

/** The item's own fields in a working copy, by kind; a section has none. */
export type InterviewSubjects = {
    job: InterviewExperienceFields
    outsideWork: null
    education: InterviewEducationFields
    award: InterviewAwardFields
}
export type InterviewSubject = InterviewSubjects[InterviewKind]

/** A new item's form as the interview gets it, for any item kind. */
export type InterviewForm = NonNullable<InterviewSubject>

export type AiUsage = { inputTokens: number; outputTokens: number }

export type InterviewTranscriptMessage = {
    /** 'note' is the app speaking, e.g. "You edited the job". */
    role: 'assistant' | 'user' | 'note'
    text: string
    /** An assistant reply's tokens, fix-up turns included, when the provider reports them. */
    usage?: AiUsage
}

/** A transcript's chat as plain text, for a later interview to read or the user to copy. */
export function transcriptText(messages: readonly InterviewTranscriptMessage[]) {
    return messages
        .map((m) =>
            m.role === 'note'
                ? `(${m.text})`
                : `${m.role === 'user' ? 'User' : 'Interviewer'}: ${m.text}`,
        )
        .join('\n\n')
}

/** An unfinished interview, as kept on disk and handed back to the renderer. */
export type SavedInterview = {
    id: string
    /** The new item's form when it was last sent; null for a saved item or a section. */
    draft: InterviewForm | null
    messages: InterviewTranscriptMessage[]
    /** Null only before the first session has started. */
    workingCopy: InterviewWorkingCopy | null
    /** A saved item or section as the interview read it, to tell its changes by (interviewRebase.ts); null for a new item. */
    startCopy: InterviewWorkingCopy | null
    /** Tokens over every session of this interview; null until a provider reports any. */
    usage: AiUsage | null
}

/** How a restored interview picks up: the user's next message. */
export type InterviewResume = { message: string }

export type InterviewStartOptions = {
    /** One of the active provider's models. */
    model: string
    effort: AiEffort
    /** Names the transcript file and stays across resumes. Defaults to the session id. */
    transcriptId?: string
    /** Continues the open transcript `transcriptId` in a new session. */
    resume?: InterviewResume
} & (
    | { target: { kind: ItemInterviewKind; id: null }; draft: InterviewForm }
    /** A saved item or a section: main reads it itself. */
    | { target: InterviewTarget & { id: string }; draft?: undefined }
    | { target: { kind: SectionInterviewKind; id: null }; draft?: undefined }
)

export type InterviewResultEntry = {
    /** The saved entry this rewrites; absent for a new one. */
    id?: string
    type: string
    title: string
    startMonth: string | null
    endMonth: string | null
    description: string | null
    keyMetrics: KeyMetric[]
    tags: string[]
}

export type InterviewExperienceFields = {
    title: string
    companyName: string | null
    startMonth: string | null
    endMonth: string | null
    current: boolean
    description: string | null
    tags: string[]
}

export type InterviewEntryFields = Omit<InterviewResultEntry, 'id'>

/** An entry in the working copy, under the ref the model and the app call it by. */
export type InterviewWorkingEntry = InterviewResultEntry & {
    ref: string
    /** A saved entry that has been changed in this interview. */
    updated?: true
    /** A saved entry suggested for removal, until it is kept or the changes are saved. */
    removal?: { reason: string | null }
}

/** In a working copy's `changed` and edit keys, the item's own fields rather than an entry. */
export const SUBJECT_KEY = 'subject'

/**
 * The item as the interview has it so far, the model and the user both editing it: its own
 * fields (`subject`, null for a section) and the highlights under it.
 */
export type InterviewWorkingCopy<S = InterviewSubject> = {
    subject: S
    entries: InterviewWorkingEntry[]
}

/** What the user changes in the working copy by hand. */
export type InterviewEdit =
    | { op: 'set'; fields: InterviewForm }
    | { op: 'update'; ref: string; fields: InterviewEntryFields }
    | { op: 'remove'; ref: string }
    | { op: 'keep'; ref: string }

/** What an edit leaves: the working copy after it, and the chat note it adds. */
export type InterviewEditResult = { workingCopy: InterviewWorkingCopy; note: string }

/** The working copy as the job form and the review take it, already validated by main. */
export type WorkExperienceInterviewResult = {
    experience: InterviewExperienceFields
    entries: InterviewResultEntry[]
    /** Saved entries suggested for removal. Always empty for a new job. */
    removedEntries: { id: string; reason: string | null }[]
}

export function resultOfWorkingCopy(
    copy: InterviewWorkingCopy<InterviewExperienceFields>,
): WorkExperienceInterviewResult {
    return {
        experience: { ...copy.subject, tags: [...copy.subject.tags] },
        ...entriesOfWorkingCopy(copy),
    }
}

/** The highlights half of a result: the ones kept, and the saved ones suggested for removal. */
export function entriesOfWorkingCopy(
    copy: InterviewWorkingCopy,
): Pick<WorkExperienceInterviewResult, 'entries' | 'removedEntries'> {
    return {
        entries: copy.entries
            .filter((e) => !e.removal)
            .map(({ ref: _ref, updated: _updated, removal: _removal, ...entry }) => ({
                ...entry,
                keyMetrics: entry.keyMetrics.map((m) => ({ ...m })),
                tags: [...entry.tags],
            })),
        removedEntries: copy.entries.flatMap((e) =>
            e.removal && e.id ? [{ id: e.id, reason: e.removal.reason }] : [],
        ),
    }
}

/**
 * Everything main tells the renderer about a running interview. The CLI's own
 * stream (tool calls, thinking, raw JSON) never crosses; only these.
 */
export type InterviewEventBody =
    | { type: 'text'; text: string }
    /** A hidden update block has started, or is being rewritten after a bad one. */
    | { type: 'updating' }
    /** `usage` is the reply's tokens, when the provider reported any. */
    | { type: 'turnEnd'; usage?: AiUsage }
    /** The interview's tokens so far, over every session, as they come in. */
    | { type: 'usage'; usage: AiUsage }
    /** `changed` holds the refs the model touched, and SUBJECT_KEY for the item's own fields. */
    | { type: 'workingCopy'; workingCopy: InterviewWorkingCopy; changed: string[] }
    /** `signIn`: signing the provider in again would fix it, so the chat offers to (sc-391). */
    | { type: 'error'; message: Message; signIn?: true }
    | { type: 'ended' }

export type InterviewEvent = InterviewEventBody & { sessionId: string }

/** Longest message the user can send in one turn. */
export const MAX_INTERVIEW_MESSAGE_LENGTH = 20_000
