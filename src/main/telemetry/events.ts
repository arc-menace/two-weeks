// An allowlist, so a field or value added at a call site can't leave unless it's declared here too.
import { getDomain } from 'tldts'
import { scrubText } from './scrub'
import { AI_PROMPT_TASKS, type AiPromptTaskId } from '../../shared/aiPrompts'
import { SUPPORTED_LOCALES } from '../../i18n/messages'
import { STATUS_KINDS } from '../../shared/applicationStatus'
import { JOB_SEARCH_ACTIVITY_KINDS } from '../../shared/jobSearchActivity'

/** Free text, scrubbed and capped: a listing's domain or a channel group, never user content. */
const TEXT = 'text'
type FieldSpec = readonly string[] | typeof TEXT

// Ranges are labelled by their low end, which `bucket` reads, so a label and its bounds can't disagree.
export const COUNT = ['1', '2-5', '6-20', '21+'] as const
/** The registry's ids; `other` is a provider the list missed, such as a test's stand-in. */
export const PROVIDER = ['claude', 'codex', 'antigravity', 'copilot', 'local', 'other'] as const
export const DOCUMENT_KIND = ['resume', 'cover-letter'] as const
export const OUTCOME = ['done', 'stopped', 'failed'] as const
export const ORIGIN = ['app', 'cli', 'mcp'] as const
/** A step's kind as the app stores it; `other` is a step with none ("Coffee chat"). */
export const STEP_KIND = [...STATUS_KINDS, 'other'] as const
/** Each setting's value as sent: an enum per setting, a range where the setting is a number. */
export const SETTINGS = [
    'ai-features',
    'ai-provider',
    'theme',
    'language',
    'auto-complete',
    'autosave',
    'goal',
    'ghosting',
    'auto-update',
] as const
/** The application goal's count, and the days before ghosting, as `setting changed` sends them. */
export const GOAL_RANGE = ['1-5', '6-10', '11+'] as const
export const GHOSTING_RANGE = ['1-14', '15-30', '31+'] as const
export const SETTING_VALUE = [
    'on',
    'off',
    ...PROVIDER,
    'light',
    'dark',
    'system',
    ...SUPPORTED_LOCALES,
    'none',
    ...GOAL_RANGE,
    ...GHOSTING_RANGE,
] as const
const YES_NO = ['yes', 'no'] as const

const AI_TASK: readonly AiPromptTaskId[] = AI_PROMPT_TASKS.map((task) => task.id)

export const INTERVIEW_ANSWERS = ['0', '1-3', '4-10', '11+'] as const

