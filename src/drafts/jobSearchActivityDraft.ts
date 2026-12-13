// The shape the work search activity dialog edits (sc-499), and the conversions between it and the model.
import type { JobSearchActivity, NewJobSearchActivity } from '../models'
import { asContactMethod } from '../shared/contactMethod'
import type { JobSearchActivityKind } from '../shared/jobSearchActivity'
import { fromDateInputValue, toDateInputValue } from './statusDraft'
import { t } from '../i18n'

/** Shaped for the inputs: `eventDate` is `yyyy-mm-dd`, `contactMethod` '' is not recorded. */
export type JobSearchActivityDraft = {
    kind: JobSearchActivityKind
    name: string
    eventDate: string
    location: string
    contact: string
    contactMethod: string
    notes: string
}

/** A blank activity dated today: most are logged the day they happen. */
export function newActivityDraft(now: Date): JobSearchActivityDraft {
    return {
        kind: 'jobBoard',
        name: '',
        eventDate: toDateInputValue(now),
        location: '',
        contact: '',
        contactMethod: '',
        notes: '',
    }
}

export function activityDraftOf(activity: JobSearchActivity): JobSearchActivityDraft {
    return {
        kind: activity.kind,
        name: activity.name,
        eventDate: toDateInputValue(activity.eventDate),
        location: activity.location ?? '',
        contact: activity.contact ?? '',
        contactMethod: activity.contactMethod ?? '',
        notes: activity.notes ?? '',
    }
}

/** What is missing before it can save, as the dialog says it; null when it can. */
export function activityDraftProblem(draft: JobSearchActivityDraft): string | null {
    if (!draft.name.trim()) return t('drafts.jobSearchActivityDraft.nameRequired')
    if (!fromDateInputValue(draft.eventDate)) return t('drafts.jobSearchActivityDraft.dateRequired')
    return null
}

/** The fields a save writes; call only once `activityDraftProblem` is null. */
export function activityDraftFields(
    draft: JobSearchActivityDraft,
): Omit<NewJobSearchActivity, 'jobSearchId'> {
    const eventDate = fromDateInputValue(draft.eventDate)
    if (!eventDate) throw new Error('activityDraftFields: the draft has no date')
    return {
        kind: draft.kind,
        name: draft.name.trim(),
        eventDate,
        location: draft.location.trim() || null,
        contact: draft.contact.trim() || null,
        contactMethod: asContactMethod(draft.contactMethod),
        notes: draft.notes.trim() || null,
    }
}
