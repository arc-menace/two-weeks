// Flo Recruit (law firms) serves an empty shell with no JSON-LD. The API its
// careers pages read has the listing, but names the firm only by its url slug
// ("eversheds-sutherland"), which is left out rather than guessed at.
import {
    cleanText,
    descriptionHtml,
    isObj,
    joinPlaces,
    mapEmployment,
    parseDate,
} from '../normalize'
import type { ListingSource } from './source'

const HOST = /^(?:www\.)?florecruit\.com$/i
const PATH = /^\/v2\/app\/([^/]+)\/jobs\/([\w-]+)(?:\/|$)/i

function posting(url: URL): { firm: string; id: string } | null {
    const path = HOST.test(url.hostname) ? url.pathname.match(PATH) : null
    return path ? { firm: path[1]!, id: path[2]! } : null
}

const names = (value: unknown, key: string): unknown[] =>
    Array.isArray(value) ? value.filter(isObj).map((item) => item[key]) : []

export const florecruit: ListingSource = {
    matches: (url) => posting(url) !== null,

    async read(url, fetcher) {
        const { firm, id } = posting(url)!
        const job = await fetcher.json(
            new URL(
                `https://florecruit.com/api/v2/public-jobs/${encodeURIComponent(firm)}/career-page-jobs/${id}/job-details`,
            ),
        )
        if (!isObj(job)) return { listing: {}, page: null }
        return {
            listing: {
                jobTitle: cleanText(job.title),
                description: descriptionHtml(job.description, url.href),
                datePosted: parseDate(job.openDate),
                ...mapEmployment(names(job.jobEmploymentTypes, 'employmentType')),
                location: joinPlaces(names(job.jobOffices, 'name').map((name) => [name])),
            },
            page: null,
        }
    },
}
