// The work search report (sc-498): which timeline steps count as work search activity for an
// unemployment claim, and the rows a state's work search log asks for (docs/applications.md).
//
// No electron or node imports, so the dialog's counts and the PDF main builds can't disagree.
//
// The report is a document: its words are fixed English, not the UI's (docs/i18n.md). Only what the
// dialog shows (counts, the range's problem) comes from the catalog.
import { DOCUMENT_LOCALE, formatNumber, t, type Message } from '../i18n'
import type { ApplicationTracker, ApplicationTrackerStatus, JobSearchActivity } from '../models'
import { contactFullName, type Contact } from '../models/contactModels'
import { addDays, DAY_MS, isAfterToday, startOfDay } from './applicationStats'
import { currentStatus, isStatusComplete, type StatusKind } from './applicationStatus'
import type { ContactMethod } from './contactMethod'
import { isWebAddress, toSiteUrl } from './externalLink'
import { JOB_SEARCH_ACTIVITY_KINDS, type JobSearchActivityKind } from './jobSearchActivity'

/** Whole local days, both ends included. */
export type WorkSearchRange = { from: Date; to: Date }

/** Colorado audits a claim for up to two years, the longest look-back found, so a report can span that. */
export const MAX_REPORT_DAYS = 731

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** What the dialog shows, and main refuses with, when a range holds nothing to report. */
export const NO_ACTIVITIES: Message = { key: 'shared.workSearchReport.noActivities' }

/** "1 activity", "3 activities", in the app's language. */
export const activityCount = (n: number) =>
    t('shared.workSearchReport.activityCount', { count: formatNumber(n) }, n)

/** The report's own count, in its fixed English. */
const reportActivityCount = (n: number) => plural(n, 'activity', 'activities')

/** What is wrong with a range, or null. Main refuses with the same words the dialog shows. */
export function workSearchRangeProblem({ from, to }: WorkSearchRange): Message | null {
    const first = startOfDay(from)
    const last = startOfDay(to)
    if (last < first) return { key: 'shared.workSearchReport.endBeforeStart' }
    const days = Math.round((last.getTime() - first.getTime()) / DAY_MS) + 1
    return days > MAX_REPORT_DAYS ? { key: 'shared.workSearchReport.rangeTooLong' } : null
}

/** Benefit weeks run Sunday through Saturday, unlike Home's Monday weeks. */
export function startOfBenefitWeek(date: Date): Date {
    const day = startOfDay(date)
    return addDays(day, -day.getDay())
}

/** The benefit week just ended: a claim certifies the week before the one it is filed in. */
export function lastBenefitWeek(now: Date): WorkSearchRange {
    const from = addDays(startOfBenefitWeek(now), -7)
    return { from, to: addDays(from, 6) }
}

// Saving a listing is browsing, which no state counts, and the endings are the company's answer
// or the user stopping, not a search activity; the report shows them as the result instead.
const NOT_ACTIVITY = ['saved', 'rejected', 'withdrawn', 'ghosted'] as const satisfies StatusKind[]

type ActivityKind = Exclude<StatusKind, (typeof NOT_ACTIVITY)[number]>

const isActivityKind = (kind: StatusKind): kind is ActivityKind =>
    !(NOT_ACTIVITY as readonly StatusKind[]).includes(kind)

/** A step that is something the user did to find work, whether or not it has happened yet. */
const isActivityStep = (status: ApplicationTrackerStatus) =>
    status.kind === null || isActivityKind(status.kind)

/** A listed step with the day it happened, which an undated step doesn't have. */
export type WorkSearchStep = {
    tracker: ApplicationTracker
    status: ApplicationTrackerStatus
    date: Date
}

export type WorkSearchWeek = {
    /** Sunday and Saturday of the benefit week. */
    start: Date
    end: Date
    /** The days of it the range covers; shorter than the week at either end of a range. */
    from: Date
    to: Date
    steps: WorkSearchStep[]
    /** Activities logged on the search rather than on an application (sc-499). */
    logged: JobSearchActivity[]
}

