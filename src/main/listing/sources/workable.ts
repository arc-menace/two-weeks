// Workable's page is an empty shell that a script fills in, with no JSON-LD. The
// careers API behind it has the whole listing, but names the employer only in a
// second call; losing that one costs just the name and the site.
import { AppError } from '../../handlers/shared'
import { RateLimitedError } from '../../http'
import type { Fetcher } from '../fetcher'
import {
    cleanText,
    descriptionHtml,
    isObj,
    joinPlaces,
    mapEmployment,
    mapWorkplace,
    parseDate,
    siteUrl,
} from '../normalize'
import { basePackage, payFromNumbers } from '../pay'
import type { ListingSource } from './source'

const HOST = 'apply.workable.com'
// /<account>/j/<code>, or a short link that leaves the account out: /j/<code>.
const PATH = /^(?:\/([^/]+))?\/j\/([0-9a-z]+)(?:\/|$)/i

function posting(url: URL): { account: string | null; code: string } | null {
    const path = url.hostname === HOST ? url.pathname.match(PATH) : null
    return path ? { account: path[1] ?? null, code: path[2]!.toUpperCase() } : null
}

/** A short link redirects to the one that names the account. */
async function accountOf(url: URL, fetcher: Fetcher): Promise<string> {
    const { url: landed } = await fetcher.html(url)
    const account = posting(new URL(landed))?.account
    // Workable sends a closed job's link to its home page or the account's job list.
    if (!account) throw new AppError('errors.listing.fetcher.gone')
    return account
}

// `description` is one of three parts, which the page shows under these headings.
const PARTS = [
    ['description', null],
    ['requirements', 'Requirements'],
    ['benefits', 'Benefits'],
] as const

export const workable: ListingSource = {
    matches: (url) => posting(url) !== null,

    async read(url, fetcher) {
        const { account: named, code } = posting(url)!
        const account = named ?? (await accountOf(url, fetcher))
        const slug = encodeURIComponent(account)
        const [job, company] = await Promise.all([
            fetcher.json(new URL(`https://${HOST}/api/v2/accounts/${slug}/jobs/${code}`)),
            fetcher
                .json(new URL(`https://${HOST}/api/v1/accounts/${slug}`))
                .catch((err: unknown) => {
                    if (err instanceof RateLimitedError) throw err
                    return null
                }),
        ])
        if (!isObj(job)) return { listing: {}, page: null }

        const description = PARTS.map(([key, heading]) => {
            const html = descriptionHtml(job[key], url.href)
            return html && heading ? `<h2>${heading}</h2>\n${html}` : html
        })
            .filter(Boolean)
            .join('\n')
        const listed = Array.isArray(job.locations) ? job.locations : []
        const places = listed.length ? listed : [job.location]
        return {
            listing: {
                jobTitle: cleanText(job.title),
                companyName: isObj(company) ? cleanText(company.name) : null,
                companyUrl: isObj(company) ? siteUrl(company.url, HOST) : null,
                description: description || null,
                datePosted: parseDate(job.published),
                // "full" and "part", where every other board says "full time".
                ...mapEmployment(
                    typeof job.type === 'string'
                        ? job.type.replace(/^(?:full|part)$/i, '$& time')
                        : null,
                ),
                workplaceType: mapWorkplace(job.workplace),
                location: joinPlaces(
                    places
                        .filter(isObj)
                        .filter((place) => place.hidden !== true)
                        .map((place) => [place.city, place.region, place.country]),
                ),
                compensation: basePackage(
                    payFromNumbers(
                        job.salary_from,
                        job.salary_to,
                        job.salary_currency_iso_code,
                        job.salary_frequency,
                    ),
                ),
            },
            page: null,
        }
    },
}
