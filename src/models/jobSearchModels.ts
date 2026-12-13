import type { DeletableDbModel, NewDeletableDbModel } from './modelAbstractions'

export interface JobSearch extends DeletableDbModel {
    name: string
    /** An icon basename, as on a status. Null shows `DEFAULT_JOB_SEARCH_ICON`. */
    icon: string | null
    startDate: Date | null
    endDate: Date | null
}

export type NewJobSearch = NewDeletableDbModel<JobSearch>
