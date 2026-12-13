// The editable shapes behind the journal's inline forms, and the conversions
// to and from the models. A module rather than the components, because
// `<script setup>` cannot export a type.
//
// Text fields are '' rather than null because that is what an <input>
// round-trips; months are '' or 'yyyy-mm', which is exactly what
// <input type="month"> reads and writes, so they never pass through a Date.
import type {
    Award,
    Certification,
    Education,
    JournalEntry,
    KeyMetric,
    NewAward,
    NewCertification,
    NewEducation,
    NewJournalEntry,
    NewOwnJournalEntry,
    NewWorkExperience,
    WorkExperience,
    EntryChanges,
} from '../models'
import type {
    InterviewAwardFields,
    InterviewDraftContext,
    InterviewEducationFields,
    InterviewEntryFields,
    InterviewExperienceFields,
    InterviewResultEntry,
    WorkExperienceInterviewResult,
} from '../shared/ai'
import { t } from '../i18n'
import { journalEntryTypePresets } from '../shared/journal'
import { toSiteUrl } from '../shared/externalLink'

const orNull = (value: string) => (value.trim() ? value.trim() : null)

export type ExperienceDraft = {
    title: string
    companyId: string | null
    /** A name typed with no company picked, made in the save's own write unless one matches. */
    newCompanyName: string
    startMonth: string
    endMonth: string
    /** Null end month, shown as a toggle rather than a blank field. */
    current: boolean
    description: string
    tags: string[]
}

export function experienceDraftOf(experience: WorkExperience | null): ExperienceDraft {
    return {
        title: experience?.title ?? '',
        companyId: experience?.company?.id ?? null,
        newCompanyName: '',
        startMonth: experience?.startMonth ?? '',
        endMonth: experience?.endMonth ?? '',
        current: experience
            ? experience.endMonth === null && experience.startMonth !== null
            : false,
        description: experience?.description ?? '',
        tags: [...(experience?.tags ?? [])],
    }
}

export function experienceFromDraft(draft: ExperienceDraft): NewWorkExperience {
    return {
        title: draft.title.trim(),
        companyId: draft.companyId,
        startMonth: orNull(draft.startMonth),
        endMonth: draft.current ? null : orNull(draft.endMonth),
        description: orNull(draft.description),
        tags: [...draft.tags],
    }
}

/** Why the draft cannot be saved yet, or null. A blank end month with a start
 *  month would read back as a current role, so it has to be said explicitly. */
export function experienceDraftProblem(draft: ExperienceDraft): string | null {
    if (!draft.title.trim()) return t('drafts.journalDraft.titleRequired')
    if (!draft.current && draft.startMonth && !draft.endMonth) {
        return t('drafts.journalDraft.endMonthRequired')
    }
    if (!draft.current && draft.startMonth && draft.endMonth < draft.startMonth) {
        return t('drafts.journalDraft.endBeforeStart')
    }
    return null
}

/** What the interview is told the user has typed so far. */
export function interviewContextOf(
    draft: ExperienceDraft,
    companyName: string | null,
): InterviewDraftContext {
    return {
        title: draft.title.trim(),
        companyName,
        startMonth: orNull(draft.startMonth),
        endMonth: draft.current ? null : orNull(draft.endMonth),
        current: draft.current,
        description: orNull(draft.description),
        tags: [...draft.tags],
    }
}

/** The interview's experience, replacing the form. The caller resolves the company. */
export function experienceDraftFromInterview(
    result: WorkExperienceInterviewResult,
    company: { companyId: string | null; newCompany: { name: string } | null },
): ExperienceDraft {
    const e = result.experience
    return {
        title: e.title,
        companyId: company.companyId,
        newCompanyName: company.newCompany?.name ?? '',
        startMonth: e.startMonth ?? '',
        endMonth: e.endMonth ?? '',
        current: e.current,
        description: e.description ?? '',
        tags: [...e.tags],
    }
}

/** The interview's job fields in the draft panel: the company is a name, not a pick. */
export type InterviewJobDraft = Omit<ExperienceDraft, 'companyId' | 'newCompanyName'> & {
    companyName: string
}

export function interviewJobDraftOf(fields: InterviewExperienceFields): InterviewJobDraft {
    return {
        title: fields.title,
        companyName: fields.companyName ?? '',
        startMonth: fields.startMonth ?? '',
        endMonth: fields.endMonth ?? '',
        current: fields.current,
        description: fields.description ?? '',
        tags: [...fields.tags],
    }
}

export function interviewFieldsFromJobDraft(draft: InterviewJobDraft): InterviewExperienceFields {
    return {
        title: draft.title.trim(),
        companyName: orNull(draft.companyName),
        startMonth: orNull(draft.startMonth),
        endMonth: draft.current ? null : orNull(draft.endMonth),
        current: draft.current,
        description: orNull(draft.description),
        tags: [...draft.tags],
    }
}