/** Everything a week lists. */
export const weekTotal = (week: WorkSearchWeek) => week.steps.length + week.logged.length

export type WorkSearchActivity = {
    /** Every benefit week the range touches, empty ones included: a gap is what an audit looks for. */
    weeks: WorkSearchWeek[]
    total: number
    /** Activity steps with no date that would count once given a past one. They belong to no
     *  week, so the dialog says how many were left out. */
    undated: number
}

/**
 * The range's work search activity by benefit week, each week oldest first: the applications'
 * steps and the activities logged on the search. Anything dated after today is left out, even a
 * step marked done: a log can't list what hasn't happened.
 */
export function workSearchActivity(
    trackers: ApplicationTracker[],
    logged: JobSearchActivity[],
    range: WorkSearchRange,
    autoComplete: boolean,
    now: Date,
): WorkSearchActivity {
    const first = startOfDay(range.from)
    const last = startOfDay(range.to)
    const weeks: WorkSearchWeek[] = []
    for (let start = startOfBenefitWeek(first); start <= last; start = addDays(start, 7)) {
        const end = addDays(start, 6)
        weeks.push({
            start,
            end,
            from: start < first ? first : start,
            to: end > last ? last : end,
            steps: [],
            logged: [],
        })
    }
    const origin = weeks[0]?.start ?? first
    const until = addDays(last, 1)
    // Always found when in range: the weeks cover every day from `first` through `last`.
    const weekOf = (date: Date) =>
        date < first || date >= until || isAfterToday(date, now)
            ? undefined
            : weeks[
                  Math.floor(
                      Math.round((startOfDay(date).getTime() - origin.getTime()) / DAY_MS) / 7,
                  )
              ]
    let total = 0
    let undated = 0
    for (const tracker of trackers) {
        for (const status of tracker.statuses) {
            if (!isActivityStep(status)) continue
            const date = status.eventDate
            if (!date) {
                // Unmarked, only its missing date keeps it from reading as happened when auto-complete is on.
                if (status.completed ?? autoComplete) undated++
                continue
            }
            if (!isStatusComplete(status, autoComplete, now)) continue
            const week = weekOf(date)
            if (!week) continue
            week.steps.push({ tracker, status, date })
            total++
        }
    }
    for (const activity of logged) {
        const week = weekOf(activity.eventDate)
        if (!week) continue
        week.logged.push(activity)
        total++
    }
    for (const week of weeks) {
        week.steps.sort((a, b) => a.date.getTime() - b.date.getTime())
        week.logged.sort((a, b) => a.eventDate.getTime() - b.eventDate.getTime())
    }
    return { weeks, total, undated }
}

// ---- the report's rows ----

/** How the summary counts one and several of a kind of activity. */
type CountWords = { one: string; many: string }

/** Fixed words, so an agency reads the same thing whatever the user named their statuses. */
const ACTIVITY_WORDS: Record<ActivityKind, CountWords & { label: string }> = {
    applied: {
        label: 'Application submitted',
        one: 'application submitted',
        many: 'applications submitted',
    },
    interview: { label: 'Interview', one: 'interview', many: 'interviews' },
    followUp: { label: 'Follow-up', one: 'follow-up', many: 'follow-ups' },
    offer: { label: 'Offer received', one: 'offer received', many: 'offers received' },
    counter: { label: 'Counteroffer', one: 'counteroffer', many: 'counteroffers' },
    accepted: { label: 'Offer accepted', one: 'offer accepted', many: 'offers accepted' },
}
/** A step of no kind: the row shows the user's status, and the summary counts it here. */
const OTHER_WORDS: CountWords = { one: 'other activity', many: 'other activities' }

function activityWords(kind: StatusKind | null) {
    return kind && isActivityKind(kind) ? ACTIVITY_WORDS[kind] : null
}

