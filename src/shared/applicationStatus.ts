// The rules a timeline step follows, in one place: whether a step counts as
// done, and the colors a status may be painted with.
//
// Same import rules as ipcContract.ts — no electron, no node, no drizzle — so
// the schema's CHECK-free validation, the handlers, and the renderer all agree
// about what a valid value is.
import type {
    ApplicationTracker,
    ApplicationTrackerStatus,
    ApplicationTrackerStatusUpdate,
} from '../models'
import { t, type Message } from '../i18n'
import { contrastRatio } from './contrast'
import { labelMap } from './labels'
import { LIGHT_COLORS } from './themeColors'
import { compareKeys } from './orderKey'

/** The palette the status editor offers. Hex rather than theme token names:
 *  the value is stored in the database and rendered as a raw color on the
 *  timeline, so it has to mean the same thing in both themes and in a future
 *  export. Each holds a white icon at 4.5:1; dark mode draws them lighter
 *  (composables/statusColor.ts). Each has a name too, as a swatch is only a
 *  color to a screen reader. */
export const STATUS_PALETTE = [
    // Brand teal (--color-primary), the default.
    {
        hex: '#007b67',
        get name() {
            return t('shared.applicationStatus.colors.teal')
        },
    },
    {
        hex: '#2b72e5',
        get name() {
            return t('shared.applicationStatus.colors.blue')
        },
    },
    {
        hex: '#8757f1',
        get name() {
            return t('shared.applicationStatus.colors.violet')
        },
    },
    {
        hex: '#d63187',
        get name() {
            return t('shared.applicationStatus.colors.pink')
        },
    },
    // The app's warning.
    {
        hex: '#a8630a',
        get name() {
            return t('shared.applicationStatus.colors.amber')
        },
    },
    {
        hex: '#00883a',
        get name() {
            return t('shared.applicationStatus.colors.green')
        },
    },
    // A brick red near the app's danger; saved status events carry this hex, so it stays put.
    {
        hex: '#c0453a',
        get name() {
            return t('shared.applicationStatus.colors.red')
        },
    },
    // For steps that are just bookkeeping.
    {
        hex: '#5c6663',
        get name() {
            return t('shared.applicationStatus.colors.slate')
        },
    },
] as const

export const STATUS_COLORS = STATUS_PALETTE.map((c) => c.hex)

export const DEFAULT_STATUS_COLOR = STATUS_PALETTE[0].hex

/** Rejects anything that is not a `#rrggbb` literal. Stored colors are written
 *  straight into a style attribute, so this is also what keeps a payload from
 *  putting arbitrary CSS there. */
export function isValidStatusColor(color: string): boolean {
    return /^#[0-9a-fA-F]{6}$/.test(color)
}

/** The light theme's ink. */
export const ICON_INK = LIGHT_COLORS.ink

/** White or ink, whichever stands out more on `color`; only a light hex set through the CLI gets ink. */
export function iconColorOn(color: string): string | null {
    if (!isValidStatusColor(color)) return null
    return contrastRatio('#ffffff', color) >= contrastRatio(ICON_INK, color) ? '#ffffff' : ICON_INK
}

/** An icon name is a file basename under assets/icons. The renderer resolves it
 *  against what is actually vendored (see composables/icons.ts) and falls back
 *  to a dot when it misses, so this only has to exclude values that could be
 *  read as a path. */
export function isValidIconName(icon: string): boolean {
    return /^[a-z0-9-]{1,64}$/.test(icon)
}

/**
 * What a status means, stored so the stats and ghosting never read meaning out
 * of free text. Null is a step that is none of these ("Coffee chat").
 */
export const STATUS_KINDS = [
    'saved',
    'applied',
    'interview',
    'offer',
    'counter',
    'followUp',
    'accepted',
    'rejected',
    'withdrawn',
    'ghosted',
] as const

export type StatusKind = (typeof STATUS_KINDS)[number]

export const STATUS_KIND_LABELS = labelMap<StatusKind>({
    saved: 'shared.applicationStatus.kinds.saved',
    applied: 'shared.applicationStatus.kinds.applied',
    interview: 'shared.applicationStatus.kinds.interview',
    offer: 'shared.applicationStatus.kinds.offer',
    counter: 'shared.applicationStatus.kinds.counter',
    followUp: 'shared.applicationStatus.kinds.followUp',
    accepted: 'shared.applicationStatus.kinds.accepted',
    rejected: 'shared.applicationStatus.kinds.rejected',
    withdrawn: 'shared.applicationStatus.kinds.withdrawn',
    ghosted: 'shared.applicationStatus.kinds.ghosted',
})

