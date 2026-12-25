// The review step of "Import from resume" (sc-327): what the AI proposes, new
// items and changes to saved ones, as rows the user checks, then saved through
// the stores as one undo. Main has already merged against the journal; the
// duplicate check here only catches a new item the model failed to merge.
import { diffWordsWithSpace } from 'diff'
import { t, type MessageKey } from '../i18n'
import { ipcErrorMessage } from './ipcError'
import { undoBatch, type RecordUndo } from './undo'
import type {
    Award,
    AwardUpdate,
    Certification,
    CertificationUpdate,
    Education,
    EducationUpdate,
    JournalEntry,
    JournalEntryUpdate,
    ProfileLink,
    User,
    UserPatch,
    WorkExperience,
    WorkExperienceUpdate,
} from '../models'
import { findCompanyByName } from '../shared/companyName'
import { toSiteUrl } from '../shared/externalLink'
import { formatMonth, formatMonthRange } from '../shared/journal'
import { MAX_PROFILE_LINKS } from '../shared/profile'
import { unmovedFields } from '../shared/sameValue'
import { skillKey } from '../shared/skills'
import type {
    ResumeAwardFields,
    ResumeAwardProposal,
    ResumeCertificationFields,
    ResumeCertificationProposal,
    ResumeEducationFields,
    ResumeEducationProposal,
    ResumeExperienceFields,
    ResumeExperienceProposal,
    ResumeHighlightFields,
    ResumeHighlightProposal,
    ResumeImportProposal,
    ResumeSkillProposal,
    ResumeUpdate,
} from '../shared/resumeImport'
import { useCompanyStore } from '../store/companies'
import { useJournalStore } from '../store/journal'
import { useUserStore } from '../store/user'

export const PROFILE_FIELDS = [
    { key: 'firstName', label: 'composables.resumeImport.fields.firstName' },
    { key: 'lastName', label: 'composables.resumeImport.fields.lastName' },
    { key: 'email', label: 'composables.resumeImport.fields.email' },
    { key: 'phone', label: 'composables.resumeImport.fields.phone' },
    { key: 'location', label: 'composables.resumeImport.fields.location' },
] as const satisfies readonly { key: string; label: MessageKey }[]

export type ProfileField = (typeof PROFILE_FIELDS)[number]['key']

/** One thing the import can add; `duplicate` when the journal seems to have it already. */
export type ReviewRow<T> = { item: T; checked: boolean; duplicate: boolean }

/** One proposed change to a saved item: the fields it writes, shown as now and after. */
export type ChangeRow = {
    label: string
    fields: readonly string[]
    current: string | null
    value: string
    /** Long text, shown as a word diff rather than old and new. */
    diff: boolean
    /** It drops some saved text, so it starts unchecked. */
    removes: boolean
    checked: boolean
}

export type UpdateRow<T> = { update: ResumeUpdate<T>; changes: ChangeRow[] }

export type ExperienceUpdateRow = UpdateRow<ResumeExperienceFields> & {
    highlights: ReviewRow<ResumeHighlightProposal>[]
    highlightUpdates: UpdateRow<ResumeHighlightFields>[]
}

export type ExperienceRow = ReviewRow<ResumeExperienceProposal> & {
    /** The journal job it matches, so an award on it can still point there. */
    matchId: string | null
    highlights: ReviewRow<ResumeHighlightProposal>[]
}

export type NotesRow = {
    current: string | null
    value: string
    /** The merge drops some saved notes, so it starts unchecked. */
    removes: boolean
    checked: boolean
}

/** Whether `after` loses words `before` had; the AI is told to only add. */
function removesText(before: string | null, after: string) {
    return diffWordsWithSpace(before ?? '', after).some((p) => p.removed && p.value.trim())
}

