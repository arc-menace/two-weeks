// The companies page's list: which companies are in play, how the rest split into sections, and
// the sorts. Pure functions over the stores' rows, so the page and its tests agree.
//
// Same import rules as applicationStatus.ts: no electron, no node, no drizzle.
import { compareText, formatNumber, t } from '../i18n'
import {
    calculateCompanySearchScore,
    type ApplicationTracker,
    type ApplicationTrackerStatus,
    type Company,
} from '../models'
import { upcomingEvents } from './applicationStats'
import { currentStatus, isApplicationOpen, lastUpdated, statusSortKey } from './applicationStatus'
import { companyHost } from './companyHost'
import { companyFacts, type ResearchFactLabel } from './companyResearch'

export type CompanyShow = 'all' | 'applied' | 'notApplied'
export type CompanySort = 'activity' | 'name' | 'rating' | 'openRoles'

export type CompanyListView = { show: CompanyShow; sort: CompanySort }

export function defaultCompanyListView(): CompanyListView {
    return { show: 'all', sort: 'activity' }
}

export type InPlay = {
    /** The application the card speaks for: the one with the soonest step ahead, else the newest. */
    tracker: ApplicationTracker
    /** How many other open applications the company has in the search. */
    others: number
    /** The lead's current step. */
    status: ApplicationTrackerStatus
    /** The lead's soonest dated step ahead. */
    next: ApplicationTrackerStatus | null
}

export type CompanyActivity = {
    /** Applications there in any search, as the company or the agency. */
    applications: number
    /** The newest write to any of them. */
    updated: number
    inPlay: InPlay | null
}

/** By company id. A company with no applications has no entry. */
export type ActivityByCompany = Map<string, CompanyActivity>

/**
 * A live application's current step, or null when it isn't live: still at Saved, since a saved
 * listing isn't an application yet, or ended. A step planned ahead doesn't count until it happens.
 */
function liveStatus(
    tracker: ApplicationTracker,
    autoComplete: boolean,
    now: Date,
): ApplicationTrackerStatus | null {
    const current = currentStatus(tracker.statuses, autoComplete, now)
    if (!current || current.kind === 'saved') return null
    return isApplicationOpen(tracker.statuses, autoComplete, now) ? current : null
}

type Lead = Pick<InPlay, 'tracker' | 'next'>

/** Soonest step ahead first, then the newest update. */
function compareLeads(a: Lead, b: Lead): number {
    const byStep =
        a.next && b.next
            ? statusSortKey(a.next) - statusSortKey(b.next)
            : Number(!!b.next) - Number(!!a.next)
    return byStep || lastUpdated(b.tracker) - lastUpdated(a.tracker)
}

/**
 * What the user has going at each company, by company id. A company with no applications has no
 * entry. In play is judged in the active search only, since an open application in a search the
 * user left is not something they are waiting on.
 */
export function companyActivity(
    trackers: ApplicationTracker[],
    activeSearchId: string | null,
    autoComplete: boolean,
    now: Date,
): ActivityByCompany {
    const byCompany = new Map<string, ApplicationTracker[]>()
    for (const tracker of trackers) {
        // A set, so a company that is its own agency counts the application once.
        for (const id of new Set([tracker.jobListing.company?.id, tracker.jobListing.hirer?.id])) {
            if (!id) continue
            const there = byCompany.get(id)
            if (there) there.push(tracker)
            else byCompany.set(id, [tracker])
        }
    }

    const activity: ActivityByCompany = new Map()
    for (const [id, there] of byCompany) {
        const leads = there
            .filter((tracker) => tracker.jobSearchId === activeSearchId)
            .flatMap((tracker) => {
                const status = liveStatus(tracker, autoComplete, now)
                const next = upcomingEvents([tracker], autoComplete, now, 1)[0]?.status ?? null
                return status ? [{ tracker, status, next }] : []
            })
            .sort(compareLeads)
        const lead = leads[0]
        activity.set(id, {
            applications: there.length,
            updated: Math.max(...there.map(lastUpdated)),
            inPlay: lead ? { ...lead, others: leads.length - 1 } : null,
        })
    }
    return activity
}

/** Open roles on the company's job board, when the profile lookup could count them. */
export function openRoles(company: Company): number | null {
    return company.profile?.jobs?.count ?? null
}