/** Looser than experienceDraftProblem: mid-interview, an end month may not be known yet. */
export function interviewJobDraftProblem(draft: InterviewJobDraft): string | null {
    if (!draft.title.trim()) return t('drafts.journalDraft.titleRequired')
    if (!draft.current && draft.startMonth && draft.endMonth && draft.endMonth < draft.startMonth) {
        return t('drafts.journalDraft.endBeforeStart')
    }
    return null
}

export type EntryDraft = {
    type: string
    title: string
    startMonth: string
    endMonth: string
    description: string
    keyMetrics: KeyMetric[]
    tags: string[]
}

export function entryDraftOf(entry: JournalEntry | null): EntryDraft {
    return {
        type: entry?.type ?? journalEntryTypePresets()[0]!,
        title: entry?.title ?? '',
        startMonth: entry?.startMonth ?? '',
        endMonth: entry?.endMonth ?? '',
        description: entry?.description ?? '',
        keyMetrics: (entry?.keyMetrics ?? []).map((m) => ({ ...m })),
        tags: [...(entry?.tags ?? [])],
    }
}

export function entryFromDraft(
    draft: EntryDraft,
    workExperienceId: string | null,
): NewJournalEntry {
    return { workExperienceId, ...ownEntryFromDraft(draft) }
}

/** For a write that sends the entry with its job, which supplies the id. */
export function ownEntryFromDraft(draft: EntryDraft): NewOwnJournalEntry {
    return {
        type: draft.type.trim(),
        title: draft.title.trim(),
        startMonth: orNull(draft.startMonth),
        endMonth: orNull(draft.endMonth),
        description: orNull(draft.description),
        keyMetrics: draft.keyMetrics.map(({ value, label }) => ({ value, label })),
        tags: [...draft.tags],
    }
}

export function entryDraftCopy(draft: EntryDraft): EntryDraft {
    return {
        ...draft,
        keyMetrics: draft.keyMetrics.map((m) => ({ ...m })),
        tags: [...draft.tags],
    }
}

export function entryDraftFromInterview(entry: InterviewResultEntry): EntryDraft {
    return {
        type: entry.type,
        title: entry.title,
        startMonth: entry.startMonth ?? '',
        endMonth: entry.endMonth ?? '',
        description: entry.description ?? '',
        keyMetrics: entry.keyMetrics.map((m) => ({ ...m })),
        tags: [...entry.tags],
    }
}

export function interviewEntryFieldsFromDraft(draft: EntryDraft): InterviewEntryFields {
    return ownEntryFromDraft(draft)
}

/** One change an interview on a saved job suggests for its entries, until Save. */
export type EntryChange =
    | { kind: 'new'; draft: EntryDraft }
    | { kind: 'updated'; original: JournalEntry; draft: EntryDraft }
    | { kind: 'removed'; original: JournalEntry; reason: string | null }

/**
 * A saved job's interview result as changes to its entries. Rewrites that change
 * nothing are dropped, and so is anything about an entry no longer saved.
 */
export function entryChangesFromInterview(
    result: Pick<WorkExperienceInterviewResult, 'entries' | 'removedEntries'>,
    saved: JournalEntry[],
): EntryChange[] {
    const byId = new Map(saved.map((e) => [e.id, e]))
    const changes: EntryChange[] = []
    for (const entry of result.entries) {
        const draft = entryDraftFromInterview(entry)
        if (entry.id === undefined) {
            changes.push({ kind: 'new', draft })
            continue
        }
        const original = byId.get(entry.id)
        if (original && !sameDraft(draft, entryDraftOf(original))) {
            changes.push({ kind: 'updated', original, draft })
        }
    }
    for (const { id, reason } of result.removedEntries) {
        const original = byId.get(id)
        if (original) changes.push({ kind: 'removed', original, reason })
    }
    return changes
}

/** The entry changes of an interview's save, as the job's and outside work's saves take them. */
export function entrySaveOf(changes: EntryChange[]): EntryChanges {
    const save: EntryChanges = { created: [], updated: [], removed: [] }
    for (const change of changes) {
        if (change.kind === 'new') save.created.push(ownEntryFromDraft(change.draft))
        else if (change.kind === 'updated')
            save.updated.push({ id: change.original.id, ...ownEntryFromDraft(change.draft) })
        else save.removed.push(change.original.id)
    }
    return save
}

export function entryDraftProblem(draft: EntryDraft): string | null {
    if (!draft.type.trim()) return t('drafts.journalDraft.typeRequired')
    if (!draft.title.trim()) return t('drafts.journalDraft.titleRequired')
    if (draft.startMonth && draft.endMonth && draft.endMonth < draft.startMonth) {
        return t('drafts.journalDraft.endBeforeStart')
    }
    return null
}

export type EducationDraft = {
    school: string
    degree: string
    fieldOfStudy: string
    startMonth: string
    endMonth: string
    /** The form's checkbox, so it reads the way the user ticks it. */
    didNotGraduate: boolean
    gpa: string
    description: string
    tags: string[]
}

