// What the profile lookup found about a company without AI: its own site, its DNS, its job board and
// public registries. Stored as JSON on the company row and handed to the AI tools as their starting
// facts. Same import rules as ipcContract.ts: no electron, no node.
import type { Company } from '../models'

/** Bumped when the shape changes; a stored profile of another version reads as null and is
 *  looked up again. */
export const PROFILE_VERSION = 1

/** Open roles change weekly, the rest rarely. A month keeps the job counts roughly current. */
export const PROFILE_REFRESH_DAYS = 30

/** How soon a lookup that never reached the network is tried again. */
export const PROFILE_RETRY_HOURS = 1

export type NameCount = { name: string; count: number }

export type SocialNetwork =
    | 'linkedin'
    | 'x'
    | 'facebook'
    | 'instagram'
    | 'youtube'
    | 'github'
    | 'crunchbase'
    | 'glassdoor'
    | 'wikipedia'

export type SocialLinks = Partial<Record<SocialNetwork, string>>

/** In display order. */
export const SOCIAL_NETWORK_NAMES: Record<SocialNetwork, string> = {
    linkedin: 'LinkedIn',
    x: 'X',
    facebook: 'Facebook',
    instagram: 'Instagram',
    youtube: 'YouTube',
    github: 'GitHub',
    crunchbase: 'Crunchbase',
    glassdoor: 'Glassdoor',
    wikipedia: 'Wikipedia',
}

export const SOCIAL_NETWORKS = Object.keys(SOCIAL_NETWORK_NAMES) as SocialNetwork[]

/** The networks the user hid from company pages, deduped and in display order. Null for
 *  anything but a list of strings; unknown names are dropped. */
export function normalizeHiddenNetworks(value: unknown): SocialNetwork[] | null {
    if (!Array.isArray(value) || !value.every((v) => typeof v === 'string')) return null
    return SOCIAL_NETWORKS.filter((network) => value.includes(network))
}

export const JOB_BOARD_NAMES = {
    greenhouse: 'Greenhouse',
    lever: 'Lever',
    ashby: 'Ashby',
    workable: 'Workable',
    smartrecruiters: 'SmartRecruiters',
    recruitee: 'Recruitee',
    workday: 'Workday',
    bamboohr: 'BambooHR',
    jobvite: 'Jobvite',
    icims: 'iCIMS',
    teamtailor: 'Teamtailor',
    rippling: 'Rippling',
    breezy: 'Breezy HR',
    personio: 'Personio',
} as const

export type JobBoardProvider = keyof typeof JOB_BOARD_NAMES

export interface SiteProfile {
    title: string | null
    description: string | null
    siteName: string | null
    language: string | null
    /** The rest come from the homepage's schema.org Organization, when it has one. */
    legalName: string | null
    foundingDate: string | null
    employees: string | null
    address: string | null
    /** Plain text from the about page, capped. */
    about: string | null
    aboutUrl: string | null
    careersUrl: string | null
}

export interface JobsProfile {
    provider: JobBoardProvider
    boardUrl: string
    /** Null for a board with no public API: only its existence is known. */
    count: number | null
    /** How many postings the breakdowns below were counted from, when fewer than `count`. */
    sampled: number | null
    departments: NameCount[]
    locations: NameCount[]
    remote: number | null
}

export interface DnsProfile {
    emailProvider: string | null
    /** Services named by TXT verification records and SPF includes. */
    services: string[]
}

export interface WikidataProfile {
    id: string
    label: string | null
    description: string | null
    industries: string[]
    /** 'yyyy', 'yyyy-mm' or 'yyyy-mm-dd', as precise as Wikidata is. */
    founded: string | null
    headquarters: string | null
    country: string | null
    employees: number | null
    employeesAsOf: string | null
    parent: string | null
    /** "NASDAQ:AAPL" */
    tickers: string[]
    ceo: string | null
    legalForm: string | null
    lei: string | null
    wikipediaUrl: string | null
    /** The Wikipedia article's lead, capped. */
    summary: string | null
}

export interface SecProfile {
    cik: string
    name: string
    industry: string | null
    sic: string | null
    tickers: string[]
    exchanges: string[]
    incorporatedIn: string | null
    address: string | null
    /** "mm-dd" */
    fiscalYearEnd: string | null
    filerCategory: string | null
}

export interface GleifProfile {
    lei: string
    legalName: string
    jurisdiction: string | null
    status: string | null
    legalAddress: string | null
    headquarters: string | null
}

export type ProfileSource = 'site' | 'jobs' | 'dns' | 'wikidata' | 'sec' | 'gleif'

/** 'skipped' is a source that wasn't asked (GLEIF without a name to match, a page on a platform). */
export type SourceOutcome = 'found' | 'none' | 'error' | 'skipped'

export interface CompanyProfile {
    version: typeof PROFILE_VERSION
    /** The site the lookup ran against. */
    url: string
    /** Set when the url is a page on a shared platform (companyPlatformOf), and nothing was asked. */
    platform?: string
    site: SiteProfile | null
    links: SocialLinks
    jobs: JobsProfile | null
    dns: DnsProfile | null
    wikidata: WikidataProfile | null
    sec: SecProfile | null
    gleif: GleifProfile | null
    sources: Record<ProfileSource, SourceOutcome>
}

const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value)

/** The stored profile, parsed, or null when it is missing or another version, which the next
 *  lookup replaces. Written only by the lookup, so only the envelope is checked. */
