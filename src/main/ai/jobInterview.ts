// The work experience interview: a job's own fields and its highlights. A saved
// job is read here, not taken from the renderer; a new one starts from its form,
// whose company the user can change while the interview runs.
import {
    SUBJECT_KEY,
    type InterviewDraftContext,
    type InterviewExperienceFields,
    type InterviewWorkingCopy,
} from '../../shared/ai'
import { sameCompanyName } from '../../shared/companyName'
import { isValidMonth, normalizeTags } from '../../shared/journal'
import type { WorkExperience } from '../../models'
import { AppError } from '../handlers/shared'
import { GetWorkExperience } from '../handlers/workExperienceHandler'
import type { InterviewFormSpec, InterviewKindSpec } from './interviewKind'
import { isUuid } from './interviewTranscripts'
import {
    checkMonths,
    monthOrNull,
    refuse,
    requiredText,
    tagsOf,
    textOrNull,
    workingEntriesOf,
    type Readers,
    type UpdateRules,
} from './interviewUpdate'

const MAX_DRAFT_TEXT = 20_000

const EXPERIENCE_FIELDS: Readers<InterviewExperienceFields> = {
    title: requiredText,
    companyName: textOrNull,
    startMonth: monthOrNull,
    endMonth: monthOrNull,
    current: (value, key) =>
        typeof value === 'boolean' ? value : refuse(`"${key}" must be true or false.`),
    description: textOrNull,
    tags: tagsOf,
}

export const JOB_UPDATE_RULES: UpdateRules<InterviewExperienceFields> = {
    tag: 'work_experience_update',
    subjectName: 'experience',
    subject: EXPERIENCE_FIELDS,
    settleSubject(job) {
        const next = job.current ? { ...job, endMonth: null } : job
        checkMonths(next.startMonth, next.endMonth)
        return next
    },
    maxEntries: 50,
}

function draftOf(raw: unknown): InterviewDraftContext {
    const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
    const formText = (v: unknown) =>
        typeof v === 'string' && v.trim() ? v.trim().slice(0, MAX_DRAFT_TEXT) : null
    const month = (v: unknown) => (typeof v === 'string' && isValidMonth(v) ? v : null)
    return {
        title: formText(r.title) ?? '',
        companyName: formText(r.companyName),
        startMonth: month(r.startMonth),
        endMonth: month(r.endMonth),
        current: r.current === true,
        description: formText(r.description),
        tags: normalizeTags(r.tags) ?? [],
    }
}

/** A saved job as the working copy starts: its fields, and its entries under short refs. */
function workingCopyOf(
    experience: WorkExperience,
): InterviewWorkingCopy<InterviewExperienceFields> {
    return {
        subject: {
            title: experience.title,
            companyName: experience.company?.name ?? null,
            startMonth: experience.startMonth,
            endMonth: experience.endMonth,
            current: experience.endMonth === null && experience.startMonth !== null,
            description: experience.description,
            tags: [...experience.tags],
        },
        entries: workingEntriesOf(experience.entries),
    }
}

export const JOB_INTERVIEW: InterviewKindSpec<InterviewExperienceFields> = {
    task: 'work-experience-interview',
    update: JOB_UPDATE_RULES,
    skipPromptParts: (saved) => (saved ? [] : ['review.md']),
    async savedCopy(id) {
        const experience = isUuid(id) ? await GetWorkExperience(id) : null
        if (!experience) throw new AppError('errors.ai.interview.jobGone')
        return workingCopyOf(experience)
    },
    form: {
        draftOf,
        copyOfDraft(draft) {
            const job = draft as InterviewDraftContext
            return { subject: { ...job, tags: [...job.tags] }, entries: [] }
        },
        // Only the company: a fill keeps the one picked on the form (JRN-AI-36).
        takeForm,
        note: (copy) =>
            copy.subject.companyName
                ? `You changed the company on the form to “${copy.subject.companyName}”`
                : 'You removed the company on the form',
    },
    subjectEditNote: 'You edited the job',
}

function takeForm(
    transcript: Parameters<InterviewFormSpec<InterviewExperienceFields>['takeForm']>[0],
    raw: unknown,
) {
    const form = draftOf(raw)
    // A job's transcript only ever holds a job's form.
    const seen = transcript.draft as InterviewDraftContext | null
    transcript.draft = form
    const copy = transcript.workingCopy
    if (!copy || (seen && sameCompanyName(seen.companyName, form.companyName))) return false
    if (sameCompanyName(copy.subject.companyName, form.companyName)) return false
    transcript.workingCopy = {
        ...copy,
        subject: { ...copy.subject, companyName: form.companyName },
    }
    if (!transcript.userEdits.includes(SUBJECT_KEY)) transcript.userEdits.push(SUBJECT_KEY)
    return true
}
