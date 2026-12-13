// Websites that host many companies' pages. A company url on one of them would
// look up the platform, not the company: LinkedIn's Wikidata, GitHub's DNS.
// Same import rules as ipcContract.ts.
import { toSiteUrl } from './externalLink'

const PLATFORMS: [domain: string, name: string][] = [
    ['linkedin.com', 'LinkedIn'],
    ['github.com', 'GitHub'],
    ['gitlab.com', 'GitLab'],
    ['crunchbase.com', 'Crunchbase'],
    ['glassdoor.com', 'Glassdoor'],
    ['indeed.com', 'Indeed'],
    ['wellfound.com', 'Wellfound'],
    ['angel.co', 'Wellfound'],
    ['builtin.com', 'Built In'],
    ['ycombinator.com', 'Y Combinator'],
    ['facebook.com', 'Facebook'],
    ['instagram.com', 'Instagram'],
    ['x.com', 'X'],
    ['twitter.com', 'X'],
    ['youtube.com', 'YouTube'],
    ['medium.com', 'Medium'],
    ['substack.com', 'Substack'],
    ['wikipedia.org', 'Wikipedia'],
    ['notion.site', 'Notion'],
    ['sites.google.com', 'Google Sites'],
    ['greenhouse.io', 'Greenhouse'],
    ['lever.co', 'Lever'],
    ['ashbyhq.com', 'Ashby'],
    ['workable.com', 'Workable'],
    ['myworkdayjobs.com', 'Workday'],
    ['smartrecruiters.com', 'SmartRecruiters'],
    ['jobvite.com', 'Jobvite'],
    ['ats.rippling.com', 'Rippling'],
    ['icims.com', 'iCIMS'],
    ['recruitee.com', 'Recruitee'],
    ['bamboohr.com', 'BambooHR'],
    ['teamtailor.com', 'Teamtailor'],
    ['breezy.hr', 'Breezy'],
    ['jobs.personio.de', 'Personio'],
    ['jobs.personio.com', 'Personio'],
]

/**
 * The platform `rawUrl` is a page on, or null. A platform's own homepage
 * ("linkedin.com") is not a page on it, so LinkedIn the company can still be
 * looked up; a path or a subdomain other than www is. With `companyName`, the
 * platform itself ("GitLab" at about.gitlab.com) is never a page on itself.
 */
export function companyPlatformOf(
    rawUrl: string | null,
    companyName: string | null = null,
): string | null {
    const url = toSiteUrl(rawUrl)
    if (!url) return null
    const host = url.hostname.toLowerCase().replace(/^www\./, '')
    const onRoot = url.pathname.replace(/\/+$/, '') === ''
    for (const [domain, name] of PLATFORMS) {
        if (!host.endsWith(`.${domain}`) && !(host === domain && !onRoot)) continue
        return companyName && isNamed(companyName, name) ? null : name
    }
    return null
}

const words = (text: string) =>
    text
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(Boolean)

// "GitLab Inc." is GitLab; "Xero" is not X.
function isNamed(companyName: string, platform: string): boolean {
    const company = words(companyName)
    return words(platform).every((word, i) => company[i] === word)
}
