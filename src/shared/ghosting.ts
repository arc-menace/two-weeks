// When an application reads as ghosted: it went out, nothing has happened on
// it for `user.ghostedAfterDays` days, and nothing is scheduled. The sweep in
// main writes a "ghosted" step on that day (see GhostQuietApplications).
//
// Same import rules as applicationStatus.ts: no electron, no node, no drizzle.
import { addDays, startOfDay } from './applicationStats'
import {
    awaitsUser,
    currentStatus,
    inFlight,
    isClosed,
    isStatusComplete,
    statusSortKey,
    type CompletableStatus,
    type StatusKind,
} from './applicationStatus'

export type GhostableStatus = CompletableStatus & {
    kind: StatusKind | null
    id: string
    position: string
    objectCreated: Date
}

/**
 * Local midnight of the day `statuses` went `days` days without activity, or
 * null when that day hasn't come or the rule doesn't apply. Activity is a step
 * that reads as done; any step dated today or later, done or not, holds it off.
 */
export function ghostDate(
    statuses: readonly GhostableStatus[],
    days: number,
    autoComplete: boolean,
    now: Date,
): Date | null {
    const current = currentStatus(statuses, autoComplete, now)
    // Nobody owes a reply once it's over, and an offer waits on the user.
    if (!current || isClosed(current.kind) || awaitsUser(current.kind)) return null

    const done = statuses.filter((s) => isStatusComplete(s, autoComplete, now))
    // Only an application that went out can go unanswered.
    if (!done.some((s) => inFlight(s.kind))) return null

    const today = startOfDay(now)
    if (statuses.some((s) => s.eventDate && s.eventDate >= today)) return null

    const lastActivity = Math.max(...done.map(statusSortKey))
    const ghosted = addDays(new Date(lastActivity), days)
    return ghosted <= today ? ghosted : null
}

/** Deleting a ghosted step dismisses that ghosting: a deleted one dated on or
 *  after `date` means the user already said no. New activity moves the date
 *  past it. */
export function ghostDismissed(
    deleted: readonly { kind: StatusKind | null; eventDate: Date | null }[],
    date: Date,
): boolean {
    return deleted.some((s) => s.kind === 'ghosted' && s.eventDate !== null && s.eventDate >= date)
}
