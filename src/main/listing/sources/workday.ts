// Workday's JSON-LD covers the listing, but names the employer by its legal
// entity with an internal code in front ("2100 NVIDIA USA"). Only the name is
// corrected here; the generic layers read everything else off the page.
import { jobPostingCompany } from '../jsonLd'
import type { ListingSource } from './source'

const HOST = /\.(?:myworkdayjobs|myworkdaysite)\.com$/i

export const workday: ListingSource = {
    matches: (url) => HOST.test(url.hostname),

    async read(url, fetcher) {
        const page = await fetcher.page(url)
        const name = jobPostingCompany(page.structuredData)
        // Three or more digits, so "84 Lumber" keeps its name.
        return { listing: { companyName: name?.replace(/^\d{3,}\s+/, '') ?? null }, page }
    },
}
