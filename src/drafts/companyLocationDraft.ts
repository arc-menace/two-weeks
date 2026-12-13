// The location form's editable shape and its conversion to the model (sc-322).
// Number inputs hand back a number once typed into, a string before.
import type { CompanyLocation, CompanyLocationUpdate } from '../models'
import {
    isValidCommuteMiles,
    isValidCommuteMinutes,
    MAX_COMMUTE_MILES,
    MAX_COMMUTE_MINUTES,
} from '../shared/commute'
import { t } from '../i18n'

export type CompanyLocationDraft = {
    label: string
    address: string
    commuteMinutes: string | number
    commuteMiles: string | number
}

export function companyLocationDraftOf(location: CompanyLocation | null): CompanyLocationDraft {
    return {
        label: location?.label ?? '',
        address: location?.address ?? '',
        commuteMinutes: location?.commuteMinutes?.toString() ?? '',
        commuteMiles: location?.commuteMiles?.toString() ?? '',
    }
}

const blank = (value: string | number) => !value.toString().trim()

function figureProblem(value: string | number, valid: (n: number) => boolean, max: number) {
    if (blank(value) || valid(Number(value))) return null
    return t('drafts.companyLocationDraft.wholeNumberRange', { max })
}

export const commuteMinutesProblem = (draft: CompanyLocationDraft) =>
    figureProblem(draft.commuteMinutes, isValidCommuteMinutes, MAX_COMMUTE_MINUTES)

export const commuteMilesProblem = (draft: CompanyLocationDraft) =>
    figureProblem(draft.commuteMiles, isValidCommuteMiles, MAX_COMMUTE_MILES)

/** Why the draft can't be saved, or null. */
export function companyLocationDraftProblem(draft: CompanyLocationDraft): string | null {
    if (!draft.address.trim()) return t('drafts.companyLocationDraft.addressRequired')
    return commuteMinutesProblem(draft) ?? commuteMilesProblem(draft)
}

/** The draft as location columns; blank fields are null. */
export function companyLocationFromDraft(
    draft: CompanyLocationDraft,
): Omit<CompanyLocationUpdate, 'id'> {
    const figure = (value: string | number) => (blank(value) ? null : Number(value))
    return {
        label: draft.label.trim() || null,
        address: draft.address.trim(),
        commuteMinutes: figure(draft.commuteMinutes),
        commuteMiles: figure(draft.commuteMiles),
    }
}

/** What a picker or list shows for an office: its label, else its address. */
export const locationName = (location: Pick<CompanyLocation, 'label' | 'address'>) =>
    location.label ?? location.address
