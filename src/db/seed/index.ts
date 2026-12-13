/**
 * Demo data for an empty database: five job searches in five careers, each with
 * the spread of outcomes a real search has, at real companies.
 *
 * Every write goes through the IPC handlers rather than straight at the tables:
 * the handlers own the live-foreign-key checks, so seeding through them cannot
 * produce a row the app itself could not have written — and a break in a handler
 * shows up the next time someone starts a fresh database, which is cheaper than
 * finding it later.
 *
 * No electron import: main.ts decides *whether* to seed (see bootstrap there),
 * this module only decides *what*. That also lets a test and a CLI script drive
 * it against their own database.
 */
import { getDb } from '..'
import * as schema from '../schema'
import { CreateCompany } from '../../main/handlers/companyHandler'
import { CreateJobSearch } from '../../main/handlers/jobSearchHandler'
import { CreateCompensation } from '../../main/handlers/compensationHandler'
import {
    CreateApplication,
    SetApplicationTrackerFavorite,
} from '../../main/handlers/applicationTrackerHandler'
import { CreateApplicationTrackerStatus } from '../../main/handlers/applicationTrackerStatusHandler'
import {
    CreateApplicationStatusOption,
    GetAllApplicationStatusOptions,
    UpdateApplicationStatusOption,
} from '../../main/handlers/applicationStatusOptionHandler'
import { CreateContact } from '../../main/handlers/contactHandler'
import { CreateApplicationProCon } from '../../main/handlers/applicationProConHandler'
import { CreateProConRule } from '../../main/handlers/proConRuleHandler'
import { createSingletonRows } from '../../main/handlers/userHandler'
import type { StatusKind } from '../../shared/applicationStatus'
import { expectedAnnual } from '../../shared/compensation'
import { keysInOrder } from '../../shared/orderKey'
import type { ApplicationStatusOption, NewCompensation } from '../../models'
import { COMPANIES, type SeedCompany } from './companies'
import { seedJournal } from './journal'
import { usd } from './pay'
import { planTimeline, random, type SearchWindow } from './timeline'
import type { SeedSearch } from './types'
import { softwareDeveloper } from './searches/softwareDeveloper'
import { nurse } from './searches/nurse'
import { marketing } from './searches/marketing'
import { lawyer } from './searches/lawyer'
import { accountant } from './searches/accountant'
import { nowDate } from '../clock'

/**
 * Every table, so "empty" means empty — including rows the user soft-deleted.
 * Seeding a database whose only rows are deleted ones would hand back demo data
 * to someone who had just cleared it out on purpose.
 */
const ALL_TABLES = [
    schema.userTable,
    schema.companyTable,
    schema.jobSearchTable,
    schema.jobListingTable,
    schema.applicationTrackerTable,
    schema.applicationTrackerStatusTable,
    schema.applicationStatusOptionTable,
    schema.compensationTable,
    schema.compensationItemTable,
    schema.workExperienceTable,
    schema.journalEntryTable,
    schema.journalTagTable,
    schema.contactTable,
    schema.workExperienceReferenceTable,
    schema.applicationProConTable,
    schema.proConRuleTable,
    schema.skillTable,
    schema.educationTable,
    schema.certificationTable,
    schema.awardTable,
]

/** True only when no table holds a single row, deleted or otherwise. */
export async function isDatabaseEmpty(): Promise<boolean> {
    const db = getDb()
    for (const table of ALL_TABLES) {
        const rows = await db.select().from(table).limit(1)
        if (rows.length > 0) return false
    }
    return true
}

/** Dates are relative to the run so the open searches always end today. */
export function daysFromNow(days: number, time = '09:00') {
    const [hours, minutes] = time.split(':').map(Number)
    const date = nowDate()
    date.setDate(date.getDate() + days)
    date.setHours(hours ?? 0, minutes ?? 0, 0, 0)
    return date
}

/** Four open searches over the last three months, and one closed a year ago. The
 *  newest start opens first. */
