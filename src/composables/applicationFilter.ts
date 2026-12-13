// The applications page header's search, sort and filters, as pure
// functions over the trackers so the list and its tests agree.
import type { ApplicationTracker, ApplicationTrackerStatus } from '../models'
import { startOfDay } from '../shared/applicationStats'
import {
    currentStatus as currentOf,
    endedByCompany,
    lastUpdated,
    statusPhase,
    type StatusKind,
} from '../shared/applicationStatus'
import { annualPay, annualPayIn } from '../shared/compensation'
import { proConScore, type ProConEntry } from '../shared/prosCons'
import { t, type MessageKey } from '../i18n'

export type ApplicationSort = 'updated' | 'pay' | 'upcoming' | 'prosCons'

export type ApplicationFilter = {
    query: string
    sort: ApplicationSort
    /** Flips the sort's natural direction: most recent, highest and soonest come first. */
    reversed: boolean
    /** Only applications that have nothing but their "Saved" step. */
    savedOnly: boolean
    favoritesOnly: boolean
    statuses: StatusFilter
}

/**
 * Which current statuses the list hides. Kind decides unless the user ticked or
 * unticked that status's text, so a "Rejected" renamed "Declined" stays hidden and
 * a toggle in one job search doesn't freeze the default for the others.
 */
export type StatusFilter = {
    /** Hide rejected and ghosted kinds. Off after "Show all". */
    byKind: boolean
    /** Lowercased status text the user unticked. */
    hidden: ReadonlySet<string>
    /** Lowercased status text the user ticked, shown even when its kind is hidden. */
    shown: ReadonlySet<string>
}

/** Each sort's directions, natural then reversed: "newest first" and "Newest update first". */
const SORT_DIRECTIONS: Record<
    ApplicationSort,
    { directions: [MessageKey, MessageKey]; titles: [MessageKey, MessageKey] }
> = {
    updated: {
        directions: [
            'composables.applicationFilter.direction.newest',
            'composables.applicationFilter.direction.oldest',
        ],
        titles: [
            'composables.applicationFilter.title.updatedNewest',
            'composables.applicationFilter.title.updatedOldest',
        ],
    },
    pay: {
        directions: [
            'composables.applicationFilter.direction.highest',
            'composables.applicationFilter.direction.lowest',
        ],
        titles: [
            'composables.applicationFilter.title.payHighest',
            'composables.applicationFilter.title.payLowest',
        ],
    },
    upcoming: {
        directions: [
            'composables.applicationFilter.direction.soonest',
            'composables.applicationFilter.direction.latest',
        ],
        titles: [
            'composables.applicationFilter.title.upcomingSoonest',
            'composables.applicationFilter.title.upcomingLatest',
        ],
    },
    prosCons: {
        directions: [
            'composables.applicationFilter.direction.highest',
            'composables.applicationFilter.direction.lowest',
        ],
        titles: [
            'composables.applicationFilter.title.prosConsHighest',
            'composables.applicationFilter.title.prosConsLowest',
        ],
    },
}

/** "newest first", for the sort in that direction. */
export function sortDirection(sort: ApplicationSort, reversed: boolean): string {
    return t(SORT_DIRECTIONS[sort].directions[reversed ? 1 : 0])
}

/** Hover text for a sort button. The active one says what a click flips it to. */
export function sortTitle(sort: ApplicationSort, active: boolean, reversed: boolean): string {
    const title = t(SORT_DIRECTIONS[sort].titles[active && reversed ? 1 : 0])
    return active
        ? t('composables.applicationFilter.activeTitle', {
              title,
              next: sortDirection(sort, !reversed),
          })
        : title
}

export function defaultApplicationFilter(): ApplicationFilter {
    return {
        query: '',
        sort: 'updated',
        reversed: false,
        savedOnly: false,
        favoritesOnly: false,
        statuses: defaultStatusFilter(),
    }
}

export function defaultStatusFilter(): StatusFilter {
    return { byKind: true, hidden: new Set(), shown: new Set() }
}

export function showAllStatuses(): StatusFilter {
    return { byKind: false, hidden: new Set(), shown: new Set() }
}

export function statusKey(status: string): string {
    return status.trim().toLowerCase()
}

/** Whether a status text is hidden; `ended` is whether its kind is one the default hides. */
export function isKeyExcluded(filter: StatusFilter, key: string, ended: boolean): boolean {
    if (filter.hidden.has(key)) return true
    if (filter.shown.has(key)) return false
    return filter.byKind && ended
}

