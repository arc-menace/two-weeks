import type { ContactMethod } from '../shared/contactMethod'
import type { JobSearchActivityKind } from '../shared/jobSearchActivity'
import type { DeletableDbModel, NewDeletableDbModel } from './modelAbstractions'

/**
 * Work search activity that belongs to no application (sc-499): a job fair, a workshop, a
 * resume posted on a job board. Owned by its job search; listed on the work search report.
 */
export interface JobSearchActivity extends DeletableDbModel {
    jobSearchId: string
    kind: JobSearchActivityKind
    /** "Denver Tech Job Fair", "Posted resume on Indeed". */
    name: string
    /** Local midnight of the day it happened. */
    eventDate: Date
    /** An address or a link. */
    location: string | null
    /** A person's name or a confirmation number. */
    contact: string | null
    contactMethod: ContactMethod | null
    /** Printed on the report. */
    notes: string | null
}

export type NewJobSearchActivity = NewDeletableDbModel<JobSearchActivity>

export type JobSearchActivityUpdate = Omit<NewJobSearchActivity, 'jobSearchId'> & { id: string }
