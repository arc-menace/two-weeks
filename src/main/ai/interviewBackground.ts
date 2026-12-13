// What the journal already knows about the user beyond the item being recorded,
// for the interview's opening message, marking the item itself where it is listed. Email and phone stay out: the model has
// no use for them.
import type { Award, Certification, Education, JournalEntry, Skill, User } from '../../models'
import type { InterviewKind, InterviewTarget } from '../../shared/ai'

export type InterviewBackground = {
    location: string | null
    links: { label: string; url: string }[]
    education: {
        school: string
        degree: string | null
        fieldOfStudy: string | null
        startMonth: string | null
        endMonth: string | null
        graduated: boolean
        tags: string[]
        /** The education this interview is about. */
        beingInterviewed?: true
    }[]
    certifications: {
        name: string
        issuer: string | null
        issuedMonth: string | null
        expiresMonth: string | null
        tags: string[]
    }[]
    awards: {
        name: string
        issuer: string | null
        receivedMonth: string | null
        /** True when it came from the job being recorded. */
        forThisJob: boolean
        /** The award this interview is about. */
        beingInterviewed?: true
        description: string | null
        tags: string[]
    }[]
    /**
     * Highlights that belong to no job, so the model doesn't record them again under this one.
     * Left out of the outside-work interview, whose draft already holds them.
     */
    otherHighlights: {
        type: string
        title: string
        startMonth: string | null
        endMonth: string | null
        description: string | null
        tags: string[]
    }[]
    /** The journal's general notes, markdown. */
    notes: string | null
    /** The user's own figure and words; null when they gave none. */
    skills: { name: string; years: number | null; note: string | null }[]
}

export function interviewBackgroundOf(
    user: User | null,
    education: Education[],
    certifications: Certification[],
    awards: Award[],
    standaloneEntries: JournalEntry[],
    skills: Skill[],
    target: InterviewTarget,
): InterviewBackground {
    const isTarget = (kind: InterviewKind, id: string) => target.kind === kind && target.id === id
    return {
        location: user?.location ?? null,
        links: user?.links ?? [],
        education: education.map((e) => ({
            school: e.school,
            degree: e.degree,
            fieldOfStudy: e.fieldOfStudy,
            startMonth: e.startMonth,
            endMonth: e.endMonth,
            graduated: e.graduated,
            tags: e.tags,
            ...(isTarget('education', e.id) && { beingInterviewed: true as const }),
        })),
        certifications: certifications.map((c) => ({
            name: c.name,
            issuer: c.issuer,
            issuedMonth: c.issuedMonth,
            expiresMonth: c.expiresMonth,
            tags: c.tags,
        })),
        awards: awards.map((a) => ({
            name: a.name,
            issuer: a.issuer,
            receivedMonth: a.receivedMonth,
            forThisJob:
                target.kind === 'job' && target.id !== null && a.workExperienceId === target.id,
            description: a.description,
            tags: a.tags,
            ...(isTarget('award', a.id) && { beingInterviewed: true as const }),
        })),
        otherHighlights: (target.kind === 'outsideWork' ? [] : standaloneEntries).map((e) => ({
            type: e.type,
            title: e.title,
            startMonth: e.startMonth,
            endMonth: e.endMonth,
            description: e.description,
            tags: e.tags,
        })),
        notes: user?.journalNotes ?? null,
        skills: skills.map((s) => ({ name: s.name, years: s.yearsOfExperience, note: s.note })),
    }
}
