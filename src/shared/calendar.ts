// No electron or node imports (like ipcContract.ts), so main and the renderer build the same event (sc-390).
// The event's title and details are for the user's own calendar, so they're in the app's language.

import { t, type Message } from '../i18n'
import type { ApplicationContact } from '../models/applicationContactModels'
import type { ApplicationTrackerStatus } from '../models/applicationTrackerStatusModels'
import { contactFullName, type Contact } from '../models/contactModels'
import type { JobListing } from '../models/jobListingModels'
import { toSiteUrl } from './externalLink'
import { labelMap } from './labels'

export const CALENDAR_TARGETS = ['ics', 'google', 'outlook', 'office365', 'custom'] as const
export type CalendarTarget = (typeof CALENDAR_TARGETS)[number]
export const DEFAULT_CALENDAR_TARGET: CalendarTarget = 'ics'

export const CALENDAR_TARGET_LABELS = labelMap<CalendarTarget>({
    ics: 'shared.calendar.targets.ics',
    google: 'shared.calendar.targets.google',
    outlook: 'shared.calendar.targets.outlook',
    office365: 'shared.calendar.targets.office365',
    custom: 'shared.calendar.targets.custom',
})

export function isCalendarTarget(value: unknown): value is CalendarTarget {
    return CALENDAR_TARGETS.includes(value as CalendarTarget)
}

/** A timed event with no duration of its own exports as this long. */
export const DEFAULT_EVENT_MINUTES = 60

export interface CalendarEvent {
    /** Stable per step, so a client that honors it updates instead of duplicating. */
    uid: string
    /** Rises whenever the step was edited. */
    sequence: number
    title: string
    details: string
    location: string | null
    /** The listing, when it has one. */
    url: string | null
    allDay: boolean
    start: Date
    /** Exclusive: the next day's midnight for an all-day event. */
    end: Date
}

export interface CalendarEventSource {
    status: Pick<
        ApplicationTrackerStatus,
        | 'id'
        | 'status'
        | 'title'
        | 'eventDate'
        | 'eventHasTime'
        | 'durationMinutes'
        | 'location'
        | 'objectCreated'
    > & {
        /** For `SEQUENCE`, which only the .ics main builds uses; the tracker read leaves it out (sc-731). */
        objectUpdated?: Date | null
    }
    jobTitle: string
    companyName: string | null
    listingUrl: string | null
    contacts: { name: string; role: string | null; email: string | null; phone: string | null }[]
}

/** "Interview: Engineer at Acme". */
export function calendarTitle(name: string, jobTitle: string, companyName: string | null) {
    const job = jobTitle.trim()
    const company = companyName?.trim() || null
    if (job && company) return t('shared.calendar.titleJobAtCompany', { name, job, company })
    if (job) return t('shared.calendar.titleJob', { name, job })
    return company ? t('shared.calendar.titleAtCompany', { name, company }) : name
}

function detailsOf(source: CalendarEventSource, name: string) {
    const lines: string[] = []
    if (name !== source.status.status)
        lines.push(t('shared.calendar.details.status', { status: source.status.status }))
    if (source.listingUrl)
        lines.push(t('shared.calendar.details.listing', { url: source.listingUrl }))
    if (source.contacts.length) {
        if (lines.length) lines.push('')
        lines.push(t('shared.calendar.details.contacts'))
        for (const c of source.contacts) {
            const name = c.role ? `${c.name} (${c.role})` : c.name
            lines.push(`- ${[name, c.email, c.phone].filter(Boolean).join(', ')}`)
        }
    }
    return lines.join('\n')
}

/** Null when the step has no date. */
export function calendarEventOf(source: CalendarEventSource): CalendarEvent | null {
    const { status } = source
    if (!status.eventDate) return null
    const name = status.title?.trim() || status.status
    const allDay = !status.eventHasTime
    const day = status.eventDate
    const start = allDay ? new Date(day.getFullYear(), day.getMonth(), day.getDate()) : day
    const end = allDay
        ? new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)
        : new Date(start.getTime() + (status.durationMinutes ?? DEFAULT_EVENT_MINUTES) * 60_000)
    const edited = status.objectUpdated ?? status.objectCreated
    return {
        uid: `${status.id}@two-weeks.net`,
        sequence: Math.floor(edited.getTime() / 1000),
        title: calendarTitle(name, source.jobTitle, source.companyName),
        details: detailsOf(source, name),
        location: status.location?.trim() || null,
        // Normalized through URL, which drops newlines, since URL: is written unescaped.
        url: toSiteUrl(source.listingUrl)?.href ?? null,
        allDay,
        start,
        end,
    }
}