export function readCompanyProfile(parsed: unknown): CompanyProfile | null {
    if (!isObject(parsed) || parsed.version !== PROFILE_VERSION) return null
    if (typeof parsed.url !== 'string' || !isObject(parsed.sources) || !isObject(parsed.links))
        return null
    return parsed as unknown as CompanyProfile
}

/** Offline or behind a captive portal: the company's site, its job board and Wikidata all failed
 *  and nothing was found. DNS isn't counted, since a captive portal's resolver may still answer. */
export function companyProfileWasOffline(profile: CompanyProfile): boolean {
    const { sources } = profile
    return (
        sources.site === 'error' &&
        sources.jobs === 'error' &&
        sources.wikidata === 'error' &&
        !Object.values(sources).includes('found')
    )
}

/** Same contract as companyLogoNeedsLookup: the renderer queues these, main only does what it
 *  is told. A lookup that found nothing still stores a profile, so it isn't retried every launch;
 *  one that never reached the network is retried after PROFILE_RETRY_HOURS. */
export function companyProfileNeedsLookup(company: Company, now: Date = new Date()): boolean {
    if (!company.url) return false
    if (!company.profile || !company.profileFetchedAt) return true
    const ageHours = (now.getTime() - company.profileFetchedAt.getTime()) / 3_600_000
    if (companyProfileWasOffline(company.profile)) return ageHours > PROFILE_RETRY_HOURS
    return ageHours > PROFILE_REFRESH_DAYS * 24
}

/** Fixed English: the label names the fact in the AI prompt card; factName() is the UI's. */
export type ProfileFactLabel =
    | 'Legal name'
    | 'Industry'
    | 'Founded'
    | 'Headquarters'
    | 'Employees'
    | 'Public'
    | 'Parent'
    | 'CEO'
    | 'Incorporated'
    | 'Email'
    | 'Tools'

export type ProfileFact = { label: ProfileFactLabel; value: string; source: ProfileSource }

const first = <T>(...values: (T | null | undefined)[]): T | null =>
    values.find((value) => value !== null && value !== undefined) ?? null

function fact(
    label: ProfileFactLabel,
    ...candidates: [string | null | undefined, ProfileSource][]
): ProfileFact | null {
    const hit = candidates.find(([value]) => value)
    return hit ? { label, value: hit[0]!, source: hit[1] } : null
}

/** One value per fact, from the most reliable source that has it. Registries beat the site's
 *  own markup, which is often stale boilerplate. */
export function companyProfileFacts(profile: CompanyProfile): ProfileFact[] {
    const { site, wikidata, sec, gleif, dns } = profile
    // Also sent in the AI prompt card, so one fixed format, not the UI's
    const employees = wikidata?.employees
        ? `${wikidata.employees.toLocaleString('en-US')}${wikidata.employeesAsOf ? ` (${wikidata.employeesAsOf})` : ''}`
        : null
    const tickers = first(
        wikidata?.tickers.length ? wikidata.tickers.join(', ') : null,
        sec?.tickers.length
            ? sec.tickers
                  .map((t, i) => (sec.exchanges[i] ? `${sec.exchanges[i]}:${t}` : t))
                  .join(', ')
            : null,
    )

    return [
        fact(
            'Legal name',
            [gleif?.legalName, 'gleif'],
            [sec?.name, 'sec'],
            [site?.legalName, 'site'],
        ),
        fact('Industry', [wikidata?.industries.join(', '), 'wikidata'], [sec?.industry, 'sec']),
        fact('Founded', [wikidata?.founded, 'wikidata'], [site?.foundingDate, 'site']),
        fact(
            'Headquarters',
            [wikidata?.headquarters, 'wikidata'],
            [sec?.address, 'sec'],
            [gleif?.headquarters, 'gleif'],
            [site?.address, 'site'],
        ),
        fact('Employees', [employees, 'wikidata'], [site?.employees, 'site']),
        fact('Public', [tickers, wikidata?.tickers.length ? 'wikidata' : 'sec']),
        fact('Parent', [wikidata?.parent, 'wikidata']),
        fact('CEO', [wikidata?.ceo, 'wikidata']),
        fact('Incorporated', [sec?.incorporatedIn, 'sec'], [gleif?.jurisdiction, 'gleif']),
        fact('Email', [dns?.emailProvider, 'dns']),
        fact('Tools', [dns?.services.join(', '), 'dns']),
    ].filter((f): f is ProfileFact => f !== null)
}

/** The profile as compact JSON for a prompt: merged facts, the descriptions, open roles. Empty
 *  values are dropped so the model reads only what is known. */
export function companyProfileForPrompt(company: Company): string {
    const profile = company.profile
    const card: Record<string, unknown> = { name: company.name, url: company.url }
    if (profile) {
        for (const { label, value } of companyProfileFacts(profile)) card[label] = value
        card.tagline = profile.site?.description
        card.wikidata = profile.wikidata?.description
        card.summary = profile.wikidata?.summary ?? profile.site?.about
        card.links = Object.keys(profile.links).length ? profile.links : undefined
        const jobs = profile.jobs
        if (jobs?.count) {
            card.openRoles = {
                count: jobs.count,
                departments: jobs.departments.slice(0, 6).map((d) => `${d.name} (${d.count})`),
                locations: jobs.locations.slice(0, 6).map((l) => `${l.name} (${l.count})`),
                remote: jobs.remote ?? undefined,
            }
        }
    }
    // What the user kept from AI research beats the lookup.
    for (const { label, value } of company.research?.facts ?? []) card[label] = value
    return JSON.stringify(card, (_key, value: unknown) =>
        value === null || value === '' ? undefined : value,
    )
}
