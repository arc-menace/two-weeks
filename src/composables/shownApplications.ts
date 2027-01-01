// The applications the header's filter leaves, for the list and the board to draw.
import { computed, type ComputedRef, type Ref } from 'vue'
import type { ApplicationTracker } from '../models'
import { useApplicationStore } from '../store/applications'
import { useUserStore } from '../store/user'
import { filterApplications, sameTrackers } from './applicationFilter'

/**
 * The active search's applications, filtered and sorted, on the caller's clock. The board passes
 * `savedOnly: false`: it has no button for it, so one left on in the list must not empty its columns.
 */
export function useShownApplications(
    now: Readonly<Ref<Date>>,
    { savedOnly = true } = {},
): ComputedRef<ApplicationTracker[]> {
    const userStore = useUserStore()
    const applicationStore = useApplicationStore()
    return computed((shown?: ApplicationTracker[]) => {
        const next = filterApplications(
            applicationStore.activeApplicationTrackers,
            savedOnly
                ? applicationStore.applicationFilter
                : { ...applicationStore.applicationFilter, savedOnly: false },
            userStore.autoCompleteStatuses,
            now.value,
            (tracker) => applicationStore.prosConsWeighedOf(tracker, now.value),
            applicationStore.payCurrency,
        )
        // The clock's tick reruns this and rarely moves a card; the same list back redraws nothing.
        return shown && sameTrackers(shown, next) ? shown : next
    })
}
