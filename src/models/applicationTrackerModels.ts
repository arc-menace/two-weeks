import type { ApplicationContact } from './applicationContactModels'
import type { ApplicationDocument } from './applicationDocumentModels'
import type { ApplicationProCon } from './applicationProConModels'
import type { ApplicationQuestion } from './applicationQuestionModels'
import type { ApplicationTrackerStatus } from './applicationTrackerStatusModels'
import type { NewCompany } from './companyModels'
import type { NewCompensation } from './compensationModels'
import type { JobListing, NewJobListing } from './jobListingModels'
import type { DeletableDbModel } from './modelAbstractions'

export interface ApplicationTracker extends DeletableDbModel {
    /** An id, not the search: the renderer holds the searches, and every tracker read would carry a copy (sc-475). */
    jobSearchId: string
    /** Owned: created with the tracker and deleted with it. */
    jobListing: JobListing
    statuses: ApplicationTrackerStatus[]
    /** Newest write to its live steps and their pay, which carry no edit stamps (sc-731); read via `lastUpdated()`. */
    stepsUpdated: Date | null
    /** The user's own; rule matches are computed, see shared/prosCons.ts. */
    prosCons: ApplicationProCon[]
    /** The application form's questions, oldest first (sc-429). */
    questions: ApplicationQuestion[]
    /** Linked resumes and cover letters, oldest first. */
    documents: ApplicationDocument[]
    /** The people on it, oldest first. */
    contacts: ApplicationContact[]
    /** Its resume navigator folder (sc-375); null under Applications itself. */
    folderId: string | null
    favorite: boolean
    /** Markdown. */
    notes: string | null
    /** How the user found the job: a known origin's value or their own text; read via `originLabel`. */
    origin: string | null
    /** When the offer-accepted celebration showed; it shows once. */
    celebratedAt: Date | null
}

/** What `applicationTracker:update` writes. The rest has its own channels. */
export type ApplicationTrackerUpdate = Pick<
    ApplicationTracker,
    'id' | 'jobSearchId' | 'notes' | 'origin'
>

/** An application and the listing it applies to, the only way either is created. */
export type NewApplication = {
    jobSearchId: string
    jobListing: NewJobListing
    /** Created in the same transaction as the listing's stated pay. Leave
     *  `jobListing.compensationId` null when passing one. */
    compensation?: NewCompensation | null
    /** The listing's company, created in the same transaction. Leave
     *  `jobListing.companyId` null when passing one. */
    newCompany?: NewCompany | null
    /** Defaults to the Applied date, else now; on or before the Applied day, never after today. */
    savedAt?: Date
    /** A null date means applied on an unknown day, as an import's future date becomes. */
    applied?: { eventDate: Date | null } | null
    notes?: string | null
    origin?: string | null
}

/** Named as on `ApplicationTracker`, so the handler can reuse the tracker read's clauses (sc-451). */
export type TrackerPartKind = 'statuses' | 'prosCons' | 'questions' | 'documents' | 'contacts'

export type TrackerPartIds = Partial<Record<TrackerPartKind, string[]>>

/** The lists come along so a re-read can add a new row in place and drop a deleted one. */
export interface TrackerParts {
    /** By live tracker owning an asked part (live or deleted); ids in a tracker read's order. */
    lists: Record<string, TrackerPartIds>
    /** The asked rows still live. An asked id missing here is gone. */
    rows: { [K in TrackerPartKind]?: ApplicationTracker[K] }
    /** Each tracker in `lists`, since a step write moves it. */
    stepsUpdated: Record<string, Date | null>
}
