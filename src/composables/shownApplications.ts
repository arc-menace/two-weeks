// The applications the header's filter leaves, for the list and the board to draw.
import { computed, type ComputedRef, type Ref } from 'vue'
import type { ApplicationTracker } from '../models'
import { useApplicationStore } from '../store/applications'
import { useUserStore } from '../store/user'
import { filterApplications } from './applicationFilter'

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
    return computed(() =>
        filterApplications(
            applicationStore.activeApplicationTrackers,
            savedOnly
                ? applicationStore.applicationFilter
                : { ...applicationStore.applicationFilter, savedOnly: false },
            userStore.autoCompleteStatuses,
            now.value,
            (tracker) => applicationStore.prosConsOf(tracker, now.value),
            applicationStore.payCurrency,
        ),
    )
}
