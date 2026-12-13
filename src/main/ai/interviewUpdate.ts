// An interview's working copy and the changes made to it: the tagged JSON blocks
// the model sends as it goes (format in each kind's update-format.md prompt),
// hidden from the chat, and the user's own edits from the draft panel. Both are
// untrusted, so every change is checked; a bad one is skipped with a reason and
// the rest still apply. Entries go by refs ("entry-1" for saved ones, the
// model's own for new ones); saved entry ids never reach the model. What differs
// by kind (the tag, the item's own fields) comes in as UpdateRules.
import {
    SUBJECT_KEY,
    type InterviewEntryFields,
    type InterviewWorkingCopy,
    type InterviewWorkingEntry,
} from '../../shared/ai'
import { isValidMonth, normalizeKeyMetrics, normalizeTags } from '../../shared/journal'
import type { JournalEntry } from '../../models'

const MAX_TEXT = 20_000
const REF = /^[A-Za-z0-9_-]{1,40}$/

class ChangeError extends Error {}

/** Refuses a change with the reason the model or the user is told. */
export const refuse = (message: string): never => {
    throw new ChangeError(message)
}

const objectOf = (value: unknown, what: string) =>
    typeof value === 'object' && value !== null && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : refuse(`${what} must be a JSON object.`)

export function textOrNull(value: unknown, key: string) {
    if (value === null) return null
    if (typeof value !== 'string') return refuse(`"${key}" must be text or null.`)
    return value.trim() ? value.trim().slice(0, MAX_TEXT) : null
}

export const requiredText = (value: unknown, key: string) =>
    textOrNull(value, key) ?? refuse(`"${key}" can't be empty.`)

export function monthOrNull(value: unknown, key: string) {
    if (value === null) return null
    if (typeof value === 'string' && isValidMonth(value.trim())) return value.trim()
    return refuse(`"${key}" must be a "yyyy-mm" month or null.`)
}

export const tagsOf = (value: unknown, key: string) =>
    normalizeTags(value) ?? refuse(`"${key}" must be a list of text.`)

export function checkMonths(start: string | null, end: string | null) {
    if (start && end && end < start) refuse('"endMonth" is before "startMonth".')
}

export type Readers<T> = { [K in keyof T]: (value: unknown, key: string) => T[K] }

/** What one kind of interview changes: its update tag, the item's own fields and its entries. */
export type UpdateRules<S> = {
    /** The update block's tag name, as the kind's update-format.md shows it. */
    tag: string
    /** What the item's fields are called in what the model is told the user edited. */
    subjectName: string
    /** Null for a section, which has no fields of its own to `set`. */
    subject: Readers<S> | null
    /** The item's fields after a change, made consistent; `refuse` for ones that can't be. */
    settleSubject?(subject: S): S
    /** 0 for an item that has no entries. */
    maxEntries: number
}

export const updateOpen = (rules: { tag: string }) => `<${rules.tag}>`
export const updateClose = (rules: { tag: string }) => `</${rules.tag}>`

const ENTRY_FIELDS: Readers<InterviewEntryFields> = {
    type: (value, key) => requiredText(value, key).toLowerCase(),
    title: requiredText,
    startMonth: monthOrNull,
    endMonth: monthOrNull,
    description: textOrNull,
    keyMetrics: (value, key) =>
        normalizeKeyMetrics(value) ?? refuse(`"${key}" must be a list of { value, label }.`),
    tags: tagsOf,
}

/** The listed fields, checked. Unknown fields are refused, not ignored. */
function fieldsOf<T>(raw: unknown, readers: Readers<T>): Partial<T> {
    const fields = objectOf(raw, '"fields"')
    const out: Partial<T> = {}
    for (const [key, value] of Object.entries(fields)) {
        const read = readers[key as keyof T]
        if (!read) refuse(`Unknown field "${key}".`)
        out[key as keyof T] = read(value, key)
    }
    return out
}

/**
 * An entry's `fields` checked as the interview checks them, for another task that proposes
 * entries (the claim check, sc-295). `base` is the entry they change, or null for a new one.
 */
export function entryFieldsOver(
    base: InterviewEntryFields | null,
    raw: unknown,
): { fields: InterviewEntryFields } | { error: string } {
    try {
        const read = fieldsOf(raw, ENTRY_FIELDS)
        const fields: InterviewEntryFields = base
            ? { ...base, ...read }
            : {
                  type: read.type ?? 'accomplishment',
                  title: read.title ?? refuse('"title" is required.'),
                  startMonth: read.startMonth ?? null,
                  endMonth: read.endMonth ?? null,
                  description: read.description ?? null,
                  keyMetrics: read.keyMetrics ?? [],
                  tags: read.tags ?? [],
              }
        checkMonths(fields.startMonth, fields.endMonth)
        return { fields }
    } catch (err) {
        if (err instanceof ChangeError) return { error: err.message }
        throw err
    }
}