/**
 * Where an application stands when its current step is of a kind: not sent
 * yet, waiting on the company, waiting on the user, or over.
 */
export type StatusPhase = 'unsent' | 'waiting' | 'yours' | 'over'

type KindMeaning = {
    /** Null for a step that says nothing about where it stands, like a step of no kind. */
    phase: StatusPhase | null
    /** The step shows the company answered. Accepted does, since an offer came first. */
    answered: boolean
    /** The company ended it, without the user's say. */
    endedByCompany: boolean
    /** False when the step only chases the one before it, so that one stays current. */
    current: boolean
}

/** Every grouping of kinds reads from here, so the stats, ghosting, filters and
 *  the resume navigator agree on what a kind means. */
const KIND_MEANINGS: Record<StatusKind, KindMeaning> = {
    saved: { phase: 'unsent', answered: false, endedByCompany: false, current: true },
    applied: { phase: 'waiting', answered: false, endedByCompany: false, current: true },
    interview: { phase: 'waiting', answered: true, endedByCompany: false, current: true },
    offer: { phase: 'yours', answered: true, endedByCompany: false, current: true },
    // The user answered the offer, so the company owes the reply.
    counter: { phase: 'waiting', answered: false, endedByCompany: false, current: true },
    // The user chasing a reply: the application still stands where the chased step left it.
    followUp: { phase: null, answered: false, endedByCompany: false, current: false },
    accepted: { phase: 'over', answered: true, endedByCompany: false, current: true },
    rejected: { phase: 'over', answered: true, endedByCompany: true, current: true },
    withdrawn: { phase: 'over', answered: false, endedByCompany: false, current: true },
    ghosted: { phase: 'over', answered: false, endedByCompany: true, current: true },
}

/** Null for a step of no kind ("Coffee chat") or a follow-up, which say nothing about the phase. */
export function statusPhase(kind: StatusKind | null): StatusPhase | null {
    return kind === null ? null : KIND_MEANINGS[kind].phase
}

/** Whether a step of this kind can be the application's current one (see `currentStatus`). */
export const canBeCurrent = (kind: StatusKind | null) =>
    kind === null || KIND_MEANINGS[kind].current

/** The application is over: accepted, rejected, withdrawn or ghosted. */
export const isClosed = (kind: StatusKind | null) => statusPhase(kind) === 'over'

/** The application went out: any kind past Saved. */
export const wentOut = (kind: StatusKind | null) => {
    const phase = statusPhase(kind)
    return phase !== null && phase !== 'unsent'
}

/** Sent and not over: waiting on the company or the user. A closed step proves
 *  nothing went out, since a withdrawal or rejection can come before applying. */
export const inFlight = (kind: StatusKind | null) => {
    const phase = statusPhase(kind)
    return phase === 'waiting' || phase === 'yours'
}

/** The ball is in the user's court: an offer to answer. */
export const awaitsUser = (kind: StatusKind | null) => statusPhase(kind) === 'yours'

/** A step the company took, for the response stats. Ghosted and withdrawn are not replies. */
export const isResponse = (kind: StatusKind | null) => kind !== null && KIND_MEANINGS[kind].answered

/** Rejected or ghosted: the endings the applications list hides by default. */
export const endedByCompany = (kind: StatusKind | null) =>
    kind !== null && KIND_MEANINGS[kind].endedByCompany

export function isStatusKind(value: unknown): value is StatusKind {
    return (STATUS_KINDS as readonly unknown[]).includes(value)
}