export function educationDraftOf(
    education: Education | InterviewEducationFields | null,
): EducationDraft {
    return {
        school: education?.school ?? '',
        degree: education?.degree ?? '',
        fieldOfStudy: education?.fieldOfStudy ?? '',
        startMonth: education?.startMonth ?? '',
        endMonth: education?.endMonth ?? '',
        didNotGraduate: education ? !education.graduated : false,
        gpa: education?.gpa ?? '',
        description: education?.description ?? '',
        tags: [...(education?.tags ?? [])],
    }
}

/** Also an interview's education fields, which are a new education's. */
export function educationFromDraft(draft: EducationDraft): NewEducation & InterviewEducationFields {
    return {
        school: draft.school.trim(),
        degree: orNull(draft.degree),
        fieldOfStudy: orNull(draft.fieldOfStudy),
        startMonth: orNull(draft.startMonth),
        endMonth: orNull(draft.endMonth),
        graduated: !draft.didNotGraduate,
        gpa: orNull(draft.gpa),
        description: orNull(draft.description),
        tags: [...draft.tags],
    }
}

export function educationDraftProblem(draft: EducationDraft): string | null {
    if (!draft.school.trim()) return t('drafts.journalDraft.schoolRequired')
    if (draft.startMonth && draft.endMonth && draft.endMonth < draft.startMonth) {
        return t('drafts.journalDraft.endBeforeStart')
    }
    return null
}

export type CertificationDraft = {
    name: string
    issuer: string
    issuedMonth: string
    expiresMonth: string
    credentialId: string
    url: string
    description: string
    tags: string[]
}

export function certificationDraftOf(certification: Certification | null): CertificationDraft {
    return {
        name: certification?.name ?? '',
        issuer: certification?.issuer ?? '',
        issuedMonth: certification?.issuedMonth ?? '',
        expiresMonth: certification?.expiresMonth ?? '',
        credentialId: certification?.credentialId ?? '',
        url: certification?.url ?? '',
        description: certification?.description ?? '',
        tags: [...(certification?.tags ?? [])],
    }
}

export function certificationFromDraft(draft: CertificationDraft): NewCertification {
    return {
        name: draft.name.trim(),
        issuer: orNull(draft.issuer),
        issuedMonth: orNull(draft.issuedMonth),
        expiresMonth: orNull(draft.expiresMonth),
        credentialId: orNull(draft.credentialId),
        url: orNull(draft.url),
        description: orNull(draft.description),
        tags: [...draft.tags],
    }
}

export function certificationDraftProblem(draft: CertificationDraft): string | null {
    if (!draft.name.trim()) return t('drafts.journalDraft.nameRequired')
    if (draft.issuedMonth && draft.expiresMonth && draft.expiresMonth < draft.issuedMonth) {
        return t('drafts.journalDraft.expiryBeforeIssue')
    }
    if (draft.url.trim() && !toSiteUrl(draft.url)) return t('drafts.journalDraft.urlInvalid')
    return null
}

/** Order-sensitive structural equality, for the drafts' dirty checks. */
export function sameDraft(a: unknown, b: unknown): boolean {
    return JSON.stringify(a) === JSON.stringify(b)
}

export type AwardDraft = {
    name: string
    issuer: string
    receivedMonth: string
    /** '' for none. */
    workExperienceId: string
    description: string
    tags: string[]
}

export function awardDraftOf(award: Award | null): AwardDraft {
    return {
        name: award?.name ?? '',
        issuer: award?.issuer ?? '',
        receivedMonth: award?.receivedMonth ?? '',
        workExperienceId: award?.workExperienceId ?? '',
        description: award?.description ?? '',
        tags: [...(award?.tags ?? [])],
    }
}

/** An award's interview fields, filled into its form: the job it came from stays as picked. */
export function awardDraftFromInterview(
    fields: InterviewAwardFields,
    workExperienceId: string | null,
): AwardDraft {
    return {
        name: fields.name,
        issuer: fields.issuer ?? '',
        receivedMonth: fields.receivedMonth ?? '',
        workExperienceId: workExperienceId ?? '',
        description: fields.description ?? '',
        tags: [...fields.tags],
    }
}

/** The form as its interview gets it, without the job it came from. */
export function interviewAwardOf(draft: AwardDraft): InterviewAwardFields {
    const { workExperienceId: _job, ...fields } = awardFromDraft(draft)
    return fields
}

export function awardFromDraft(draft: AwardDraft): NewAward {
    return {
        name: draft.name.trim(),
        issuer: orNull(draft.issuer),
        receivedMonth: orNull(draft.receivedMonth),
        workExperienceId: draft.workExperienceId || null,
        description: orNull(draft.description),
        tags: [...draft.tags],
    }
}

export function awardDraftProblem(draft: AwardDraft): string | null {
    return draft.name.trim() ? null : t('drafts.journalDraft.nameRequired')
}
