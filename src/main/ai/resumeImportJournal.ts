// The journal as the resume import sends it (sc-327), so the model merges into
// what is saved instead of adding it again. Items go under short refs
// (`job-1`, `entry-3`) rather than ids, as in the interview, so the model never
// copies uuids and can only point at what it was shown.
import type {
    Award,
    Certification,
    Education,
    JournalEntry,
    User,
    WorkExperience,
} from '../../models'
import type {
    ResumeAwardFields,
    ResumeCertificationFields,
    ResumeEducationFields,
    ResumeExperienceFields,
    ResumeHighlightFields,
} from '../../shared/resumeImport'

/** A saved item under its ref, in the shape an update compares against. */
export type Saved<T> = { id: string; label: string; fields: T }

export type SavedJob = Saved<ResumeExperienceFields> & {
    /** The job's entries by ref; an update may only touch its own. */
    entries: Map<string, Saved<ResumeHighlightFields>>
}

export type ResumeJournal = {
    jobs: Map<string, SavedJob>
    /** Entries that belong to no job, by ref. */
    highlights: Map<string, Saved<ResumeHighlightFields>>
    education: Map<string, Saved<ResumeEducationFields>>
    certifications: Map<string, Saved<ResumeCertificationFields>>
    awards: Map<string, Saved<ResumeAwardFields>>
    notes: string | null
    /** What the model is sent, as JSON. */
    prompt: string
}

const jobLabel = (job: WorkExperience) =>
    job.company ? `${job.title} at ${job.company.name}` : job.title

export function resumeJournalOf(
    user: User | null,
    experiences: WorkExperience[],
    standaloneEntries: JournalEntry[],
    education: Education[],
    certifications: Certification[],
    awards: Award[],
): ResumeJournal {
    const jobs = new Map<string, SavedJob>()
    const jobRefs = new Map<string, string>()
    let entryCount = 0
    // One ref series across jobs and stand-alone, so a ref names one entry.
    const highlightOf = (e: JournalEntry, saved: Map<string, Saved<ResumeHighlightFields>>) => {
        const entryRef = `entry-${++entryCount}`
        const entry: ResumeHighlightFields = {
            type: e.type,
            title: e.title,
            startMonth: e.startMonth,
            endMonth: e.endMonth,
            description: e.description,
            keyMetrics: e.keyMetrics.map((m) => ({ ...m })),
            tags: [...e.tags],
        }
        saved.set(entryRef, { id: e.id, label: e.title, fields: entry })
        return { ref: entryRef, ...entry }
    }
    const promptJobs = experiences.map((job, i) => {
        const ref = `job-${i + 1}`
        jobRefs.set(job.id, ref)
        const fields: ResumeExperienceFields = {
            startMonth: job.startMonth,
            endMonth: job.endMonth,
            // A saved job has no flag: no end month with a start is a current role.
            current: job.endMonth === null && job.startMonth !== null,
            description: job.description,
            tags: [...job.tags],
        }
        const entries = new Map<string, Saved<ResumeHighlightFields>>()
        const promptEntries = job.entries.map((e) => highlightOf(e, entries))
        jobs.set(ref, { id: job.id, label: jobLabel(job), fields, entries })
        return {
            ref,
            title: job.title,
            companyName: job.company?.name ?? null,
            ...fields,
            highlights: promptEntries,
        }
    })

    const savedHighlights = new Map<string, Saved<ResumeHighlightFields>>()
    const promptHighlights = standaloneEntries.map((e) => highlightOf(e, savedHighlights))

    const savedEducation = new Map<string, Saved<ResumeEducationFields>>()
    const promptEducation = education.map((e, i) => {
        const ref = `edu-${i + 1}`
        const { id, school, degree, fieldOfStudy, gpa, startMonth, endMonth, graduated } = e
        const fields: ResumeEducationFields = {
            degree,
            fieldOfStudy,
            gpa,
            startMonth,
            endMonth,
            graduated,
            description: e.description,
            tags: [...e.tags],
        }
        savedEducation.set(ref, { id, label: school, fields })
        return { ref, school, ...fields }
    })

    const savedCertifications = new Map<string, Saved<ResumeCertificationFields>>()
    const promptCertifications = certifications.map((c, i) => {
        const ref = `cert-${i + 1}`
        const fields: ResumeCertificationFields = {
            issuer: c.issuer,
            credentialId: c.credentialId,
            url: c.url,
            issuedMonth: c.issuedMonth,
            expiresMonth: c.expiresMonth,
            description: c.description,
            tags: [...c.tags],
        }
        savedCertifications.set(ref, { id: c.id, label: c.name, fields })
        return { ref, name: c.name, ...fields }
    })

    const savedAwards = new Map<string, Saved<ResumeAwardFields>>()
    const promptAwards = awards.map((a, i) => {
        const ref = `award-${i + 1}`
        const fields: ResumeAwardFields = {
            issuer: a.issuer,
            receivedMonth: a.receivedMonth,
            description: a.description,
            tags: [...a.tags],
        }
        savedAwards.set(ref, { id: a.id, label: a.name, fields })
        // A deleted job's award reads as having none.
        const experience = a.workExperienceId ? (jobRefs.get(a.workExperienceId) ?? null) : null
        return { ref, name: a.name, ...fields, experience }
    })

    const notes = user?.journalNotes?.trim() || null
    return {
        jobs,
        highlights: savedHighlights,
        education: savedEducation,
        certifications: savedCertifications,
        awards: savedAwards,
        notes,
        prompt: JSON.stringify(
            {
                experiences: promptJobs,
                highlights: promptHighlights,
                education: promptEducation,
                certifications: promptCertifications,
                awards: promptAwards,
                notes,
            },
            null,
            1,
        ),
    }
}
