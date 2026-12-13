// Lever's page JSON-LD has the title, company and description but no workplace
// or pay; its public postings API has both. The two are fetched together, and a
// failed API call only costs those two fields.
import { cleanText, isObj, mapEmployment, mapWorkplace } from '../normalize'
import { basePackage, payFromNumbers } from '../pay'
import { RateLimitedError } from '../../http'
import type { ListingSource } from './source'

const HOST = /^jobs(\.eu)?\.lever\.co$/i
const PATH = /^\/([^/]+)\/([0-9a-f-]{36})(?:\/|$)/i

function posting(url: URL): { company: string; id: string; eu: boolean } | null {
    const host = url.hostname.match(HOST)
    const path = url.pathname.match(PATH)
    return host && path ? { company: path[1]!, id: path[2]!, eu: Boolean(host[1]) } : null
}

export const lever: ListingSource = {
    matches: (url) => posting(url) !== null,

    async read(url, fetcher) {
        const { company, id, eu } = posting(url)!
        const pageUrl = new URL(`https://${url.hostname}/${company}/${id}`) // not the /apply form
        const api = new URL(
            `https://api${eu ? '.eu' : ''}.lever.co/v0/postings/${encodeURIComponent(company)}/${id}`,
        )
        const [page, data] = await Promise.all([
            fetcher.page(pageUrl),
            // The page carries the listing without the API, but a 429 is the caller's to hear
            fetcher.json(api).catch((err: unknown) => {
                if (err instanceof RateLimitedError) throw err
                return null
            }),
        ])
        if (!isObj(data)) return { listing: {}, page }

        const categories = isObj(data.categories) ? data.categories : {}
        const salary = isObj(data.salaryRange) ? data.salaryRange : null
        const locations = Array.isArray(categories.allLocations)
            ? categories.allLocations.map(cleanText).filter(Boolean).join('; ')
            : null
        return {
            listing: {
                ...mapEmployment(categories.commitment),
                workplaceType: mapWorkplace(data.workplaceType),
                location: locations || cleanText(categories.location),
                compensation: salary
                    ? basePackage(
                          payFromNumbers(salary.min, salary.max, salary.currency, salary.interval),
                      )
                    : null,
            },
            page,
        }
    },
}
