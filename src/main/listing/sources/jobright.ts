// Jobright is an aggregator. Its JSON-LD has most of the listing, but marks only
// remote jobs' workplace, names one location of several, and prefixes some titles
// ("[Remote] ..."). The page's Next.js state has all three, plus the company's own
// site, which its JSON-LD doesn't always carry. The original posting's
// url is shown only to signed-in users, so it isn't followed.
import { findJobPosting } from '../jsonLd'
import { cleanText, descriptionHtml, isObj, mapWorkplace, siteUrl, type Obj } from '../normalize'
import { parseHtml, trimListingHtml } from '../trimListingHtml'
import type { ListingSource } from './source'

const HOST = /(^|\.)jobright\.ai$/i
const PATH = /^\/jobs\/info\/[\w-]+\/?$/i
// Jobright appends these after the listing's own text.
const APPENDED = /<p>\s*Company (?:Overview|H1B Sponsorship)\s*<\/p>[\s\S]*$/i

/** The page state's `dataSource`, which holds `jobResult` and `companyResult`. */
function dataSource(source: string | undefined): Obj {
    let node: unknown
    try {
        node = JSON.parse(source ?? '')
    } catch {
        return {}
    }
    for (const key of ['props', 'pageProps', 'dataSource']) node = isObj(node) ? node[key] : null
    return isObj(node) ? node : {}
}

const objAt = (node: Obj, key: string): Obj => {
    const value = node[key]
    return isObj(value) ? value : {}
}

export const jobright: ListingSource = {
    matches: (url) => HOST.test(url.hostname) && PATH.test(url.pathname),
    appHost: HOST,

    async read(url, fetcher) {
        const { source, url: landed } = await fetcher.html(url)
        const root = parseHtml(source)
        const page = trimListingHtml(root, landed)
        const data = dataSource(root.querySelector('script#__NEXT_DATA__')?.rawText)
        const job = objAt(data, 'jobResult')
        const company = objAt(data, 'companyResult')
        const posting = findJobPosting(page.structuredData)
        const description =
            typeof posting?.description === 'string'
                ? posting.description.replace(APPENDED, '')
                : null
        const locations = Array.isArray(job.jobLocations)
            ? job.jobLocations.map(cleanText).filter(Boolean).join('; ')
            : null
        return {
            listing: {
                jobTitle: cleanText(job.jobTitle),
                companyUrl: siteUrl(company.companyURL, new URL(landed).hostname),
                description: descriptionHtml(description, landed),
                workplaceType: mapWorkplace(job.workModel),
                location: locations || cleanText(job.jobLocation),
            },
            page,
        }
    },
}
