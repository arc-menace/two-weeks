// What the resume chat and the question chat (sc-429) tell the model about the
// user and the application, and how a stopped chat's conversation is carried on.
import { resumeJournalOf, type ResumeJournal } from './resumeImportJournal'
import { GetUser } from '../handlers/userHandler'
import { GetJobListingDescription } from '../handlers/jobListingHandler'
import { GetAllEducation } from '../handlers/educationHandler'
import { GetAllCertifications } from '../handlers/certificationHandler'
import { GetAllAwards } from '../handlers/awardHandler'
import { GetStandaloneJournalEntries } from '../handlers/journalEntryHandler'
import { GetAllSkills } from '../handlers/skillHandler'
import { GetAllWorkExperiences } from '../handlers/workExperienceHandler'
import type { JobListing, JournalEntry } from '../../models'

/** A carried-on chat sends its latest messages, up to this many characters. */
const MAX_HISTORY_TEXT = 60_000
const MAX_LISTING_TEXT = 40_000

type ChatLine = { role?: unknown; text?: unknown }

/** The chat so far as text; the oldest messages go first when it runs long. */
export function historyText(raw: unknown) {
    const lines: string[] = []
    let length = 0
    const messages = Array.isArray(raw) ? [...(raw as ChatLine[])].reverse() : []
    for (const m of messages) {
        if (typeof m?.text !== 'string' || !m.text.trim()) continue
        const line =
            m.role === 'note'
                ? `(${m.text.trim()})`
                : `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text.trim()}`
        length += line.length
        if (length > MAX_HISTORY_TEXT) break
        lines.unshift(line)
    }
    return lines.join('\n\n')
}

/** What the model is told of the application's listing; the description is the listing's own words. */
export async function listingText(listing: JobListing) {
    // A listing read leaves the description out, so it is read on its own.
    const description = await GetJobListingDescription(listing.id)
    const skills = listing.skills.map((s) => (s.years ? `${s.name} (${s.years}+ years)` : s.name))
    return [
        `Job title: ${listing.jobTitle}`,
        listing.company && `Company: ${listing.company.name}`,
        listing.location && `Location: ${listing.location}`,
        listing.workplaceType && `Workplace: ${listing.workplaceType}`,
        listing.employmentType && `Employment: ${listing.employmentType}`,
        listing.seniority && `Seniority: ${listing.seniority}`,
        skills.length && `Skills it asks for: ${skills.join(', ')}`,
        description && `Description:\n\n${description}`,
    ]
        .filter(Boolean)
        .join('\n')
        .slice(0, MAX_LISTING_TEXT)
}

/**
 * The journal as resume import writes it (its refs are noise here), plus skills, location and links.
 * `experienceIds` keeps only those jobs, for a resume built from some of them (sc-297).
 */
export async function journalText(experienceIds?: readonly string[] | null) {
    return (await chatJournal(experienceIds)).text
}

/** The journal under its refs, and as the chats send it; the claim check (sc-295) needs both. */
export async function chatJournal(experienceIds?: readonly string[] | null): Promise<{
    journal: ResumeJournal
    text: string
    /** Every saved entry, in or out of a job. */
    entries: JournalEntry[]
}> {
    const [user, experiences, standalone, education, certifications, awards, skills] =
        await Promise.all([
            GetUser(),
            GetAllWorkExperiences(),
            GetStandaloneJournalEntries(),
            GetAllEducation(),
            GetAllCertifications(),
            GetAllAwards(),
            GetAllSkills(),
        ])
    const jobs = experienceIds
        ? experiences.filter((e) => experienceIds.includes(e.id))
        : experiences
    const journal = resumeJournalOf(user, jobs, standalone, education, certifications, awards)
    const text = JSON.stringify(
        {
            // The chat writes the resume header, so it gets the contact details the interview leaves out.
            name: [user.firstName, user.lastName].filter(Boolean).join(' ') || null,
            email: user.email,
            phone: user.phone,
            location: user.location,
            links: user.links,
            ...(JSON.parse(journal.prompt) as Record<string, unknown>),
            skills: skills.map((s) => ({
                name: s.name,
                years: s.yearsOfExperience,
                note: s.note,
            })),
        },
        null,
        1,
    )
    return { journal, text, entries: [...experiences.flatMap((e) => e.entries), ...standalone] }
}
