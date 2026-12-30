// The export's tables (sc-67): a header and its cell per column. Pure, so the rows are tested without files.
// Headers and type names are fixed English, not the UI's, since the import reads only English (docs/applications.md).
import type {
    ApplicationStatusOption,
    ApplicationTracker,
    Company,
    Compensation,
    Contact,
} from '../../models'
import { contactFullName } from '../../models'
import {
    currentStatus,
    DEFAULT_STATUS_COLOR,
    isStatusComplete,
} from '../../shared/applicationStatus'
import { IMPORT_FIELDS, ORIGIN_NAMES, type ImportFieldKey } from '../../shared/applicationImport'
import { summaryCompensation } from '../../shared/compensation'
import type { StatusColor } from './workbookStyle'

/** Money and counts are numbers; a Date is written as its local day. */
export type ExportCell = string | number | Date | null

export type ExportSheet = {
    name: string
    header: string[]
    rows: ExportCell[][]
    /** For the workbook's status column; a csv can't hold them. */
    statuses?: { header: string; options: string[]; colors: StatusColor[] }
}

type Column<T> = {
    header: string
    cell: (row: T) => ExportCell
    /** A description or notes, left out unless asked for. */
    long?: true
}

/** The header the import maps to `key`. */
const importHeader = (key: ImportFieldKey) => IMPORT_FIELDS.find((f) => f.key === key)!.headers[0]

const yesNo = (value: boolean) => (value ? 'Yes' : 'No')

const TYPE_NAMES: Record<string, string> = {
    fullTime: 'Full-time',
    partTime: 'Part-time',
    perDiem: 'Per diem',
    permanent: 'Permanent',
    contract: 'Contract',
    contractToHire: 'Contract to hire',
    temporary: 'Temporary',
    seasonal: 'Seasonal',
    internship: 'Internship',
    apprenticeship: 'Apprenticeship',
    onsite: 'On-site',
    hybrid: 'Hybrid',
    remote: 'Remote',
    intern: 'Intern',
    entry: 'Entry level',
    mid: 'Mid level',
    senior: 'Senior',
    staff: 'Staff',
    lead: 'Lead',
    director: 'Director',
    executive: 'Executive',
    email: 'Email',
    phone: 'Phone',
    linkedin: 'LinkedIn',
    text: 'Text',
}

/** The columns are open text, so a value with no name is written as stored. */
const typeName = (value: string | null) => (value === null ? null : (TYPE_NAMES[value] ?? value))

/** Named apart from the types, whose names the user's own origin may spell. */
const originName = (value: string | null) =>
    value === null ? null : ((ORIGIN_NAMES as Record<string, string>)[value] ?? value)

// ---- pay ----

type PayCells = {
    text: string | null
    min: number | null
    max: number | null
    period: string | null
    currency: string | null
    yearlyMin: number | null
    yearlyMax: number | null
}

const NO_PAY: PayCells = {
    text: null,
    min: null,
    max: null,
    period: null,
    currency: null,
    yearlyMin: null,
    yearlyMax: null,
}

const fromHundredths = (amount: number | null) => (amount === null ? null : amount / 100)

/** "120000-150000 USD / year", which the import reads back whatever the app's language. */
function payText({ min, max, currency, period }: Omit<PayCells, 'text'>): string | null {
    if (min === null && max === null) return null
    const amount =
        min === null ? `up to ${max}` : max === null || max === min ? String(min) : `${min}-${max}`
    const priced = currency ? `${amount} ${currency}` : amount
    if (!period) return priced
    return period === 'one-time' ? `${priced} one-time` : `${priced} / ${period}`
}

