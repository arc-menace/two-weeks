// What main reads off a pasted listing url, already in the app's values. Every
// field is null when no source had it. Same import rules as ipcContract.ts — no
// electron, no node.
import type { JobListingSkill, NewCompensation } from '../models'

/** LinkedIn's terms ban automated reading, so the app never requests a listing there. lnkd.in is its short links. */
export const isLinkedIn = (url: URL) => /(^|\.)(linkedin\.com|lnkd\.in)\.?$/i.test(url.hostname)

export type ParsedListing = {
    jobTitle: string | null
    companyName: string | null
    /** The hiring company's own site, for a company made from this listing. */
    companyUrl: string | null
    /** Markdown. */
    description: string | null
    /** Local midnight, like a date input's value. */
    datePosted: Date | null
    employmentType: string | null
    engagementType: string | null
    workplaceType: string | null
    onsiteDaysPerWeek: number | null
    /** Several places are joined with '; '. */
    location: string | null
    travelPercent: number | null
    seniority: string | null
    /** Null rather than empty when no source named any. */
    skills: JobListingSkill[] | null
    /** In hundredths, ready to save with the listing. Never an empty package. */
    compensation: NewCompensation | null
}

export const EMPTY_PARSED_LISTING: ParsedListing = {
    jobTitle: null,
    companyName: null,
    companyUrl: null,
    description: null,
    datePosted: null,
    employmentType: null,
    engagementType: null,
    workplaceType: null,
    onsiteDaysPerWeek: null,
    location: null,
    travelPercent: null,
    seniority: null,
    skills: null,
    compensation: null,
}
