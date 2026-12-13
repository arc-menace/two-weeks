// Job search rules both processes need.
import type { ApplicationTracker, DeviceSettings, JobSearch } from '../models'
import { formatDate, t, type Message } from '../i18n'
import { startOfDay } from './applicationStats'

export const DEFAULT_JOB_SEARCH_ICON = 'briefcase'
export const MAX_JOB_SEARCH_NAME_LENGTH = 60

/** One wording for the handler's refusal, the CLI and the disabled delete in Settings. */
export const LAST_JOB_SEARCH_ERROR: Message = { key: 'shared.jobSearch.lastSearch' }

/** "Oct 2026 search". Onboarding and the seed name their search this way,
 *  since neither asks for a name. Saved as the user's own name, so it is translated once, here. */
export function defaultJobSearchName(startDate: Date | null): string {
    if (!startDate) return t('shared.jobSearch.defaultName')
    const month = formatDate(startDate, { month: 'short', year: 'numeric' })
    return t('shared.jobSearch.monthName', { month })
}

/** Compares calendar days, since both dates are local midnight from a date input. */
export function jobSearchDatesError(startDate: Date | null, endDate: Date | null): Message | null {
    if (startDate && endDate && endDate.getTime() < startDate.getTime())
        return { key: 'shared.jobSearch.endBeforeStart' }
    return null
}

/** Open searches first, then finished ones; newest start first within each. */
export function sortJobSearches<T extends Pick<JobSearch, 'startDate' | 'endDate'>>(
    searches: readonly T[],
): T[] {
    return [...searches].sort(
        (a, b) =>
            Number(a.endDate !== null) - Number(b.endDate !== null) ||
            (b.startDate?.getTime() ?? 0) - (a.startDate?.getTime() ?? 0),
    )
}

/** This machine's pick while it names a live search, otherwise the newest open one,
 *  otherwise the newest of any. */
export function activeJobSearchIdOf(
    device: Pick<DeviceSettings, 'activeJobSearchId'> | null,
    searches: readonly Pick<JobSearch, 'id' | 'startDate' | 'endDate'>[],
): string | null {
    const picked = device?.activeJobSearchId
    if (picked && searches.some((s) => s.id === picked)) return picked
    return sortJobSearches(searches)[0]?.id ?? null
}

/** Calendar days since the search started (its creation, with no start date)
 *  and the applications in it. */
export function searchSoFar(
    search: Pick<JobSearch, 'id' | 'startDate' | 'objectCreated'>,
    trackers: readonly Pick<ApplicationTracker, 'jobSearchId'>[],
    now: Date,
): { days: number; applications: number } {
    const start = startOfDay(search.startDate ?? search.objectCreated).getTime()
    const days = Math.max(0, Math.round((startOfDay(now).getTime() - start) / 86_400_000))
    const applications = trackers.filter((t) => t.jobSearchId === search.id).length
    return { days, applications }
}
