import { t, type MessageKey } from '../i18n'
import type { Company } from './companyModels'
import type { DeletableDbModel, NewDeletableDbModel, Open } from './modelAbstractions'

export type ContactMethod = Open<'email' | 'phone' | 'linkedin' | 'text'>

/** The methods the UI offers. */
export const CONTACT_METHODS = ['email', 'phone', 'linkedin', 'text'] as const

const CONTACT_METHOD_LABELS: Record<string, MessageKey> = {
    email: 'shared.contactModels.methods.email',
    phone: 'shared.contactModels.methods.phone',
    linkedin: 'shared.contactModels.methods.linkedin',
    text: 'shared.contactModels.methods.text',
}

/** An unrecognised stored value reads as itself. */
export function contactMethodLabel(method: string): string {
    const key = CONTACT_METHOD_LABELS[method]
    return key ? t(key) : method
}

export interface Contact extends DeletableDbModel {
    firstName: string
    lastName: string | null
    email: string | null
    phone: string | null
    profileUrl: string | null
    notes: string | null

    jobTitle: string | null
    /** Where they work now. */
    company: Company | null

    preferredContactMethod: ContactMethod | null
    agreedToBeReference: boolean

    /** Basename in the image store; read it through `imageAssetSrc()`. */
    photoFileName: string | null
}

/** The photo is written only by the pick/clear channels. */
export type NewContact = Omit<NewDeletableDbModel<Contact>, 'company' | 'photoFileName'> & {
    companyId: string | null
}

export type ContactUpdate = NewContact & { id: string }

export function contactFullName(contact: Pick<Contact, 'firstName' | 'lastName'>): string {
    return [contact.firstName, contact.lastName].filter(Boolean).join(' ')
}
