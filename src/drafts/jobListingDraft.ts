// The listing fields the Add modal and the details pane both edit, and the
// conversions to and from the model. Empty strings rather than nulls, because
// that is what an <input> or <select> round-trips; jobListingFromDraft puts the
// nulls back.
import type { JobListing, JobListingSkill, NewJobListing } from '../models'
import {
    hasContractLength,
    hasOnsiteDays,
    isValidContractLength,
    isValidOnsiteDays,
    isValidTravelPercent,
    MAX_CONTRACT_LENGTH_MONTHS,
    MAX_ONSITE_DAYS,
    MAX_TRAVEL_PERCENT,
} from '../shared/jobListing'
import { hasCommute } from '../shared/commute'
import { fromDateInputValue, toDateInputValue } from './statusDraft'
import { t } from '../i18n'

export type JobListingDraft = {
    jobTitle: string
    companyId: string | null
    hirerId: string | null
    jobListingUrl: string
    /** `yyyy-mm-dd`, as a date input reads it. */
    datePosted: string
    employmentType: string
    engagementType: string
    workplaceType: string
    /** Number inputs hand back a number once typed into. */
    onsiteDaysPerWeek: string | number
    location: string
    travelPercent: string | number
    seniority: string
    /** The company's office the job is at. Kept only while it is that company's. */
    companyLocationId: string | null
    skills: JobListingSkill[]
    contractLengthMonths: string | number
    description: string
}

/** The listing columns a draft writes; packages are saved on their own. */
export type JobListingFields = Omit<NewJobListing, 'compensationId'>

/** `description` comes on its own: a held listing doesn't carry it (see useListingDescription). */
export function jobListingDraftOf(
    listing: JobListing | null,
    description: string | null = null,
): JobListingDraft {
    return {
        jobTitle: listing?.jobTitle ?? '',
        companyId: listing?.company?.id ?? null,
        hirerId: listing?.hirer?.id ?? null,
        jobListingUrl: listing?.jobListingUrl ?? '',
        datePosted: listing?.datePosted ? toDateInputValue(listing.datePosted) : '',
        employmentType: listing?.employmentType ?? '',
        engagementType: listing?.engagementType ?? '',
        workplaceType: listing?.workplaceType ?? '',
        onsiteDaysPerWeek: listing?.onsiteDaysPerWeek?.toString() ?? '',
        location: listing?.location ?? '',
        travelPercent: listing?.travelPercent?.toString() ?? '',
        seniority: listing?.seniority ?? '',
        companyLocationId: listing?.companyLocationId ?? null,
        skills: (listing?.skills ?? []).map((s) => ({ ...s })),
        contractLengthMonths: listing?.contractLengthMonths?.toString() ?? '',
        description: description ?? '',
    }
}

/** A cleared field is null in the database, not an empty string, so "has no
 *  employment type" has one spelling. */
const toNullable = (value: string) => (value.trim() ? value.trim() : null)
const toNullableNumber = (value: string | number) =>
    value.toString().trim() ? Number(value) : null

export const showsOnsiteDays = (draft: JobListingDraft) =>
    hasOnsiteDays(draft.workplaceType || null)
export const showsOffice = (draft: JobListingDraft) => hasCommute(draft.workplaceType || null)
export const showsContractLength = (draft: JobListingDraft) =>
    hasContractLength(draft.engagementType || null)

/**
 * The draft as listing columns. A field hidden by the type it depends on is
 * written as null rather than kept, so switching hybrid to remote clears the
 * onsite days instead of leaving a value nothing shows.
 */
export function jobListingFromDraft(draft: JobListingDraft): JobListingFields {
    return {
        jobTitle: draft.jobTitle.trim(),
        companyId: draft.companyId,
        hirerId: draft.hirerId,
        jobListingUrl: toNullable(draft.jobListingUrl),
        datePosted: fromDateInputValue(draft.datePosted),
        employmentType: toNullable(draft.employmentType),
        engagementType: toNullable(draft.engagementType),
        workplaceType: toNullable(draft.workplaceType),
        onsiteDaysPerWeek: showsOnsiteDays(draft)
            ? toNullableNumber(draft.onsiteDaysPerWeek)
            : null,
        location: toNullable(draft.location),
        travelPercent: toNullableNumber(draft.travelPercent),
        seniority: toNullable(draft.seniority),
        // Remote jobs have no office; the handler also drops one that isn't the company's.
        companyLocationId: showsOffice(draft) ? draft.companyLocationId : null,
        skills: draft.skills.map((s) => ({ ...s })),
        contractLengthMonths: showsContractLength(draft)
            ? toNullableNumber(draft.contractLengthMonths)
            : null,
        description: toNullable(draft.description),
    }
}

export function onsiteDaysProblem(draft: JobListingDraft): string | null {
    const value = draft.onsiteDaysPerWeek.toString().trim()
    if (!showsOnsiteDays(draft) || !value || isValidOnsiteDays(Number(value))) return null
    return t('drafts.jobListingDraft.wholeNumberRange', { min: 0, max: MAX_ONSITE_DAYS })
}

export function contractLengthProblem(draft: JobListingDraft): string | null {
    const value = draft.contractLengthMonths.toString().trim()
    if (!showsContractLength(draft) || !value || isValidContractLength(Number(value))) return null
    return t('drafts.jobListingDraft.wholeNumberRange', { min: 1, max: MAX_CONTRACT_LENGTH_MONTHS })
}

export function travelProblem(draft: JobListingDraft): string | null {
    const value = draft.travelPercent.toString().trim()
    if (!value || isValidTravelPercent(Number(value))) return null
    return t('drafts.jobListingDraft.wholeNumberRange', { min: 0, max: MAX_TRAVEL_PERCENT })
}

/** Why the draft can't be saved, or null. */
export function jobListingDraftProblem(draft: JobListingDraft): string | null {
    if (!draft.jobTitle.trim()) return t('drafts.jobListingDraft.jobTitleRequired')
    const onsite = onsiteDaysProblem(draft)
    if (onsite) return t('drafts.jobListingDraft.onsiteDaysProblem', { problem: onsite })
    const contract = contractLengthProblem(draft)
    if (contract) return t('drafts.jobListingDraft.contractLengthProblem', { problem: contract })
    const travel = travelProblem(draft)
    if (travel) return t('drafts.jobListingDraft.travelProblem', { problem: travel })
    return null
}

const fieldText = (value: unknown) => (Array.isArray(value) ? JSON.stringify(value) : String(value))

/** Field by field, since a number input hands back a number for a typed string. */
export function sameListingDraft(a: JobListingDraft, b: JobListingDraft): boolean {
    return (Object.keys(a) as (keyof JobListingDraft)[]).every(
        (key) => fieldText(a[key]) === fieldText(b[key]),
    )
}

/** `current` with the fields `edited` changed since `start`, so a save keeps
 *  both the user's edits and a change made elsewhere to the other fields. */
export function rebaseListingDraft(
    edited: JobListingDraft,
    start: JobListingDraft,
    current: JobListingDraft,
): JobListingDraft {
    const merged = { ...current }
    for (const key of Object.keys(edited) as (keyof JobListingDraft)[]) {
        if (fieldText(edited[key]) !== fieldText(start[key])) {
            Object.assign(merged, { [key]: edited[key] })
        }
    }
    return merged
}
