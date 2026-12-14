import type { DeletableDbModel } from './modelAbstractions'

/** A person on one application. The contact itself is read from the journal
 *  store by id, so an edit to it needs no tracker refresh. */
export interface ApplicationContact extends DeletableDbModel {
    applicationTrackerId: string
    /** Always live: deleting a contact stamps its links in the same transaction. */
    contactId: string
    /** 'recruiter', 'hiring manager'... */
    role: string | null
}

export interface NewApplicationContact {
    applicationTrackerId: string
    contactId: string
    role: string | null
    /** Usage only, never saved: set by the add flow that just made the contact, which main can't tell. */
    createdContact?: boolean
}

/** Only the role is editable; re-pointing a link is a remove and an add. */
export interface ApplicationContactUpdate {
    id: string
    role: string | null
}