/** A logged activity's column label and how the summary counts it. */
const LOGGED_WORDS: Record<JobSearchActivityKind, CountWords & { label: string }> = {
    jobBoard: { label: 'Job board', one: 'job board activity', many: 'job board activities' },
    jobFair: { label: 'Job fair', one: 'job fair', many: 'job fairs' },
    networking: { label: 'Networking', one: 'networking event', many: 'networking events' },
    referral: { label: 'Referral', one: 'referral', many: 'referrals' },
    workshop: {
        label: 'Job search workshop',
        one: 'job search workshop',
        many: 'job search workshops',
    },
    reemploymentService: {
        label: 'Reemployment service',
        one: 'reemployment service',
        many: 'reemployment services',
    },
    skillsDevelopment: {
        label: 'Skills development',
        one: 'skills development activity',
        many: 'skills development activities',
    },
    other: { label: 'Other activity', one: 'other activity', many: 'other activities' },
}

/** A logged Other counts with the steps of no kind, so the summary says "other activities" once. */
const loggedWords = (kind: JobSearchActivityKind): CountWords =>
    kind === 'other' ? OTHER_WORDS : LOGGED_WORDS[kind]

/** The status kinds' names, to spot a step whose own name only repeats its kind. */
const KIND_NAMES: Record<StatusKind, string> = {
    saved: 'Saved',
    applied: 'Applied',
    interview: 'Interview',
    offer: 'Offer',
    counter: 'Counteroffer',
    followUp: 'Follow-up',
    accepted: 'Accepted',
    rejected: 'Rejected',
    withdrawn: 'Withdrawn',
    ghosted: 'Ghosted',
}

/** The "How contacted" column, in the words Colorado's log uses. */
const METHOD_NAMES: Record<ContactMethod, string> = {
    inPerson: 'In person',
    phone: 'Phone',
    email: 'Email',
    mail: 'Mail',
    online: 'Online',
}

/** Where the application stands now, by its current step's kind. A step of no kind reads as its own name. */
const RESULT_LABELS: Record<StatusKind, string> = {
    saved: 'Not applied yet',
    applied: 'Awaiting response',
    interview: 'Interviewing',
    offer: 'Offer received',
    counter: 'Negotiating offer',
    followUp: 'Awaiting response',
    accepted: 'Offer accepted',
    rejected: 'Not selected',
    withdrawn: 'Withdrew',
    ghosted: 'No response',
}

/** What the rows read beyond the trackers: main fills these from the database. */
export type ReportLookups = {
    /** Company id to its website. */
    companyUrls: ReadonlyMap<string, string | null>
    /** Company id to its phone number. */
    companyPhones: ReadonlyMap<string, string | null>
    /** Company location id to its address. */
    addresses: ReadonlyMap<string, string>
    contacts: ReadonlyMap<
        string,
        Pick<Contact, 'firstName' | 'lastName' | 'email' | 'phone' | 'jobTitle'>
    >
}

export type ReportLink = { text: string; url: string }

/** One activity, every field display text: the typst template only lays it out. */
export type ReportRow = {
    date: string
    activity: string
    /** The user's own name for the step and where it was, when they add anything. */
    details: string[]
    employer: string
    employerLines: string[]
    links: ReportLink[]
    /** One list of lines per person. */
    contacts: string[][]
    /** Null prints an empty cell for the user to fill in: the app doesn't record it. */
    method: string | null
    position: string
    result: string
}

export type ReportWeek = { heading: string; note: string | null; count: string; rows: ReportRow[] }

export type WorkSearchReport = {
    title: string
    claimant: string | null
    period: string
    summary: string
    footer: string
    columns: string[]
    emptyWeek: string
    weeks: ReportWeek[]
}

export const REPORT_COLUMNS = [
    'Date',
    'Activity',
    'Employer and contact details',
    'Person contacted',
    'How contacted',
    'Position sought',
    'Result so far',
]

/** Past this a url is cut: a tracking link can run to hundreds of characters. */
const MAX_URL_TEXT = 60

/** A url as short text for print, linking to the whole address. Null when it isn't a web address. */
export function reportLink(raw: string | null): ReportLink | null {
    const url = toSiteUrl(raw)
    if (!url) return null
    const path = url.pathname === '/' ? '' : url.pathname
    const text = url.hostname.replace(/^www\./, '') + path
    return {
        text: text.length > MAX_URL_TEXT ? `${text.slice(0, MAX_URL_TEXT - 1)}…` : text,
        url: url.href,
    }
}

