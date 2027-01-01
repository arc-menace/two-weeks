// The applications page header's search, sort and filters, as pure
// functions over the trackers so the list and its tests agree.
import type {
    ApplicationStatusOption,
    ApplicationTracker,
    ApplicationTrackerStatus,
} from '../models'
import { startOfDay } from '../shared/applicationStats'
import {
    canBeCurrent,
    currentStatus as currentOf,
    endedByCompany,
    lastUpdated,
    statusPhase,
    type StatusKind,
} from '../shared/applicationStatus'
import { annualPay, annualPayIn } from '../shared/compensation'
import { proConScore, type ProConEntry } from '../shared/prosCons'
import { sameValue } from '../shared/sameValue'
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

/** A status an application can sit at: a box in the header's checklist, a column on the board. */
export type CurrentStatusOption = {
    key: string
    status: string
    icon: string | null
    color: string | null
    /** The option's, else the step's it was found on: what a card dropped on its column is given. */
    kind: StatusKind | null
    /** Whether the default filter hides it. */
    ended: boolean
}

/**
 * The user's options, then any status an application is at that is no longer one.
 * `ended` reads the kinds on the applications at that text, since steps keep the kind
 * they were picked with; the option's kind is the fallback when none is there.
 */
export function currentStatusOptions(
    options: readonly Pick<ApplicationStatusOption, 'status' | 'icon' | 'color' | 'kind'>[],
    trackers: readonly ApplicationTracker[],
    autoComplete: boolean,
    now: Date,
): CurrentStatusOption[] {
    const found = new Map<string, Omit<CurrentStatusOption, 'ended'>>()
    const optionEnded = new Map<string, boolean>()
    for (const o of options) {
        const key = statusKey(o.status)
        // No application can sit at a follow-up, so it would list nothing.
        if (found.has(key) || !canBeCurrent(o.kind)) continue
        found.set(key, { key, status: o.status, icon: o.icon, color: o.color, kind: o.kind })
        optionEnded.set(key, endedByCompany(o.kind))
    }
    // Any hidden application at a text leaves its box unchecked, so ticking it shows them all.
    const trackerEnded = new Map<string, boolean>()
    for (const tracker of trackers) {
        const current = currentStatus(tracker, autoComplete, now)
        if (!current) continue
        const key = statusKey(current.status)
        trackerEnded.set(key, (trackerEnded.get(key) ?? false) || endedByCompany(current.kind))
        if (!found.has(key)) {
            found.set(key, {
                key,
                status: current.status,
                icon: current.icon,
                color: current.color,
                kind: current.kind,
            })
        }
    }
    return [...found.values()].map((o) => ({
        ...o,
        ended: trackerEnded.get(o.key) ?? optionEnded.get(o.key) ?? false,
    }))
}

/**
 * The statuses in the order the user dragged their columns into (`order`, status keys). One not
 * in it, a new option say, keeps its place after the status it follows in the checklist.
 */
export function orderStatuses<T extends { key: string }>(
    statuses: readonly T[],
    order: readonly string[],
): T[] {
    const placed = new Map(order.map((key, index) => [key, index]))
    // An unplaced status sorts just after the last placed one before it.
    let last = -1
    return statuses
        .map((status, index) => {
            const at = placed.get(status.key)
            if (at !== undefined) last = at
            return { status, rank: at ?? last + 0.5, index }
        })
        .sort((a, b) => a.rank - b.rank || a.index - b.index)
        .map((entry) => entry.status)
}

/** `keys` with `key` moved to just before or after `target`; unchanged when either is missing. */
export function moveKey(
    keys: readonly string[],
    key: string,
    target: string,
    after: boolean,
): string[] {
    if (key === target || !keys.includes(key) || !keys.includes(target)) return [...keys]
    const rest = keys.filter((k) => k !== key)
    rest.splice(rest.indexOf(target) + (after ? 1 : 0), 0, key)
    return rest
}

/** One column of the board: a status and the applications sitting at it, in the list's order. */
export type BoardColumn = {
    /** Null for the applications with no step that has happened. */
    status: CurrentStatusOption | null
    trackers: ApplicationTracker[]
}

/**
 * The board's columns for the applications the filter shows (`shown`, from `filterApplications`):
 * one per status the filter shows, in the checklist's order, empty ones too. A status the
 * filter hides still gets its column while a card sits there, since a box is unchecked when any
 * application at its text is hidden, not only when all are. Applications with no current status,
 * which the filter never hides, lead in a column of their own.
 */
export function boardColumns(
    statuses: readonly CurrentStatusOption[],
    shown: readonly ApplicationTracker[],
    filter: StatusFilter,
    autoComplete: boolean,
    now: Date,
): BoardColumn[] {
    const byKey = new Map<string | null, ApplicationTracker[]>()
    for (const tracker of shown) {
        const current = currentStatus(tracker, autoComplete, now)
        const key = current ? statusKey(current.status) : null
        const column = byKey.get(key)
        if (column) column.push(tracker)
        else byKey.set(key, [tracker])
    }
    const columns: BoardColumn[] = []
    const unplaced = byKey.get(null)
    if (unplaced) columns.push({ status: null, trackers: unplaced })
    for (const status of statuses) {
        const trackers = byKey.get(status.key) ?? []
        if (trackers.length || !isKeyExcluded(filter, status.key, status.ended))
            columns.push({ status, trackers })
    }
    return columns
}

/** Whether two lists hold the same applications in the same order, so a recompute that changed nothing can keep the old list. */
export function sameTrackers(
    a: readonly ApplicationTracker[],
    b: readonly ApplicationTracker[],
): boolean {
    return a.length === b.length && a.every((tracker, i) => tracker === b[i])
}

/** Whether two boards would draw alike: the same statuses holding the same applications. */
export function sameColumns(a: readonly BoardColumn[], b: readonly BoardColumn[]): boolean {
    return (
        a.length === b.length &&
        a.every((column, i) => {
            const other = b[i]
            return (
                sameValue(column.status, other.status) &&
                sameTrackers(column.trackers, other.trackers)
            )
        })
    )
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
