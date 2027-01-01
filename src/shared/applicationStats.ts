// The home page's numbers: when an application went out, how many went out in a
// stretch of days, which events are coming up, and the skills, response and pay
// widgets. Steps are classified by their stored `kind`, never their text.
//
// Same import rules as applicationStatus.ts: no electron, no node, no drizzle.
import { compareText } from '../i18n'
import type { ApplicationTracker, ApplicationTrackerStatus, GoalPeriod } from '../models'
import {
    isResponse,
    isStatusComplete,
    statusSortKey,
    wentOut,
    type StatusKind,
} from './applicationStatus'
import { annualPay, payCurrency } from './compensation'

export const DAY_MS = 24 * 60 * 60 * 1000

export function startOfDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

/** Calendar days, not 24h steps, so a DST change cannot shift a bucket. */
export function addDays(date: Date, days: number): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

/** Whole days, so a date-only value for today, at any hour, is never in the future. */
export function isAfterToday(date: Date, now: Date = new Date()): boolean {
    return date >= addDays(now, 1)
}

/** Today keeps the time, so it sorts like an Add with no date picked. */
export function startingStepDate(day: Date, now: Date = new Date()): Date {
    return startOfDay(day).getTime() === startOfDay(now).getTime() ? now : day
}

/** Weeks start on Monday. */
export function startOfWeek(date: Date): Date {
    const day = startOfDay(date)
    return addDays(day, -((day.getDay() + 6) % 7))
}

export function goalPeriodStart(period: GoalPeriod, now: Date): Date {
    if (period === 'week') return startOfWeek(now)
    if (period === 'month') return new Date(now.getFullYear(), now.getMonth(), 1)
    return startOfDay(now)
}

/** The first day after the goal's period. */
function goalPeriodEnd(period: GoalPeriod, now: Date): Date {
    const start = goalPeriodStart(period, now)
    if (period === 'month') return new Date(start.getFullYear(), start.getMonth() + 1, 1)
    return addDays(start, period === 'week' ? 7 : 1)
}

/** Days left in the goal's period, today included. */
export function goalDaysLeft(period: GoalPeriod, now: Date): number {
    const end = goalPeriodEnd(period, now)
    return Math.round((end.getTime() - startOfDay(now).getTime()) / DAY_MS)
}

/** When a step counts from: its own date, else when it was added. */
export function statusDate(
    status: Pick<ApplicationTrackerStatus, 'eventDate' | 'objectCreated'>,
): Date {
    return status.eventDate ?? status.objectCreated
}

/** When the application went out: its earliest "Applied" step that is not in
 *  the future. Null for a tracker that was only saved or never got one. */
export function appliedDate(tracker: ApplicationTracker, now: Date): Date | null {
    let earliest: Date | null = null
    for (const status of tracker.statuses) {
        if (status.kind !== 'applied') continue
        const date = statusDate(status)
        if (date > now) continue
        if (!earliest || date < earliest) earliest = date
    }
    return earliest
}

export function appliedDates(trackers: ApplicationTracker[], now: Date): Date[] {
    return trackers.map((t) => appliedDate(t, now)).filter((d): d is Date => d !== null)
}

function hasKind(tracker: ApplicationTracker, ...kinds: StatusKind[]): boolean {
    return tracker.statuses.some((s) => s.kind !== null && kinds.includes(s.kind))
}

export type ApplicationTotals = {
    applied: number
    interviews: number
    offers: number
    companies: number
}

/** Counts trackers, not events: three interview rounds at one company are one
 *  application that reached interviews. */
export function applicationTotals(trackers: ApplicationTracker[], now: Date): ApplicationTotals {
    const applied = trackers.filter((t) => appliedDate(t, now) !== null)
    const companies = new Set(
        applied.map((t) => t.jobListing.company?.id).filter((id): id is string => !!id),
    )
    return {
        applied: applied.length,
        interviews: trackers.filter((t) => hasKind(t, 'interview')).length,
        // An accepted offer was an offer, even with no "offer" step logged.
        offers: trackers.filter((t) => hasKind(t, 'offer', 'accepted')).length,
        companies: companies.size,
    }
}

export function countSince(dates: Date[], start: Date): number {
    return dates.filter((d) => d >= start).length
}

export type ActivityBucket = { start: Date; days: number; count: number }

/** Past this many days the all-time chart groups by week, so a long search
 *  still fits the card. */
const MAX_DAILY_BUCKETS = 60

/**
 * Applications per day for the last `days` days including today, or since the
 * first one when `days` is null. Empty days are kept as zero so the bars sit on
 * a real time axis.
 */
