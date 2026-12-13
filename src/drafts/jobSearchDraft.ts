// The settings row's form for a job search. Dates are the date inputs' strings.
import type { JobSearch, NewJobSearch } from '../models'
import {
    DEFAULT_JOB_SEARCH_ICON,
    MAX_JOB_SEARCH_NAME_LENGTH,
    defaultJobSearchName,
    jobSearchDatesError,
} from '../shared/jobSearch'
import { fromDateInputValue, toDateInputValue } from './statusDraft'
import { t, tm } from '../i18n'

export type JobSearchDraft = {
    name: string
    icon: string | null
    startDate: string
    endDate: string
}

/** A search starting today. */
export function newJobSearchDraft(now: Date = new Date()): JobSearchDraft {
    return {
        name: defaultJobSearchName(now),
        icon: DEFAULT_JOB_SEARCH_ICON,
        startDate: toDateInputValue(now),
        endDate: '',
    }
}

export function jobSearchDraftFrom(search: JobSearch): JobSearchDraft {
    return {
        name: search.name,
        icon: search.icon,
        startDate: search.startDate ? toDateInputValue(search.startDate) : '',
        endDate: search.endDate ? toDateInputValue(search.endDate) : '',
    }
}

export function jobSearchFromDraft(draft: JobSearchDraft): NewJobSearch {
    return {
        name: draft.name.trim(),
        icon: draft.icon,
        startDate: fromDateInputValue(draft.startDate),
        endDate: fromDateInputValue(draft.endDate),
    }
}

/** The handler's rules, checked before Save so the button can wait. */
export function jobSearchDraftError(draft: JobSearchDraft): string | null {
    const name = draft.name.trim()
    if (!name) return t('drafts.jobSearchDraft.nameRequired')
    if (name.length > MAX_JOB_SEARCH_NAME_LENGTH)
        return t('drafts.jobSearchDraft.nameTooLong', { max: MAX_JOB_SEARCH_NAME_LENGTH })
    const datesError = jobSearchDatesError(
        fromDateInputValue(draft.startDate),
        fromDateInputValue(draft.endDate),
    )
    return datesError && tm(datesError)
}
