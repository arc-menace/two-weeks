// The companies page's list: who is in play, the three sections, the sorts, search and the
// card's text. Dates are built with local constructors so every case holds in any timezone.
import { describe, expect, it } from 'vitest'
import type {
    ApplicationTracker,
    ApplicationTrackerStatus,
    Company,
    JobListing,
    JobSearch,
} from '../../src/models'
import { STATUS_KIND_LABELS, type StatusKind } from '../../src/shared/applicationStatus'
import { firstKeys } from '../../src/shared/orderKey'
import {
    applicationCountLabel,
    companyActivity,
    companySections,
    companyShowCounts,
    companySummary,
    companyTagline,
    openRolesLabel,
    searchCompanies,
    type CompanyListView,
} from '../../src/shared/companyList'
import type { JobsProfile, SiteProfile, WikidataProfile } from '../../src/shared/companyProfile'
import { buildCompanyProfile } from '../main/helpers/factories'

const at = (year: number, month: number, day: number, hour = 0) =>
    new Date(year, month - 1, day, hour)

// Wednesday 14 Oct 2026, mid-afternoon.
const NOW = at(2026, 10, 14, 15)
const day = (offset: number) => at(2026, 10, 14 + offset)
// Every row is this old unless a case says otherwise, so "newest update" is only what it sets.
const LOGGED = at(2026, 1, 1)
const meta = { objectCreated: LOGGED, objectUpdated: null, objectDeleted: null }

const CURRENT = { id: 'current' } as JobSearch
const EARLIER = { id: 'earlier' } as JobSearch

let seq = 0

function company(name: string, overrides: Partial<Company> = {}): Company {
    return {
        id: `c${++seq}`,
        ...meta,
        name,
        url: null,
        description: null,
        phone: null,
        reviewsUrl: null,
        reviewsRating: null,
        reviewsCheckedAt: null,
        logoFileName: null,
        logoSource: null,
        logoFetchedAt: null,
        logoLookupFailed: false,
        logoLookupBlocked: false,
        profile: null,
        profileFetchedAt: null,
        research: null,
        researchedAt: null,
        ...overrides,
    }
}

/** A step `offset` days from today: behind is done, ahead is not. */
function step(kind: StatusKind, offset: number): ApplicationTrackerStatus {
    return {
        id: `s${++seq}`,
        ...meta,
        position: 'a0',
        status: STATUS_KIND_LABELS[kind],
        title: null,
        eventDate: day(offset),
        eventHasTime: false,
        eventDateSetAt: null,
        durationMinutes: null,
        location: null,
        contactMethod: null,
        completed: null,
        icon: null,
        color: null,
        kind,
        compensation: null,
        compensationFromCompany: true,
    }
}

type ApplicationOptions = {
    search?: JobSearch
    hirer?: Company
    /** When the application was last written to. */
    updated?: Date
}

function application(
    employer: Company | null,
    statuses: ApplicationTrackerStatus[],
    { search = CURRENT, hirer, updated }: ApplicationOptions = {},
): ApplicationTracker {
    // Argument order is timeline order.
    const keys = firstKeys(statuses.length)
    statuses.forEach((s, i) => (s.position = keys[i]!))
    return {
        id: `t${++seq}`,
        ...meta,
        objectUpdated: updated ?? null,
        jobSearchId: search.id,
        jobListing: {
            ...meta,
            company: employer,
            hirer: hirer ?? null,
            compensation: null,
        } as JobListing,
        statuses,
        stepsUpdated: null,
        prosCons: [],
        questions: [],
        documents: [],
        contacts: [],
        favorite: false,
        notes: null,
        folderId: null,
        origin: null,
        celebratedAt: null,
    }
}

const applied = () => [step('saved', -10), step('applied', -8)]

const activityOf = (trackers: ApplicationTracker[], activeSearchId: string | null = CURRENT.id) =>
    companyActivity(trackers, activeSearchId, true, NOW)

const view = (overrides: Partial<CompanyListView> = {}): CompanyListView => ({
    show: 'all',
    sort: 'activity',
    ...overrides,
})

const names = (companies: Company[]) => companies.map((c) => c.name)

describe('counting applications', () => {
    it('counts each company across searches, as the company or the agency, once when it is both', () => {
        const acme = company('Acme')
        const agency = company('Agency')
        const activity = activityOf([
            application(acme, applied()),
            application(acme, applied(), { search: EARLIER, hirer: agency }),
            application(acme, applied(), { hirer: acme }),
            application(null, applied()),
        ])

        expect(activity.get(acme.id)?.applications).toBe(3)
        expect(activity.get(agency.id)?.applications).toBe(1)
        expect(activity.size).toBe(2)
    })

    it('takes the newest write to any of a company’s applications as its last update', () => {
        const acme = company('Acme')
        const activity = activityOf([
            application(acme, applied(), { updated: day(-6) }),
            application(acme, applied(), { search: EARLIER, updated: day(-2) }),
        ])

        expect(activity.get(acme.id)?.updated).toBe(day(-2).getTime())
    })
})

