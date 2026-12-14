// Built from the database, not sent by the renderer, so the .ics main writes and opens is never renderer text (sc-390).
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { and, inArray } from 'drizzle-orm'
import { getDb } from '../../db'
import { notDeleted, NOT_DELETED } from '../../db/filters'
import { parseDate } from '../../db/mappers'
import * as schema from '../../db/schema'
import { buildIcs, buildIcsCalendar, calendarEventFor, icsFileName } from '../../shared/calendar'
import { GetApplicationTracker } from './applicationTrackerHandler'
import { AppError, type PickSavePath } from './shared'
import { nowDate } from '../../db/clock'
import { bucket, COUNT } from '../telemetry/events'
import { track } from '../telemetry/telemetry'

type CalendarFileOptions = {
    /** Each step's .ics goes in a folder of its own here, for the calendar app to open. */
    openFolder: string
    /** Where a save dialog starts. */
    downloadsFolder: string
}

let options: CalendarFileOptions | null = null

export function initCalendarFiles(opts: CalendarFileOptions) {
    options = opts
}

function getOptions() {
    if (!options) throw new Error('calendar files not initialized — call initCalendarFiles() first')
    return options
}

/**
 * Writes the step's .ics and hands it to `open` (shell.openPath; false when
 * nothing opens .ics), so the OS calendar app imports it. Saved through a
 * dialog instead when that fails; null when the dialog is cancelled.
 */
export async function OpenCalendarFile(
    statusId: string,
    open: (file: string) => Promise<boolean>,
    pickSavePath: PickSavePath,
) {
    const { id, fileName, text } = await CalendarFileForStatus(statusId)
    // Per step, so steps sharing a title don't overwrite a file the calendar app still holds.
    const folder = path.join(getOptions().openFolder, id)
    await mkdir(folder, { recursive: true })
    const file = path.join(folder, fileName)
    await writeFile(file, text)
    if (await open(file)) {
        track('calendar added', { result: 'opened' })
        return 'opened'
    }
    if (!(await saveIcs(text, fileName, pickSavePath))) return null
    track('calendar added', { result: 'saved' })
    return 'saved'
}

/** Always a save dialog: a many-event file is usually imported elsewhere, and opening one can make a new calendar. */
export async function SaveCalendarFile(statusIds: string[], pickSavePath: PickSavePath) {
    const { count, text } = await CalendarFileForStatuses(statusIds)
    if (!(await saveIcs(text, 'two weeks events.ics', pickSavePath))) return null
    const range = bucket(count, COUNT)
    if (range) track('events exported', { count: range })
    return count
}

/** False when the dialog is cancelled. */
async function saveIcs(text: string, fileName: string, pickSavePath: PickSavePath) {
    const target = await pickSavePath(path.join(getOptions().downloadsFolder, fileName))
    if (!target) return false
    await writeFile(target, text)
    return true
}

export async function CalendarFileForStatus(statusId: string, now: Date = nowDate()) {
    const row = await getDb().query.applicationTrackerStatusTable.findFirst({
        where: { id: statusId, ...NOT_DELETED },
        columns: { applicationTrackerId: true, objectUpdated: true },
    })
    const tracker = row && (await GetApplicationTracker(row.applicationTrackerId))
    const status = tracker?.statuses.find((s) => s.id === statusId)
    if (!tracker || !status) throw new AppError('errors.data.calendarHandler.eventGone')
    const event = calendarEventFor(
        // For SEQUENCE, which the tracker read leaves out (sc-731).
        { ...status, objectUpdated: parseDate(row.objectUpdated) },
        tracker,
        await linkedContacts(tracker.contacts),
    )
    if (!event) throw new AppError('errors.data.calendarHandler.eventNeedsDate')
    return { id: status.id, fileName: icsFileName(event), text: buildIcs(event, now) }
}

/** Most steps one export takes; far more than a job search has, so it only bounds a bad call. */
export const MAX_EXPORT_EVENTS = 5000

/** One calendar of the given steps, soonest first (sc-424). Deleted and undated ones are skipped. */
export async function CalendarFileForStatuses(statusIds: string[], now: Date = nowDate()) {
    if (
        !Array.isArray(statusIds) ||
        statusIds.length > MAX_EXPORT_EVENTS ||
        !statusIds.every((id) => typeof id === 'string')
    ) {
        throw new AppError('errors.data.calendarHandler.cannotExport')
    }
    const rows = statusIds.length
        ? await getDb().query.applicationTrackerStatusTable.findMany({
              where: { id: { in: statusIds }, ...NOT_DELETED },
              columns: { id: true, applicationTrackerId: true, objectUpdated: true },
          })
        : []
    // SEQUENCE reads the step's objectUpdated, which the tracker read leaves out (sc-731).
    const updated = new Map(rows.map((r) => [r.id, parseDate(r.objectUpdated)]))
    const trackerIds = [...new Set(rows.map((r) => r.applicationTrackerId))]
    const trackers = (await Promise.all(trackerIds.map(GetApplicationTracker))).filter(
        (t) => t !== null,
    )
    const contacts = await linkedContacts(trackers.flatMap((t) => t.contacts))
    const events = trackers
        .flatMap((tracker) =>
            tracker.statuses
                .filter((s) => updated.has(s.id))
                .map((status) =>
                    calendarEventFor(
                        { ...status, objectUpdated: updated.get(status.id) ?? null },
                        tracker,
                        contacts,
                    ),
                ),
        )
        .filter((e) => e !== null)
        .sort((a, b) => a.start.getTime() - b.start.getTime())
    if (!events.length) throw new AppError('errors.data.calendarHandler.nothingToExport')

    return { count: events.length, text: buildIcsCalendar(events, now) }
}

/** Only the application's own contacts, and only the fields the event names. */
async function linkedContacts(links: { contactId: string }[]) {
    if (!links.length) return []
    const contact = schema.contactTable
    return getDb()
        .select({
            id: contact.id,
            firstName: contact.firstName,
            lastName: contact.lastName,
            email: contact.email,
            phone: contact.phone,
        })
        .from(contact)
        .where(
            and(
                inArray(
                    contact.id,
                    links.map((l) => l.contactId),
                ),
                notDeleted(contact),
            ),
        )
}
