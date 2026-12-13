// The contact modal's editable shape. Text fields are '' rather than null
// because that is what an <input> round-trips.
import type { Contact, ContactUpdate, NewContact } from '../models'
import { formatPhone } from '../shared/phone'

const orNull = (value: string) => (value.trim() ? value.trim() : null)

export type ContactDraft = {
    firstName: string
    lastName: string
    email: string
    phone: string
    profileUrl: string
    notes: string
    jobTitle: string
    companyId: string | null
    /** '' for no preference. */
    preferredContactMethod: string
    agreedToBeReference: boolean
}

export function emptyContactDraft(companyId: string | null = null): ContactDraft {
    return {
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        profileUrl: '',
        notes: '',
        jobTitle: '',
        companyId,
        preferredContactMethod: '',
        agreedToBeReference: false,
    }
}

export function contactDraftOf(contact: Contact): ContactDraft {
    return {
        firstName: contact.firstName,
        lastName: contact.lastName ?? '',
        email: contact.email ?? '',
        phone: contact.phone ?? '',
        profileUrl: contact.profileUrl ?? '',
        notes: contact.notes ?? '',
        jobTitle: contact.jobTitle ?? '',
        companyId: contact.company?.id ?? null,
        preferredContactMethod: contact.preferredContactMethod ?? '',
        agreedToBeReference: contact.agreedToBeReference,
    }
}

export function newContactFromDraft(draft: ContactDraft): NewContact {
    return {
        firstName: draft.firstName.trim(),
        lastName: orNull(draft.lastName),
        email: orNull(draft.email),
        phone: orNull(formatPhone(draft.phone)),
        profileUrl: orNull(draft.profileUrl),
        notes: orNull(draft.notes),
        jobTitle: orNull(draft.jobTitle),
        companyId: draft.companyId,
        preferredContactMethod: orNull(draft.preferredContactMethod),
        agreedToBeReference: draft.agreedToBeReference,
    }
}

export function contactFromDraft(id: string, draft: ContactDraft): ContactUpdate {
    return { id, ...newContactFromDraft(draft) }
}

/** A contact from a name typed into the reference picker: the first word is
 *  the first name, the rest the last. Everything else is filled in later. */
export function contactFromName(name: string): NewContact {
    const [firstName = '', ...rest] = name.trim().split(/\s+/)
    return newContactFromDraft({ ...emptyContactDraft(), firstName, lastName: rest.join(' ') })
}