/** The base pay as stated, else the yearly figure, plus the yearly figure the app sorts by. */
export function payCells(pkg: Compensation | null): PayCells {
    if (!pkg) return NO_PAY
    const base = pkg.items.find(
        (i) =>
            i.category === 'pay' &&
            i.kind === 'base' &&
            (i.amountMin !== null || i.amountMax !== null),
    )
    const yearlyMin = fromHundredths(pkg.estimatedAnnualMin)
    const yearlyMax = fromHundredths(pkg.estimatedAnnualMax)
    const stated = base
        ? {
              min: fromHundredths(base.amountMin),
              max: fromHundredths(base.amountMax),
              period: base.period === 'oneTime' ? 'one-time' : base.period,
          }
        : {
              min: yearlyMin,
              max: yearlyMax,
              period: yearlyMin === null && yearlyMax === null ? null : 'year',
          }
    const cells = { ...stated, currency: pkg.currency, yearlyMin, yearlyMax }
    return { ...cells, text: payText(cells) }
}

// ---- applications ----

/** The earliest done "Applied" step's own date. Not the stats' `appliedDate`, which stands in the day an
 *  undated step was logged: importing the file would make that a real date. */
function statedAppliedDate(
    { statuses }: ApplicationTracker,
    autoComplete: boolean,
    now: Date,
): Date | null {
    const dates = statuses
        .filter((s) => s.kind === 'applied' && isStatusComplete(s, autoComplete, now))
        .flatMap((s) => s.eventDate ?? [])
    return dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : null
}

export type ApplicationExport = {
    tracker: ApplicationTracker
    /** Model reads leave it out (sc-474). */
    description: string | null
    jobSearch: string | null
}

type ApplicationRow = ApplicationExport & {
    status: ReturnType<typeof currentStatus<ApplicationTracker['statuses'][number]>>
    applied: Date | null
    pay: PayCells
    paySource: string | null
}

const listing = (row: ApplicationRow) => row.tracker.jobListing

const APPLICATION_COLUMNS: Column<ApplicationRow>[] = [
    { header: importHeader('jobTitle'), cell: (r) => listing(r).jobTitle },
    { header: importHeader('company'), cell: (r) => listing(r).company?.name ?? null },
    { header: importHeader('status'), cell: (r) => r.status?.status ?? null },
    { header: 'Status date', cell: (r) => r.status?.eventDate ?? null },
    { header: importHeader('dateApplied'), cell: (r) => r.applied },
    { header: importHeader('origin'), cell: (r) => originName(r.tracker.origin) },
    { header: importHeader('location'), cell: (r) => listing(r).location },
    { header: importHeader('workplaceType'), cell: (r) => typeName(listing(r).workplaceType) },
    {
        header: importHeader('employmentType'),
        cell: (r) =>
            [listing(r).employmentType, listing(r).engagementType]
                .filter((v) => v !== null)
                .map(typeName)
                .join(', ') || null,
    },
    { header: importHeader('seniority'), cell: (r) => typeName(listing(r).seniority) },
    {
        header: importHeader('travelPercent'),
        cell: (r) => {
            const percent = listing(r).travelPercent
            return percent === null ? null : `${percent}%`
        },
    },
    { header: importHeader('pay'), cell: (r) => r.pay.text },
    { header: 'Pay min', cell: (r) => r.pay.min },
    { header: 'Pay max', cell: (r) => r.pay.max },
    { header: 'Pay period', cell: (r) => r.pay.period },
    { header: 'Currency', cell: (r) => r.pay.currency },
    { header: 'Yearly pay min', cell: (r) => r.pay.yearlyMin },
    { header: 'Yearly pay max', cell: (r) => r.pay.yearlyMax },
    { header: 'Pay from', cell: (r) => r.paySource },
    { header: importHeader('datePosted'), cell: (r) => listing(r).datePosted },
    { header: importHeader('url'), cell: (r) => listing(r).jobListingUrl },
    { header: 'Listed by', cell: (r) => listing(r).hirer?.name ?? null },
    { header: 'Job search', cell: (r) => r.jobSearch },
    { header: 'Favorite', cell: (r) => yesNo(r.tracker.favorite) },
    { header: importHeader('description'), cell: (r) => r.description, long: true },
    { header: importHeader('notes'), cell: (r) => r.tracker.notes, long: true },
]

