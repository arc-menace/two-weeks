// The work search report's PDF (sc-498): built from the database, not sent by the renderer, so
// what main writes to disk is never renderer text. Rows and rules are in shared/workSearchReport.ts.
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { and, inArray } from 'drizzle-orm'
import { getDb } from '../../db'
import { nowDate } from '../../db/clock'
import { notDeleted, NOT_DELETED } from '../../db/filters'
import { mapApplicationTracker, mapJobSearchActivity } from '../../db/mappers'
import * as schema from '../../db/schema'
import type { ApplicationTracker } from '../../models'
import {
    buildWorkSearchReport,
    NO_ACTIVITIES,
    workSearchActivity,
    workSearchRangeProblem,
    workSearchReportFileName,
    type ReportLookups,
    type WorkSearchRange,
} from '../../shared/workSearchReport'
import { applicationTrackerWith } from '../handlers/hydration'
import { AppError, problemError, type PickSavePath } from '../handlers/shared'
import { GetUser } from '../handlers/userHandler'
import { compileTypst } from '../render/renderDocument'
import { bucket, USAGE_EVENTS } from '../telemetry/events'
import { track } from '../telemetry/telemetry'

type WorkSearchReportOptions = {
    /** typst-templates/, for `report/work-search.typ`. */
    templateFolder: string
    /** Temp: each report is built in a folder of its own here and removed after. */
    workFolder: string
    /** Where the save dialog starts. */
    downloadsFolder: string
}

let options: WorkSearchReportOptions | null = null

export function initWorkSearchReport(opts: WorkSearchReportOptions) {
    options = opts
}

function getOptions() {
    if (!options) {
        throw new Error('work search report not initialized — call initWorkSearchReport() first')
    }
    return options
}

const distinctIds = (values: (string | null | undefined)[]) => [
    ...new Set(values.filter((v): v is string => !!v)),
]

/** Only what the rows show of each company, office and person, and only live rows. */
async function lookupsFor(trackers: ApplicationTracker[]): Promise<ReportLookups> {
    const db = getDb()
    const company = schema.companyTable
    const location = schema.companyLocationTable
    const contact = schema.contactTable
    const companyIds = distinctIds(
        trackers.map((t) => t.jobListing.company?.id ?? t.jobListing.hirer?.id),
    )
    const locationIds = distinctIds(trackers.map((t) => t.jobListing.companyLocationId))
    const contactIds = distinctIds(trackers.flatMap((t) => t.contacts.map((c) => c.contactId)))
    const [companies, locations, contacts] = await Promise.all([
        companyIds.length
            ? db
                  .select({ id: company.id, url: company.url, phone: company.phone })
                  .from(company)
                  .where(and(inArray(company.id, companyIds), notDeleted(company)))
            : [],
        locationIds.length
            ? db
                  .select({ id: location.id, address: location.address })
                  .from(location)
                  .where(and(inArray(location.id, locationIds), notDeleted(location)))
            : [],
        contactIds.length
            ? db
                  .select({
                      id: contact.id,
                      firstName: contact.firstName,
                      lastName: contact.lastName,
                      email: contact.email,
                      phone: contact.phone,
                      jobTitle: contact.jobTitle,
                  })
                  .from(contact)
                  .where(and(inArray(contact.id, contactIds), notDeleted(contact)))
            : [],
    ])
    return {
        companyUrls: new Map(companies.map((c) => [c.id, c.url])),
        companyPhones: new Map(companies.map((c) => [c.id, c.phone])),
        addresses: new Map(locations.map((l) => [l.id, l.address])),
        contacts: new Map(contacts.map((c) => [c.id, c])),
    }
}

/** The report for one job search's applications, and how many activities it lists. */
export async function WorkSearchReportFor(
    jobSearchId: string,
    range: WorkSearchRange,
    now: Date = nowDate(),
    locale?: string,
) {
    const problem = workSearchRangeProblem(range)
    if (problem) throw new AppError(problem.key, problem.params)
    const rows = await getDb().query.applicationTrackerTable.findMany({
        where: { jobSearchId, ...NOT_DELETED },
        with: applicationTrackerWith,
    })
    const trackers = rows.map(mapApplicationTracker)
    const logged = (
        await getDb().query.jobSearchActivityTable.findMany({
            where: { jobSearchId, ...NOT_DELETED },
        })
    ).map(mapJobSearchActivity)
    const user = await GetUser()
    const activity = workSearchActivity(trackers, logged, range, user.autoCompleteStatuses, now)
    if (!activity.total) throw problemError(NO_ACTIVITIES)
    // Only the applications the report lists, so it reads nothing else's people.
    const listed = new Set(activity.weeks.flatMap((w) => w.steps.map((s) => s.tracker)))
    const claimant = [user.firstName, user.lastName].filter(Boolean).join(' ') || null
    return {
        count: activity.total,
        weeks: activity.weeks.length,
        report: buildWorkSearchReport(activity, {
            range,
            claimant,
            lookups: await lookupsFor([...listed]),
            autoComplete: user.autoCompleteStatuses,
            now,
            locale,
        }),
    }
}

/**
 * Renders the report and saves it where the dialog says. How many activities it lists, or
 * null when the dialog is cancelled. Rendered first, so a failure shows before the dialog does.
 */
export async function SaveWorkSearchReport(
    jobSearchId: string,
    range: WorkSearchRange,
    pickSavePath: PickSavePath,
) {
    const { templateFolder, workFolder, downloadsFolder } = getOptions()
    const { count, weeks, report } = await WorkSearchReportFor(jobSearchId, range)
    await mkdir(workFolder, { recursive: true })
    const folder = await mkdtemp(path.join(workFolder, 'report-'))
    try {
        // A file under typst's root rather than `--input`: a long report would pass Windows' command line limit.
        await writeFile(path.join(folder, 'report.json'), JSON.stringify(report))
        const source = await readFile(
            path.join(templateFolder, 'report', 'work-search.typ'),
            'utf8',
        )
        const pdf = path.join(folder, 'report.pdf')
        await compileTypst(source, folder, pdf)
        const target = await pickSavePath(
            path.join(downloadsFolder, workSearchReportFileName(range)),
        )
        if (!target) return null
        await copyFile(pdf, target)
        const fields = USAGE_EVENTS['work report saved']
        track('work report saved', {
            activities: bucket(count, fields.activities) ?? '0',
            weeks: bucket(weeks, fields.weeks) ?? '1',
        })
        return count
    } finally {
        // The folder holds the user's contacts and employers, so it never outlives the save.
        await rm(folder, { recursive: true, force: true })
    }
}