/** Applies one change in place and returns the key it touched. */
function applyChange<S>(rules: UpdateRules<S>, copy: InterviewWorkingCopy<S>, raw: unknown) {
    const change = objectOf(raw, 'A change')
    const op = change.op
    if (op === 'set') {
        if (!rules.subject)
            return refuse('This draft has only entries, so there is nothing to set.')
        const next = { ...copy.subject, ...fieldsOf(change.fields, rules.subject) }
        copy.subject = rules.settleSubject ? rules.settleSubject(next) : next
        return SUBJECT_KEY
    }
    if (rules.maxEntries === 0 && ['add', 'update', 'remove', 'keep'].includes(op as string)) {
        refuse('This draft has no entries; change its fields with "set".')
    }

    const ref = typeof change.ref === 'string' ? change.ref.trim() : ''
    if (!REF.test(ref)) refuse('"ref" must be a short name of letters, digits and dashes.')
    const at = copy.entries.findIndex((e) => e.ref === ref)
    if (op === 'add') {
        if (at !== -1 || ref === SUBJECT_KEY) refuse(`The ref "${ref}" is already taken.`)
        if (copy.entries.length >= rules.maxEntries)
            refuse(`The draft can have at most ${rules.maxEntries} entries.`)
        const read = entryFieldsOver(null, change.fields)
        if ('error' in read) refuse(read.error)
        else copy.entries.push({ ref, ...read.fields })
        return ref
    }

    if (at === -1) return refuse(`There is no entry "${ref}".`)
    const entry = copy.entries[at]!
    if (op === 'update') {
        const next: InterviewWorkingEntry = { ...entry, ...fieldsOf(change.fields, ENTRY_FIELDS) }
        checkMonths(next.startMonth, next.endMonth)
        delete next.removal
        if (next.id) next.updated = true
        copy.entries[at] = next
    } else if (op === 'remove') {
        if (!entry.id) copy.entries.splice(at, 1)
        else
            copy.entries[at] = {
                ...entry,
                removal: { reason: textOrNull(change.reason ?? null, 'reason') },
            }
    } else if (op === 'keep') {
        const kept = { ...entry }
        delete kept.removal
        copy.entries[at] = kept
    } else {
        refuse(`Unknown op ${JSON.stringify(op)}.`)
    }
    return ref
}

export type UpdateOutcome<S> = {
    copy: InterviewWorkingCopy<S>
    /** Keys touched, in order, each once. */
    changed: string[]
    /** Why each skipped change was skipped. */
    errors: string[]
}

/** Applies a model's update block body. Each change stands alone: a bad one is skipped. */
export function applyUpdateBlock<S>(
    rules: UpdateRules<S>,
    copy: InterviewWorkingCopy<S>,
    body: string,
): UpdateOutcome<S> {
    const next = structuredClone(copy)
    const text = body
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '')
    let raw: unknown
    try {
        raw = JSON.parse(text)
    } catch (err) {
        return {
            copy,
            changed: [],
            errors: [`The block is not valid JSON: ${(err as Error).message}`],
        }
    }
    const changes = Array.isArray(raw) ? raw : [raw]
    const changed = new Set<string>()
    const errors: string[] = []
    changes.forEach((change: unknown, i) => {
        try {
            changed.add(applyChange(rules, next, change))
        } catch (err) {
            if (!(err instanceof ChangeError)) throw err
            const op =
                typeof change === 'object' && change !== null && 'op' in change
                    ? ` (${String(change.op)})`
                    : ''
            errors.push(`Change ${i + 1}${op}: ${err.message}`)
        }
    })
    return { copy: next, changed: [...changed], errors }
}

/** A user's edit from the draft panel: a whole item or entry, a removal, or a kept entry. */
export function applyUserEdit<S>(
    rules: UpdateRules<S>,
    copy: InterviewWorkingCopy<S>,
    raw: unknown,
): { copy: InterviewWorkingCopy<S>; key: string } | { error: string } {
    const next = structuredClone(copy)
    try {
        const edit = objectOf(raw, 'An edit')
        if (edit.op === 'add') refuse('Unknown op "add".')
        if (edit.op === 'set' || edit.op === 'update') {
            // Whole, so a field left out is a mistake rather than "unchanged".
            const fields = objectOf(edit.fields, '"fields"')
            const readers = edit.op === 'set' ? (rules.subject ?? {}) : ENTRY_FIELDS
            const missing = Object.keys(readers).find((k) => !(k in fields))
            if (missing) refuse(`"${missing}" is missing.`)
        }
        return { copy: next, key: applyChange(rules, next, edit) }
    } catch (err) {
        if (!(err instanceof ChangeError)) throw err
        return { error: err.message }
    }
}

/** Saved entries as a working copy starts them, under short refs. */
export function workingEntriesOf(entries: readonly JournalEntry[]): InterviewWorkingEntry[] {
    return entries.map((e, i) => ({
        ref: `entry-${i + 1}`,
        id: e.id,
        type: e.type,
        title: e.title,
        startMonth: e.startMonth,
        endMonth: e.endMonth,
        description: e.description,
        keyMetrics: e.keyMetrics.map((m) => ({ ...m })),
        tags: [...e.tags],
    }))
}

/** The working copy as the model reads it: refs, no ids. */
export function modelViewOf<S>(copy: InterviewWorkingCopy<S>) {
    return {
        ...copy.subject,
        entries: copy.entries.map((e) => ({
            ref: e.ref,
            type: e.type,
            title: e.title,
            startMonth: e.startMonth,
            endMonth: e.endMonth,
            description: e.description,
            keyMetrics: e.keyMetrics,
            tags: e.tags,
            ...(e.removal && { suggestedRemoval: e.removal.reason ?? 'no reason given' }),
        })),
    }
}

/** What `keys` point at now, for telling the model what the user changed. */
export function editedView<S>(
    rules: UpdateRules<S>,
    copy: InterviewWorkingCopy<S>,
    keys: readonly string[],
) {
    const { entries, ...subject } = modelViewOf(copy)
    return {
        ...(keys.includes(SUBJECT_KEY) && { [rules.subjectName]: subject }),
        entries: keys
            .filter((k) => k !== SUBJECT_KEY)
            .map((ref) => entries.find((e) => e.ref === ref) ?? { ref, removed: true }),
    }
}
