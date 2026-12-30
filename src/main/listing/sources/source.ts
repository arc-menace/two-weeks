import type { ParsedListing } from '../../../shared/listingImport'
import type { Fetcher } from '../fetcher'
import type { ListingPage } from '../trimListingHtml'

/**
 * A board that needs more than its page's JSON-LD. `page` is what the generic
 * layers then read; a source whose own read is complete (Greenhouse's API)
 * returns null and no page is fetched.
 */
export type SourceRead = {
    listing: Partial<ParsedListing>
    page: ListingPage | null
    /** The board says the job isn't remote, so the word in its prose is about something else. */
    notRemote?: boolean
}

export type ListingSource = {
    matches(url: URL): boolean
    read(url: URL, fetcher: Fetcher, now: Date): Promise<SourceRead>
}
