// The known values of a listing's position-type columns, and the bounds on its
// numeric fields. The type columns are open text, so the lists are what the
// renderer offers, not what the handler enforces.
//
// Same import rules as ipcContract.ts: no electron, no node, no drizzle.

import type { JobListing, JobListingUpdate } from '../models'
import { option } from './labels'

export const EMPLOYMENT_TYPES = [
    option('fullTime', 'shared.jobListing.employment.fullTime'),
    option('partTime', 'shared.jobListing.employment.partTime'),
    option('perDiem', 'shared.jobListing.employment.perDiem'),
] as const

export const ENGAGEMENT_TYPES = [
    option('permanent', 'shared.jobListing.engagement.permanent'),
    option('contract', 'shared.jobListing.engagement.contract'),
    option('contractToHire', 'shared.jobListing.engagement.contractToHire'),
    option('temporary', 'shared.jobListing.engagement.temporary'),
    option('seasonal', 'shared.jobListing.engagement.seasonal'),
    option('internship', 'shared.jobListing.engagement.internship'),
    option('apprenticeship', 'shared.jobListing.engagement.apprenticeship'),
] as const

export const WORKPLACE_TYPES = [
    option('onsite', 'shared.jobListing.workplace.onsite'),
    option('hybrid', 'shared.jobListing.workplace.hybrid'),
    option('remote', 'shared.jobListing.workplace.remote'),
] as const

// Ordered by rank: normalize.ts keeps the highest level a title or label names.
export const SENIORITY_LEVELS = [
    option('intern', 'shared.jobListing.seniority.intern'),
    option('entry', 'shared.jobListing.seniority.entry'),
    option('mid', 'shared.jobListing.seniority.mid'),
    option('senior', 'shared.jobListing.seniority.senior'),
    option('staff', 'shared.jobListing.seniority.staff'),
    option('lead', 'shared.jobListing.seniority.lead'),
    option('director', 'shared.jobListing.seniority.director'),
    option('executive', 'shared.jobListing.seniority.executive'),
] as const

export const MAX_ONSITE_DAYS = 7
export const MAX_CONTRACT_LENGTH_MONTHS = 120

export function isValidOnsiteDays(value: number): boolean {
    return Number.isInteger(value) && value >= 0 && value <= MAX_ONSITE_DAYS
}

export const MAX_TRAVEL_PERCENT = 100

export function isValidTravelPercent(value: number): boolean {
    return Number.isInteger(value) && value >= 0 && value <= MAX_TRAVEL_PERCENT
}

export function isValidContractLength(value: number): boolean {
    return Number.isInteger(value) && value >= 1 && value <= MAX_CONTRACT_LENGTH_MONTHS
}

/** Onsite days only mean something for a hybrid job. */
export function hasOnsiteDays(workplaceType: string | null): boolean {
    return workplaceType === 'hybrid'
}

/** A permanent or unknown engagement is open-ended, so it has no length. */
export function hasContractLength(engagementType: string | null): boolean {
    return engagementType !== null && engagementType !== 'permanent'
}

/**
 * A listing in the shape `updateJobListing` takes. Enumerated, not spread: the
 * update takes the company and hirer as ids rather than the hydrated refs, and
 * sends no pay, which has its own channels. The description goes only when the
 * caller has it, so an update built from a held listing leaves it alone.
 */
export function jobListingUpdateOf(
    listing: JobListing & { description?: string | null },
): JobListingUpdate {
    return {
        id: listing.id,
        jobTitle: listing.jobTitle,
        companyId: listing.company?.id ?? null,
        hirerId: listing.hirer?.id ?? null,
        ...(listing.description !== undefined && { description: listing.description }),
        jobListingUrl: listing.jobListingUrl,
        datePosted: listing.datePosted,
        employmentType: listing.employmentType,
        engagementType: listing.engagementType,
        contractLengthMonths: listing.contractLengthMonths,
        workplaceType: listing.workplaceType,
        onsiteDaysPerWeek: listing.onsiteDaysPerWeek,
        travelPercent: listing.travelPercent,
        seniority: listing.seniority,
        location: listing.location,
        companyLocationId: listing.companyLocationId,
        skills: listing.skills.map((skill) => ({ ...skill })),
        compensationId: listing.compensation?.id ?? null,
    }
}