/** The event for a step on `tracker`, naming the application's people from `contacts`. */
export function calendarEventFor(
    status: CalendarEventSource['status'],
    tracker: { jobListing: Pick<JobListing, 'jobTitle' | 'company' | 'jobListingUrl'> } & {
        contacts: Pick<ApplicationContact, 'contactId' | 'role'>[]
    },
    contacts: Pick<Contact, 'id' | 'firstName' | 'lastName' | 'email' | 'phone'>[],
): CalendarEvent | null {
    const people = tracker.contacts.flatMap((link) => {
        const contact = contacts.find((c) => c.id === link.contactId)
        return contact
            ? [
                  {
                      name: contactFullName(contact),
                      role: link.role,
                      email: contact.email,
                      phone: contact.phone,
                  },
              ]
            : []
    })
    return calendarEventOf({
        status,
        jobTitle: tracker.jobListing.jobTitle,
        companyName: tracker.jobListing.company?.name ?? null,
        listingUrl: tracker.jobListing.jobListingUrl,
        contacts: people,
    })
}

// --- Date forms ----------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, '0')

/** `20261117T150000Z`, the form .ics and Google use. */
export function compactUtc(date: Date) {
    return date
        .toISOString()
        .replace(/[-:]/g, '')
        .replace(/\.\d{3}/, '')
}

/** `2026-11-17T15:00:00Z`. */
export function isoUtc(date: Date) {
    return date.toISOString().replace(/\.\d{3}/, '')
}

/** The local calendar day, since an all-day event has no timezone. */
export function localDate(date: Date, separator = '') {
    return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join(separator)
}

// --- .ics ----------------------------------------------------------------------

/** RFC 5545 TEXT: backslash, semicolon, comma and newline are escaped. */
export function escapeIcsText(text: string) {
    return text
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .replace(/\r\n|\r|\n/g, '\\n')
}

const encoder = new TextEncoder()

/** Folds at 75 octets, never inside a UTF-8 sequence; continuation lines start with a space. */
export function foldIcsLine(line: string) {
    const out: string[] = []
    let current = ''
    let octets = 0
    for (const char of line) {
        const size = encoder.encode(char).length
        // The first line holds 75 octets; the rest 74 after their leading space.
        const limit = out.length === 0 ? 75 : 74
        if (octets + size > limit) {
            out.push(current)
            current = ''
            octets = 0
        }
        current += char
        octets += size
    }
    out.push(current)
    return out.join('\r\n ')
}

/** One VEVENT, unfolded. Times are UTC, so the calendar needs no VTIMEZONE. */
function eventLines(event: CalendarEvent, now: Date) {
    const when = (name: string, date: Date) =>
        event.allDay ? `${name};VALUE=DATE:${localDate(date)}` : `${name}:${compactUtc(date)}`
    const lines = [
        'BEGIN:VEVENT',
        `UID:${event.uid}`,
        `SEQUENCE:${event.sequence}`,
        `DTSTAMP:${compactUtc(now)}`,
        when('DTSTART', event.start),
        when('DTEND', event.end),
        `SUMMARY:${escapeIcsText(event.title)}`,
    ]
    if (event.details) lines.push(`DESCRIPTION:${escapeIcsText(event.details)}`)
    if (event.location) lines.push(`LOCATION:${escapeIcsText(event.location)}`)
    if (event.url) lines.push(`URL:${event.url}`)
    lines.push('END:VEVENT')
    return lines
}

/** A calendar of `events`, each keeping its own UID and SEQUENCE so a re-import updates (sc-424). */
export function buildIcsCalendar(events: CalendarEvent[], now: Date = new Date()) {
    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//two-weeks//two-weeks//EN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        ...events.flatMap((event) => eventLines(event, now)),
        'END:VCALENDAR',
    ]
    return lines.map(foldIcsLine).join('\r\n') + '\r\n'
}

/** A single-event calendar. */
export function buildIcs(event: CalendarEvent, now: Date = new Date()) {
    return buildIcsCalendar([event], now)
}

/** A file name from the title, safe on every OS. */
export function icsFileName(event: CalendarEvent) {
    const cleaned = [...event.title]
        .map((c) => (c.charCodeAt(0) < 32 || '\\/:*?"<>|'.includes(c) ? ' ' : c))
        .join('')
        .replace(/\s+/g, ' ')
        .trim()
    // Cut by code point, so an emoji at the limit isn't split into a lone surrogate.
    const base = [...cleaned].slice(0, 80).join('').trim()
    return `${base || 'event'}.ics`
}

// --- Links ---------------------------------------------------------------------

/** encodeURIComponent rather than URLSearchParams: its `+` for a space isn't read as one everywhere. */
function query(params: Record<string, string | null>) {
    return Object.entries(params)
        .filter((entry): entry is [string, string] => entry[1] !== null)
        .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
        .join('&')
}

function googleUrl(event: CalendarEvent) {
    const dates = event.allDay
        ? `${localDate(event.start)}/${localDate(event.end)}`
        : `${compactUtc(event.start)}/${compactUtc(event.end)}`
    return `https://calendar.google.com/calendar/render?${query({
        action: 'TEMPLATE',
        text: event.title,
        dates,
        details: event.details || null,
        location: event.location,
    })}`
}