// ---- companies ----

export type CompanyExport = { company: Company; addresses: string[]; applications: number }

const COMPANY_COLUMNS: Column<CompanyExport>[] = [
    { header: 'Company', cell: (r) => r.company.name },
    { header: 'Website', cell: (r) => r.company.url },
    { header: 'Phone', cell: (r) => r.company.phone },
    { header: 'Locations', cell: (r) => r.addresses.join('; ') || null },
    { header: 'Applications', cell: (r) => r.applications },
    {
        header: 'Rating',
        cell: (r) => (r.company.reviewsRating === null ? null : r.company.reviewsRating / 10),
    },
    { header: 'Reviews URL', cell: (r) => r.company.reviewsUrl },
    { header: 'Description', cell: (r) => r.company.description, long: true },
]

// ---- contacts ----

export type ContactExport = {
    contact: Contact
    /** The applications they are on, as "Title at Company". */
    applications: string[]
}

const CONTACT_COLUMNS: Column<ContactExport>[] = [
    { header: 'Name', cell: (r) => contactFullName(r.contact) },
    { header: 'Job title', cell: (r) => r.contact.jobTitle },
    { header: 'Company', cell: (r) => r.contact.company?.name ?? null },
    { header: 'Email', cell: (r) => r.contact.email },
    { header: 'Phone', cell: (r) => r.contact.phone },
    { header: 'Profile URL', cell: (r) => r.contact.profileUrl },
    { header: 'Preferred contact', cell: (r) => typeName(r.contact.preferredContactMethod) },
    { header: 'Reference', cell: (r) => yesNo(r.contact.agreedToBeReference) },
    { header: 'Applications', cell: (r) => r.applications.join('; ') || null },
    { header: 'Notes', cell: (r) => r.contact.notes, long: true },
]

// ---- sheets ----

function sheet<T>(name: string, columns: Column<T>[], rows: T[], longText: boolean): ExportSheet {
    const kept = columns.filter((c) => longText || !c.long)
    return {
        name,
        header: kept.map((c) => c.header),
        rows: rows.map((row) => kept.map((c) => c.cell(row))),
    }
}

export function applicationSheet(
    applications: ApplicationExport[],
    {
        options,
        autoComplete,
        now,
        longText,
    }: {
        options: Pick<ApplicationStatusOption, 'status' | 'color'>[]
        autoComplete: boolean
        now: Date
        longText: boolean
    },
): ExportSheet {
    const rows = applications.map((application): ApplicationRow => {
        const { tracker } = application
        const summary = summaryCompensation(tracker, autoComplete, now)
        return {
            ...application,
            status: currentStatus(tracker.statuses, autoComplete, now),
            applied: statedAppliedDate(tracker, autoComplete, now),
            pay: payCells(summary?.compensation ?? null),
            paySource: summary && (summary.source === 'offer' ? 'Offer' : 'Listing'),
        }
    })
    // An option's color wins over a step's copy; a step whose option is gone or renamed brings its own.
    const colors = new Map<string, StatusColor>()
    for (const status of [...options, ...rows.map((r) => r.status)]) {
        if (!status || colors.has(status.status.toLowerCase())) continue
        colors.set(status.status.toLowerCase(), {
            text: status.status,
            color: status.color ?? DEFAULT_STATUS_COLOR,
        })
    }
    return {
        ...sheet('Applications', APPLICATION_COLUMNS, rows, longText),
        statuses: {
            header: importHeader('status'),
            options: options.map((o) => o.status),
            colors: [...colors.values()],
        },
    }
}

export const companySheet = (rows: CompanyExport[], longText: boolean) =>
    sheet('Companies', COMPANY_COLUMNS, rows, longText)

export const contactSheet = (rows: ContactExport[], longText: boolean) =>
    sheet('Contacts', CONTACT_COLUMNS, rows, longText)