/** Whether the filter hides a step's status: by its text if the user toggled it, else by kind. */
export function isStatusExcluded(
    filter: StatusFilter,
    status: { status: string; kind: StatusKind | null },
): boolean {
    return isKeyExcluded(filter, statusKey(status.status), endedByCompany(status.kind))
}

/** Flips one status text's checkbox, leaving every other status to the rule it had. */
export function toggleStatus(filter: StatusFilter, key: string, ended: boolean): StatusFilter {
    const hidden = new Set(filter.hidden)
    const shown = new Set(filter.shown)
    if (isKeyExcluded(filter, key, ended)) {
        hidden.delete(key)
        shown.add(key)
    } else {
        shown.delete(key)
        hidden.add(key)
    }
    return { byKind: filter.byKind, hidden, shown }
}

/** The last step in timeline order that reads as done. */
export function currentStatus(
    tracker: ApplicationTracker,
    autoComplete: boolean,
    now: Date,
): ApplicationTrackerStatus | null {
    return currentOf(tracker.statuses, autoComplete, now)
}

export function isSavedOnly(tracker: ApplicationTracker): boolean {
    return (
        tracker.statuses.length > 0 &&
        tracker.statuses.every((s) => statusPhase(s.kind) === 'unsent')
    )
}

/** The soonest dated step from the start of today on, done or not. */
export function nextEventDate(tracker: ApplicationTracker, now: Date): Date | null {
    const today = startOfDay(now).getTime()
    let next: Date | null = null
    for (const { eventDate } of tracker.statuses) {
        if (!eventDate || eventDate.getTime() < today) continue
        if (!next || eventDate < next) next = eventDate
    }
    return next
}

type Weighed = readonly Pick<ProConEntry, 'side' | 'weight'>[]

/** Pros minus cons, or null when there are none to score. */
export function prosConsKey(entries: Weighed): number | null {
    return entries.length ? proConScore(entries) : null
}

function matchesQuery(tracker: ApplicationTracker, terms: string[]): boolean {
    const haystack =
        `${tracker.jobListing.jobTitle} ${tracker.jobListing.company?.name ?? ''}`.toLowerCase()
    return terms.every((term) => haystack.includes(term))
}

/** Missing values sort last in either direction. */
function compareNullable(a: number | null, b: number | null, sign: number): number {
    if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1
    return (a - b) * sign
}

export function filterApplications(
    trackers: ApplicationTracker[],
    filter: ApplicationFilter,
    autoComplete: boolean,
    now: Date,
    /** The rules' matches live in the store, so the caller supplies them. */
    prosConsOf: (tracker: ApplicationTracker) => Weighed = (t) => t.prosCons,
    /** What pay sorts in, from `payCurrency`. */
    currency: string | null = null,
): ApplicationTracker[] {
    const sortKey = (tracker: ApplicationTracker): number | null => {
        switch (filter.sort) {
            case 'pay':
                return annualPayIn(tracker, currency, autoComplete, now)
            case 'upcoming':
                return nextEventDate(tracker, now)?.getTime() ?? null
            case 'prosCons':
                return prosConsKey(prosConsOf(tracker))
            case 'updated':
                return lastUpdated(tracker)
        }
    }
    const terms = filter.query.toLowerCase().split(/\s+/).filter(Boolean)
    const rows = trackers
        .filter((t) => matchesQuery(t, terms))
        .filter((t) => !filter.savedOnly || isSavedOnly(t))
        .filter((t) => !filter.favoritesOnly || t.favorite)
        .filter((t) => {
            const current = currentStatus(t, autoComplete, now)
            return !current || !isStatusExcluded(filter.statuses, current)
        })
        .map((tracker) => {
            const key = sortKey(tracker)
            // Pay in another currency can't be ranked without rates, so it follows the ranked pay.
            const foreign =
                filter.sort === 'pay' && key === null && !!annualPay(tracker, autoComplete, now)
            return { tracker, key, rank: key !== null ? 0 : foreign ? 1 : 2 }
        })

    // Pay, score and updates read best highest and newest first; events soonest first.
    const sign = (filter.sort === 'upcoming' ? 1 : -1) * (filter.reversed ? -1 : 1)
    // Stable sort, so ties keep the store's order.
    return rows
        .sort((a, b) => a.rank - b.rank || compareNullable(a.key, b.key, sign))
        .map((r) => r.tracker)
}