describe('in play', () => {
    it('is an open application past Saved in the active search', () => {
        const acme = company('Acme')
        const tracker = application(acme, applied())

        expect(activityOf([tracker]).get(acme.id)?.inPlay?.tracker).toBe(tracker)
    })

    it('counts the agency an open application came through', () => {
        const [acme, agency] = [company('Acme'), company('Agency')]
        const activity = activityOf([application(acme, applied(), { hirer: agency })])

        expect(activity.get(agency.id)?.inPlay).not.toBeNull()
    })

    it('ignores an open application in another search, and every one with no active search', () => {
        const acme = company('Acme')
        const elsewhere = [application(acme, applied(), { search: EARLIER })]
        const here = [application(acme, applied())]

        expect(activityOf(elsewhere).get(acme.id)?.inPlay).toBeNull()
        expect(activityOf(here, null).get(acme.id)?.inPlay).toBeNull()
    })

    it('leaves out a listing that was only saved', () => {
        const acme = company('Acme')
        const activity = activityOf([application(acme, [step('saved', -3)])])

        expect(activity.get(acme.id)).toMatchObject({ applications: 1, inPlay: null })
    })

    it.each(['accepted', 'rejected', 'withdrawn', 'ghosted'] as const)(
        'leaves out an application whose current step is %s',
        (kind) => {
            const acme = company('Acme')
            const activity = activityOf([application(acme, [...applied(), step(kind, -1)])])

            expect(activity.get(acme.id)?.inPlay).toBeNull()
        },
    )

    it('stays in play while the step that would end it is still ahead', () => {
        const acme = company('Acme')
        const activity = activityOf([application(acme, [...applied(), step('rejected', 2)])])

        expect(activity.get(acme.id)?.inPlay).not.toBeNull()
    })

    it('speaks for the application with the soonest step ahead and counts the others', () => {
        const acme = company('Acme')
        const sooner = step('interview', 2)
        const quiet = application(acme, applied(), { updated: day(-1) })
        const later = application(acme, [...applied(), step('interview', 5)])
        const soonest = application(acme, [step('saved', -10), step('applied', -8), sooner])

        const inPlay = activityOf([quiet, later, soonest]).get(acme.id)?.inPlay

        expect(inPlay?.tracker).toBe(soonest)
        expect(inPlay?.others).toBe(2)
        expect(inPlay?.next).toBe(sooner)
        expect(inPlay?.status?.kind).toBe('applied')
    })

    it('speaks for the newest update when no application has a step ahead', () => {
        const acme = company('Acme')
        const stale = application(acme, applied(), { updated: day(-6) })
        const fresh = application(acme, applied(), { updated: day(-1) })

        const inPlay = activityOf([stale, fresh]).get(acme.id)?.inPlay

        expect(inPlay).toMatchObject({ tracker: fresh, others: 1, next: null })
    })

    it('leaves out a listing still at Saved with its next step only planned', () => {
        const acme = company('Acme')
        const activity = activityOf([application(acme, [step('saved', -3), step('applied', 2)])])

        expect(activity.get(acme.id)?.inPlay).toBeNull()
    })

    it('leaves out an application nothing has happened on yet', () => {
        const acme = company('Acme')
        const activity = activityOf([application(acme, [step('interview', 3)])])

        expect(activity.get(acme.id)?.inPlay).toBeNull()
    })

    it('counts a done step of no kind as past Saved', () => {
        const acme = company('Acme')
        const chat = { ...step('applied', -1), kind: null, status: 'Coffee chat' }
        const activity = activityOf([application(acme, [step('saved', -3), chat])])

        expect(activity.get(acme.id)?.inPlay?.status).toBe(chat)
    })
})

