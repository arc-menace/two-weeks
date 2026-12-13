import type { NewCompensation, JobListingSkill } from '../../models'
import type { ProConSide } from '../../models/applicationProConModels'
import type { CompanyKey } from './companies'

/** Where an application ends up. One per shape of timeline the seed covers. */
export type Track =
    | 'saved'
    | 'applied'
    | 'rejected'
    | 'ghosted'
    | 'interviewGhosted'
    | 'interviewRejected'
    | 'interviewsRejected'
    | 'interviewsGhosted'
    | 'offer'
    | 'counter'

/** One step of a hiring process: a status option and the title shown for it. */
export type Round = [status: string, title: string]

export type SeedListing<K extends string = CompanyKey> = {
    track: Track
    jobTitle: string
    company: K | null
    /** The staffing agency that listed it. */
    hirer?: K
    description: string | null
    employmentType?: string
    engagementType?: string
    contractLengthMonths?: number
    workplaceType?: string
    onsiteDaysPerWeek?: number
    location?: string
    travelPercent?: number
    seniority?: string
    skills?: JobListingSkill[]
    compensation?: NewCompensation
    estimate?: NewCompensation
    /** The offer, on the offer and counter tracks. */
    offer?: NewCompensation
    /** The user's counter, on the counter track. */
    counter?: NewCompensation
    /** What the counter asked for. Defaults to more base. */
    counterTitle?: string
    /** The company's answer to the counter: accepted in a closed search, a
     *  revised offer awaiting a reply in an open one. */
    final?: NewCompensation
    /** Overrides the search's rounds. */
    rounds?: Round[]
    /** An applied listing with its first round booked in the coming week. */
    upcoming?: boolean
    /** Logged without a link, e.g. a referral. */
    noUrl?: boolean
    favorite?: boolean
    prosCons?: [side: ProConSide, title: string, weight: number][]
}

export type SeedContact<K extends string = CompanyKey> = {
    firstName: string
    lastName: string
    jobTitle: string
    company: K
    notes: string | null
    preferredContactMethod?: string
}

export type SeedSearch<K extends string = CompanyKey> = {
    name: string
    icon: string
    /** The usual hiring process, in order. Tracks take as many rounds as they need. */
    rounds: Round[]
    listings: SeedListing<K>[]
    contacts: SeedContact<K>[]
}
