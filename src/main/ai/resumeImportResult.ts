// Reads the resume import's reply (format in prompts/resume-import/system.md). The
// reply is one large block, so a bad field is dropped rather than sent back: a
// retry would resend the whole resume's worth of output. Only a block that
// can't be read at all, or a section that isn't a list, goes back for a fix.
// An item under a journal ref becomes an update holding only what it changes.
import type { BlockRead } from './aiTurns'
import { readTaggedJson } from './aiTurns'
import {
    resumeJournalOf,
    type ResumeJournal,
    type Saved,
    type SavedJob,
} from './resumeImportJournal'
import { isObj } from '../listing/normalize'
import type { KeyMetric, ProfileLink } from '../../models'
import { toSiteUrl } from '../../shared/externalLink'
import { formatPhone } from '../../shared/phone'
import { isValidEmail, MAX_PROFILE_LINKS } from '../../shared/profile'
import { isValidMonth, normalizeKeyMetrics, normalizeTags } from '../../shared/journal'
import { isValidSkillYears } from '../../shared/skills'
import type {
    ResumeAwardFields,
    ResumeAwardProposal,
    ResumeCertificationFields,
    ResumeCertificationProposal,
    ResumeEducationFields,
    ResumeEducationProposal,
    ResumeExperienceFields,
    ResumeExperienceProposal,
    ResumeExperienceUpdate,
    ResumeHighlightFields,
    ResumeHighlightProposal,
    ResumeImportProposal,
    ResumeProfileProposal,
    ResumeSkillProposal,
    ResumeUpdate,
} from '../../shared/resumeImport'

export const RESUME_TAG = 'journal'

const MAX_TEXT = 20_000
/** The merged notes carry the user's own, so they get more room than one field. */
const MAX_NOTES = 100_000
const MAX_NAME = 500
const MAX_ITEMS = 60
const MAX_HIGHLIGHTS = 40
const MAX_SKILLS = 200

export type ResumeReply = Omit<ResumeImportProposal, 'usage'>

type Obj = Record<string, unknown>

function text(value: unknown, max = MAX_TEXT) {
    return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null
}

const name = (value: unknown) => text(value, MAX_NAME)

const month = (value: unknown) =>
    typeof value === 'string' && isValidMonth(value.trim()) ? value.trim() : null

const tags = (value: unknown) => normalizeTags(value)?.slice(0, 50) ?? []

const bool = (value: unknown) => (typeof value === 'boolean' ? value : null)

/** Start and end, with an end before the start dropped rather than the item. */
function months(start: unknown, end: unknown) {
    const startMonth = month(start)
    const endMonth = month(end)
    return {
        startMonth,
        endMonth: startMonth && endMonth && endMonth < startMonth ? null : endMonth,
    }
}

function links(value: unknown): ProfileLink[] {
    if (!Array.isArray(value)) return []
    const seen = new Set<string>()
    const result: ProfileLink[] = []
    for (const raw of value) {
        const url = isObj(raw) ? name(raw.url) : name(raw)
        if (!url || !toSiteUrl(url) || seen.has(url.toLowerCase())) continue
        seen.add(url.toLowerCase())
        result.push({ label: (isObj(raw) && name(raw.label)) || '', url })
    }
    return result.slice(0, MAX_PROFILE_LINKS)
}

function profile(value: unknown): ResumeProfileProposal {
    const raw = isObj(value) ? value : {}
    const email = name(raw.email)
    const phone = name(raw.phone)
    return {
        firstName: name(raw.firstName),
        lastName: name(raw.lastName),
        email: email && isValidEmail(email) ? email : null,
        phone: phone ? formatPhone(phone) : null,
        location: name(raw.location),
        links: links(raw.links),
    }
}

function highlight(raw: Obj): ResumeHighlightProposal | null {
    const title = name(raw.title)
    if (!title) return null
    return {
        type: name(raw.type)?.toLowerCase() ?? 'accomplishment',
        title,
        ...months(raw.startMonth, raw.endMonth),
        description: text(raw.description),
        keyMetrics: normalizeKeyMetrics(raw.keyMetrics) ?? [],
        tags: tags(raw.tags),
    }
}

function experience(raw: Obj, drop: () => void): ResumeExperienceProposal | null {
    const title = name(raw.title)
    if (!title) return null
    const current = raw.current === true
    const dates = months(raw.startMonth, raw.endMonth)
    // A null end reads as a current role, so a past job with only a start is that one month.
    const endMonth = current ? null : (dates.endMonth ?? dates.startMonth)
    return {
        title,
        companyName: name(raw.companyName),
        startMonth: dates.startMonth,
        endMonth,
        current,
        description: text(raw.description),
        tags: tags(raw.tags),
        highlights: list(raw.highlights, highlight, drop, MAX_HIGHLIGHTS),
    }
}