export function activityBuckets(dates: Date[], days: number | null, now: Date): ActivityBucket[] {
    const today = startOfDay(now)
    let first =
        days === null
            ? startOfDay(dates.reduce((min, d) => (d < min ? d : min), today))
            : addDays(today, -(days - 1))

    const span = Math.round((today.getTime() - first.getTime()) / DAY_MS) + 1
    const step = span > MAX_DAILY_BUCKETS ? 7 : 1
    if (step === 7) first = startOfWeek(first)

    const buckets: ActivityBucket[] = []
    for (let start = first; start <= today; start = addDays(start, step)) {
        buckets.push({ start, days: step, count: 0 })
    }
    for (const date of dates) {
        if (date < first) continue
        const index = Math.floor(
            Math.round((startOfDay(date).getTime() - first.getTime()) / DAY_MS) / step,
        )
        const bucket = buckets[index]
        if (bucket) bucket.count++
    }
    return buckets
}

export type UpcomingEvent = { tracker: ApplicationTracker; status: ApplicationTrackerStatus }

/** Whether a step is still to come: dated `from` or later (today by default) and not
 *  happened. An undated step has no place on a schedule. */
export function isUpcomingStep(
    status: ApplicationTrackerStatus,
    autoComplete: boolean,
    now: Date,
    from: Date = startOfDay(now),
): boolean {
    return (
        status.eventDate !== null &&
        status.eventDate >= from &&
        // A time that passed unmarked belongs to Waiting on you's "Did this happen?".
        !(status.eventHasTime && status.eventDate < now) &&
        !isStatusComplete(status, autoComplete, now)
    )
}

/** The steps still to come (`isUpcomingStep`), soonest first. */
export function upcomingEvents(
    trackers: ApplicationTracker[],
    autoComplete: boolean,
    now: Date,
    limit: number,
    from?: Date,
): UpcomingEvent[] {
    return trackers
        .flatMap((tracker) => tracker.statuses.map((status) => ({ tracker, status })))
        .filter(({ status }) => isUpcomingStep(status, autoComplete, now, from))
        .sort((a, b) => statusSortKey(a.status) - statusSortKey(b.status))
        .slice(0, limit)
}

// ---- week board ----

export type BoardDay = {
    date: Date
    /** Applications that went out this day. */
    sent: ApplicationTracker[]
    /** Dated steps on this day, in timeline order. */
    steps: UpcomingEvent[]
}

/**
 * The week around `now`, Monday first. Saved steps are left out as noise, and so is
 * the Applied step an application went out on: `sent` already shows it. A later
 * Applied step, a re-application, is a step like any other.
 */
export function weekBoard(trackers: ApplicationTracker[], now: Date): BoardDay[] {
    const first = startOfWeek(now)
    const days: BoardDay[] = Array.from({ length: 7 }, (_, i) => ({
        date: addDays(first, i),
        sent: [],
        steps: [],
    }))
    // Undefined for a date outside the week.
    const dayOf = (date: Date) =>
        days[Math.round((startOfDay(date).getTime() - first.getTime()) / DAY_MS)]

    for (const tracker of trackers) {
        const applied = appliedDate(tracker, now)
        if (applied) dayOf(applied)?.sent.push(tracker)
        for (const status of tracker.statuses) {
            if (!status.eventDate || status.kind === 'saved') continue
            const wentOutOn =
                status.kind === 'applied' && status.eventDate.getTime() === applied?.getTime()
            if (wentOutOn) continue
            dayOf(status.eventDate)?.steps.push({ tracker, status })
        }
    }
    for (const day of days) {
        day.steps.sort((a, b) => statusSortKey(a.status) - statusSortKey(b.status))
    }
    return days
}

/** Which steps "Export events" writes (sc-424). A range is whole local days, both ends included. */
export type EventExportChoice =
    { kind: 'all' } | { kind: 'upcoming' } | { kind: 'range'; from: Date; to: Date }

/** Dated steps for the export, soonest first. Upcoming is the Upcoming card's rule without its limit. */
export function eventsToExport(
    trackers: ApplicationTracker[],
    choice: EventExportChoice,
    autoComplete: boolean,
    now: Date,
): UpcomingEvent[] {
    if (choice.kind === 'upcoming') return upcomingEvents(trackers, autoComplete, now, Infinity)
    const from = choice.kind === 'range' ? startOfDay(choice.from) : null
    const until = choice.kind === 'range' ? addDays(startOfDay(choice.to), 1) : null
    return trackers
        .flatMap((tracker) => tracker.statuses.map((status) => ({ tracker, status })))
        .filter(
            ({ status }) =>
                status.eventDate !== null &&
                (!from || status.eventDate >= from) &&
                (!until || status.eventDate < until),
        )
        .sort((a, b) => statusSortKey(a.status) - statusSortKey(b.status))
}