function rowOf(
    { tracker, status, date }: WorkSearchStep,
    { lookups, autoComplete, now }: ReportSource,
    rowDate: Intl.DateTimeFormat,
): ReportRow {
    const listing = tracker.jobListing
    const activity = activityWords(status.kind)?.label ?? status.status
    const name = status.title?.trim() || status.status
    // "Applied" under "Application submitted" says nothing; "Panel with the CTO" under "Interview" does.
    const kindNames = [activity, status.kind ? KIND_NAMES[status.kind] : null]
    const details = kindNames.some((k) => k?.toLowerCase() === name.toLowerCase()) ? [] : [name]
    const place = status.location?.trim()
    if (place && !isWebAddress(place)) details.push(place)

    const employer = listing.company?.name ?? listing.hirer?.name ?? 'Unknown employer'
    const employerLines: string[] = []
    if (listing.company && listing.hirer && listing.hirer.id !== listing.company.id) {
        employerLines.push(`Through ${listing.hirer.name}`)
    }
    const address =
        (listing.companyLocationId && lookups.addresses.get(listing.companyLocationId)) ||
        listing.location?.trim()
    if (address) employerLines.push(address)
    const companyId = listing.company?.id ?? listing.hirer?.id
    const phone = companyId && lookups.companyPhones.get(companyId)
    if (phone) employerLines.push(phone)
    const links = [
        reportLink(companyId ? (lookups.companyUrls.get(companyId) ?? null) : null),
        reportLink(listing.jobListingUrl),
    ].filter((l) => l !== null)

    const contacts = tracker.contacts.flatMap((link) => {
        const contact = lookups.contacts.get(link.contactId)
        if (!contact) return []
        const title = link.role?.trim() || contact.jobTitle?.trim()
        const lines = [[contactFullName(contact), title].filter(Boolean).join(', ')]
        const emailAndPhone = [contact.email, contact.phone].filter(Boolean).join(' · ')
        if (emailAndPhone) lines.push(emailAndPhone)
        return [lines]
    })

    // Unrecorded, only what the record shows: an application to a listing with a link went
    // through a site, and a step held at a link was online.
    const online =
        (status.kind === 'applied' && toSiteUrl(listing.jobListingUrl) !== null) ||
        isWebAddress(place)

    // Blank when nothing stands as current, as when a follow-up is the only step that happened.
    const current = currentStatus(tracker.statuses, autoComplete, now)
    return {
        date: rowDate.format(date),
        activity,
        details,
        employer,
        employerLines,
        links,
        contacts,
        method: methodText(status.contactMethod, online),
        position: listing.jobTitle,
        result: current?.kind ? RESULT_LABELS[current.kind] : (current?.status ?? ''),
    }
}

/** The method the user recorded, else Online when the record shows a link, else blank. */
function methodText(method: ContactMethod | null, online: boolean): string | null {
    if (method) return METHOD_NAMES[method]
    return online ? METHOD_NAMES.online : null
}

/**
 * A logged activity's row. The employer column holds the event or service, as Colorado's log puts
 * "Networking Event Name & Location" there; no position or result, since no application stands behind it.
 */
function loggedRowOf(activity: JobSearchActivity, rowDate: Intl.DateTimeFormat): ReportRow {
    const place = activity.location?.trim()
    const contact = activity.contact?.trim()
    const notes = activity.notes?.trim()
    const link = isWebAddress(place) ? reportLink(place ?? null) : null
    return {
        date: rowDate.format(activity.eventDate),
        activity: LOGGED_WORDS[activity.kind].label,
        details: notes ? [notes] : [],
        employer: activity.name,
        employerLines: place && !link ? [place] : [],
        links: link ? [link] : [],
        contacts: contact ? [[contact]] : [],
        method: methodText(activity.contactMethod, link !== null),
        position: '',
        result: '',
    }
}

