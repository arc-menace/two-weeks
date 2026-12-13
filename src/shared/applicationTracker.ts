import type { ApplicationTrackerUpdate } from '../models'

/** Enumerated, like `jobListingUpdateOf`, so a whole tracker passed in leaves its listing and steps behind. */
export function applicationTrackerUpdateOf(
    tracker: ApplicationTrackerUpdate,
): ApplicationTrackerUpdate {
    return { id: tracker.id, jobSearchId: tracker.jobSearchId, notes: tracker.notes }
}