/** "212 open roles", or null when the count isn't known. */
export function openRolesLabel(company: Company): string | null {
    const roles = openRoles(company)
    if (roles === null) return null
    return t('shared.companyList.openRoles', { count: formatNumber(roles) }, roles)
}

/** "No applications", "1 application", "3 applications". */
export function applicationCountLabel(count: number): string {
    return t('shared.companyList.applicationCount', { count: formatNumber(count) }, count)
}

/** How the company describes itself on its site, else Wikidata's line for it. */
export function companyTagline(company: Company): string | null {
    return company.profile?.site?.description ?? company.profile?.wikidata?.description ?? null
}

/** "Fintech · New York" from the profile and kept research, else the site's host, else null. */
export function companySummary(company: Company): string | null {
    const facts = companyFacts(company)
    // Typed, so renaming a fact fails here rather than blanking the line.
    const value = (label: ResearchFactLabel) => facts.find((f) => f.label === label)?.value ?? null
    // Wikidata can list a dozen industries, which would push the headquarters off the line.
    const industry = value('Industry')?.split(',')[0]?.trim()
    const text = [industry, value('Headquarters')].filter(Boolean).join(' · ')
    return text ? text[0]!.toUpperCase() + text.slice(1) : companyHost(company.url)
}

/** Highest first with unknowns last, since a missing rating or count isn't a zero. */
const descending = (a: number | null, b: number | null) => (b ?? -1) - (a ?? -1)

/** Every sort falls back to the name, so companies that tie keep a stable order. */
function compareCompanies(sort: CompanySort, activity: ActivityByCompany) {
    const by: Record<CompanySort, (a: Company, b: Company) => number> = {
        activity: (a, b) => (activity.get(b.id)?.updated ?? 0) - (activity.get(a.id)?.updated ?? 0),
        name: () => 0,
        rating: (a, b) => descending(a.reviewsRating, b.reviewsRating),
        openRoles: (a, b) => descending(openRoles(a), openRoles(b)),
    }
    const byName = compareText()
    return (a: Company, b: Company) => by[sort](a, b) || byName(a.name, b.name)
}

function shows(show: CompanyShow, activity: ActivityByCompany) {
    return (company: Company) => show === 'all' || activity.has(company.id) === (show === 'applied')
}

export type CompanySections = {
    inPlay: { company: Company; inPlay: InPlay }[]
    /** Has applications, none of them in play. */
    applied: Company[]
    notApplied: Company[]
}

/** The page's three groups. In play keeps its own order; the sort orders the other two. */
export function companySections(
    companies: Company[],
    activity: ActivityByCompany,
    { show, sort }: CompanyListView,
): CompanySections {
    const sections: CompanySections = { inPlay: [], applied: [], notApplied: [] }
    for (const company of companies
        .filter(shows(show, activity))
        .sort(compareCompanies(sort, activity))) {
        const entry = activity.get(company.id)
        if (entry?.inPlay) sections.inPlay.push({ company, inPlay: entry.inPlay })
        else if (entry) sections.applied.push(company)
        else sections.notApplied.push(company)
    }
    // By name last, so the chosen sort never shows through in a tie.
    const byName = compareText()
    sections.inPlay.sort(
        (a, b) => compareLeads(a.inPlay, b.inPlay) || byName(a.company.name, b.company.name),
    )
    return sections
}

/** Search results as one list, best match first, ties in the sort's order. */
export function searchCompanies(
    companies: Company[],
    term: string,
    activity: ActivityByCompany,
    { show, sort }: CompanyListView,
): Company[] {
    const compare = compareCompanies(sort, activity)
    return companies
        .filter(shows(show, activity))
        .map((company) => ({ company, score: calculateCompanySearchScore(company, term) }))
        .filter((match) => match.score > 0)
        .sort((a, b) => b.score - a.score || compare(a.company, b.company))
        .map((match) => match.company)
}

/** How many companies each "Show" choice lists. */
export function companyShowCounts(
    companies: Company[],
    activity: ActivityByCompany,
): Record<CompanyShow, number> {
    const applied = companies.filter((c) => activity.has(c.id)).length
    return { all: companies.length, applied, notApplied: companies.length - applied }
}