const SEARCHES: { search: SeedSearch; start: number; end: number }[] = [
    { search: softwareDeveloper, start: -84, end: 0 },
    { search: nurse, start: -90, end: 0 },
    { search: marketing, start: -88, end: 0 },
    { search: lawyer, start: -93, end: 0 },
    { search: accountant, start: -404, end: -312 },
]

/** Options a user might add for themselves, slotted in after `after`. */
const CUSTOM_STATUS_OPTIONS: {
    after: string
    status: string
    icon: string
    color: string
    kind: StatusKind | null
}[] = [
    {
        after: 'Interview',
        status: 'Skills Assessment',
        icon: 'clipboard-check',
        color: '#a8630a',
        kind: 'interview',
    },
    {
        after: 'Offer Received',
        status: 'Counter Offer',
        icon: 'reply',
        color: '#d63187',
        kind: 'counter',
    },
    {
        after: 'Rejected',
        status: 'Withdrawn',
        icon: 'door-open',
        color: '#5c6663',
        kind: 'withdrawn',
    },
]

/** A free-typed event, not one of the options. */
const FREE_TEXT_EVENTS: Record<string, { icon: string; color: string; kind: null }> = {
    'Offer Deadline': { icon: 'hourglass-half', color: '#a8630a', kind: null },
}

/**
 * Writes the demo set. Assumes an empty database — call `seedIfEmpty` unless you
 * have already checked, or you will get a second copy of everything.
 *
 * Creates the user first so its status options exist to add to: the event editor
 * only offers the user's options.
 */
export async function seedDemoData(): Promise<void> {
    await createSingletonRows()
    await seedStatusOptions()
    const options = await GetAllApplicationStatusOptions()
    const companyId = companyCreator(COMPANIES)

    for (const { search, start, end } of SEARCHES) {
        await seedSearch(search, { start, end, closed: end < 0 }, options, companyId, COMPANIES)
    }

    await seedProConRules()
    await seedJournal()
}

/** Creates each company the first time a search names it, so unused ones never exist. */
export function companyCreator<K extends string>(companies: Record<K, SeedCompany>) {
    const ids = new Map<K, string>()
    return async (key: K) => {
        let id = ids.get(key)
        if (!id) {
            const { careersUrl: _, ...company } = companies[key]
            id = await CreateCompany(company)
            ids.set(key, id)
        }
        return id
    }
}

export async function seedStatusOptions() {
    // Already in picker order.
    const ordered: (ApplicationStatusOption | (typeof CUSTOM_STATUS_OPTIONS)[number])[] =
        await GetAllApplicationStatusOptions()
    const missing = CUSTOM_STATUS_OPTIONS.filter((c) => !ordered.some((o) => o.status === c.status))
    if (missing.length === 0) return

    for (const custom of missing) {
        const anchor = ordered.findIndex((o) => o.status === custom.after)
        ordered.splice(anchor === -1 ? ordered.length : anchor + 1, 0, custom)
    }
    const keys = keysInOrder(ordered.map((o) => ('id' in o ? o.sortOrder : null)))
    for (const [i, option] of ordered.entries()) {
        const sortOrder = keys[i]!
        if (!('id' in option)) {
            const { status, icon, color, kind } = option
            await CreateApplicationStatusOption({ status, icon, color, kind, sortOrder })
        } else if (option.sortOrder !== sortOrder) {
            await UpdateApplicationStatusOption({ ...option, sortOrder })
        }
    }
}

/** A seed estimate becomes the listing package's yearly override. */
function withEstimate(
    compensation: NewCompensation | undefined,
    estimate: NewCompensation | undefined,
): NewCompensation | null {
    if (!estimate) return compensation ?? null
    const range = expectedAnnual(estimate)
    const base = compensation ?? { ...estimate, items: [] }
    return { ...base, annualOverrideMin: range?.min ?? null, annualOverrideMax: range?.max ?? null }
}

