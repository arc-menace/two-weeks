// Home's "Waiting on you" groups. Not in applicationStats.ts: it builds on ghosting.ts, which imports that file.
import type { ApplicationTracker, ApplicationTrackerStatus } from '../models'
import { addDays, DAY_MS, startOfDay } from './applicationStats'
import {
    awaitsUser,
    currentStatus,
    isApplicationOpen,
    isStatusComplete,
    statusSortKey,
} from './applicationStatus'
import { ghostDate } from './ghosting'

/** A week of quiet is when a follow-up email is usually due. */
export const FOLLOW_UP_DAYS = 7

/** Half the ghost wait at most, so the nudge comes first; null when no earlier day is left. */
export function followUpDays(ghostedAfterDays: number | null): number | null {
    if (ghostedAfterDays === null) return FOLLOW_UP_DAYS
    const half = Math.floor(ghostedAfterDays / 2)
    return half < 1 ? null : Math.min(FOLLOW_UP_DAYS, half)
}

export type QuietApplication = {
    tracker: ApplicationTracker
    days: number
    /** The interview step that's waiting on a reply, so a follow-up can name it. */
    chased: ApplicationTrackerStatus
}
export type PendingOffer = {
    tracker: ApplicationTracker
    status: ApplicationTrackerStatus
    since: Date
}
export type PastStep = { tracker: ApplicationTracker; status: ApplicationTrackerStatus }

export type AttentionGroups = {
    /** Interviewed, then nothing for a while; longest quiet first. */
    quiet: QuietApplication[]
    /** The current step is an offer; oldest first. */
    offers: PendingOffer[]
    /** Over, not done and never marked either way; oldest first. */
    pastSteps: PastStep[]
}

/** How many things wait on the user, for Home's badge in the sidebar. */
export function attentionCount(groups: AttentionGroups): number {
    return groups.quiet.length + groups.offers.length + groups.pastSteps.length
}

export function needsAttention(
    trackers: ApplicationTracker[],
    ghostedAfterDays: number | null,
    autoComplete: boolean,
    now: Date,
): AttentionGroups {
    const today = startOfDay(now)
    const wait = followUpDays(ghostedAfterDays)
    const quiet: QuietApplication[] = []
    const offers: PendingOffer[] = []
    const pastSteps: PastStep[] = []

    for (const tracker of trackers) {
        const { statuses } = tracker
        // The ghost rule with a shorter wait is exactly "went out and nobody replied".
        const due = wait === null ? null : ghostDate(statuses, wait, autoComplete, now)
        const current = currentStatus(statuses, autoComplete, now)
        // Only after an interview is there someone to email; a cold application has no one to chase.
        if (due && wait !== null && current?.kind === 'interview') {
            const lastActivity = addDays(due, -wait)
            const days = Math.round((today.getTime() - lastActivity.getTime()) / DAY_MS)
            quiet.push({ tracker, days, chased: current })
        }

        if (current && awaitsUser(current.kind)) {
            offers.push({
                tracker,
                status: current,
                since: current.eventDate ?? current.objectCreated,
            })
        }

        // A closed application's leftovers aren't worth a nudge.
        if (!isApplicationOpen(statuses, autoComplete, now)) continue
        for (const status of statuses) {
            // An explicit "not happened" is an answer, not something left undone.
            const date = status.eventDate
            if (status.completed !== null || !date) continue
            const over = status.eventHasTime ? date <= now : date < today
            if (over && !isStatusComplete(status, autoComplete, now))
                pastSteps.push({ tracker, status })
        }
    }

    quiet.sort((a, b) => b.days - a.days)
    offers.sort((a, b) => a.since.getTime() - b.since.getTime())
    pastSteps.sort((a, b) => statusSortKey(a.status) - statusSortKey(b.status))
    return { quiet, offers, pastSteps }
}
