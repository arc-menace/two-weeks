// LinkedIn's search and job urls redirect a logged-out request to sign-in, so
// any url with a job id is read from the fragment its public job page loads.
// No JSON-LD there; the fields come off the fragment's own classes.
import {
    cleanText,
    mapEmployment,
    mapSeniority,
    mapWorkplace,
    parseRelativeDate,
    siteUrl,
} from '../normalize'
import { basePackage, parsePayText } from '../pay'
import { cleanHtml, parseHtml, trimListingHtml } from '../trimListingHtml'
import type { Fetcher } from '../fetcher'
import { PROFILE_HOST } from '../jsonLd'
import type { ListingSource } from './source'

const HOST = /(^|\.)linkedin\.com$/i

/** The job id in a search url (`currentJobId=`) or a job's own page
 *  (`/jobs/view/4430717030`, `/jobs/view/developer-at-acme-4430717030`). */
export function linkedInJobId(url: URL): string | null {
    if (!HOST.test(url.hostname)) return null
    const current = url.searchParams.get('currentJobId')
    if (current && /^\d+$/.test(current)) return current
    return url.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)\/?$/)?.[1] ?? null
}

/**
 * The company's own site, which no LinkedIn job page names: read off the About block of
 * its public company page, where the link goes through LinkedIn's redirect with the site
 * in `url`. Null when that page can't be read, since the listing is what was asked for,
 * and for a "website" that is a social profile, as in JSON-LD.
 */
async function companySite(link: string | undefined, fetcher: Fetcher): Promise<string | null> {
    try {
        const page = new URL(link ?? '')
        if (!HOST.test(page.hostname) || !page.pathname.startsWith('/company/')) return null
        page.search = ''
        const { source } = await fetcher.html(page, 'optional')
        const href = parseHtml(source)
            .querySelector('[data-test-id="about-us__website"] a')
            ?.getAttribute('href')
        if (!href) return null
        const site = siteUrl(new URL(href, page).searchParams.get('url') ?? href, page.hostname)
        return site && !PROFILE_HOST.test(new URL(site).hostname) ? site : null
    } catch {
        return null
    }
}

export const linkedin: ListingSource = {
    matches: (url) => linkedInJobId(url) !== null,
    appHost: HOST,

    async read(url, fetcher, now) {
        const guest = new URL(
            `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${linkedInJobId(url)!}`,
        )
        const { source, url: landed } = await fetcher.html(guest)
        const root = parseHtml(source)
        const text = (selector: string) => cleanText(root.querySelector(selector)?.text)

        const criteria = new Map(
            root
                .querySelectorAll('.description__job-criteria-item')
                .map((item) => [
                    cleanText(item.querySelector('h3')?.text)?.toLowerCase(),
                    cleanText(item.querySelector('span')?.text),
                ]),
        )
        const location = text('.topcard__flavor--bullet')
        const markup = root.querySelector('.show-more-less-html__markup')
        const companyLink = root.querySelector('.topcard__org-name-link')?.getAttribute('href')

        return {
            listing: {
                jobTitle: text('.top-card-layout__title') ?? text('.topcard__title'),
                companyName: text('.topcard__org-name-link') ?? text('.topcard__flavor'),
                companyUrl: await companySite(companyLink, fetcher),
                description: markup ? cleanHtml(markup, landed) || null : null,
                datePosted: parseRelativeDate(text('.posted-time-ago__text'), now),
                ...mapEmployment(criteria.get('employment type')),
                // Shown as "United States (Remote)" when the poster set it.
                workplaceType: mapWorkplace(location?.match(/\(([^)]+)\)\s*$/)?.[1]),
                location: location?.replace(/\s*\([^)]*\)\s*$/, '') || null,
                seniority: mapSeniority(criteria.get('seniority level')),
                compensation: basePackage(parsePayText(text('.compensation__salary') ?? '')),
            },
            page: trimListingHtml(root, landed),
        }
    },
}
