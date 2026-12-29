// The example search the tour shows (sc-124), so every stop has something in it on a
// fresh install. Built in memory, dated around `now`, and never written anywhere.
// Companies are made up and their sites use the reserved .example domain. Its text is in the
// catalog, since the tour shows it as the app's own; names, places, skills and status text are not.
import type {
    ApplicationProCon,
    ApplicationTracker,
    ApplicationTrackerStatus,
    Company,
    Compensation,
    CompensationItem,
    JobListing,
    JobListingSkill,
    JobSearch,
    JournalEntry,
    WorkExperience,
} from '../../models'
import { DEFAULT_STATUSES } from '../../shared/applicationStatus'
import { PROFILE_VERSION, type CompanyProfile } from '../../shared/companyProfile'
import { DEFAULT_JOB_SEARCH_ICON } from '../../shared/jobSearch'
import { firstKeys } from '../../shared/orderKey'
import { t } from '../../i18n'

export interface DemoData {
    jobSearch: JobSearch
    companies: Company[]
    trackers: ApplicationTracker[]
    workExperiences: WorkExperience[]
}

/** Marks every demo id, so nothing mistakes one for a real row. */
export const DEMO_ID_PREFIX = 'tour-demo-'

export function buildDemoData(now: Date = new Date()): DemoData {
    let counter = 0
    const id = () => `${DEMO_ID_PREFIX}${++counter}`
    const created = new Date(now.getTime() - 30 * DAY)
    const base = () => ({
        id: id(),
        objectCreated: created,
        objectUpdated: null,
        objectDeleted: null,
    })

    /** Local midnight `days` from today, at `hour` when the step has a time. */
    const day = (days: number, hour?: number) => {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days)
        if (hour !== undefined) d.setHours(hour)
        return d
    }

    const jobSearch: JobSearch = {
        ...base(),
        name: t('composables.tour.demoData.searchName'),
        icon: DEFAULT_JOB_SEARCH_ICON,
        startDate: day(-28),
        endDate: null,
    }

    const company = (name: string, slug: string, description: string): Company => ({
        ...base(),
        name,
        url: `https://${slug}.example`,
        description,
        phone: null,
        reviewsUrl: null,
        reviewsRating: null,
        reviewsCheckedAt: null,
        logoFileName: null,
        logoSource: null,
        logoFetchedAt: null,
        logoLookupFailed: false,
        logoLookupBlocked: false,
        // Looked up already, so its page shows what a lookup finds rather than asking main about a row it lacks.
        profile: demoProfile(name, slug, description),
        profileFetchedAt: now,
        research: null,
        researchedAt: null,
    })

    const companies = [
        company('Lumen Robotics', 'lumen-robotics', t('composables.tour.demoData.companies.lumen')),
        company(
            'Bluebird Health',
            'bluebird-health',
            t('composables.tour.demoData.companies.bluebird'),
        ),
        company(
            'Northwind Analytics',
            'northwind',
            t('composables.tour.demoData.companies.northwind'),
        ),
        company('Fernway Studio', 'fernway', t('composables.tour.demoData.companies.fernway')),
        company(
            'Tidewater Logistics',
            'tidewater',
            t('composables.tour.demoData.companies.tidewater'),
        ),
        company('Sparrow Finance', 'sparrow', t('composables.tour.demoData.companies.sparrow')),
    ]
    const [lumen, bluebird, northwind, fernway, tidewater, sparrow] = companies

    /** A yearly base range, in dollars. */
    const pay = (min: number, max: number, extras: CompensationItem[] = []): Compensation => ({
        id: id(),
        objectCreated: created,
        objectUpdated: null,
        currency: 'USD',
        hoursPerWeek: null,
        notes: null,
        annualOverrideMin: null,
        annualOverrideMax: null,
        estimatedAnnualMin: min * 100,
        estimatedAnnualMax: max * 100,
        items: [
            payItem({ kind: 'base', amountMin: min * 100, amountMax: max * 100, period: 'year' }),
            ...extras,
        ],
    })

    const payItem = (item: Partial<CompensationItem>): CompensationItem => ({
        id: id(),
        category: 'pay',
        kind: 'base',
        label: null,
        amountMin: null,
        amountMax: null,
        period: null,
        percentMin: null,
        percentMax: null,
        percentOf: null,
        quantity: null,
        quantityUnit: null,
        isGuaranteed: true,
        details: null,
        notes: null,
        ...item,
    })

    const listing = (
        jobTitle: string,
        at: Company,
        details: Partial<JobListing> & { skills?: JobListingSkill[] },
    ): JobListing => ({
        ...base(),
        jobTitle,
        company: { id: at.id, name: at.name },
        hirer: null,
        jobListingUrl: `${at.url}/careers`,
        datePosted: null,
        employmentType: 'fullTime',
        engagementType: 'permanent',
        contractLengthMonths: null,
        workplaceType: 'remote',
        onsiteDaysPerWeek: null,
        location: null,
        companyLocationId: null,
        travelPercent: null,
        seniority: null,
        skills: [],
        compensation: null,
        ...details,
    })

    /** A step named and drawn as one of the default statuses, done once its date passes. */
    const step = (
        option: (typeof DEFAULT_STATUSES)[keyof typeof DEFAULT_STATUSES],
        date: Date,
        extra: Partial<ApplicationTrackerStatus> = {},
    ) => {
        return {
            id: id(),
            objectCreated: created,
            status: option.status,
            title: null,
            eventDate: date,
            eventHasTime: false,
            eventDateSetAt: created,
            durationMinutes: null,
            location: null,
            contactMethod: null,
            position: '',
            completed: date.getTime() <= now.getTime(),
            icon: option.icon,
            color: option.color,
            kind: option.kind,
            compensation: null,
            compensationFromCompany: true,
            ...extra,
        } satisfies ApplicationTrackerStatus
    }

    const proCon = (side: 'pro' | 'con', title: string, weight: number): ApplicationProCon => ({
        ...base(),
        side,
        title,
        notes: null,
        weight,
    })

    const tracker = (
        jobListing: JobListing,
        statuses: ApplicationTrackerStatus[],
        extra: Partial<ApplicationTracker> = {},
    ): ApplicationTracker => {
        const keys = firstKeys(statuses.length)
        return {
            ...base(),
            jobSearchId: jobSearch.id,
            jobListing,
            statuses: statuses.map((s, i) => ({ ...s, position: keys[i] })),
            stepsUpdated: created,
            prosCons: [],
            questions: [],
            documents: [],
            contacts: [],
            favorite: false,
            notes: null,
            folderId: null,
            origin: null,
            celebratedAt: null,
            ...extra,
        }
    }

    // The first is the one the tour opens, so it carries a timeline, pay and pros and cons.
    // Between them the steps land this week, after it and in the past, so every Home card fills.
    const trackers = [
        tracker(
            listing(t('composables.tour.demoData.jobs.seniorSoftwareEngineer'), lumen, {
                seniority: 'senior',
                skills: [
                    { name: 'TypeScript', years: 5 },
                    { name: 'Python', years: 3 },
                    { name: 'Kubernetes', years: null },
                ],
                compensation: pay(150_000, 180_000, [
                    payItem({
                        kind: 'equity',
                        amountMin: 40_000_00,
                        period: 'year',
                        isGuaranteed: false,
                    }),
                ]),
            }),
            [
                step(DEFAULT_STATUSES.saved, day(-20)),
                step(DEFAULT_STATUSES.applied, day(-18)),
                step(DEFAULT_STATUSES.screening, day(-10, 10), {
                    eventHasTime: true,
                    durationMinutes: 30,
                }),
                step(DEFAULT_STATUSES.interview, day(1, 14), {
                    title: t('composables.tour.demoData.steps.technicalInterview'),
                    eventHasTime: true,
                    durationMinutes: 60,
                    location: t('composables.tour.demoData.steps.videoCall'),
                }),
                step(DEFAULT_STATUSES.interview, day(12, 11), {
                    title: t('composables.tour.demoData.steps.onsite'),
                    eventHasTime: true,
                    durationMinutes: 180,
                }),
            ],
            {
                favorite: true,
                prosCons: [
                    proCon('pro', t('composables.tour.demoData.prosCons.fullyRemote'), 3),
                    proCon('pro', t('composables.tour.demoData.prosCons.shipsOften'), 2),
                    proCon('con', t('composables.tour.demoData.prosCons.longLoop'), 2),
                ],
            },
        ),
        tracker(
            listing(t('composables.tour.demoData.jobs.softwareEngineer'), bluebird, {
                workplaceType: 'hybrid',
                onsiteDaysPerWeek: 2,
                location: 'Portland, OR',
                skills: [
                    { name: 'TypeScript', years: 3 },
                    { name: 'PostgreSQL', years: 2 },
                ],
                compensation: pay(125_000, 145_000),
            }),
            [step(DEFAULT_STATUSES.applied, day(-14)), step(DEFAULT_STATUSES.followedUp, day(0))],
        ),
        tracker(
            listing(t('composables.tour.demoData.jobs.dataEngineer'), northwind, {
                skills: [
                    { name: 'Python', years: 4 },
                    { name: 'SQL', years: 4 },
                ],
                compensation: pay(135_000, 155_000),
            }),
            [step(DEFAULT_STATUSES.applied, day(-9)), step(DEFAULT_STATUSES.rejected, day(-2))],
        ),
        tracker(
            listing(t('composables.tour.demoData.jobs.frontendEngineer'), fernway, {
                skills: [
                    { name: 'Vue', years: 2 },
                    { name: 'TypeScript', years: 3 },
                ],
                compensation: pay(110_000, 130_000),
            }),
            [
                step(DEFAULT_STATUSES.applied, day(-5)),
                step(DEFAULT_STATUSES.screening, day(3, 9), {
                    eventHasTime: true,
                    durationMinutes: 30,
                }),
            ],
        ),
        tracker(
            listing(t('composables.tour.demoData.jobs.backendEngineer'), tidewater, {
                workplaceType: 'onsite',
                location: 'Norfolk, VA',
                skills: [
                    { name: 'Go', years: 3 },
                    { name: 'PostgreSQL', years: 3 },
                ],
            }),
            // Saved only, so the tour's "Add event" stop starts its new event as Applied.
            [step(DEFAULT_STATUSES.saved, day(-3))],
        ),
        tracker(
            listing(t('composables.tour.demoData.jobs.platformEngineer'), sparrow, {
                skills: [
                    { name: 'Kubernetes', years: 3 },
                    { name: 'Terraform', years: 2 },
                ],
                compensation: pay(140_000, 165_000),
            }),
            [
                step(DEFAULT_STATUSES.applied, day(-24)),
                step(DEFAULT_STATUSES.offerReceived, day(20)),
            ],
        ),
    ]

    const entry = (workExperienceId: string, title: string, description: string): JournalEntry => ({
        ...base(),
        workExperienceId,
        type: 'accomplishment',
        title,
        description,
        startMonth: null,
        endMonth: null,
        keyMetrics: [],
        tags: [],
    })

    const experience = (
        title: string,
        at: string,
        startMonth: string,
        endMonth: string | null,
        entries: [string, string][],
    ): WorkExperience => {
        const row = base()
        return {
            ...row,
            company: company(at, at.toLowerCase().replaceAll(' ', '-'), ''),
            title,
            description: null,
            startMonth,
            endMonth,
            tags: [],
            entries: entries.map(([title, description]) => entry(row.id, title, description)),
            references: [],
        }
    }

    const year = now.getFullYear()
    const workExperiences = [
        experience(
            t('composables.tour.demoData.experience.softwareEngineer'),
            'Example Co',
            `${year - 3}-04`,
            null,
            [
                [
                    t('composables.tour.demoData.entries.checkoutErrors.title'),
                    t('composables.tour.demoData.entries.checkoutErrors.description'),
                ],
                [
                    t('composables.tour.demoData.entries.typescript.title'),
                    t('composables.tour.demoData.entries.typescript.description'),
                ],
            ],
        ),
        experience(
            t('composables.tour.demoData.experience.juniorDeveloper'),
            'Sample Agency',
            `${year - 6}-08`,
            `${year - 3}-03`,
            [
                [
                    t('composables.tour.demoData.entries.bookingSite.title'),
                    t('composables.tour.demoData.entries.bookingSite.description'),
                ],
            ],
        ),
    ]

    return { jobSearch, companies, trackers, workExperiences }
}

const DAY = 24 * 60 * 60 * 1000

/** What a lookup finds on a company's own site and job board. */
function demoProfile(name: string, slug: string, description: string): CompanyProfile {
    const url = `https://${slug}.example`
    return {
        version: PROFILE_VERSION,
        url,
        site: {
            title: name,
            description,
            siteName: name,
            language: 'en',
            legalName: null,
            foundingDate: null,
            employees: null,
            address: null,
            about: null,
            aboutUrl: null,
            careersUrl: `${url}/careers`,
        },
        links: {},
        jobs: {
            provider: 'greenhouse',
            boardUrl: `${url}/careers`,
            count: 8,
            sampled: null,
            departments: [
                { name: 'Engineering', count: 5 },
                { name: 'Sales', count: 3 },
            ],
            locations: [{ name: 'Remote', count: 8 }],
            remote: 8,
        },
        dns: null,
        wikidata: null,
        sec: null,
        gleif: null,
        sources: {
            site: 'found',
            jobs: 'found',
            dns: 'skipped',
            wikidata: 'skipped',
            sec: 'skipped',
            gleif: 'skipped',
        },
    }
}
