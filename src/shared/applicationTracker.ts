import type { ApplicationTrackerUpdate } from '../models'
import { option } from './labels'

/** What the Origin field offers. The column is open text, so any other value is the user's own words. */
export const APPLICATION_ORIGINS = [
    option('jobBoard', 'shared.applicationTracker.origins.jobBoard'),
    option('recruiter', 'shared.applicationTracker.origins.recruiter'),
    option('referral', 'shared.applicationTracker.origins.referral'),
    option('event', 'shared.applicationTracker.origins.event'),
    option('coldEmailSent', 'shared.applicationTracker.origins.coldEmailSent'),
    option('coldEmailReceived', 'shared.applicationTracker.origins.coldEmailReceived'),
] as const

/** A stored origin as the user reads it; blank for none. */
export function originLabel(origin: string | null): string {
    return APPLICATION_ORIGINS.find((o) => o.value === origin)?.label ?? origin ?? ''
}

/** Typed or picked text as it is stored: a known origin by its label or value (any case), else the text. */
export function originFromText(text: string): string | null {
    const typed = text.trim()
    const key = typed.toLowerCase()
    const known = APPLICATION_ORIGINS.find(
        (o) => o.label.toLowerCase() === key || o.value.toLowerCase() === key,
    )
    return known?.value ?? (typed || null)
}

/** Enumerated, like `jobListingUpdateOf`, so a whole tracker passed in leaves its listing and steps behind. */
export function applicationTrackerUpdateOf(
    tracker: ApplicationTrackerUpdate,
): ApplicationTrackerUpdate {
    return {
        id: tracker.id,
        jobSearchId: tracker.jobSearchId,
        notes: tracker.notes,
        origin: tracker.origin,
    }
}
