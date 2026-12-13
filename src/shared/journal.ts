// Rules for the journal's data: month values, ordering, and the JSON value
// columns' shapes. Same import rules as ipcContract.ts — no electron, no node,
// no drizzle — so the handlers and the renderer agree on what is valid.
//
// Months are 'yyyy-mm' strings end to end and never become a Date: a Date is
// an instant, and turning "March 2024" into one lets a timezone move it to
// February. Two 'yyyy-mm' strings already compare correctly as text.
import { dateFormatter, t } from '../i18n'
import type { KeyMetric } from '../models'

/** The entry types the type field suggests. Picking one saves its text as the user's own, so they
 *  are translated where suggested. */
export function journalEntryTypePresets(): string[] {
    return [
        t('shared.journal.typePresets.project'),
        t('shared.journal.typePresets.accomplishment'),
        t('shared.journal.typePresets.shoutout'),
    ]
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

export function isValidMonth(value: string): boolean {
    return MONTH.test(value)
}

/** '2024-03' -> 'Mar 2024'. A malformed value is returned as-is. */
export function formatMonth(value: string): string {
    if (!isValidMonth(value)) return value
    // Noon UTC on the 1st, formatted in UTC, so no timezone moves the month
    const day = new Date(Date.UTC(Number(value.slice(0, 4)), Number(value.slice(5)) - 1, 1, 12))
    return dateFormatter({ month: 'short', year: 'numeric', timeZone: 'UTC' }).format(day)
}

/**
 * 'Mar 2022 – Present', 'Mar 2022 – Jun 2024', 'Jun 2024'. `openEndedIsCurrent`
 * is for experiences, where a missing end means "still there"; an entry with
 * only a start is a single month.
 */
export function formatMonthRange(
    start: string | null,
    end: string | null,
    openEndedIsCurrent = false,
): string {
    if (start && end)
        return start === end
            ? formatMonth(start)
            : t('shared.journal.monthRange', { start: formatMonth(start), end: formatMonth(end) })
    if (start)
        return openEndedIsCurrent
            ? t('shared.journal.monthRangeCurrent', { start: formatMonth(start) })
            : formatMonth(start)
    if (end) return formatMonth(end)
    return openEndedIsCurrent ? t('shared.journal.present') : ''
}

/** Ascending; null sorts after every month. */
export function compareMonths(a: string | null, b: string | null): number {
    if (a === b) return 0
    if (a === null) return 1
    if (b === null) return -1
    return a < b ? -1 : 1
}

type Dated = { startMonth: string | null; endMonth: string | null }

/**
 * Work experience order: current roles first, then by end month descending,
 * then start month descending. An experience with no dates at all goes last —
 * a null end there means "unknown", not "current".
 */
export function compareWorkExperiences(a: Dated, b: Dated): number {
    const rank = (x: Dated) =>
        x.startMonth === null && x.endMonth === null ? 2 : x.endMonth === null ? 0 : 1
    return (
        rank(a) - rank(b) ||
        compareMonths(b.endMonth, a.endMonth) ||
        compareMonths(b.startMonth, a.startMonth)
    )
}

/** Like jobs, but one left unfinished with no end month is not in progress: it
 *  sorts as ending when it started. */
export function compareEducation(
    a: Dated & { graduated: boolean },
    b: Dated & { graduated: boolean },
): number {
    const dated = (e: Dated & { graduated: boolean }): Dated =>
        e.graduated || e.endMonth !== null
            ? e
            : { startMonth: e.startMonth, endMonth: e.startMonth }
    return compareWorkExperiences(dated(a), dated(b))
}

/** Trimmed, blank-free, de-duplicated case-insensitively (first spelling wins).
 *  Null when `value` is not an array of strings. */
export function normalizeTags(value: unknown): string[] | null {
    if (!Array.isArray(value) || !value.every((t) => typeof t === 'string')) return null
    const seen = new Set<string>()
    const tags: string[] = []
    for (const raw of value) {
        const tag = raw.trim()
        const key = tag.toLowerCase()
        if (!tag || seen.has(key)) continue
        seen.add(key)
        tags.push(tag)
    }
    return tags
}

/** Trimmed, with rows blank on both sides dropped. Null when `value` is not an
 *  array of `{ value: string, label: string }`. */
export function normalizeKeyMetrics(value: unknown): KeyMetric[] | null {
    if (!Array.isArray(value)) return null
    const metrics: KeyMetric[] = []
    for (const row of value as unknown[]) {
        if (typeof row !== 'object' || row === null) return null
        const { value: v, label } = row as Record<string, unknown>
        if (typeof v !== 'string' || typeof label !== 'string') return null
        if (!v.trim() && !label.trim()) continue
        metrics.push({ value: v.trim(), label: label.trim() })
    }
    return metrics
}

/** This month as 'yyyy-mm', in local time. */
export function monthOf(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

/** 'Issued Mar 2024 · Expires Mar 2027', or 'Expired' once `today` is past the expiry month. */
export function formatCertificationDates(
    issued: string | null,
    expires: string | null,
    today: string,
): string {
    const parts: string[] = []
    if (issued) parts.push(t('shared.journal.issued', { month: formatMonth(issued) }))
    if (expires)
        parts.push(
            t(expires < today ? 'shared.journal.expired' : 'shared.journal.expires', {
                month: formatMonth(expires),
            }),
        )
    return parts.join(' · ')
}

type EducationLine = {
    degree: string | null
    fieldOfStudy: string | null
    gpa: string | null
    startMonth: string | null
    endMonth: string | null
    graduated: boolean
}

/** An education's dates: a start with no end is still in progress, unless they left. */
export const educationDates = (e: EducationLine) =>
    formatMonthRange(e.startMonth, e.endMonth, e.startMonth !== null && e.graduated)

/** 'B.S., Computer Science · GPA 3.8/4.0', with 'Did not graduate' when they left. */
export function educationSummary(e: EducationLine): string {
    const degree = [e.degree, e.fieldOfStudy].filter(Boolean).join(', ')
    return [
        degree,
        e.gpa ? t('journal.educationItem.gpa', { gpa: e.gpa }) : '',
        e.graduated ? '' : t('journal.educationItem.didNotGraduate'),
    ]
        .filter(Boolean)
        .join(' · ')
}

/** 'Senior Engineer at Acme', or the title alone with no company. */
export function experienceLabel(experience: {
    title: string
    company: { name: string } | null
}): string {
    return experience.company
        ? t('shared.journal.titleAtCompany', {
              title: experience.title,
              company: experience.company.name,
          })
        : experience.title
}

/** Newest first; undated last. */
export function compareAwards(
    a: { receivedMonth: string | null },
    b: { receivedMonth: string | null },
): number {
    return compareCertifications({ issuedMonth: a.receivedMonth }, { issuedMonth: b.receivedMonth })
}

/** Newest issue first; undated last. */
export function compareCertifications(
    a: { issuedMonth: string | null },
    b: { issuedMonth: string | null },
): number {
    if (a.issuedMonth === null || b.issuedMonth === null) {
        return compareMonths(a.issuedMonth, b.issuedMonth)
    }
    return compareMonths(b.issuedMonth, a.issuedMonth)
}