function education(raw: Obj): ResumeEducationProposal | null {
    const school = name(raw.school)
    if (!school) return null
    return {
        school,
        degree: name(raw.degree),
        fieldOfStudy: name(raw.fieldOfStudy),
        gpa: name(raw.gpa),
        ...months(raw.startMonth, raw.endMonth),
        graduated: raw.graduated !== false,
        description: text(raw.description),
        tags: tags(raw.tags),
    }
}

const siteUrl = (value: unknown) => {
    const url = name(value)
    return url && toSiteUrl(url) ? url : null
}

function certification(raw: Obj): ResumeCertificationProposal | null {
    const certName = name(raw.name)
    if (!certName) return null
    const dates = months(raw.issuedMonth, raw.expiresMonth)
    return {
        name: certName,
        issuer: name(raw.issuer),
        credentialId: name(raw.credentialId),
        url: siteUrl(raw.url),
        issuedMonth: dates.startMonth,
        expiresMonth: dates.endMonth,
        description: text(raw.description),
        tags: tags(raw.tags),
    }
}

/** Where each reply job went: a new job's index, or the saved job it updates. */
type JobSlot = { index: number } | { id: string } | null

/** An award's job is an index into the reply's jobs, or a saved job's ref. */
const awardReader =
    (slots: JobSlot[], journal: ResumeJournal) =>
    (raw: Obj): ResumeAwardProposal | null => {
        const awardName = name(raw.name)
        if (!awardName) return null
        const job = raw.experience
        let slot: JobSlot = null
        if (typeof job === 'number' && Number.isInteger(job)) slot = slots[job] ?? null
        else if (typeof job === 'string') {
            const saved = journal.jobs.get(job.trim())
            slot = saved ? { id: saved.id } : null
        }
        return {
            name: awardName,
            issuer: name(raw.issuer),
            receivedMonth: month(raw.receivedMonth),
            experience: slot && 'index' in slot ? slot.index : null,
            workExperienceId: slot && 'id' in slot ? slot.id : null,
            description: text(raw.description),
            tags: tags(raw.tags),
        }
    }

function skills(value: unknown, drop: () => void): ResumeSkillProposal[] {
    const read = list(
        value,
        (raw) => {
            const skill = name(raw.name)
            if (!skill) return null
            const years = raw.years
            return {
                name: skill,
                years: typeof years === 'number' && isValidSkillYears(years) ? years : null,
            }
        },
        drop,
        MAX_SKILLS,
    )
    // A repeat was read fine, so it isn't counted as dropped.
    const seen = new Set<string>()
    return read.filter((s) => !seen.has(s.name.toLowerCase()) && seen.add(s.name.toLowerCase()))
}

/** Each readable item; the rest counted as dropped. A non-list is caught before this. */
function list<T>(value: unknown, read: (raw: Obj) => T | null, drop: () => void, max = MAX_ITEMS) {
    if (!Array.isArray(value)) return []
    const items: T[] = []
    for (const raw of value.slice(0, max)) {
        const item = isObj(raw) ? read(raw) : null
        if (item) items.push(item)
        else drop()
    }
    return items
}

// --- Updates to saved items ---

const refOf = (raw: Obj) => (typeof raw.ref === 'string' && raw.ref.trim()) || null

/** Whitespace aside, so a re-wrapped description isn't a change. */
const comparable = (value: unknown) =>
    JSON.stringify(value, (_key, v: unknown) =>
        typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : v,
    )

/** The saved tags with the new ones after: an import adds tags, never removes them. */
function withTags(saved: string[], added: string[]) {
    const seen = new Set(saved.map((t) => t.toLowerCase()))
    return [...saved, ...added.filter((t) => !seen.has(t.toLowerCase()))]
}

function withMetrics(saved: KeyMetric[], added: KeyMetric[]) {
    const key = (m: KeyMetric) => `${m.value}\u0000${m.label}`.toLowerCase()
    const seen = new Set(saved.map(key))
    return [...saved, ...added.filter((m) => !seen.has(key(m)))]
}

/** The proposed fields that differ from the saved ones. `proposed` holds only fields the reply set. */
function changesOf<T extends object>(current: T, proposed: Partial<T>): Partial<T> {
    const changes: Partial<T> = {}
    for (const key of Object.keys(proposed) as (keyof T)[]) {
        if (comparable(current[key]) !== comparable(proposed[key])) changes[key] = proposed[key]
    }
    return changes
}

