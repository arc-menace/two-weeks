// schema.org JobPosting, the one source most boards share: Google for Jobs reads
// it, so Workday, Lever, Ashby and plenty of company career pages publish it.
import { normalizeTags } from '../../shared/journal'
import type { JobListingSkill } from '../../models'
import type { ParsedListing } from '../../shared/listingImport'
import {
    cleanText,
    descriptionHtml,
    isObj,
    mapEmployment,
    mapSeniority,
    mapWorkplace,
    parseDate,
    siteUrl,
    type Obj,
} from './normalize'
import { basePackage, mergeCompensation, payFromNumbers } from './pay'
import { readPayExtras } from './payExtras'

const isJobPosting = (node: Obj) => {
    const type = node['@type']
    return type === 'JobPosting' || (Array.isArray(type) && type.includes('JobPosting'))
}

/** The first JobPosting, looking through arrays and `@graph` wrappers. */
export function findJobPosting(nodes: unknown[]): Obj | null {
    for (const node of nodes) {
        if (Array.isArray(node)) {
            const found = findJobPosting(node)
            if (found) return found
        } else if (isObj(node)) {
            if (isJobPosting(node)) return node
            if (node['@graph']) {
                const found = findJobPosting([node['@graph']])
                if (found) return found
            }
        }
    }
    return null
}

const list = (value: unknown): unknown[] =>
    Array.isArray(value) ? value : value == null ? [] : [value]

const nameOf = (value: unknown) => (isObj(value) ? cleanText(value.name) : cleanText(value))

function placeText(place: unknown): string | null {
    const address = isObj(place) ? place.address : place
    if (!isObj(address)) return cleanText(address)
    const parts = [address.addressLocality, address.addressRegion, nameOf(address.addressCountry)]
        .map(cleanText)
        .filter((part): part is string => part !== null)
    return [...new Set(parts)].join(', ') || null
}

function location(job: Obj): string | null {
    const places = list(job.jobLocation)
        .map(placeText)
        .filter((place): place is string => place !== null)
    return [...new Set(places)].join('; ') || null
}

function pay(job: Obj) {
    const salary = job.baseSalary
    if (!isObj(salary)) return null
    const value = salary.value
    if (isObj(value)) {
        return payFromNumbers(
            value.minValue ?? value.value,
            value.maxValue ?? value.value,
            salary.currency,
            value.unitText ?? salary.unitText,
        )
    }
    return payFromNumbers(value, value, salary.currency, salary.unitText)
}

/** `jobBenefits` and `incentiveCompensation` are prose, sometimes a list of it. */
function extras(job: Obj) {
    const text = [...list(job.jobBenefits), ...list(job.incentiveCompensation)]
        .map((part) => (typeof part === 'string' ? cleanText(part.replace(/<[^>]*>/g, ' ')) : null))
        .filter((part): part is string => part !== null)
        .join('. ')
    return text ? readPayExtras(text) : null
}

// Not occupationalCategory: it names a field ("Executive Assistant"), not a level. Months of experience are sc-171's.
function seniority(job: Obj): string | null {
    return mapSeniority(nameOf(job.experienceRequirements))
}

const MAX_SKILL_WORDS = 4

/** `skills` is text or DefinedTerms, often a comma list. Boards that fill it
 *  mostly put requirement sentences there, which are dropped: a tag is a term. */
function skills(job: Obj): JobListingSkill[] | null {
    const terms = list(job.skills)
        .flatMap((skill) => (nameOf(skill) ?? '').split(/[,;•]/))
        .map((term) => term.trim().replace(/\.$/, ''))
        .filter((term) => term && term.split(' ').length <= MAX_SKILL_WORDS)
    const tags = normalizeTags(terms) ?? []
    return tags.length ? tags.map((name) => ({ name, years: null })) : null
}

// `sameAs` often lists the employer's profiles too, which aren't its site.
export const PROFILE_HOST =
    /(^|\.)(linkedin|twitter|x|facebook|instagram|crunchbase|glassdoor|wikipedia|youtube)\.(com|org)$/i

/** The employer's own site: `url`, else the first `sameAs` that isn't a profile. */
function companyUrl(job: Obj, base: string): string | null {
    const org = job.hiringOrganization
    if (!isObj(org)) return null
    const board = new URL(base).hostname
    for (const candidate of [org.url, ...list(org.sameAs)]) {
        const url = siteUrl(candidate, board)
        if (url && !PROFILE_HOST.test(new URL(url).hostname)) return url
    }
    return null
}

/** Just the employer, for a source that only corrects the name. */
export function jobPostingCompany(structuredData: unknown[]): string | null {
    const job = findJobPosting(structuredData)
    return job ? nameOf(job.hiringOrganization) : null
}

/** `base` resolves the description's relative links. */
export function fromJsonLd(structuredData: unknown[], base: string): Partial<ParsedListing> {
    const job = findJobPosting(structuredData)
    if (!job) return {}
    const remote = list(job.jobLocationType).some((type) => mapWorkplace(type) === 'remote')
    return {
        jobTitle: cleanText(job.title),
        companyName: nameOf(job.hiringOrganization),
        companyUrl: companyUrl(job, base),
        description: descriptionHtml(job.description, base),
        datePosted: parseDate(job.datePosted),
        ...mapEmployment(job.employmentType),
        workplaceType: remote ? 'remote' : null,
        location: location(job),
        seniority: seniority(job),
        skills: skills(job),
        compensation: mergeCompensation(basePackage(pay(job)), extras(job)),
    }
}
