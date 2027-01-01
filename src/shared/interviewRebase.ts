// A saved item's interview works on a copy from when it started. Its save goes on top of the rows as they
// are now, so an undo or an edit made meanwhile isn't written back over (sc-742).
import type { InterviewExperienceFields, InterviewWorkingCopy, InterviewWorkingEntry } from './ai'

type JobRow = Omit<InterviewExperienceFields, 'companyName' | 'current'> & {
    company: { name: string } | null
}

/** A saved job's fields as the interview has them. */
export function interviewJobFields(job: JobRow): InterviewExperienceFields {
    return {
        title: job.title,
        companyName: job.company?.name ?? null,
        startMonth: job.startMonth,
        endMonth: job.endMonth,
        current: job.endMonth === null && job.startMonth !== null,
        description: job.description,
        tags: [...job.tags],
    }
}

/** By value, whatever order an object's keys are in. */
function textOf(value: unknown): string {
    if (Array.isArray(value)) return `[${value.map(textOf).join()}]`
    return typeof value === 'object' && value !== null
        ? JSON.stringify(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
        : JSON.stringify(value)
}

const same = (a: unknown, b: unknown) => textOf(a) === textOf(b)

/** What makes a list item the same one after an edit: a metric's label, else the whole item. */
function keyOf(item: unknown): string {
    const label = (item as { label?: unknown } | null)?.label
    return typeof label === 'string' && label ? label : textOf(item)
}

/** The interview's list in its order, without what has gone from the row since and with what is new there. */
function mergedList(mine: unknown[], was: unknown[], now: unknown[]): unknown[] {
    const holds = (list: unknown[], item: unknown) => list.some((other) => same(other, item))
    const kept = mine.filter((item) => holds(now, item) || !holds(was, item))
    const keys = new Set(kept.map(keyOf))
    // A metric both changed is the interview's, as any other field is.
    return [...kept, ...now.filter((item) => !holds(was, item) && !keys.has(keyOf(item)))]
}

/** `now` with the fields `mine` changed since `was`, holding only the fields `mine` has. */
function rebaseFields<T extends object>(mine: T, was: T, now: T): T {
    const merged = { ...mine }
    for (const key of Object.keys(mine) as (keyof T)[]) {
        const [changed, before, current] = [mine[key], was[key], now[key]]
        if (same(changed, before)) merged[key] = current
        // Lists merge by item, so adding a tag doesn't bring back one an undo removed.
        else if (Array.isArray(changed) && Array.isArray(before) && Array.isArray(current))
            merged[key] = mergedList(changed, before, current) as T[keyof T]
    }
    return merged
}

/** "Current" is a blank end month, so the two only mean something together. */
function rebaseSubject<S extends object>(mine: S, was: S, now: S): S {
    const merged = rebaseFields(mine, was, now)
    if (!('current' in mine && 'endMonth' in mine)) return merged
    const [a, b] = [mine, was] as unknown as [InterviewExperienceFields, InterviewExperienceFields]
    if (a.current === b.current && a.endMonth === b.endMonth) return merged
    return { ...merged, current: a.current, endMonth: a.endMonth }
}

type EntryRow = Omit<InterviewWorkingEntry, 'ref' | 'updated' | 'removal' | 'id'> & { id: string }

/**
 * `copy` with its changes since `start` laid over the rows as they are now. An entry with no row
 * any more stays as it is; the save leaves it out. `start` is null for an interview kept from a
 * version that didn't record it: its changes can't be told apart, so the copy stands whole.
 */
export function rebaseInterview<S extends object | null>(
    copy: InterviewWorkingCopy<S>,
    start: InterviewWorkingCopy<S> | null,
    now: { subject: S; entries: readonly EntryRow[] },
): InterviewWorkingCopy<S> {
    if (!start) return copy
    const { subject } = copy
    return {
        subject:
            subject && start.subject && now.subject
                ? rebaseSubject(subject, start.subject, now.subject)
                : subject,
        entries: copy.entries.map((entry) => {
            const was = start.entries.find((e) => e.id === entry.id)
            const row = now.entries.find((e) => e.id === entry.id)
            if (!entry.id || !was || !row) return entry
            const { ref, updated, removal, ...fields } = entry
            const { ref: _ref, updated: _updated, removal: _removal, ...before } = was
            return {
                ...rebaseFields(fields, before, row),
                ref,
                ...(updated && { updated }),
                ...(removal && { removal }),
            }
        }),
    }
}