export async function seedSearch<K extends string>(
    search: SeedSearch<K>,
    w: SearchWindow,
    options: ApplicationStatusOption[],
    companyId: (key: K) => Promise<string>,
    companies: Record<K, SeedCompany>,
) {
    const r = random(search.name)
    const jobSearchId = await CreateJobSearch({
        name: search.name,
        icon: search.icon,
        startDate: daysFromNow(w.start, '00:00'),
        endDate: w.closed ? daysFromNow(w.end, '00:00') : null,
    })

    for (const listing of search.listings) {
        const timeline = planTimeline(listing, search.rounds, w, r)
        const linkedTo = listing.hirer ?? listing.company
        const trackerId = await CreateApplication({
            jobSearchId,
            jobListing: {
                jobTitle: listing.jobTitle,
                companyId: listing.company && (await companyId(listing.company)),
                hirerId: listing.hirer ? await companyId(listing.hirer) : null,
                description: listing.description,
                jobListingUrl: listing.noUrl || !linkedTo ? null : companies[linkedTo].careersUrl,
                datePosted: listing.noUrl ? null : daysFromNow(timeline.postedDay),
                employmentType: listing.employmentType ?? null,
                engagementType: listing.engagementType ?? null,
                contractLengthMonths: listing.contractLengthMonths ?? null,
                workplaceType: listing.workplaceType ?? null,
                onsiteDaysPerWeek: listing.onsiteDaysPerWeek ?? null,
                location: listing.location ?? null,
                travelPercent: listing.travelPercent ?? null,
                seniority: listing.seniority ?? null,
                companyLocationId: null,
                skills: listing.skills ?? [],
                compensationId: null,
            },
            compensation: withEstimate(listing.compensation, listing.estimate),
            savedAt: daysFromNow(timeline.savedDay, timeline.savedTime),
        })

        for (const step of timeline.steps) {
            const look =
                options.find((o) => o.status === step.status) ?? FREE_TEXT_EVENTS[step.status]
            if (!look) throw new Error(`seed: no status option "${step.status}"`)
            await CreateApplicationTrackerStatus({
                status: step.status,
                title: step.title,
                eventDate: daysFromNow(step.day, step.time),
                eventHasTime: step.timed,
                durationMinutes: null,
                location: null,
                contactMethod: null,
                completed: null,
                icon: look.icon,
                color: look.color,
                kind: look.kind,
                applicationTrackerId: trackerId,
                compensationId: step.compensation
                    ? await CreateCompensation(step.compensation)
                    : null,
                compensationFromCompany: step.fromCompany ?? true,
            })
        }

        for (const [side, title, weight] of listing.prosCons ?? []) {
            await CreateApplicationProCon({
                applicationTrackerId: trackerId,
                side,
                title,
                weight,
                notes: null,
            })
        }
        if (listing.favorite) await SetApplicationTrackerFavorite(trackerId, true)
    }

    for (const contact of search.contacts) {
        await CreateContact({
            firstName: contact.firstName,
            lastName: contact.lastName,
            email: null,
            phone: null,
            profileUrl: null,
            notes: contact.notes,
            jobTitle: contact.jobTitle,
            companyId: await companyId(contact.company),
            preferredContactMethod: contact.preferredContactMethod ?? null,
            agreedToBeReference: false,
        })
    }
}

/** One rule per kind of data the rules read: pay, benefits, workplace, company. */
export async function seedProConRules() {
    await CreateProConRule({
        side: 'pro',
        title: null,
        weight: 4,
        condition: { type: 'payAtLeast', amount: usd(150000) },
    })
    await CreateProConRule({
        side: 'pro',
        title: null,
        weight: 3,
        condition: { type: 'workplaceIs', value: 'remote' },
    })
    await CreateProConRule({
        side: 'con',
        title: null,
        weight: 2,
        condition: { type: 'noBenefits' },
    })
    await CreateProConRule({
        side: 'con',
        title: 'Low Glassdoor rating',
        weight: 3,
        condition: { type: 'ratingBelow', rating: 35 },
    })
}

/**
 * Seeds only when there is nothing at all. Returns whether it wrote anything, so
 * a caller can log the difference between "seeded" and "left alone".
 */
export async function seedIfEmpty(seed: () => Promise<void> = seedDemoData): Promise<boolean> {
    if (!(await isDatabaseEmpty())) return false
    await seed()
    return true
}