/** Each event's fields and the values each may take. `origin` is on every event, set by `track`. */
export const USAGE_EVENTS = {
    /** One per install a calendar month (`activeMonth.ts`), so counting it counts monthly users. */
    'active-this-month': {},
    'ai session started': { task: AI_TASK, provider: PROVIDER },
    'ai session failed': {
        task: AI_TASK,
        provider: PROVIDER,
        reason: ['signed-out', 'stalled', 'canary-dropped', 'other'],
    },
    'ai sign in': { provider: PROVIDER, outcome: ['success', 'failed', 'cancelled'] },
    'setting changed': {
        setting: SETTINGS,
        value: SETTING_VALUE,
        during: ['onboarding', 'later'],
    },
    'update checked': {
        source: ['auto', 'manual'],
        result: ['available', 'upToDate', 'failed'],
    },
    'update installed': {},
    'cli used': { group: TEXT },
    'onboarding finished': { ai: ['on', 'off'], language: SUPPORTED_LOCALES },
    'activity logged': { type: JOB_SEARCH_ACTIVITY_KINDS },
    'work report saved': { activities: ['0', '1-5', '6-20', '21+'], weeks: ['1', '2-4', '5+'] },
    'events exported': { count: COUNT },
    /** Which boards are worth a parser (sc-87). */
    'listing added': {
        board: TEXT,
        start: ['saved', 'applied'],
        has_pay: YES_NO,
        has_company: YES_NO,
    },
    'listing read': { with: ['parser', 'ai'], result: ['ok', 'failed', 'rate_limited'] },
    'applications imported': {
        count: ['1-5', '6-20', '21-100', '101+'],
        failed: ['none', 'some'],
        ai_rewrite: YES_NO,
        read_listings: YES_NO,
    },
    'step added': { kind: STEP_KIND, source: ['user', 'auto'] },
    'step completed': { kind: STEP_KIND },
    'step pay attached': { kind: ['offer', 'counter', 'accepted'] },
    'job search finished': { days: ['0-30', '31-90', '91-180', '181+'], accepted_offer: YES_NO },
    'calendar added': { result: ['opened', 'saved'] },
    'application favorited': { kind: STEP_KIND },
    'application deleted': { age: ['same_day', 'week', 'month', 'older'], stage: STEP_KIND },
    'person linked': {
        created_contact: YES_NO,
        role: ['recruiter', 'hiring-manager', 'interviewer', 'referrer', 'other', 'none'],
    },
    'pro or con added': { side: ['pro', 'con'] },
    'document linked': { kind: DOCUMENT_KIND, how: ['new', 'attach', 'pick', 'tailor_ai'] },
    'document marked sent': { kind: DOCUMENT_KIND, source: ['link', 'applied_step'] },
    'question added': { answered: YES_NO },
    'company added': { has_website: YES_NO },
    'company deleted': { applications: ['none', 'moved', 'left'] },
    'company research ended': {
        outcome: ['ready', 'failed', 'cancelled'],
        batch: ['1', '2-5', '6+'],
    },
    'company research reviewed': { result: ['saved', 'discarded'], kept: ['none', 'some', 'all'] },
    'company logo set': { source: ['lookup', 'file', 'dropped', 'removed'] },
    'journal item added': {
        section: [
            'experience',
            'highlight',
            'outside_work',
            'education',
            'certification',
            'award',
            'skill',
            'reference',
        ],
    },
    'interview ended': {
        kind: ['job', 'outsideWork', 'education', 'award'],
        outcome: ['saved', 'discarded'],
        answers: INTERVIEW_ANSWERS,
    },
    'document created': {
        kind: DOCUMENT_KIND,
        source: ['starter', 'template', 'copy', 'application', 'ai-build', 'attached'],
    },
    /** One per document a launch, sent at quit (`sendDocumentEdits`). */
    'document edited': { how: ['hand', 'ai', 'both'] },
    'document exported': {
        format: ['pdf', 'package'],
        route: ['save-dialog', 'drag', 'cli'],
    },
    'template changed': { action: ['make', 'make-default', 'remove'], kind: DOCUMENT_KIND },
    'template imported': { result: ['installed', 'refused'] },
    'style replaced': { kind: DOCUMENT_KIND },
    'document restored': { from: ['version', 'deleted'] },
    'ai resume build': {
        outcome: OUTCOME,
        job: ['none', 'pasted', 'application'],
        // `unknown` when nothing rendered the draft (the outcome alone isn't a page count).
        pages: ['unknown', '1', '2', '3+'],
    },
    'claim check run': {
        outcome: OUTCOME,
        // `unknown` for a check that didn't finish, rather than none flagged.
        flagged: ['unknown', '0', '1-2', '3+'],
        from: ['button', 'tailor'],
    },
    'style editor used': { mode: ['form', 'file'], kind: DOCUMENT_KIND },
    'ghosted by sweep': { count: ['1', '2-5', '6+'] },
} as const satisfies Record<string, Record<string, FieldSpec>>

export type UsageEventName = keyof typeof USAGE_EVENTS
type Fields<E extends UsageEventName> = (typeof USAGE_EVENTS)[E]
/** Each field's value typed to its enum, so a call site can't send a value the event didn't declare. */
export type UsageProps<E extends UsageEventName> = {
    -readonly [F in keyof Fields<E>]: Fields<E>[F] extends readonly (infer V)[] ? V : string
}
export type UsageOrigin = (typeof ORIGIN)[number]
export type SentProps = Record<string, string>

const MAX_TEXT = 100

/** Anything undeclared, not text, or outside its field's enum is dropped rather than refused. */
export function scrubProps(name: UsageEventName, props: Record<string, unknown>): SentProps {
    const out: SentProps = {}
    const fields: Record<string, FieldSpec> = USAGE_EVENTS[name]
    for (const [field, spec] of Object.entries(fields)) {
        const value = props[field]
        if (typeof value !== 'string') continue
        if (spec === TEXT) out[field] = scrubText(value).slice(0, MAX_TEXT)
        else if (spec.includes(value)) out[field] = value
    }
    return out
}

/**
 * The range `n` falls in, from labels like `['0', '1-5', '6+']`: the last whose low end is at
 * most `n`. Null below the first, which a caller treats as nothing to send. A label with no
 * number (`unknown`) is never picked.
 */
export function bucket<L extends string>(n: number, labels: readonly L[]): L | null {
    let found: L | null = null
    for (const label of labels) {
        if (Number.parseInt(label, 10) <= n) found = label
    }
    return found
}

export const usageProvider = (id: string): (typeof PROVIDER)[number] =>
    (PROVIDER as readonly string[]).includes(id) ? (id as (typeof PROVIDER)[number]) : 'other'

export const yesNo = (value: unknown): 'yes' | 'no' => (value ? 'yes' : 'no')

/** Domain only, so ATS subdomains (`acme.greenhouse.io`) collapse and no path or query leaves. */
export function listingBoard(url: string | null): string {
    if (!url?.trim()) return 'none'
    // `other` is an address with no public domain: an IP or localhost.
    return getDomain(url.trim())?.toLowerCase() ?? 'other'
}