describe('sections', () => {
    const live = company('Live')
    const rejected = company('Rejected')
    const saved = company('Saved')
    const fresh = company('Fresh')
    const all = [fresh, saved, rejected, live]
    const activity = activityOf([
        application(live, applied()),
        application(rejected, [...applied(), step('rejected', -1)]),
        application(saved, [step('saved', -2)]),
    ])

    it('puts a company in play, with other applications, or with none', () => {
        const sections = companySections(all, activity, view({ sort: 'name' }))

        expect(names(sections.inPlay.map((s) => s.company))).toEqual(['Live'])
        expect(names(sections.applied)).toEqual(['Rejected', 'Saved'])
        expect(names(sections.notApplied)).toEqual(['Fresh'])
    })

    it('"With applications" drops the companies with none', () => {
        const sections = companySections(all, activity, view({ show: 'applied' }))

        expect(sections.inPlay).toHaveLength(1)
        expect(sections.applied).toHaveLength(2)
        expect(sections.notApplied).toEqual([])
    })

    it('"No applications" keeps only those', () => {
        const sections = companySections(all, activity, view({ show: 'notApplied' }))

        expect(sections).toEqual({ inPlay: [], applied: [], notApplied: [fresh] })
    })

    it('counts what each Show choice lists', () => {
        expect(companyShowCounts(all, activity)).toEqual({ all: 4, applied: 3, notApplied: 1 })
    })

    it('does not reorder the list it is given', () => {
        const given = [...all]
        companySections(given, activity, view({ sort: 'name' }))

        expect(given).toEqual(all)
    })

    it.each(['name', 'activity', 'rating'] as const)(
        'orders In play by soonest step ahead, then newest update, under the %s sort',
        (sort) => {
            const [zed, mid, alpha, beta] = [
                company('Zed'),
                company('Mid'),
                company('Alpha'),
                company('Beta'),
            ]
            const inPlay = activityOf([
                application(beta, applied(), { updated: day(-3) }),
                application(alpha, applied(), { updated: day(-1) }),
                application(mid, [...applied(), step('interview', 4)]),
                application(zed, [...applied(), step('interview', 1)]),
            ])

            const sections = companySections([alpha, beta, mid, zed], inPlay, view({ sort }))

            expect(names(sections.inPlay.map((s) => s.company))).toEqual([
                'Zed',
                'Mid',
                'Alpha',
                'Beta',
            ])
        },
    )

    it('orders In play companies whose next step is the same day by newest update, then name', () => {
        const interviewing = () => [...applied(), step('interview', 3)]
        const [stale, tiedB, tiedA] = [
            company('Stale', { reviewsRating: 50 }),
            company('Tied B', { reviewsRating: 40 }),
            company('Tied A', { reviewsRating: 10 }),
        ]
        const inPlay = activityOf([
            application(stale, interviewing(), { updated: day(-5) }),
            application(tiedB, interviewing(), { updated: day(-1) }),
            application(tiedA, interviewing(), { updated: day(-1) }),
        ])

        // By rating the order would be Stale, Tied B, Tied A.
        const sections = companySections([stale, tiedB, tiedA], inPlay, view({ sort: 'rating' }))

        expect(names(sections.inPlay.map((s) => s.company))).toEqual(['Tied A', 'Tied B', 'Stale'])
    })
})

describe('sorting', () => {
    const jobs = (count: number | null) => buildCompanyProfile({ jobs: { count } as JobsProfile })

    it('"Recent activity" puts the newest application update first, ties by name', () => {
        const [old, recent, tiedB, tiedA] = [
            company('Old'),
            company('Recent'),
            company('Tied B'),
            company('Tied A'),
        ]
        const closed = () => [...applied(), step('rejected', -1)]
        const activity = activityOf([
            application(old, closed(), { updated: day(-9) }),
            application(recent, closed(), { updated: day(-1) }),
            application(tiedB, closed(), { updated: day(-4) }),
            application(tiedA, closed(), { updated: day(-4) }),
        ])

        const { applied: sorted } = companySections([old, recent, tiedB, tiedA], activity, view())

        expect(names(sorted)).toEqual(['Recent', 'Tied A', 'Tied B', 'Old'])
    })

    it('"Recent activity" lists companies with no applications by name', () => {
        const companies = [company('Cobalt'), company('Apex'), company('Birch')]

        const { notApplied } = companySections(companies, new Map(), view())

        expect(names(notApplied)).toEqual(['Apex', 'Birch', 'Cobalt'])
    })

    it('"Rating" puts the highest first, unrated last, ties by name', () => {
        const companies = [
            company('Unrated'),
            company('Good B', { reviewsRating: 41 }),
            company('Poor', { reviewsRating: 22 }),
            company('Good A', { reviewsRating: 41 }),
        ]

        const { notApplied } = companySections(companies, new Map(), view({ sort: 'rating' }))

        expect(names(notApplied)).toEqual(['Good A', 'Good B', 'Poor', 'Unrated'])
    })

    it('"Open roles" puts the most first, with a board that has none above an unknown count', () => {
        const companies = [
            company('No profile'),
            company('Uncounted', { profile: jobs(null) }),
            company('Hiring freeze', { profile: jobs(0) }),
            company('Few', { profile: jobs(4) }),
            company('Many', { profile: jobs(250) }),
        ]

        const { notApplied } = companySections(companies, new Map(), view({ sort: 'openRoles' }))

        expect(names(notApplied)).toEqual([
            'Many',
            'Few',
            'Hiring freeze',
            'No profile',
            'Uncounted',
        ])
    })
})