function outlookUrl(host: string, event: CalendarEvent) {
    const at = (date: Date) => (event.allDay ? localDate(date, '-') : isoUtc(date))
    return `https://${host}/calendar/0/deeplink/compose?${query({
        path: '/calendar/action/compose',
        rru: 'addevent',
        subject: event.title,
        startdt: at(event.start),
        enddt: at(event.end),
        allday: event.allDay ? 'true' : 'false',
        body: event.details || null,
        location: event.location,
    })}`
}

/** The custom link's placeholders, in the order Settings lists them. */
export const CALENDAR_PLACEHOLDERS = [
    {
        name: 'title',
        get about() {
            return t('shared.calendar.placeholders.title')
        },
    },
    {
        name: 'details',
        get about() {
            return t('shared.calendar.placeholders.details')
        },
    },
    {
        name: 'location',
        get about() {
            return t('shared.calendar.placeholders.location')
        },
    },
    {
        name: 'start',
        get about() {
            return t('shared.calendar.placeholders.start')
        },
    },
    {
        name: 'end',
        get about() {
            return t('shared.calendar.placeholders.end')
        },
    },
    {
        name: 'startCompact',
        get about() {
            return t('shared.calendar.placeholders.startCompact')
        },
    },
    {
        name: 'endCompact',
        get about() {
            return t('shared.calendar.placeholders.endCompact')
        },
    },
    {
        name: 'startDate',
        get about() {
            return t('shared.calendar.placeholders.startDate')
        },
    },
    {
        name: 'endDate',
        get about() {
            return t('shared.calendar.placeholders.endDate')
        },
    },
    {
        name: 'allDay',
        get about() {
            return t('shared.calendar.placeholders.allDay')
        },
    },
] as const

function placeholderValues(event: CalendarEvent): Record<string, string> {
    return {
        title: event.title,
        details: event.details,
        location: event.location ?? '',
        start: isoUtc(event.start),
        end: isoUtc(event.end),
        startCompact: compactUtc(event.start),
        endCompact: compactUtc(event.end),
        startDate: localDate(event.start, '-'),
        endDate: localDate(event.end, '-'),
        allDay: String(event.allDay),
    }
}

const PLACEHOLDER = /\{([A-Za-z]+)\}/g

function isWebUrl(text: string) {
    try {
        const { protocol } = new URL(text)
        return protocol === 'http:' || protocol === 'https:'
    } catch {
        return false
    }
}

/** The template filled in with URL-encoded values, or null when the result isn't an http(s) link. */
export function customLinkUrl(template: string, event: CalendarEvent): string | null {
    const values = placeholderValues(event)
    const url = template
        .trim()
        .replace(PLACEHOLDER, (whole, name: string) =>
            name in values ? encodeURIComponent(values[name]!) : whole,
        )
    return isWebUrl(url) ? url : null
}

const SAMPLE_EVENT: CalendarEvent = {
    uid: 'sample@two-weeks.net',
    sequence: 0,
    title: 'Interview: Engineer at Acme',
    details: 'Listing: https://example.com/job',
    location: 'https://example.com/meet',
    url: null,
    allDay: false,
    start: new Date(Date.UTC(2026, 10, 17, 15)),
    end: new Date(Date.UTC(2026, 10, 17, 16)),
}

/** What is wrong with a custom link template, or null. Shown under the field and enforced by UpdateUser. */
export function customLinkProblem(template: string): Message | null {
    const text = template.trim()
    if (!text) return { key: 'shared.calendar.linkProblems.empty' }
    if (text.length > 2000) return { key: 'shared.calendar.linkProblems.tooLong' }
    const known = new Set<string>(CALENDAR_PLACEHOLDERS.map((p) => p.name))
    for (const [, name] of text.matchAll(PLACEHOLDER)) {
        if (!known.has(name!))
            return {
                key: 'shared.calendar.linkProblems.unknownPlaceholder',
                params: { name: name! },
            }
    }
    if (!customLinkUrl(text, SAMPLE_EVENT)) return { key: 'shared.calendar.linkProblems.notWeb' }
    return null
}

/** The page that adds the event, for every target but the file. Null for a custom link that doesn't fill in to a web link. */
export function calendarLinkUrl(
    target: Exclude<CalendarTarget, 'ics'>,
    event: CalendarEvent,
    customLink: string | null,
): string | null {
    switch (target) {
        case 'google':
            return googleUrl(event)
        case 'outlook':
            return outlookUrl('outlook.live.com', event)
        case 'office365':
            return outlookUrl('outlook.office.com', event)
        case 'custom':
            return customLink ? customLinkUrl(customLink, event) : null
    }
}
