//even though a status is an appended list of updates so the user can see the status over time,
//there is still the ability for the user to change or remove a status update in the chain, in case

import type { StatusKind } from '../shared/applicationStatus'
import type { ContactMethod } from '../shared/contactMethod'
import type { Compensation } from './compensationModels'

//they made a change by mistake
/** Of the stamps, a read carries only the ones the dates read (`statusSortKey`,
 *  `isStatusComplete`): the tracker's `stepsUpdated` stands in for the rest (sc-731). */
export interface ApplicationTrackerStatus {
    id: string
    /** When the step was logged: the date of an undated step. */
    objectCreated: Date
    status: string
    /** The user's own name for the event ("Panel with the CTO"), shown on the
     *  details page in place of `status`. Null means show `status`. */
    title: string | null
    /** When the event happened or is scheduled to happen, as opposed to when the
     *  row was written. Null means "no date given". */
    eventDate: Date | null
    /** False is all-day, since older and imported steps hold a time nobody set. */
    eventHasTime: boolean
    /** When `eventDate` last moved to another day; set by the handlers, never by a payload. */
    eventDateSetAt: Date | null
    /** Length of a timed event; null without a time, or for the export's default. */
    durationMinutes: number | null
    /** An address or a meeting link. */
    location: string | null
    /** How the user made contact, for the work search report. Null when not recorded. */
    contactMethod: ContactMethod | null
    /** Timeline order, ascending, as a fractional key (shared/orderKey.ts). Set by
     *  the handlers (date placement, drag), never by an update payload. */
    position: string

    /** The user's explicit answer to "has this happened yet", set by clicking the
     *  step. Null means they have not said, and `user.autoCompleteStatuses`
     *  decides from `eventDate` — read it through `isStatusComplete()` in
     *  shared/applicationStatus.ts rather than directly. */
    completed: boolean | null

    /** Copied off the chosen status option, not referenced — see
     *  ApplicationStatusOption. Null for the timeline's default dot/accent. */
    icon: string | null
    /** '#rrggbb', or null. */
    color: string | null
    /** Copied off the option like icon and color. Null for none. */
    kind: StatusKind | null

    /** The pay this event carries: an offer, a counter, the accepted terms.
     *  Owned by the event, linked by id like a listing's package. */
    compensation: Compensation | null
    /** False when the pay is the user's own ask, so the summary skips it. */
    compensationFromCompany: boolean
}

export type NewApplicationTrackerStatus = Omit<
    ApplicationTrackerStatus,
    | 'id'
    | 'objectCreated'
    | 'compensation'
    | 'compensationFromCompany'
    | 'position'
    | 'eventDateSetAt'
> & {
    applicationTrackerId: string
    compensationId: string | null
    /** Defaults to true. */
    compensationFromCompany?: boolean
}

/** What an update sends: the package by id, since pay is written through its own
 *  channels. Built by `statusUpdateOf()`. */
export type ApplicationTrackerStatusUpdate = Omit<
    NewApplicationTrackerStatus,
    'applicationTrackerId' | 'compensationFromCompany'
> & { id: string; compensationFromCompany: boolean }
