// What waits on the user in the current search, read by Home's cards and by the count on its
// sidebar item, so the badge always matches the page.
import { computed } from 'vue'

import { needsAttention } from '../shared/needsAttention'
import { useApplicationStore } from '../store/applications'
import { useUserStore } from '../store/user'
import { useNow } from './now'

export function useNeedsAttention() {
    const userStore = useUserStore()
    const applicationStore = useApplicationStore()
    const now = useNow()
    return computed(() =>
        needsAttention(
            applicationStore.activeApplicationTrackers,
            userStore.user?.ghostedAfterDays ?? null,
            userStore.autoCompleteStatuses,
            now.value,
        ),
    )
}
