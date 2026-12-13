// Reads a pasted listing url through main, with or without the AI layer. Only
// the latest request counts: load() and cancel() both abort whatever is in
// flight, in main as well.
import { computed } from 'vue'
import type { ParsedListing } from '../shared/listingImport'
import { requestValue, useRequest } from './request'

/** A plain read, a plain read retrying one that failed, or the AI read. */
export type ListingReadKind = 'plain' | 'retry' | 'ai'

export function useListingParse() {
    const request = useRequest<ParsedListing | null, ListingReadKind>({
        onCancel: (id) => void window.api.cancelParseListingUrl(id),
    })
    const listing = computed(() => requestValue(request.state.value))

    function load(url: string, kind: ListingReadKind = 'plain') {
        return request.run(kind, (id) =>
            kind === 'ai'
                ? window.api.parseListingUrlWithAi(id, url)
                : window.api.parseListingUrl(id, url),
        )
    }

    return { state: request.state, listing, load, cancel: request.cancel, reset: request.reset }
}
