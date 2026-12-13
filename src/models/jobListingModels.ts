import type { CompanyRef, NewCompany } from './companyModels'
import type { Compensation } from './compensationModels'
import type { DeletableDbModel, NewDeletableDbModel } from './modelAbstractions'

/** `years` is the experience the listing asks for, not the user's. */
export type JobListingSkill = { name: string; years: number | null }

export interface JobListing extends DeletableDbModel {
    jobTitle: string
    company: CompanyRef | null
    /** The agency that listed the job, when that is not the company it is for. */
    hirer: CompanyRef | null
    // No description: it is the one large column, so reads leave it out and
    // `jobListing:getDescription` loads it on demand. See docs/data.md.
    jobListingUrl: string | null
    datePosted: Date | null

    // Open text: the known values are in shared/jobListing.ts, but anything
    // else is legal. See docs/data.md, "Discriminators are open text".
    employmentType: string | null
    engagementType: string | null
    /** Length of a non-open-ended engagement. Drives contract-duration totals. */
    contractLengthMonths: number | null

    workplaceType: string | null
    onsiteDaysPerWeek: number | null
    location: string | null
    /** The office the job is at, always one of `company`'s. Null when none is
     *  picked, or the one picked was deleted or belongs to another company. */
    companyLocationId: string | null
    /** Percent of time spent travelling. A range keeps its upper bound; 0 is no travel. */
    travelPercent: number | null
    /** Open text; known values in shared/jobListing.ts. */
    seniority: string | null
    /** Tools, languages, certifications and the like the listing asks for. */
    skills: JobListingSkill[]

    /** The pay the listing states. Owned by the listing, which holds its
     *  foreign key, and hydrated on read. A listing write links an existing
     *  package by id rather than nesting one. */
    compensation: Compensation | null
}

// Reads hydrate the related rows; writes only need their ids. Derived from the
// read model so a new column shows up here automatically. Compensation has its
// own create call, so a listing names a package that already exists rather than
// nesting one to be created with it.
export type NewJobListing = Omit<
    NewDeletableDbModel<JobListing>,
    'company' | 'hirer' | 'compensation'
> & {
    companyId: string | null
    hirerId: string | null
    compensationId: string | null
    description: string | null
}

/** Left out, `description` keeps the column as it is, so a write from a view that
 *  never loaded it can't wipe it. */
export type JobListingUpdate = Omit<NewJobListing, 'description'> & {
    id: string
    description?: string | null
    /** Created in the same transaction and linked as the company; leave `companyId` null. */
    newCompany?: NewCompany | null
    /** Likewise for the hirer; leave `hirerId` null. */
    newHirer?: NewCompany | null
}
