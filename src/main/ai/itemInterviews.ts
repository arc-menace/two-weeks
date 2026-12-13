// The education and award interviews: one item's own fields, with no entries under it.
// A saved item is read here; a new one starts from its form. Unlike a job's, the form has
// no field the user picks while the interview runs, so a fill simply replaces it.
import type {
    InterviewAwardFields,
    InterviewEducationFields,
    InterviewForm,
    InterviewWorkingCopy,
} from '../../shared/ai'
import { isValidMonth, normalizeTags } from '../../shared/journal'
import { AppError } from '../handlers/shared'
import { GetEducation } from '../handlers/educationHandler'
import { GetAward } from '../handlers/awardHandler'
import type { InterviewFormSpec, InterviewKindSpec } from './interviewKind'
import { isUuid } from './interviewTranscripts'
import {
    checkMonths,
    monthOrNull,
    refuse,
    requiredText,
    tagsOf,
    textOrNull,
    type Readers,
    type UpdateRules,
} from './interviewUpdate'

const MAX_DRAFT_TEXT = 20_000

const record = (raw: unknown) =>
    typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
const formText = (v: unknown) =>
    typeof v === 'string' && v.trim() ? v.trim().slice(0, MAX_DRAFT_TEXT) : null
const formMonth = (v: unknown) => (typeof v === 'string' && isValidMonth(v) ? v : null)

/** A form whose fields need no follow-up: the draft is kept, and a fill replaces the form. */
function plainForm<S extends InterviewForm>(draftOf: (raw: unknown) => S): InterviewFormSpec<S> {
    return {
        draftOf,
        copyOfDraft: (draft) => ({
            subject: { ...(draft as S), tags: [...draft.tags] },
            entries: [],
        }),
        takeForm(transcript, raw) {
            transcript.draft = draftOf(raw)
            return false
        },
        note: () => '',
    }
}

const EDUCATION_FIELDS: Readers<InterviewEducationFields> = {
    school: requiredText,
    degree: textOrNull,
    fieldOfStudy: textOrNull,
    gpa: textOrNull,
    startMonth: monthOrNull,
    endMonth: monthOrNull,
    graduated: (value, key) =>
        typeof value === 'boolean' ? value : refuse(`"${key}" must be true or false.`),
    description: textOrNull,
    tags: tagsOf,
}

export const EDUCATION_UPDATE_RULES: UpdateRules<InterviewEducationFields> = {
    tag: 'education_update',
    subjectName: 'education',
    subject: EDUCATION_FIELDS,
    settleSubject(education) {
        checkMonths(education.startMonth, education.endMonth)
        return education
    },
    maxEntries: 0,
}

function educationDraftOf(raw: unknown): InterviewEducationFields {
    const r = record(raw)
    return {
        school: formText(r.school) ?? '',
        degree: formText(r.degree),
        fieldOfStudy: formText(r.fieldOfStudy),
        gpa: formText(r.gpa),
        startMonth: formMonth(r.startMonth),
        endMonth: formMonth(r.endMonth),
        graduated: r.graduated !== false,
        description: formText(r.description),
        tags: normalizeTags(r.tags) ?? [],
    }
}

export const EDUCATION_INTERVIEW: InterviewKindSpec<InterviewEducationFields> = {
    task: 'education-interview',
    update: EDUCATION_UPDATE_RULES,
    skipPromptParts: () => [],
    async savedCopy(id): Promise<InterviewWorkingCopy<InterviewEducationFields>> {
        const education = isUuid(id) ? await GetEducation(id) : null
        if (!education) throw new AppError('errors.ai.interview.educationGone')
        return {
            subject: {
                school: education.school,
                degree: education.degree,
                fieldOfStudy: education.fieldOfStudy,
                gpa: education.gpa,
                startMonth: education.startMonth,
                endMonth: education.endMonth,
                graduated: education.graduated,
                description: education.description,
                tags: [...education.tags],
            },
            entries: [],
        }
    },
    form: plainForm(educationDraftOf),
    subjectEditNote: 'You edited the education',
}

const AWARD_FIELDS: Readers<InterviewAwardFields> = {
    name: requiredText,
    issuer: textOrNull,
    receivedMonth: monthOrNull,
    description: textOrNull,
    tags: tagsOf,
}

export const AWARD_UPDATE_RULES: UpdateRules<InterviewAwardFields> = {
    tag: 'award_update',
    subjectName: 'award',
    subject: AWARD_FIELDS,
    maxEntries: 0,
}

function awardDraftOf(raw: unknown): InterviewAwardFields {
    const r = record(raw)
    return {
        name: formText(r.name) ?? '',
        issuer: formText(r.issuer),
        receivedMonth: formMonth(r.receivedMonth),
        description: formText(r.description),
        tags: normalizeTags(r.tags) ?? [],
    }
}

export const AWARD_INTERVIEW: InterviewKindSpec<InterviewAwardFields> = {
    task: 'award-interview',
    update: AWARD_UPDATE_RULES,
    skipPromptParts: () => [],
    async savedCopy(id): Promise<InterviewWorkingCopy<InterviewAwardFields>> {
        const award = isUuid(id) ? await GetAward(id) : null
        if (!award) throw new AppError('errors.ai.interview.awardGone')
        return {
            subject: {
                name: award.name,
                issuer: award.issuer,
                receivedMonth: award.receivedMonth,
                description: award.description,
                tags: [...award.tags],
            },
            entries: [],
        }
    },
    form: plainForm(awardDraftOf),
    subjectEditNote: 'You edited the award',
}
