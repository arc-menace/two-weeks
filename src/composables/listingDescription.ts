// A listing's description for a view that shows it. Tracker reads leave it out
// (sc-474), so it is loaded here when the view opens and again after any edit.
import { computed, watch } from 'vue'
import { listingStamp, useApplicationStore } from '../store/applications'

/** Undefined until loaded; null when the listing has none. */
export function useListingDescription(listingId: () => string | null | undefined) {
    const store = useApplicationStore()
    const description = computed(() => {
        const id = listingId()
        return id ? store.descriptionOf(id) : undefined
    })
    // Keyed on the stamp too, so a read dropped for an edit made meanwhile is asked again.
    const wanted = computed(() => {
        const id = listingId()
        const row = id ? store.listings[id] : undefined
        return id && row && description.value === undefined ? `${id}@${listingStamp(row)}` : null
    })
    watch(
        wanted,
        (key) => {
            const id = listingId()
            if (!key || !id) return
            store.loadListingDescription(id).catch((err: unknown) => {
                console.error('Could not load the listing description', err)
            })
        },
        { immediate: true },
    )
    return description
}
