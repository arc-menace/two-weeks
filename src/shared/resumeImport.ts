// Importing a resume into the journal (sc-327): the files it reads and the shape
// of what the AI proposes, new items and changes to saved ones, before the user
// picks what to keep. Same import rules as ipcContract.ts.
import type { KeyMetric, ProfileLink } from '../models'
import type { AiUsage } from './ai'

export const RESUME_IMPORT_EXTENSIONS = ['pdf', 'docx', 'txt', 'md'] as const
export const MAX_RESUME_BYTES = 10 * 1024 * 1024
/** A long resume is a few thousand words; past this it's not a resume. */
export const MAX_RESUME_CHARS = 60_000

/** A picked file as text, ready to send to the AI. */
export type ResumeFile = { fileName: string; text: string }

export type ResumeProfileProposal = {
    firstName: string | null
    lastName: string | null
    email: string | null
    phone: string | null
    location: string | null
    links: ProfileLink[]
}

export type ResumeHighlightProposal = {
    type: string
    title: string
    startMonth: string | null
    endMonth: string | null
    description: string | null
    keyMetrics: KeyMetric[]
    tags: string[]
}

export type ResumeExperienceProposal = {
    title: string
    companyName: string | null
    startMonth: string | null
    endMonth: string | null
    current: boolean
    description: string | null
    tags: string[]
    highlights: ResumeHighlightProposal[]
}

export type ResumeEducationProposal = {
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

export type ResumeCertificationProposal = {
    name: string
    issuer: string | null
    credentialId: string | null
    url: string | null
    issuedMonth: string | null
    expiresMonth: string | null
    description: string | null
    tags: string[]
}

export type ResumeAwardProposal = {
    name: string
    issuer: string | null
    receivedMonth: string | null
    /** Index into `experiences` of the new job it came from. */
    experience: number | null
    /** The saved job it came from; set only when `experience` is null. */
    workExperienceId: string | null
    description: string | null
    tags: string[]
}

export type ResumeSkillProposal = { name: string; years: number | null }

// What an update may change. The title, school or name is how the item is
// known, so it stays; a highlight's title can change, since its ref finds it.
export type ResumeExperienceFields = Pick<
    ResumeExperienceProposal,
    'startMonth' | 'endMonth' | 'current' | 'description' | 'tags'
>
export type ResumeHighlightFields = ResumeHighlightProposal
export type ResumeEducationFields = Omit<ResumeEducationProposal, 'school'>
export type ResumeCertificationFields = Omit<ResumeCertificationProposal, 'name'>
export type ResumeAwardFields = Pick<
    ResumeAwardProposal,
    'issuer' | 'receivedMonth' | 'description' | 'tags'
>

/** A saved item the resume adds to: all it holds now, and only the fields that change. */
export type ResumeUpdate<T> = { id: string; label: string; current: T; changes: Partial<T> }

export type ResumeExperienceUpdate = ResumeUpdate<ResumeExperienceFields> & {
    highlights: ResumeHighlightProposal[]
    highlightUpdates: ResumeUpdate<ResumeHighlightFields>[]
}

/** Everything the AI read from the resume, merged against the journal by main but not yet saved. */
export type ResumeImportProposal = {
    profile: ResumeProfileProposal
    experiences: ResumeExperienceProposal[]
    experienceUpdates: ResumeExperienceUpdate[]
    /** Highlights that belong to no job: side projects, volunteering, mentoring (sc-376). */
    highlights: ResumeHighlightProposal[]
    highlightUpdates: ResumeUpdate<ResumeHighlightFields>[]
    education: ResumeEducationProposal[]
    educationUpdates: ResumeUpdate<ResumeEducationFields>[]
    certifications: ResumeCertificationProposal[]
    certificationUpdates: ResumeUpdate<ResumeCertificationFields>[]
    awards: ResumeAwardProposal[]
    awardUpdates: ResumeUpdate<ResumeAwardFields>[]
    skills: ResumeSkillProposal[]
    /** The journal's notes after the merge, whole; null when they wouldn't change. */
    notes: string | null
    /** Items in the reply that couldn't be read and were left out. */
    dropped: number
    usage: AiUsage | null
}
