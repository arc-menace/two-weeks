// The shape the event editor edits, and the conversions between it and the
// model. Separate from the component because both sides of the form need the
// type — the editor to take it, the timeline to build and save it — and
// `<script setup>` cannot export one.
import type { ApplicationTrackerStatus } from '../models'
import type { ResumeSentPick } from './resumeSent'
import {
    STATUS_KINDS,
    STATUS_KIND_LABELS,
    guessStatusKind,
    isStatusKind,
    type StatusKind,
} from '../shared/applicationStatus'
import { DEFAULT_EVENT_MINUTES } from '../shared/calendar'
import { asContactMethod } from '../shared/contactMethod'
import { formatNumber, t } from '../i18n'
import { option } from '../shared/labels'

/** Shaped for the inputs, so `eventTime` is `HH:MM` or '' for all day. */
export type StatusDraft = {
    status: string
    title: string
    icon: string | null
    color: string | null
    kind: StatusKind | null
    eventDate: string
    eventTime: string
    /** Minutes, as the duration select's value. Only saved with a time. */
    durationMinutes: string
    location: string
    /** A ContactMethod, as the select's value: '' is not recorded. */
    contactMethod: string
    completed: boolean | null
    /** Typed rather than picked; saving adds it to the user's options. */
    createStatus: boolean
    /** The resume an applied step went out with. Saved as a document link marked sent, not on the step. */
    resumeSent: ResumeSentPick | null
}

/** For a SelectField, whose value is a string: '' is no kind. Labels are getters, read in the UI's language. */
export const KIND_SELECT_OPTIONS: { readonly value: string; readonly label: string }[] = [
    option('', 'common.none'),
    ...STATUS_KINDS.map((kind) => ({
        value: kind,
        get label() {
            return STATUS_KIND_LABELS[kind]
        },
    })),
]

export function kindFromSelect(value: string): StatusKind | null {
    return isStatusKind(value) ? value : null
}

/** The fields a draft writes back. */
export type StatusDraftFields = Pick<
    ApplicationTrackerStatus,
    | 'status'
    | 'title'
    | 'icon'
    | 'color'
    | 'kind'
    | 'eventDate'
    | 'eventHasTime'
    | 'durationMinutes'
    | 'location'
    | 'contactMethod'
    | 'completed'
>

/** The duration select's choices, in minutes. */
const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240]

function durationLabel(minutes: number) {
    if (minutes < 60) return t('drafts.statusDraft.minutes', minutes)
    const hours = minutes / 60
    return t('drafts.statusDraft.hours', { count: formatNumber(hours) }, hours)
}

/** For a SelectField. A stored length not in the list joins it, so a save doesn't change it. */
export function durationOptions(current: string) {
    const minutes = Number(current)
    const list =
        Number.isInteger(minutes) && minutes > 0 && !DURATIONS.includes(minutes)
            ? [...DURATIONS, minutes].sort((a, b) => a - b)
            : DURATIONS
    return list.map((m) => ({ value: String(m), label: durationLabel(m) }))
}

/** `HH:MM` in the user's own timezone, like `toDateInputValue`. */
export function toTimeInputValue(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function parseTime(value: string): [number, number] | null {
    const match = /^(\d{2}):(\d{2})$/.exec(value)
    if (!match) return null
    const hours = Number(match[1])
    const minutes = Number(match[2])
    return hours < 24 && minutes < 60 ? [hours, minutes] : null
}

/**
 * A Date as `yyyy-mm-dd` in the user's own timezone. `toISOString()` is UTC, so
 * it hands back yesterday for anyone west of Greenwich after their local
 * evening — which is exactly when someone logs the interview they just had.
 */
export function toDateInputValue(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Parsed as local midnight rather than through `new Date('yyyy-mm-dd')`, which
 *  the spec reads as UTC and which puts the same day off by one. Empty means
 *  the user cleared the field — the timeline orders an undated step by when it
 *  was logged. */
export function fromDateInputValue(value: string, time = ''): Date | null {
    const [year, month, day] = value.split('-').map(Number)
    if (!year || !month || !day) return null
    const [hours, minutes] = parseTime(time) ?? [0, 0]
    return new Date(year, month - 1, day, hours, minutes)
}

/** A blank event, dated today, with no status picked yet. */
export function newStatusDraft(now: Date = new Date()): StatusDraft {
    return {
        status: '',
        title: '',
        icon: null,
        color: null,
        kind: null,
        eventDate: toDateInputValue(now),
        eventTime: '',
        durationMinutes: String(DEFAULT_EVENT_MINUTES),
        location: '',
        contactMethod: '',
        completed: null,
        createStatus: false,
        resumeSent: null,
    }
}

/** `resumeSent` comes from the application's links, which the step doesn't carry. */
export function draftOf(
    status: ApplicationTrackerStatus,
    resumeSent: ResumeSentPick | null = null,
): StatusDraft {
    return {
        status: status.status,
        title: status.title ?? '',
        icon: status.icon,
        color: status.color,
        kind: status.kind,
        eventDate: status.eventDate ? toDateInputValue(status.eventDate) : '',
        eventTime:
            status.eventDate && status.eventHasTime ? toTimeInputValue(status.eventDate) : '',
        durationMinutes: String(status.durationMinutes ?? DEFAULT_EVENT_MINUTES),
        location: status.location ?? '',
        contactMethod: status.contactMethod ?? '',
        completed: status.completed,
        createStatus: false,
        resumeSent,
    }
}

/** A time without a date is dropped, as is a duration without a time. */
export function draftFields(draft: StatusDraft): StatusDraftFields {
    const eventDate = fromDateInputValue(draft.eventDate, draft.eventTime)
    const eventHasTime = eventDate !== null && parseTime(draft.eventTime) !== null
    const minutes = Number(draft.durationMinutes)
    return {
        status: draft.status.trim(),
        title: draft.title.trim() || null,
        icon: draft.icon,
        color: draft.color,
        kind: draft.kind,
        eventDate,
        eventHasTime,
        durationMinutes: eventHasTime && Number.isInteger(minutes) && minutes > 0 ? minutes : null,
        location: draft.location.trim() || null,
        contactMethod: asContactMethod(draft.contactMethod),
        completed: draft.completed,
    }
}

/**
 * The kind select's value after the name changes: the new name's guess while
 * the select still holds the old name's guess, else whatever the user picked.
 */
export function followNameKind(kind: string, previousName: string, name: string): string {
    return kind === (guessStatusKind(previousName) ?? '') ? (guessStatusKind(name) ?? '') : kind
}
