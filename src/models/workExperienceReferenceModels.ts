import type { Contact } from './contactModels'
import type { DeletableDbModel } from './modelAbstractions'

/** A contact who can vouch for one experience. */
export interface WorkExperienceReference extends DeletableDbModel {
    workExperienceId: string
    /** Always live: deleting a contact stamps its links in the same transaction. */
    contact: Contact
    /** 'manager', 'peer', 'client'... */
    relationship: string | null
}

export interface NewWorkExperienceReference {
    workExperienceId: string
    contactId: string
    relationship: string | null
}

/** Only the label is editable; re-pointing a link is a remove and an add. */
export interface WorkExperienceReferenceUpdate {
    id: string
    relationship: string | null
}