// First match wins, so "Offer Accepted" is accepted and "Counteroffer" a counter, not an offer.
const KIND_WORDS: readonly [StatusKind, RegExp][] = [
    ['accepted', /\baccept(ed)?\b/],
    ['rejected', /\breject(ed|ion)?\b/],
    ['withdrawn', /\bwithdr(aw|awn|ew)\b/],
    ['ghosted', /\bghost(ed)?\b/],
    ['counter', /\bcounter(ed|offers?)?\b/],
    ['offer', /\boffers?\b/],
    // After outcomes so "Followed up - rejected" still ends it; before interview for "Followed up on interview"
    ['followUp', /\bfollowed[- ]?up\b/],
    ['interview', /interview|\bscreen(ing)?\b|\bonsite\b|\bassessment\b/],
    ['applied', /\bappl(ied|ication)\b/],
    ['saved', /\bsaved?\b/],
]
const NEGATED = /\b(not|no|never|didn't|haven't|hasn't)\b/

/**
 * A starting kind for a status the user is naming, so "Phone screen" picks
 * interview without a trip to the select. Only a suggestion: what is stored is
 * whatever the select says on save, and nothing reads meaning from the text.
 */
export function guessStatusKind(name: string): StatusKind | null {
    const text = name.trim().toLowerCase()
    if (!text) return null
    // The app's own names for the kinds, in the user's language; the words below are English
    const named =
        DEFAULT_STATUS_OPTIONS.find((o) => o.status.toLowerCase() === text)?.kind ??
        STATUS_KINDS.find((kind) => STATUS_KIND_LABELS[kind].toLowerCase() === text)
    if (named) return named
    if (NEGATED.test(text)) return null
    return KIND_WORDS.find(([, words]) => words.test(text))?.[0] ?? null
}

/** Pay belongs to offers, counters and accepted terms; on an interview it means nothing. */
export const PAY_KINDS: readonly StatusKind[] = ['offer', 'counter', 'accepted']

export function canCarryPay(kind: StatusKind | null): boolean {
    return kind !== null && PAY_KINDS.includes(kind)
}

/** Names PAY_KINDS' labels in its text: one whole sentence, so a translation can inflect them. */
export const PAY_KIND_ERROR: Message = { key: 'shared.applicationStatus.payKindError' }

/** The subset of a status step this module needs. Kept structural so both the
 *  model and a draft in the editor satisfy it. */
export type CompletableStatus = {
    /** An explicit choice by the user. Null means they have not made one, and
     *  the auto rule below decides. */
    completed: boolean | null
    eventDate: Date | null
    eventHasTime: boolean
    /** When the date was last set to its day; falls back to `objectCreated`. */
    eventDateSetAt?: Date | null
    objectCreated: Date
}

/**
 * Whether a step reads as done.
 *
 * An explicit `completed` always wins, which is what makes clicking a step
 * stick even when the auto rule would say otherwise — a phone screen that was
 * scheduled for Tuesday and never happened stays open because the user said so.
 * With no explicit choice, `autoComplete` is the user's standing instruction
 * that a step whose time has passed is done; with it off, only clicking marks
 * anything. When that time is: `statusEndsAt`, and docs/applications.md for why.
 */
export function isStatusComplete(
    status: CompletableStatus,
    autoComplete: boolean,
    now: Date = new Date(),
): boolean {
    if (status.completed !== null) return status.completed
    if (!autoComplete || !status.eventDate) return false
    return statusEndsAt(status, status.eventDate) <= now.getTime()
}

/** When it's over: an untimed step dated ahead lasts its whole day, so today's interview stays upcoming. */
function statusEndsAt(status: CompletableStatus, eventDate: Date): number {
    const setAt = status.eventDateSetAt ?? status.objectCreated
    const loggedAhead = dayOf(setAt) < dayOf(eventDate)
    if (status.eventHasTime || !loggedAhead) return eventDate.getTime()
    const d = eventDate
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime()
}

/**
 * A step's place in time, for the stats and the pay summary. A step with no
 * date counts as when it was logged, the only thing known about it. The
 * timeline itself draws in `position` order (`compareStatuses`).
 */
export function statusSortKey(status: { eventDate: Date | null; objectCreated: Date }): number {
    return (status.eventDate ?? status.objectCreated).getTime()
}

export type Positioned = { id: string; position: string }
type Dated = { eventDate: Date | null }

/** Timeline order: the stored key, then the id, since two devices inserting at one spot write equal keys. */
export function compareStatuses(a: Positioned, b: Positioned): number {
    return compareKeys(a.position, b.position) || compareKeys(a.id, b.id)
}

/** Local calendar day, so two steps on the same date compare equal whatever their times. */
function dayOf(date: Date) {
    return date.getFullYear() * 10_000 + date.getMonth() * 100 + date.getDate()
}

export function sameDay(a: Date, b: Date): boolean {
    return dayOf(a) === dayOf(b)
}

/**
 * Where a step dated `date` goes in `ordered` (timeline order, without it): just
 * before the first step dated a later day. So it lands after every step on its
 * own day, which makes creation order the default within a day.
 */
export function dateSlot(ordered: readonly Dated[], date: Date): number {
    const day = dayOf(date)
    const later = ordered.findIndex((s) => s.eventDate !== null && dayOf(s.eventDate) > day)
    return later === -1 ? ordered.length : later
}

/** Where a new step goes: by its date, or last when it has none. */
export function newStepSlot(ordered: readonly Dated[], date: Date | null): number {
    return date ? dateSlot(ordered, date) : ordered.length
}

/**
 * Whether putting `moving` at `slot` in `ordered` (timeline order, without it)
 * keeps dated steps in date order. Undated and same-day steps move freely; a
 * dated step dropped past one on another day has to lose its date.
 */
export function slotKeepsDateOrder(
    ordered: readonly Dated[],
    moving: Dated,
    slot: number,
): boolean {
    if (!moving.eventDate) return true
    const day = dayOf(moving.eventDate)
    return (
        ordered.slice(0, slot).every((s) => !s.eventDate || dayOf(s.eventDate) <= day) &&
        ordered.slice(slot).every((s) => !s.eventDate || dayOf(s.eventDate) >= day)
    )
}

/** The last step in timeline order that reads as done, passing over follow-ups. */
export function currentStatus<
    T extends CompletableStatus & Positioned & { kind: StatusKind | null },
>(statuses: readonly T[], autoComplete: boolean, now: Date): T | null {
    // One pass for the latest, not a sorted copy: the list and board ask this of every application on each change.
    let current: T | null = null
    for (const s of statuses) {
        if (current && compareStatuses(s, current) < 0) continue
        if (canBeCurrent(s.kind) && isStatusComplete(s, autoComplete, now)) current = s
    }
    return current
}

/** Open until the current step is one that ends it. */
export function isApplicationOpen(
    statuses: readonly (CompletableStatus & Positioned & { kind: StatusKind | null })[],
    autoComplete: boolean,
    now: Date,
): boolean {
    return !isClosed(currentStatus(statuses, autoComplete, now)?.kind ?? null)
}

/** True when a write turns a step into a done `accepted` one: a new step
 *  (`before` undefined), or one that wasn't a done `accepted` step before. */
export function acceptsOffer(
    before: (CompletableStatus & { kind: StatusKind | null }) | undefined,
    after: CompletableStatus & { kind: StatusKind | null },
    autoComplete: boolean,
    now: Date,
): boolean {
    const accepted = (s: CompletableStatus & { kind: StatusKind | null }) =>
        s.kind === 'accepted' && isStatusComplete(s, autoComplete, now)
    return accepted(after) && !(before && accepted(before))
}

/** A day: anything longer belongs on the calendar as more than one event. */
export const MAX_EVENT_DURATION_MINUTES = 24 * 60

export function isValidEventDuration(minutes: unknown): minutes is number {
    return (
        typeof minutes === 'number' &&
        Number.isInteger(minutes) &&
        minutes >= 1 &&
        minutes <= MAX_EVENT_DURATION_MINUTES
    )
}

/** A step in the shape `updateApplicationTrackerStatus` takes. Enumerated, not
 *  spread, like `jobListingUpdateOf`. */
export function statusUpdateOf(status: ApplicationTrackerStatus): ApplicationTrackerStatusUpdate {
    return {
        id: status.id,
        status: status.status,
        title: status.title,
        eventDate: status.eventDate,
        eventHasTime: status.eventHasTime,
        durationMinutes: status.durationMinutes,
        location: status.location,
        contactMethod: status.contactMethod,
        completed: status.completed,
        icon: status.icon,
        color: status.color,
        kind: status.kind,
        compensationId: status.compensation?.id ?? null,
        compensationFromCompany: status.compensationFromCompany,
    }
}

/** The step every new application starts with (see `CreateApplication`). */
export const SAVED_STATUS = {
    get status() {
        return t('shared.applicationStatus.defaults.saved')
    },
    icon: 'bookmark',
    color: null,
    kind: 'saved',
} as const

/** The step an application added as applied gets when the user has no "applied" option. */
export const APPLIED_STATUS = {
    get status() {
        return t('shared.applicationStatus.defaults.applied')
    },
    icon: 'check',
    color: '#00883a',
    kind: 'applied',
} as const

/** The step the ghost sweep writes when the user has no "ghosted" option. */
export const GHOSTED_STATUS = {
    get status() {
        return t('shared.applicationStatus.defaults.ghosted')
    },
    icon: 'ghost',
    color: '#5c6663',
    kind: 'ghosted',
} as const

/** The step Home's "Followed up" logs when the user has no "followUp" option. */
export const FOLLOWED_UP_STATUS = {
    get status() {
        return t('shared.applicationStatus.defaults.followedUp')
    },
    icon: 'reply',
    color: '#5c6663',
    kind: 'followUp',
} as const

type DefaultStatus = {
    readonly status: string
    icon: string
    color: string | null
    kind: StatusKind | null
}

/**
 * The statuses a new user starts with, by role. Worded when read, so whoever writes one stores it in
 * the language of that moment; it is the user's data from then on (docs/i18n.md).
 */
export const DEFAULT_STATUSES = {
    saved: SAVED_STATUS,
    applied: APPLIED_STATUS,
    screening: {
        get status() {
            return t('shared.applicationStatus.defaults.screening')
        },
        icon: 'phone',
        color: '#2b72e5',
        kind: 'interview',
    },
    interview: {
        get status() {
            return t('shared.applicationStatus.defaults.interview')
        },
        icon: 'user-tie',
        color: '#2b72e5',
        kind: 'interview',
    },
    followedUp: FOLLOWED_UP_STATUS,
    offerReceived: {
        get status() {
            return t('shared.applicationStatus.defaults.offerReceived')
        },
        icon: 'rocket',
        color: '#8757f1',
        kind: 'offer',
    },
    counteroffer: {
        get status() {
            return t('shared.applicationStatus.defaults.counteroffer')
        },
        icon: 'comments-dollar',
        color: '#a8630a',
        kind: 'counter',
    },
    offerAccepted: {
        get status() {
            return t('shared.applicationStatus.defaults.offerAccepted')
        },
        icon: 'handshake',
        color: DEFAULT_STATUS_COLOR,
        kind: 'accepted',
    },
    ghosted: GHOSTED_STATUS,
    rejected: {
        get status() {
            return t('shared.applicationStatus.defaults.rejected')
        },
        icon: 'xmark',
        color: '#c0453a',
        kind: 'rejected',
    },
    withdrawn: {
        get status() {
            return t('shared.applicationStatus.defaults.withdrawn')
        },
        icon: 'person-walking-arrow-right',
        color: '#5c6663',
        kind: 'withdrawn',
    },
} satisfies Record<string, DefaultStatus>

/**
 * The list a brand-new user starts with, written when the user row is created
 * (see `createSingletonRows`) and again by "Reset to defaults" in Settings. Defaults
 * rather than a fixed vocabulary: every one can be renamed, recolored or
 * deleted, and the "Add event" popup takes free text regardless.
 *
 * Array order is picker order (the handler gives each a key in turn) — roughly the order a hire happens
 * in, with the endings last.
 */
export const DEFAULT_STATUS_OPTIONS: readonly DefaultStatus[] = [
    DEFAULT_STATUSES.saved,
    DEFAULT_STATUSES.applied,
    DEFAULT_STATUSES.screening,
    DEFAULT_STATUSES.interview,
    DEFAULT_STATUSES.followedUp,
    DEFAULT_STATUSES.offerReceived,
    DEFAULT_STATUSES.counteroffer,
    DEFAULT_STATUSES.offerAccepted,
    DEFAULT_STATUSES.ghosted,
    DEFAULT_STATUSES.rejected,
    DEFAULT_STATUSES.withdrawn,
]

/** The newest write to the tracker, its listing, its pay or its steps. A deleted
 *  step leaves no trace, so removing one doesn't count. Steps carry no stamps, so
 *  main dates them (`stepsUpdated`); the listing is dated here, as its re-read
 *  doesn't bring the tracker. */
export function lastUpdated(tracker: ApplicationTracker): number {
    const { jobListing } = tracker
    let latest = tracker.stepsUpdated?.getTime() ?? 0
    for (const row of [tracker, jobListing, jobListing.compensation]) {
        if (!row) continue
        latest = Math.max(latest, (row.objectUpdated ?? row.objectCreated).getTime())
    }
    return latest
}
