// `journal export`: what the AI tools are sent, plus the profile and references they leave out.
import { resumeJournalOf } from '../../../main/ai/resumeImportJournal'
import {
    compareAwards,
    compareCertifications,
    compareEducation,
    compareWorkExperiences,
} from '../../../shared/journal'
import type { Connection } from '../../connection'
import type { Command, Output } from '../../spec'
import { profileOf } from './profile'
import { contactName, loadJournal } from './shared'

export async function exportJournal(app: Connection): Promise<Output> {
    const journal = await loadJournal(app)
    const jobsInOrder = [...journal.workExperiences].sort(compareWorkExperiences)
    const prompt = JSON.parse(
        resumeJournalOf(
            journal.user,
            jobsInOrder,
            journal.standaloneEntries,
            [...journal.education].sort(compareEducation),
            [...journal.certifications].sort(compareCertifications),
            [...journal.awards].sort(compareAwards),
        ).prompt,
    ) as { experiences: Record<string, unknown>[] } & Record<string, unknown>
    const data = {
        profile: profileOf(journal.user),
        ...prompt,
        experiences: prompt.experiences.map((e, i) => ({
            ...e,
            references: jobsInOrder[i]!.references.map((r) => ({
                name: contactName(r.contact),
                relationship: r.relationship,
                jobTitle: r.contact.jobTitle,
                company: r.contact.company?.name ?? null,
                agreedToBeReference: r.contact.agreedToBeReference,
            })),
        })),
        skills: journal.skills.map((s) => ({
            name: s.name,
            years: s.yearsOfExperience,
            note: s.note,
        })),
    }
    return { data, text: JSON.stringify(data, null, 2) }
}

export const commands: Command[] = [
    {
        usage: 'journal export',
        summary: 'The whole journal as JSON, as the AI tools read it',
        run: (app) => exportJournal(app),
    },
]
