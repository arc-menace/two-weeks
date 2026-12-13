import type { DeletableDbModel, NewDeletableDbModel } from './modelAbstractions'

/** An office at a company, where its listings can say the job is (sc-322). */
export interface CompanyLocation extends DeletableDbModel {
    companyId: string
    label: string | null
    address: string
    /** One way, from the user's home. Typed in by the user. */
    commuteMinutes: number | null
    commuteMiles: number | null
}

export type NewCompanyLocation = NewDeletableDbModel<CompanyLocation>

// The company is not re-pointed: an office stays at the company it was added to.
export type CompanyLocationUpdate = Omit<NewCompanyLocation, 'companyId'> & { id: string }