/** Each field the reader finds usable; a null or missing one leaves the saved value. */
function present<T>(raw: Obj, readers: { [K in keyof T]?: (value: unknown) => T[K] | null }) {
    const found: Partial<T> = {}
    for (const key of Object.keys(readers) as (keyof T & string)[]) {
        const value = readers[key]!(raw[key])
        if (value !== null) found[key] = value
    }
    return found
}

/** New dates over the saved ones, kept only when the end still follows the start. */
function datesOver(
    saved: { startMonth: string | null; endMonth: string | null },
    raw: Obj,
    startKey = 'startMonth',
    endKey = 'endMonth',
) {
    const startMonth = month(raw[startKey]) ?? saved.startMonth
    const endMonth = month(raw[endKey]) ?? saved.endMonth
    if (startMonth && endMonth && endMonth < startMonth) return null
    return { startMonth, endMonth }
}

function update<T extends object>(saved: Saved<T>, changes: Partial<T>): ResumeUpdate<T> {
    return { id: saved.id, label: saved.label, current: saved.fields, changes }
}

const hasChanges = (changes: object) => Object.keys(changes).length > 0

function highlightChanges(saved: ResumeHighlightFields, raw: Obj) {
    const dates = datesOver(saved, raw)
    return changesOf(saved, {
        ...present<ResumeHighlightFields>(raw, {
            type: (v) => name(v)?.toLowerCase() ?? null,
            title: name,
            description: text,
        }),
        ...(dates ?? {}),
        keyMetrics: withMetrics(saved.keyMetrics, normalizeKeyMetrics(raw.keyMetrics) ?? []),
        tags: withTags(saved.tags, tags(raw.tags)),
    })
}

function jobChanges(saved: ResumeExperienceFields, raw: Obj) {
    const startMonth = month(raw.startMonth) ?? saved.startMonth
    let endMonth = saved.endMonth
    let current = saved.current
    if (raw.current === true) {
        endMonth = null
        current = true
    } else if (month(raw.endMonth)) {
        endMonth = month(raw.endMonth)
        current = false
    }
    // As for a new job: a null end reads as current, so a past job with only a start is that one month.
    if (!current && endMonth === null) endMonth = startMonth
    const datesOk = !startMonth || !endMonth || endMonth >= startMonth
    return changesOf(saved, {
        ...(datesOk ? { startMonth, endMonth, current } : {}),
        ...present<ResumeExperienceFields>(raw, { description: text }),
        tags: withTags(saved.tags, tags(raw.tags)),
    })
}

function jobUpdate(saved: SavedJob, raw: Obj, drop: () => void): ResumeExperienceUpdate {
    const highlights: ResumeHighlightProposal[] = []
    const highlightUpdates: ResumeUpdate<ResumeHighlightFields>[] = []
    const used = new Set<string>()
    for (const item of Array.isArray(raw.highlights)
        ? raw.highlights.slice(0, MAX_HIGHLIGHTS)
        : []) {
        if (!isObj(item)) {
            drop()
            continue
        }
        const ref = refOf(item)
        if (ref === null) {
            const added = highlight(item)
            if (added) highlights.push(added)
            else drop()
            continue
        }
        const entry = saved.entries.get(ref)
        if (!entry || used.has(ref)) {
            drop()
            continue
        }
        used.add(ref)
        const changes = highlightChanges(entry.fields, item)
        if (hasChanges(changes)) highlightUpdates.push(update(entry, changes))
    }
    return { ...update(saved, jobChanges(saved.fields, raw)), highlights, highlightUpdates }
}

function educationChanges(saved: ResumeEducationFields, raw: Obj) {
    return changesOf(saved, {
        ...present<ResumeEducationFields>(raw, {
            degree: name,
            fieldOfStudy: name,
            gpa: name,
            graduated: bool,
            description: text,
        }),
        ...(datesOver(saved, raw) ?? {}),
        tags: withTags(saved.tags, tags(raw.tags)),
    })
}

function certificationChanges(saved: ResumeCertificationFields, raw: Obj) {
    const dates = datesOver(
        { startMonth: saved.issuedMonth, endMonth: saved.expiresMonth },
        raw,
        'issuedMonth',
        'expiresMonth',
    )
    return changesOf(saved, {
        ...present<ResumeCertificationFields>(raw, {
            issuer: name,
            credentialId: name,
            url: siteUrl,
            description: text,
        }),
        ...(dates ? { issuedMonth: dates.startMonth, expiresMonth: dates.endMonth } : {}),
        tags: withTags(saved.tags, tags(raw.tags)),
    })
}