/** "3 activities over 2 weeks", as the dialog shows it. */
export function activityTotal({ total, weeks }: WorkSearchActivity): string {
    return t('shared.workSearchReport.activityTotal', {
        activities: activityCount(total),
        weeks: t(
            'shared.workSearchReport.weekCount',
            { count: formatNumber(weeks.length) },
            weeks.length,
        ),
    })
}

/** The same total in the report's summary. */
const reportTotal = ({ total, weeks }: WorkSearchActivity) =>
    `${reportActivityCount(total)} over ${plural(weeks.length, 'week', 'weeks')}`

function summaryOf(activity: WorkSearchActivity): string {
    const counts = new Map<CountWords, number>()
    const count = (words: CountWords) => counts.set(words, (counts.get(words) ?? 0) + 1)
    for (const week of activity.weeks) {
        for (const { status } of week.steps) count(activityWords(status.kind) ?? OTHER_WORDS)
        for (const { kind } of week.logged) count(loggedWords(kind))
    }
    // In the kinds' own order, whatever order the activities came in.
    const order = new Set<CountWords>([
        ...Object.values(ACTIVITY_WORDS),
        ...JOB_SEARCH_ACTIVITY_KINDS.map(loggedWords),
        OTHER_WORDS,
    ])
    const parts = [...order].flatMap((words) => {
        const n = counts.get(words)
        return n ? [plural(n, words.one, words.many)] : []
    })
    const head = reportTotal(activity)
    return parts.length ? `${head}: ${parts.join(', ')}` : head
}

/** What the report is built from besides the activity itself. */
export type ReportSource = {
    range: WorkSearchRange
    /** The user's name, when the profile has one. */
    claimant: string | null
    lookups: ReportLookups
    autoComplete: boolean
    now: Date
    /** The dates' locale; the document's by default, to match its English words. Tests pin it. */
    locale?: string
}

/** A week's steps and logged activities as one list by date; an activity, held at midnight, leads its day. */
function weekRows(week: WorkSearchWeek, source: ReportSource, rowDate: Intl.DateTimeFormat) {
    const dated = [
        ...week.steps.map((step) => ({ date: step.date, row: () => rowOf(step, source, rowDate) })),
        ...week.logged.map((activity) => ({
            date: activity.eventDate,
            row: () => loggedRowOf(activity, rowDate),
        })),
    ]
    return dated.sort((a, b) => a.date.getTime() - b.date.getTime()).map((d) => d.row())
}

/** The report as display text. */
export function buildWorkSearchReport(
    activity: WorkSearchActivity,
    source: ReportSource,
): WorkSearchReport {
    const { range, claimant, now, locale = DOCUMENT_LOCALE } = source
    const longDate = new Intl.DateTimeFormat(locale, { dateStyle: 'long' })
    const rowDate = new Intl.DateTimeFormat(locale, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    })
    const weekDate = new Intl.DateTimeFormat(locale, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
    })
    const shortDate = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' })
    return {
        title: 'Work Search Activity Report',
        claimant: claimant?.trim() || null,
        period: `${longDate.format(range.from)} – ${longDate.format(range.to)}`,
        summary: summaryOf(activity),
        footer: `Generated ${longDate.format(now)} by two weeks from the claimant's own job search records.`,
        columns: REPORT_COLUMNS,
        emptyWeek: 'No work search activities recorded for this week.',
        weeks: activity.weeks.map((week) => {
            const partial =
                week.from.getTime() !== week.start.getTime() ||
                week.to.getTime() !== week.end.getTime()
            return {
                heading: `Week of ${weekDate.format(week.start)} – ${weekDate.format(week.end)}`,
                note: partial
                    ? `This report covers ${shortDate.format(week.from)} – ${shortDate.format(week.to)} of this week.`
                    : null,
                count: reportActivityCount(weekTotal(week)),
                rows: weekRows(week, source, rowDate),
            }
        }),
    }
}

/** "Work search report 2026-11-01 to 2026-11-07.pdf". */
export function workSearchReportFileName({ from, to }: WorkSearchRange): string {
    const pad = (n: number) => String(n).padStart(2, '0')
    const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
    return `Work search report ${iso(from)} to ${iso(to)}.pdf`
}
