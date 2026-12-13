// How the user reached an employer or service (sc-500): the "How contacted" column state work
// search logs ask for. Colorado lists In Person, Phone/Fax, Mail, Email and Web Site.
import { labelMap, option } from './labels'

export const CONTACT_METHODS = ['inPerson', 'phone', 'email', 'mail', 'online'] as const

export type ContactMethod = (typeof CONTACT_METHODS)[number]

/** As the editor offers them; the report prints its own English (workSearchReport.ts). */
export const CONTACT_METHOD_LABELS = labelMap<ContactMethod>({
    inPerson: 'shared.contactMethod.methods.inPerson',
    phone: 'shared.contactMethod.methods.phone',
    email: 'shared.contactMethod.methods.email',
    mail: 'shared.contactMethod.methods.mail',
    online: 'shared.contactMethod.methods.online',
})

export function isContactMethod(value: unknown): value is ContactMethod {
    return (CONTACT_METHODS as readonly unknown[]).includes(value)
}

/** A select's value or a stored one; anything else, '' included, is not recorded. */
export function asContactMethod(value: unknown): ContactMethod | null {
    return isContactMethod(value) ? value : null
}

/** For a SelectField, whose value is a string: '' is not recorded. */
export const CONTACT_METHOD_SELECT_OPTIONS = [
    option('', 'shared.contactMethod.notRecorded'),
    ...CONTACT_METHODS.map((m) => option(m, `shared.contactMethod.methods.${m}`)),
]