describe('search', () => {
    it('ranks a name match over a website match', () => {
        const companies = [
            company('Globex', { url: 'https://acme-holdings.example' }),
            company('Acme'),
            company('Initech'),
        ]

        expect(names(searchCompanies(companies, 'acme', new Map(), view()))).toEqual([
            'Acme',
            'Globex',
        ])
    })

    it('matches whatever the case of the term', () => {
        expect(searchCompanies([company('Acme')], 'ACME', new Map(), view())).toHaveLength(1)
    })

    it('breaks a tie in the chosen sort’s order', () => {
        const companies = [
            company('Acme East', { reviewsRating: 30 }),
            company('Acme West', { reviewsRating: 45 }),
        ]

        const byRating = searchCompanies(companies, 'acme', new Map(), view({ sort: 'rating' }))
        const byName = searchCompanies(companies, 'acme', new Map(), view({ sort: 'name' }))

        expect(names(byRating)).toEqual(['Acme West', 'Acme East'])
        expect(names(byName)).toEqual(['Acme East', 'Acme West'])
    })

    it('stays within the Show choice', () => {
        const [applied1, fresh] = [company('Acme Applied'), company('Acme Fresh')]
        const activity = activityOf([application(applied1, applied())])
        const found = (show: CompanyListView['show']) =>
            names(searchCompanies([applied1, fresh], 'acme', activity, view({ show })))

        expect(found('applied')).toEqual(['Acme Applied'])
        expect(found('notApplied')).toEqual(['Acme Fresh'])
    })
})

describe('the summary line', () => {
    const wikidata = (overrides: Partial<WikidataProfile>) =>
        buildCompanyProfile({
            wikidata: {
                industries: [],
                tickers: [],
                headquarters: null,
                ...overrides,
            } as WikidataProfile,
        })
    const kept = (label: 'Industry' | 'Headquarters', value: string) => ({
        version: 1 as const,
        facts: [{ label, value, source: { title: 'Source', url: 'https://source.example/' } }],
    })

    it('reads the first industry and the headquarters, capitalized', () => {
        const profile = wikidata({
            industries: ['financial services', 'software'],
            headquarters: 'San Francisco',
        })

        expect(companySummary(company('Acme', { profile }))).toBe(
            'Financial services · San Francisco',
        )
    })

    it('shows the one that is known alone', () => {
        const industry = wikidata({ industries: ['retail'] })
        const headquarters = wikidata({ headquarters: 'Ottawa' })

        expect(companySummary(company('Acme', { profile: industry }))).toBe('Retail')
        expect(companySummary(company('Acme', { profile: headquarters }))).toBe('Ottawa')
    })

    it('prefers research the user kept over the profile', () => {
        const acme = company('Acme', {
            profile: wikidata({ industries: ['retail'], headquarters: 'Ottawa' }),
            research: kept('Headquarters', 'Dublin'),
        })

        expect(companySummary(acme)).toBe('Retail · Dublin')
    })

    it('falls back to the website’s host, then to nothing', () => {
        const withSite = company('Acme', { url: 'https://www.acme.com/about' })

        expect(companySummary(withSite)).toBe('acme.com')
        expect(companySummary(company('Acme'))).toBeNull()
    })
})

describe('the tagline', () => {
    const wikidata = { description: 'American software company' } as WikidataProfile
    const site = { description: 'We make widgets.' } as SiteProfile

    it("is the site's own words, else Wikidata's, else nothing", () => {
        const tagline = (profile: Company['profile']) =>
            companyTagline(company('Acme', { profile }))

        expect(tagline(buildCompanyProfile({ site, wikidata }))).toBe('We make widgets.')
        expect(tagline(buildCompanyProfile({ site: null, wikidata }))).toBe(
            'American software company',
        )
        expect(tagline(null)).toBeNull()
    })
})

describe('labels', () => {
    const roles = (count: number | null) =>
        company('Acme', { profile: buildCompanyProfile({ jobs: { count } as JobsProfile }) })

    it('reads open roles in the singular and plural, grouped by thousands', () => {
        expect(openRolesLabel(roles(1))).toBe('1 open role')
        expect(openRolesLabel(roles(0))).toBe('0 open roles')
        expect(openRolesLabel(roles(1234))).toBe('1,234 open roles')
    })

    it('has no open roles label without a count', () => {
        expect(openRolesLabel(roles(null))).toBeNull()
        expect(openRolesLabel(company('Acme'))).toBeNull()
    })

    it('reads the application count', () => {
        expect(applicationCountLabel(0)).toBe('No applications')
        expect(applicationCountLabel(1)).toBe('1 application')
        expect(applicationCountLabel(3)).toBe('3 applications')
    })
})