// ---- skills ----

export type SkillCount = { name: string; count: number }

/** Below this many applications naming a skill, the cloud says too little. */
export const MIN_SKILL_APPLICATIONS = 5

/**
 * How many listings past Saved name each skill, most first. Names match
 * case-insensitively and show as first spelled. `applications` is how many of
 * those listings name any skill.
 */
export function skillCounts(trackers: ApplicationTracker[]): {
    skills: SkillCount[]
    applications: number
} {
    const counts = new Map<string, SkillCount>()
    let applications = 0
    for (const tracker of trackers) {
        if (!tracker.statuses.some((s) => wentOut(s.kind))) continue
        const keys = new Set<string>()
        for (const { name } of tracker.jobListing.skills) {
            const trimmed = name.trim()
            const key = trimmed.toLowerCase()
            if (!key || keys.has(key)) continue
            keys.add(key)
            const entry = counts.get(key)
            if (entry) entry.count++
            else counts.set(key, { name: trimmed, count: 1 })
        }
        if (keys.size) applications++
    }
    const byName = compareText()
    const skills = [...counts.values()].sort((a, b) => b.count - a.count || byName(a.name, b.name))
    return { skills, applications }
}

// ---- responses ----

export type ResponseStats = {
    /** Applications with an Applied step. */
    applied: number
    /** Of those, ones the company answered. */
    responded: number
    /** Median whole days from Applied to the first answer, or null with none. */
    medianDays: number | null
}

/**
 * The earliest sign of an answer. A step is logged no later than it happened,
 * so a scheduled interview counts from when it was booked.
 */
function responseDate(status: ApplicationTrackerStatus): Date {
    const date = statusDate(status)
    return date < status.objectCreated ? date : status.objectCreated
}

export function responseStats(trackers: ApplicationTracker[], now: Date): ResponseStats {
    let applied = 0
    const days: number[] = []
    for (const tracker of trackers) {
        const sent = appliedDate(tracker, now)
        if (!sent) continue
        applied++
        let first: Date | null = null
        for (const status of tracker.statuses) {
            if (!isResponse(status.kind)) continue
            const date = responseDate(status)
            if (!first || date < first) first = date
        }
        if (!first) continue
        const span = Math.round((startOfDay(first).getTime() - startOfDay(sent).getTime()) / DAY_MS)
        days.push(Math.max(span, 0))
    }
    return { applied, responded: days.length, medianDays: median(days) }
}

export function median(values: number[]): number | null {
    if (!values.length) return null
    const sorted = [...values].sort((a, b) => a - b)
    const mid = Math.floor(sorted.length / 2)
    return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
}

// ---- pay ----

export type PaySpread = {
    /** What the figures are in. Null when no package names one. */
    currency: string | null
    /** Yearly, in hundredths, lowest first. */
    values: number[]
    /** Applications with no stated pay. */
    missing: number
    /** Applications paying in another currency, left out. */
    otherCurrency: number
}

/** Every application's yearly pay (the pay sort's figure) in `payCurrency`'s pick. */
export function paySpread(
    trackers: ApplicationTracker[],
    currency: string | null,
    autoComplete: boolean,
    now: Date,
): PaySpread {
    const shown = payCurrency(trackers, currency, autoComplete, now)
    const values: number[] = []
    let missing = 0
    let otherCurrency = 0
    for (const tracker of trackers) {
        const pay = annualPay(tracker, autoComplete, now)
        if (!pay) missing++
        else if (pay.currency === shown) values.push(pay.amount)
        else otherCurrency++
    }
    return { currency: shown, values: values.sort((a, b) => a - b), missing, otherCurrency }
}

export type PayBin = { start: number; end: number; count: number }

/**
 * Equal-width bins from the lowest to the highest figure, widened to take in
 * the target. The last bin includes its end.
 */
export function payHistogram(
    values: number[],
    target: number | null,
    binCount: number,
): { min: number; max: number; bins: PayBin[] } | null {
    if (!values.length) return null
    const ends = target === null ? values : [...values, target]
    const min = Math.min(...ends)
    const max = Math.max(...ends)
    const bins = min === max ? 1 : binCount
    const width = (max - min) / bins || 1
    const result: PayBin[] = Array.from({ length: bins }, (_, i) => ({
        start: min + i * width,
        end: i === bins - 1 ? max : min + (i + 1) * width,
        count: 0,
    }))
    for (const value of values) {
        result[Math.min(Math.floor((value - min) / width), bins - 1)]!.count++
    }
    return { min, max, bins: result }
}
