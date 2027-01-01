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

/** One item across the three lists. `was` is null for one a side added; a side without it has null. */
type Item = { was: unknown; mine: unknown; now: unknown }

const labelOf = (item: unknown) => (item as { label?: unknown } | null)?.label

/** Takes the first of `items` that `test` accepts out of it. */
function take(items: Item[], test: (item: Item) => boolean): Item | undefined {
    const at = items.findIndex(test)
    return at < 0 ? undefined : items.splice(at, 1)[0]
}

/**
 * Which item each of `list` is: one that hasn't changed, else one with its label (an edited metric),
 * else whatever `added` finds or makes. Unchanged ones are all placed first, so a second metric
 * with the same label isn't taken for an edit of the first.
 */
function placed(list: unknown[], start: Item[], added: (value: unknown) => Item): Item[] {
    const left = [...start]
    const exact = list.map((value) => take(left, (item) => same(item.was, value)))
    return list.map((value, i) => {
        const label = labelOf(value)
        return (
            exact[i] ??
            (label ? take(left, (item) => labelOf(item.was) === label) : undefined) ??
            added(value)
        )
    })
}

/**
 * Both sides' changes to a list. What either added stays, and what either took out goes, unless the
 * other had changed it. A metric both changed is the interview's, as any other field is.
 */
function mergedList(mine: unknown[], was: unknown[], now: unknown[]): unknown[] {
    const start: Item[] = was.map((value) => ({ was: value, mine: null, now: null }))
    const additions: Item[] = []
    const mineItems = placed(mine, start, (value) => {
        const item: Item = { was: null, mine: value, now: null }
        additions.push(item)
        return item
    })
    mineItems.forEach((item, i) => (item.mine = mine[i]))
    // Added by both, it is one item.
    const nowItems = placed(
        now,
        start,
        (value) =>
            take(additions, (item) => same(item.mine, value)) ?? {
                was: null,
                mine: null,
                now: value,
            },
    )
    nowItems.forEach((item, i) => (item.now = now[i]))

    const edited = (item: Item, value: unknown) => value !== null && !same(value, item.was)
    const stays = (item: Item) =>
        item.mine !== null && item.now !== null
            ? true
            : edited(item, item.mine) || edited(item, item.now)
    const valueOf = (item: Item) => (edited(item, item.mine) ? item.mine : item.now)

    // The row's order, unless the interview moved something.
    const order = mineItems.flatMap((item) => (item.was === null ? [] : [start.indexOf(item)]))
    const moved = order.some((at, i) => i > 0 && at < order[i - 1]!)
    const [base, other] = moved ? [mineItems, nowItems] : [nowItems, mineItems]
    const merged = base.filter(stays)
    // The rest go in after everything they follow in their own list.
    let after = -1
    for (const item of other.filter(stays)) {
        const at = merged.indexOf(item)
        if (at < 0) merged.splice(++after, 0, item)
        else after = Math.max(after, at)
    }
    const values = merged.map(valueOf)
    // One side's edit can come to what the other added: no more copies than a side has.
    const copies = (list: unknown[], value: unknown) => list.filter((v) => same(v, value)).length
    return values.filter(
        (value, i) =>
            copies(values.slice(0, i + 1), value) <=
            Math.max(copies(mine, value), copies(now, value)),
    )
}

/** `now` with the fields `mine` changed since `was`, holding only the fields `mine` has. */
function rebase<T extends object>(mine: T, was: T, now: T): T {
    const merged = { ...mine }
    for (const key of Object.keys(mine) as (keyof T)[]) {
        const [changed, before, current] = [mine[key], was[key], now[key]]
        if (same(changed, before)) merged[key] = current
        // Lists merge by item, so adding a tag doesn't bring back one an undo removed.
        else if (Array.isArray(changed) && Array.isArray(before) && Array.isArray(current))
            merged[key] = mergedList(changed, before, current) as T[keyof T]
    }
    return rebaseMonths(merged, mine, was)
}

type Dated = { startMonth: string | null; endMonth: string | null; current?: boolean }

const isDated = (fields: object): fields is Dated => 'startMonth' in fields && 'endMonth' in fields

/** Months only mean something together: "current" is a blank end, and an end can't be before its start. */
function rebaseMonths<T extends object>(merged: T, mine: T, was: T): T {
    if (!isDated(mine) || !isDated(was) || !isDated(merged)) return merged
    const end = { endMonth: mine.endMonth, ...('current' in mine && { current: mine.current }) }
    const endChanged = mine.endMonth !== was.endMonth || mine.current !== was.current
    const out: T & Dated = endChanged ? { ...merged, ...end } : merged
    // Main refuses such a range, and the interview's own was checked.
    return out.startMonth && out.endMonth && out.endMonth < out.startMonth
        ? { ...out, ...end, startMonth: mine.startMonth }
        : out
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
                ? rebase(subject, start.subject, now.subject)
                : subject,
        entries: copy.entries.map((entry) => {
            const was = start.entries.find((e) => e.id === entry.id)
            const row = now.entries.find((e) => e.id === entry.id)
            if (!entry.id || !was || !row) return entry
            const { ref, updated, removal, ...fields } = entry
            const { ref: _ref, updated: _updated, removal: _removal, ...before } = was
            return {
                ...rebase(fields, before, row),
                ref,
                ...(updated && { updated }),
                ...(removal && { removal }),
            }
        }),
    }
}