function awardChanges(saved: ResumeAwardFields, raw: Obj) {
    return changesOf(saved, {
        ...present<ResumeAwardFields>(raw, {
            issuer: name,
            receivedMonth: month,
            description: text,
        }),
        tags: withTags(saved.tags, tags(raw.tags)),
    })
}

/** New items and updates to saved ones, from one section of the reply. */
function section<New, Fields extends object>(
    value: unknown,
    saved: Map<string, Saved<Fields>>,
    read: (raw: Obj) => New | null,
    changes: (saved: Fields, raw: Obj) => Partial<Fields>,
    drop: () => void,
) {
    const added: New[] = []
    const updates: ResumeUpdate<Fields>[] = []
    const used = new Set<string>()
    for (const raw of Array.isArray(value) ? value.slice(0, MAX_ITEMS) : []) {
        const ref = isObj(raw) ? refOf(raw) : null
        if (!isObj(raw)) {
            drop()
        } else if (ref === null) {
            const item = read(raw)
            if (item) added.push(item)
            else drop()
        } else {
            const item = saved.get(ref)
            if (!item || used.has(ref)) {
                drop()
                continue
            }
            used.add(ref)
            const found = changes(item.fields, raw)
            if (hasChanges(found)) updates.push(update(item, found))
        }
    }
    return { added, updates }
}

const LISTS = [
    'experiences',
    'highlights',
    'education',
    'certifications',
    'awards',
    'skills',
] as const

const EMPTY_JOURNAL = resumeJournalOf(null, [], [], [], [], [])

/** The block in a finished reply, every field checked, refs resolved against `journal`. */
export function parseResumeReply(
    reply: string,
    journal: ResumeJournal = EMPTY_JOURNAL,
): BlockRead<ResumeReply> {
    const read = readTaggedJson(reply, RESUME_TAG)
    if ('error' in read) return read
    const raw = read.value
    if (!isObj(raw)) return { error: 'The block must be a JSON object.' }
    for (const key of LISTS) {
        if (raw[key] !== undefined && raw[key] !== null && !Array.isArray(raw[key])) {
            return { error: `"${key}" must be a list.` }
        }
    }

    let dropped = 0
    const drop = () => void dropped++

    // Each reply job beside what it became, so an award's index still finds it.
    const experiences: ResumeExperienceProposal[] = []
    const experienceUpdates: ResumeExperienceUpdate[] = []
    const usedJobs = new Set<string>()
    const readJob = (item: unknown): JobSlot => {
        const ref = isObj(item) ? refOf(item) : null
        if (!isObj(item)) return null
        if (ref === null) {
            const job = experience(item, drop)
            if (!job) return null
            experiences.push(job)
            return { index: experiences.length - 1 }
        }
        const saved = journal.jobs.get(ref)
        if (!saved || usedJobs.has(ref)) return null
        usedJobs.add(ref)
        const job = jobUpdate(saved, item, drop)
        if (hasChanges(job.changes) || job.highlights.length || job.highlightUpdates.length) {
            experienceUpdates.push(job)
        }
        return { id: saved.id }
    }
    const slots = (Array.isArray(raw.experiences) ? raw.experiences.slice(0, MAX_ITEMS) : []).map(
        (item) => {
            const slot = readJob(item)
            if (!slot) drop()
            return slot
        },
    )

    const awards = section(
        raw.awards,
        journal.awards,
        awardReader(slots, journal),
        awardChanges,
        drop,
    )
    const standalone = section(
        raw.highlights,
        journal.highlights,
        highlight,
        highlightChanges,
        drop,
    )
    const schools = section(raw.education, journal.education, education, educationChanges, drop)
    const certifications = section(
        raw.certifications,
        journal.certifications,
        certification,
        certificationChanges,
        drop,
    )
    // Cut short, the merged notes would replace the saved ones minus their end.
    const notes = text(raw.notes, Infinity)
    if (notes && notes.length > MAX_NOTES) drop()

    return {
        value: {
            profile: profile(raw.profile),
            experiences,
            experienceUpdates,
            highlights: standalone.added,
            highlightUpdates: standalone.updates,
            education: schools.added,
            educationUpdates: schools.updates,
            certifications: certifications.added,
            certificationUpdates: certifications.updates,
            awards: awards.added,
            awardUpdates: awards.updates,
            skills: skills(raw.skills, drop),
            notes:
                notes &&
                notes.length <= MAX_NOTES &&
                comparable(notes) !== comparable(journal.notes)
                    ? notes
                    : null,
            dropped,
        },
    }
}