export type ResumeReview = {
    profile: (ReviewRow<string> & { field: ProfileField; label: string; current: string | null })[]
    links: ReviewRow<ProfileLink>[]
    experiences: ExperienceRow[]
    experienceUpdates: ExperienceUpdateRow[]
    /** Highlights outside any job (sc-376). */
    highlights: ReviewRow<ResumeHighlightProposal>[]
    highlightUpdates: UpdateRow<ResumeHighlightFields>[]
    education: ReviewRow<ResumeEducationProposal>[]
    educationUpdates: UpdateRow<ResumeEducationFields>[]
    certifications: ReviewRow<ResumeCertificationProposal>[]
    certificationUpdates: UpdateRow<ResumeCertificationFields>[]
    awards: ReviewRow<ResumeAwardProposal>[]
    awardUpdates: UpdateRow<ResumeAwardFields>[]
    skills: ReviewRow<ResumeSkillProposal>[]
    notes: NotesRow | null
}

type Journal = Pick<
    ReturnType<typeof useJournalStore>,
    | 'workExperiences'
    | 'standaloneEntries'
    | 'education'
    | 'certifications'
    | 'awards'
    | 'skills'
    | 'journalSkillKeys'
>

const same = (a: string | null, b: string | null) =>
    (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase()

/** "https://www.x.com/me/" and "x.com/me" are one link. */
function linkKey(url: string) {
    const href = toSiteUrl(url)?.href ?? url
    return href
        .toLowerCase()
        .replace(/^https?:\/\/(www\.)?/, '')
        .replace(/\/+$/, '')
}

const row = <T>(item: T, duplicate: boolean): ReviewRow<T> => ({
    item,
    checked: !duplicate,
    duplicate,
})

function matchingJob(job: ResumeExperienceProposal, saved: WorkExperience[]) {
    return (
        saved.find(
            (e) =>
                same(e.title, job.title) &&
                (job.companyName && e.company
                    ? !!findCompanyByName([e.company], job.companyName)
                    : !job.companyName && !e.company),
        ) ?? null
    )
}

// --- How each kind's changes show. Fields in one group save together. ---

type Shown = { current: string | null; value: string; diff?: boolean }
type Group<T> = {
    label: MessageKey
    fields: readonly (keyof T & string)[]
    show: (now: T, after: T) => Shown
}

const plainText = <T>(key: keyof T & string, label: MessageKey, diff = false): Group<T> => ({
    label,
    fields: [key],
    show: (now, after) => ({
        current: (now[key] as string | null) ?? null,
        value: (after[key] as string | null) ?? '',
        diff,
    }),
})

const monthText = (m: string | null) => (m ? formatMonth(m) : null)

const monthField = <T>(key: keyof T & string, label: MessageKey): Group<T> => ({
    label,
    fields: [key],
    show: (now, after) => ({
        current: monthText(now[key] as string | null),
        value: monthText(after[key] as string | null) ?? '',
    }),
})

/** Tags and metrics are only ever added, so the row lists just the new ones. */
const added = <T, V>(
    key: keyof T & string,
    label: MessageKey,
    text: (v: V) => string,
): Group<T> => ({
    label,
    fields: [key],
    show: (now, after) => {
        const before = new Set((now[key] as V[]).map(text))
        return {
            current: null,
            value: (after[key] as V[])
                .map(text)
                .filter((value) => !before.has(value))
                .join(', '),
        }
    },
})

const dates = <T extends { startMonth: string | null; endMonth: string | null }>(
    current?: (v: T) => boolean,
): Group<T> => ({
    label: 'composables.resumeImport.fields.dates',
    fields: current
        ? ['startMonth', 'endMonth', 'current' as keyof T & string]
        : ['startMonth', 'endMonth'],
    show: (now, after) => ({
        current: formatMonthRange(now.startMonth, now.endMonth, current?.(now)) || null,
        value: formatMonthRange(after.startMonth, after.endMonth, current?.(after)),
    }),
})

const tagsField = <T>() =>
    added<T, string>(
        'tags' as keyof T & string,
        'composables.resumeImport.fields.newTags',
        (tag) => tag,
    )

const JOB_GROUPS: Group<ResumeExperienceFields>[] = [
    dates<ResumeExperienceFields>((v) => v.current),
    plainText('description', 'composables.resumeImport.fields.description', true),
    tagsField(),
]

const HIGHLIGHT_GROUPS: Group<ResumeHighlightFields>[] = [
    plainText('title', 'composables.resumeImport.fields.title'),
    plainText('type', 'composables.resumeImport.fields.type'),
    dates<ResumeHighlightFields>(),
    plainText('description', 'composables.resumeImport.fields.description', true),
    added<ResumeHighlightFields, { value: string; label: string }>(
        'keyMetrics',
        'composables.resumeImport.fields.newKeyMetrics',
        (m) => `${m.value} ${m.label}`.trim(),
    ),
    tagsField(),
]

const EDUCATION_GROUPS: Group<ResumeEducationFields>[] = [
    plainText('degree', 'composables.resumeImport.fields.degree'),
    plainText('fieldOfStudy', 'composables.resumeImport.fields.fieldOfStudy'),
    plainText('gpa', 'composables.resumeImport.fields.gpa'),
    dates<ResumeEducationFields>(),
    {
        label: 'composables.resumeImport.fields.graduated',
        fields: ['graduated'],
        show: (now, after) => ({
            current: t(now.graduated ? 'common.yes' : 'common.no'),
            value: t(after.graduated ? 'common.yes' : 'common.no'),
        }),
    },
    plainText('description', 'composables.resumeImport.fields.description', true),
    tagsField(),
]

const CERTIFICATION_GROUPS: Group<ResumeCertificationFields>[] = [
    plainText('issuer', 'composables.resumeImport.fields.issuer'),
    plainText('credentialId', 'composables.resumeImport.fields.credentialId'),
    plainText('url', 'composables.resumeImport.fields.link'),
    monthField('issuedMonth', 'composables.resumeImport.fields.issued'),
    monthField('expiresMonth', 'composables.resumeImport.fields.expires'),
    plainText('description', 'composables.resumeImport.fields.description', true),
    tagsField(),
]

const AWARD_GROUPS: Group<ResumeAwardFields>[] = [
    plainText('issuer', 'composables.resumeImport.fields.issuer'),
    monthField('receivedMonth', 'composables.resumeImport.fields.received'),
    plainText('description', 'composables.resumeImport.fields.description', true),
    tagsField(),
]

function updateRow<T extends object>(update: ResumeUpdate<T>, groups: Group<T>[]): UpdateRow<T> {
    const after = { ...update.current, ...update.changes }
    const changes = groups
        .filter((g) => g.fields.some((f) => f in update.changes))
        .map((g) => {
            const shown = { diff: false, ...g.show(update.current, after) }
            const removes = shown.diff && removesText(shown.current, shown.value)
            return { ...shown, label: t(g.label), fields: g.fields, removes, checked: !removes }
        })
    return { update, changes }
}

/** The checked rows' fields, copied out of the review's proxies so they cross IPC. */
function checkedChanges<T extends object>(r: UpdateRow<T>): Partial<T> {
    const picked: Partial<T> = {}
    for (const change of r.changes) {
        if (!change.checked) continue
        for (const field of change.fields as (keyof T)[]) {
            if (!(field in r.update.changes)) continue
            const value: unknown = r.update.changes[field]
            picked[field] = (
                Array.isArray(value)
                    ? value.map((v: unknown) => (typeof v === 'object' ? { ...v } : v))
                    : value
            ) as T[keyof T]
        }
    }
    return picked
}

/** An item's name as a save failure names it. */
const quoted = (name: string) => t('composables.resumeImport.quoted', { name })

const anyChecked = (r: UpdateRow<unknown>) => r.changes.some((c) => c.checked)

export function reviewOf(
    proposal: ResumeImportProposal,
    user: User | null,
    journal: Journal,
): ResumeReview {
    const profile = PROFILE_FIELDS.flatMap(({ key, label }) => {
        const value = proposal.profile[key]
        const current = user?.[key] ?? null
        if (!value || same(value, current)) return []
        // Filling a blank is safe; replacing what the user typed is their call.
        return [{ ...row(value, !!current), field: key, label: t(label), current }]
    })
    const savedLinks = new Set((user?.links ?? []).map((l) => linkKey(l.url)))
    const links = proposal.profile.links
        .filter((l) => !savedLinks.has(linkKey(l.url)))
        .map((l) => row(l, false))

    const experiences = proposal.experiences.map((job): ExperienceRow => {
        const match = matchingJob(job, journal.workExperiences)
        return {
            ...row(job, !!match),
            matchId: match?.id ?? null,
            highlights: job.highlights.map((h) => row(h, false)),
        }
    })
    const experienceUpdates = proposal.experienceUpdates.map((u): ExperienceUpdateRow => {
        const saved = journal.workExperiences.find((e) => e.id === u.id)?.entries ?? []
        return {
            ...updateRow(u, JOB_GROUPS),
            highlights: u.highlights.map((h) =>
                row(
                    h,
                    saved.some((e) => same(e.title, h.title)),
                ),
            ),
            highlightUpdates: u.highlightUpdates.map((h) => updateRow(h, HIGHLIGHT_GROUPS)),
        }
    })
    const highlights = proposal.highlights.map((h) =>
        row(
            h,
            journal.standaloneEntries.some((e) => same(e.title, h.title)),
        ),
    )
    const education = proposal.education.map((e) =>
        row(
            e,
            journal.education.some(
                (s) =>
                    same(s.school, e.school) &&
                    (!s.degree || !e.degree || same(s.degree, e.degree)),
            ),
        ),
    )
    const certifications = proposal.certifications.map((c) =>
        row(
            c,
            journal.certifications.some((s) => same(s.name, c.name)),
        ),
    )
    const awards = proposal.awards.map((a) =>
        row(
            a,
            journal.awards.some((s) => same(s.name, a.name)),
        ),
    )
    // A skill only tagged so far is still worth a row when the resume gives its years.
    const skillRows = new Set(journal.skills.map((s) => skillKey(s.name)))
    const skills = proposal.skills
        .filter((s) => {
            const key = skillKey(s.name)
            return !skillRows.has(key) && (s.years !== null || !journal.journalSkillKeys.has(key))
        })
        .map((s) => row(s, false))
    const savedNotes = user?.journalNotes?.trim() || null
    const removes = !!proposal.notes && removesText(savedNotes, proposal.notes)
    const notes = proposal.notes
        ? { current: savedNotes, value: proposal.notes, removes, checked: !removes }
        : null

    return {
        profile,
        links,
        experiences,
        experienceUpdates,
        highlights,
        highlightUpdates: proposal.highlightUpdates.map((u) => updateRow(u, HIGHLIGHT_GROUPS)),
        education,
        educationUpdates: proposal.educationUpdates.map((u) => updateRow(u, EDUCATION_GROUPS)),
        certifications,
        certificationUpdates: proposal.certificationUpdates.map((u) =>
            updateRow(u, CERTIFICATION_GROUPS),
        ),
        awards,
        awardUpdates: proposal.awardUpdates.map((u) => updateRow(u, AWARD_GROUPS)),
        skills,
        notes,
    }
}

/** What Save would write, for its label: each new item, highlight and field change counts. */
export function checkedCount(review: ResumeReview): number {
    const count = (rows: { checked: boolean }[]) => rows.filter((r) => r.checked).length
    const changes = (rows: UpdateRow<unknown>[]) => rows.reduce((n, r) => n + count(r.changes), 0)
    return (
        count(review.profile) +
        count(review.links) +
        count(review.experiences) +
        review.experiences.reduce((n, e) => n + (e.checked ? count(e.highlights) : 0), 0) +
        changes(review.experienceUpdates) +
        review.experienceUpdates.reduce(
            (n, e) => n + count(e.highlights) + changes(e.highlightUpdates),
            0,
        ) +
        count(review.highlights) +
        changes(review.highlightUpdates) +
        count(review.education) +
        changes(review.educationUpdates) +
        count(review.certifications) +
        changes(review.certificationUpdates) +
        count(review.awards) +
        changes(review.awardUpdates) +
        count(review.skills) +
        (review.notes?.checked ? 1 : 0)
    )
}

export type ResumeImportResult = { saved: number; failures: string[] }

// The saved rows as their update channels take them, so a change lays over them.
const jobInput = (e: WorkExperience): WorkExperienceUpdate => ({
    id: e.id,
    companyId: e.company?.id ?? null,
    title: e.title,
    description: e.description,
    startMonth: e.startMonth,
    endMonth: e.endMonth,
    tags: [...e.tags],
})

const entryInput = (e: JournalEntry): JournalEntryUpdate => ({
    id: e.id,
    workExperienceId: e.workExperienceId,
    type: e.type,
    title: e.title,
    description: e.description,
    startMonth: e.startMonth,
    endMonth: e.endMonth,
    keyMetrics: e.keyMetrics.map((m) => ({ ...m })),
    tags: [...e.tags],
})

const educationInput = (e: Education): EducationUpdate => ({
    id: e.id,
    school: e.school,
    degree: e.degree,
    fieldOfStudy: e.fieldOfStudy,
    gpa: e.gpa,
    description: e.description,
    startMonth: e.startMonth,
    endMonth: e.endMonth,
    graduated: e.graduated,
    tags: [...e.tags],
})

const certificationInput = (c: Certification): CertificationUpdate => ({
    id: c.id,
    name: c.name,
    issuer: c.issuer,
    credentialId: c.credentialId,
    url: c.url,
    description: c.description,
    issuedMonth: c.issuedMonth,
    expiresMonth: c.expiresMonth,
    tags: [...c.tags],
})

const awardInput = (a: Award): AwardUpdate => ({
    id: a.id,
    workExperienceId: a.workExperienceId,
    name: a.name,
    issuer: a.issuer,
    description: a.description,
    receivedMonth: a.receivedMonth,
    tags: [...a.tags],
})

// Usage leaves the import's adds out; `ai session started` with task resume-import counts the import.
const IMPORTED = true

/** Writes each checked row on its own, so one failure doesn't stop the rest. */
export async function saveResumeImport(review: ResumeReview): Promise<ResumeImportResult> {
    const userStore = useUserStore()
    const journalStore = useJournalStore()
    const companyStore = useCompanyStore()
    const failures: string[] = []
    let saved = 0

    async function attempt(what: string, write: () => Promise<unknown>, rows = 1) {
        try {
            await write()
            saved += rows
            return true
        } catch (err) {
            failures.push(
                t('composables.resumeImport.failure', { what, error: ipcErrorMessage(err) }),
            )
            return false
        }
    }

    const user = userStore.user
    const patch: UserPatch = {}
    for (const r of review.profile) if (r.checked) patch[r.field] = r.item
    const savedLinks = user?.links ?? []
    const checkedLinks = review.links.filter((r) => r.checked).map((r) => ({ ...r.item }))
    const links = checkedLinks.slice(0, Math.max(0, MAX_PROFILE_LINKS - savedLinks.length))
    for (const l of checkedLinks.slice(links.length)) {
        failures.push(
            t('composables.resumeImport.tooManyLinks', { url: l.url, max: MAX_PROFILE_LINKS }),
        )
    }
    if (links.length) patch.links = [...savedLinks, ...links]
    // The AI's notes are the whole merged text, so they replace rather than append.
    if (review.notes?.checked) patch.journalNotes = review.notes.value
    const profileRows = review.profile.filter((r) => r.checked).length + links.length

    const gone = () => {
        throw new Error(t('composables.resumeImport.gone'))
    }

    await undoBatch(async (record) => {
        if (Object.keys(patch).length) {
            await attempt(
                t('composables.resumeImport.profileAndNotes'),
                () => userStore.updateUser(patch, record),
                profileRows + (review.notes?.checked ? 1 : 0),
            )
        }

        /** Store updates have no undo, so this records one. It writes back only the
         *  import's fields that still hold the value this step left, over the row as it is
         *  then, so a later edit, to those or others, stays (sc-724, as `updateUser`). */
        async function writeUpdate<T extends object>(
            live: () => T | undefined,
            fields: Partial<T>,
            write: (input: T) => Promise<unknown>,
        ) {
            const keys = Object.keys(fields) as (keyof T)[]
            const pick = (row: T) =>
                Object.fromEntries(keys.map((key) => [key, row[key]])) as Partial<T>
            const now = live() ?? gone()
            const old = pick(now)
            await write({ ...now, ...fields })
            // What the store holds, not `fields`, so a value main normalized still counts as unmoved.
            const saved = live()
            const wrote = saved ? pick(saved) : fields
            const replay = (from: Partial<T>, to: Partial<T>) => async () => {
                const row = live()
                if (!row) return false
                const unmoved = unmovedFields(row, from, to)
                if (Object.keys(unmoved).length) await write({ ...row, ...unmoved })
                return true
            }
            record({ undo: replay(wrote, old), redo: replay(old, wrote) })
        }

        /** One saved item's checked changes, counted per field row. */
        async function saveUpdate<F extends object, T extends object>(
            r: UpdateRow<F>,
            live: () => T | undefined,
            write: (input: T) => Promise<unknown>,
            fields: (picked: Partial<F>) => Partial<T> = (picked) =>
                picked as unknown as Partial<T>,
        ) {
            if (!anyChecked(r)) return
            await attempt(
                quoted(r.update.label),
                () => writeUpdate(live, fields(checkedChanges(r)), write),
                r.changes.filter((c) => c.checked).length,
            )
        }

        /** The live row as its update channel takes it, or undefined once it's gone. */
        const inputOf = <M, I>(row: M | undefined, input: (row: M) => I) =>
            row ? input(row) : undefined

        const companies = new Map<string, string>()
        async function companyId(name: string | null, record: RecordUndo) {
            if (!name) return null
            const known = companies.get(name.toLowerCase())
            if (known) return known
            const id =
                findCompanyByName(companyStore.companies, name)?.id ??
                (await companyStore.createCompany(
                    {
                        name,
                        url: null,
                        phone: null,
                        description: null,
                        reviewsUrl: null,
                        reviewsRating: null,
                    },
                    record,
                    IMPORTED,
                ))
            companies.set(name.toLowerCase(), id)
            return id
        }

        async function createHighlight(
            workExperienceId: string | null,
            h: ResumeHighlightProposal,
            record: RecordUndo,
        ) {
            await attempt(quoted(h.title), () =>
                journalStore.createJournalEntry(
                    {
                        workExperienceId,
                        type: h.type,
                        title: h.title,
                        description: h.description,
                        startMonth: h.startMonth,
                        endMonth: h.endMonth,
                        keyMetrics: h.keyMetrics.map((m) => ({ ...m })),
                        tags: [...h.tags],
                    },
                    record,
                    IMPORTED,
                ),
            )
        }

        // An award points at the job made here, or the journal's own match.
        const jobIds = review.experiences.map((r) => (r.checked ? null : r.matchId))
        for (const [index, r] of review.experiences.entries()) {
            if (!r.checked) continue
            const job = r.item
            let id: string | null = null
            await attempt(quoted(job.title), async () => {
                id = await journalStore.createWorkExperience(
                    {
                        companyId: await companyId(job.companyName, record),
                        title: job.title,
                        description: job.description,
                        startMonth: job.startMonth,
                        endMonth: job.current ? null : job.endMonth,
                        tags: [...job.tags],
                    },
                    record,
                    IMPORTED,
                )
            })
            // A failed duplicate still has the journal's own job for its awards.
            jobIds[index] = id ?? r.matchId
            if (!id) continue
            for (const h of r.highlights) if (h.checked) await createHighlight(id, h.item, record)
        }

        for (const r of review.experienceUpdates) {
            const job = () => journalStore.workExperiences.find((e) => e.id === r.update.id)
            // A saved job has no current flag: no end month is what makes it current.
            await saveUpdate(
                r,
                () => inputOf(job(), jobInput),
                (input) => journalStore.updateWorkExperience(input),
                ({ current, ...fields }) => ({ ...fields, ...(current ? { endMonth: null } : {}) }),
            )
            for (const h of r.highlightUpdates) {
                await saveUpdate(
                    h,
                    () =>
                        inputOf(
                            job()?.entries.find((e) => e.id === h.update.id),
                            entryInput,
                        ),
                    (input) => journalStore.updateJournalEntry(input),
                )
            }
            for (const h of r.highlights) {
                if (h.checked) await createHighlight(r.update.id, h.item, record)
            }
        }

        for (const r of review.highlightUpdates) {
            await saveUpdate(
                r,
                () =>
                    inputOf(
                        journalStore.standaloneEntries.find((e) => e.id === r.update.id),
                        entryInput,
                    ),
                (input) => journalStore.updateJournalEntry(input),
            )
        }
        for (const h of review.highlights)
            if (h.checked) await createHighlight(null, h.item, record)

        for (const { item, checked } of review.education) {
            if (!checked) continue
            await attempt(quoted(item.school), () =>
                journalStore.createEducation({ ...item, tags: [...item.tags] }, record, IMPORTED),
            )
        }
        for (const r of review.educationUpdates) {
            await saveUpdate(
                r,
                () =>
                    inputOf(
                        journalStore.education.find((e) => e.id === r.update.id),
                        educationInput,
                    ),
                (input) => journalStore.updateEducation(input),
            )
        }
        for (const { item, checked } of review.certifications) {
            if (!checked) continue
            await attempt(quoted(item.name), () =>
                journalStore.createCertification(
                    { ...item, tags: [...item.tags] },
                    record,
                    IMPORTED,
                ),
            )
        }
        for (const r of review.certificationUpdates) {
            await saveUpdate(
                r,
                () =>
                    inputOf(
                        journalStore.certifications.find((c) => c.id === r.update.id),
                        certificationInput,
                    ),
                (input) => journalStore.updateCertification(input),
            )
        }
        for (const { item, checked } of review.awards) {
            if (!checked) continue
            const { experience, workExperienceId, ...award } = item
            await attempt(quoted(item.name), () =>
                journalStore.createAward(
                    {
                        ...award,
                        workExperienceId:
                            experience === null ? workExperienceId : (jobIds[experience] ?? null),
                        tags: [...item.tags],
                    },
                    record,
                    IMPORTED,
                ),
            )
        }
        for (const r of review.awardUpdates) {
            await saveUpdate(
                r,
                () =>
                    inputOf(
                        journalStore.awards.find((a) => a.id === r.update.id),
                        awardInput,
                    ),
                (input) => journalStore.updateAward(input),
            )
        }
        for (const { item, checked } of review.skills) {
            if (!checked) continue
            await attempt(quoted(item.name), () =>
                journalStore.createSkill(
                    { name: item.name, yearsOfExperience: item.years, note: null },
                    record,
                    IMPORTED,
                ),
            )
        }
    })
    return { saved, failures }
}
