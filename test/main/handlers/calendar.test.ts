// The .ics main writes for "Add to calendar" (sc-390), built from the database by step id.
import { mkdir, readdir, readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { initTelemetry } from '../../../src/main/telemetry/telemetry'
import { recordUsage } from '../helpers/usage'
import {
    CalendarFileForStatus,
    CalendarFileForStatuses,
    initCalendarFiles,
    OpenCalendarFile,
    SaveCalendarFile,
} from '../../../src/main/handlers/calendarHandler'
import { AppError, type PickSavePath } from '../../../src/main/handlers/shared'
import { setupTestDb, testDir } from '../helpers/db'
import {
    isoDaysFromNow,
    makeApplicationContact,
    makeApplicationTracker,
    makeApplicationTrackerStatus,
    makeCompany,
    makeContact,
    makeJobListing,
} from '../helpers/factories'

setupTestDb()

/** The file's lines, unfolded. */
const lines = (text: string) => text.replace(/\r\n /g, '').split('\r\n')

describe('CalendarFileForStatus', () => {
    it('builds the event from the step, its listing and its people', async () => {
        const company = await makeCompany({ name: 'Acme' })
        const listing = await makeJobListing({ jobTitle: 'Engineer', companyId: company.id })
        const tracker = await makeApplicationTracker({ jobListingId: listing.id })
        const contact = await makeContact({ firstName: 'Ada', lastName: 'Byron', email: null })
        await makeApplicationContact({
            applicationTrackerId: tracker.id,
            contactId: contact.id,
            role: 'Recruiter',
        })
        const step = await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            status: 'Interview',
            eventDate: '2026-11-17T15:00:00.000Z',
            eventHasTime: true,
            durationMinutes: 30,
            location: 'Room 4',
        })

        const { fileName, text } = await CalendarFileForStatus(step.id)
        expect(fileName).toBe('Interview Engineer at Acme.ics')
        expect(lines(text)).toEqual(
            expect.arrayContaining([
                `UID:${step.id}@two-weeks.net`,
                'DTSTART:20261117T150000Z',
                'DTEND:20261117T153000Z',
                'SUMMARY:Interview: Engineer at Acme',
                'DESCRIPTION:Listing: https://acme.example/jobs/1\\n\\nContacts:\\n- Ada Byron (Recruiter)',
                'LOCATION:Room 4',
            ]),
        )
    })

    it("takes SEQUENCE from the step's last edit, which the tracker read leaves out (sc-731)", async () => {
        const edited = '2026-11-20T10:00:00.000Z'
        const step = await makeApplicationTrackerStatus({
            eventDate: '2026-11-17T00:00:00.000Z',
            objectUpdated: edited,
        })
        const sequence = `SEQUENCE:${Date.parse(edited) / 1000}`

        expect(lines((await CalendarFileForStatus(step.id)).text)).toContain(sequence)
        expect(lines((await CalendarFileForStatuses([step.id])).text)).toContain(sequence)
    })

    it("names only the application's live contacts", async () => {
        const tracker = await makeApplicationTracker()
        const linked = await makeContact({ firstName: 'Ada', lastName: null, email: null })
        const gone = await makeContact({ firstName: 'Gone', objectDeleted: isoDaysFromNow(-1) })
        await makeContact({ firstName: 'Stranger' })
        for (const contact of [linked, gone]) {
            await makeApplicationContact({
                applicationTrackerId: tracker.id,
                contactId: contact.id,
                role: null,
            })
        }
        const step = await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            eventDate: '2026-11-17T00:00:00.000Z',
        })

        const { text } = await CalendarFileForStatus(step.id)
        expect(lines(text).join('\n')).toContain('Contacts:\\n- Ada')
        expect(text).not.toContain('Gone')
        expect(text).not.toContain('Stranger')
    })

    it('returns the step id for the temp folder', async () => {
        const step = await makeApplicationTrackerStatus({ eventDate: '2026-11-17T00:00:00.000Z' })
        expect((await CalendarFileForStatus(step.id)).id).toBe(step.id)
    })

    it('refuses an undated step', async () => {
        const step = await makeApplicationTrackerStatus({ eventDate: null })
        await expect(CalendarFileForStatus(step.id)).rejects.toThrow('Give the event a date first.')
    })

    it('refuses a deleted step', async () => {
        const step = await makeApplicationTrackerStatus({ objectDeleted: isoDaysFromNow(-1) })
        await expect(CalendarFileForStatus(step.id)).rejects.toThrow(AppError)
    })
})

describe('CalendarFileForStatuses (sc-424)', () => {
    const fields = (text: string, name: string) =>
        lines(text)
            .filter((l) => l.startsWith(`${name}:`))
            .map((l) => l.slice(name.length + 1))

    it('writes one calendar of steps across applications, soonest first', async () => {
        const listing = await makeJobListing({ jobTitle: 'Engineer' })
        const first = await makeApplicationTracker({ jobListingId: listing.id })
        const other = await makeApplicationTracker()
        const later = await makeApplicationTrackerStatus({
            applicationTrackerId: first.id,
            status: 'Offer',
            eventDate: '2026-11-20T00:00:00.000Z',
        })
        const sooner = await makeApplicationTrackerStatus({
            applicationTrackerId: other.id,
            status: 'Interview',
            eventDate: '2026-11-17T15:00:00.000Z',
            eventHasTime: true,
        })

        const { count, text } = await CalendarFileForStatuses([later.id, sooner.id])
        expect(count).toBe(2)
        expect(lines(text).filter((l) => l === 'BEGIN:VCALENDAR')).toHaveLength(1)
        expect(fields(text, 'UID')).toEqual([
            `${sooner.id}@two-weeks.net`,
            `${later.id}@two-weeks.net`,
        ])
    })

    it("names each event's own application's contacts", async () => {
        const [withAda, withBob] = [await makeApplicationTracker(), await makeApplicationTracker()]
        const ada = await makeContact({ firstName: 'Ada', lastName: null, email: null })
        const bob = await makeContact({ firstName: 'Bob', lastName: null, email: null })
        for (const [tracker, contact] of [
            [withAda, ada],
            [withBob, bob],
        ] as const) {
            await makeApplicationContact({
                applicationTrackerId: tracker.id,
                contactId: contact.id,
                role: null,
            })
        }
        const ids = []
        for (const [tracker, day] of [
            [withAda, 17],
            [withBob, 18],
        ] as const) {
            const step = await makeApplicationTrackerStatus({
                applicationTrackerId: tracker.id,
                eventDate: `2026-11-${day}T12:00:00.000Z`,
            })
            ids.push(step.id)
        }

        const descriptions = fields((await CalendarFileForStatuses(ids)).text, 'DESCRIPTION')
        expect(descriptions).toHaveLength(2)
        expect(descriptions[0]).toContain('Ada')
        expect(descriptions[0]).not.toContain('Bob')
        expect(descriptions[1]).toContain('Bob')
        expect(descriptions[1]).not.toContain('Ada')
    })

    it('skips deleted, undated and unknown steps', async () => {
        const kept = await makeApplicationTrackerStatus({ eventDate: '2026-11-17T00:00:00.000Z' })
        const deleted = await makeApplicationTrackerStatus({
            eventDate: '2026-11-18T00:00:00.000Z',
            objectDeleted: isoDaysFromNow(-1),
        })
        const undated = await makeApplicationTrackerStatus({ eventDate: null })

        const { count, text } = await CalendarFileForStatuses([
            kept.id,
            deleted.id,
            undated.id,
            'no-such-step',
        ])
        expect(count).toBe(1)
        expect(fields(text, 'UID')).toEqual([`${kept.id}@two-weeks.net`])
    })

    // sc-195: an export never carries a deleted row, whichever row it reaches it through.
    it("skips a deleted application's steps even when the step itself is live", async () => {
        const gone = await makeApplicationTracker({ objectDeleted: isoDaysFromNow(-1) })
        const kept = await makeApplicationTrackerStatus({ eventDate: '2026-11-17T00:00:00.000Z' })
        const orphan = await makeApplicationTrackerStatus({
            applicationTrackerId: gone.id,
            eventDate: '2026-11-18T00:00:00.000Z',
        })

        const { text } = await CalendarFileForStatuses([kept.id, orphan.id])
        expect(fields(text, 'UID')).toEqual([`${kept.id}@two-weeks.net`])
        await expect(CalendarFileForStatus(orphan.id)).rejects.toThrow(AppError)
    })

    it("leaves out a deleted company's name and a removed person", async () => {
        const company = await makeCompany({
            name: 'Vanished Inc',
            objectDeleted: isoDaysFromNow(-1),
        })
        const listing = await makeJobListing({ jobTitle: 'Engineer', companyId: company.id })
        const tracker = await makeApplicationTracker({ jobListingId: listing.id })
        const contact = await makeContact({ firstName: 'Unlinked' })
        await makeApplicationContact({
            applicationTrackerId: tracker.id,
            contactId: contact.id,
            objectDeleted: isoDaysFromNow(-1),
        })
        const step = await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            eventDate: '2026-11-17T00:00:00.000Z',
        })

        for (const text of [
            (await CalendarFileForStatus(step.id)).text,
            (await CalendarFileForStatuses([step.id])).text,
        ]) {
            expect(text).toContain('Engineer')
            expect(text).not.toContain('Vanished')
            expect(text).not.toContain('Unlinked')
        }
    })

    it('refuses when nothing is left to export', async () => {
        const undated = await makeApplicationTrackerStatus({ eventDate: null })
        await expect(CalendarFileForStatuses([undated.id])).rejects.toThrow(
            'There are no events to export.',
        )
        await expect(CalendarFileForStatuses([])).rejects.toThrow(AppError)
    })

    it('refuses ids that are not a list of strings', async () => {
        for (const bad of ['one-id', [1], null]) {
            await expect(CalendarFileForStatuses(bad as unknown as string[])).rejects.toThrow(
                'Those events cannot be exported.',
            )
        }
    })
})

describe('OpenCalendarFile and SaveCalendarFile', () => {
    let openFolder: string
    let downloads: string

    beforeEach(async () => {
        openFolder = path.join(testDir(), 'calendar')
        downloads = path.join(testDir(), 'Downloads')
        await rm(openFolder, { recursive: true, force: true })
        await rm(downloads, { recursive: true, force: true })
        await mkdir(downloads, { recursive: true })
        initCalendarFiles({ openFolder, downloadsFolder: downloads })
    })

    const dated = () => makeApplicationTrackerStatus({ eventDate: '2026-11-17T00:00:00.000Z' })
    const cancel: PickSavePath = () => Promise.resolve(null)

    it("hands the step's file to the calendar app without asking where", async () => {
        const step = await dated()
        const open = vi.fn((_file: string) => Promise.resolve(true))
        const pick = vi.fn(cancel)

        await expect(OpenCalendarFile(step.id, open, pick)).resolves.toBe('opened')

        const file = open.mock.calls[0]![0]
        expect(path.dirname(file)).toBe(path.join(openFolder, step.id))
        expect(await readFile(file, 'utf8')).toContain(`UID:${step.id}@two-weeks.net`)
        expect(pick).not.toHaveBeenCalled()
    })

    it('saves through the dialog, starting in Downloads, when nothing opens .ics', async () => {
        const step = await dated()
        const target = path.join(testDir(), 'picked.ics')
        const pick = vi.fn<PickSavePath>(() => Promise.resolve(target))

        await expect(OpenCalendarFile(step.id, () => Promise.resolve(false), pick)).resolves.toBe(
            'saved',
        )

        const { fileName } = await CalendarFileForStatus(step.id)
        expect(pick).toHaveBeenCalledWith(path.join(downloads, fileName))
        expect(await readFile(target, 'utf8')).toContain(`UID:${step.id}@two-weeks.net`)
    })

    it('returns null when that save is cancelled', async () => {
        const step = await dated()
        await expect(
            OpenCalendarFile(step.id, () => Promise.resolve(false), cancel),
        ).resolves.toBeNull()
        expect(await readdir(downloads)).toEqual([])
    })

    it('saves many steps as one file and says how many it holds', async () => {
        const steps = [await dated(), await dated()]
        const target = path.join(testDir(), 'events.ics')
        const pick = vi.fn<PickSavePath>(() => Promise.resolve(target))

        await expect(
            SaveCalendarFile(
                steps.map((s) => s.id),
                pick,
            ),
        ).resolves.toBe(2)

        expect(pick).toHaveBeenCalledWith(path.join(downloads, 'two weeks events.ics'))
        expect((await readFile(target, 'utf8')).match(/BEGIN:VEVENT/g)).toHaveLength(2)
    })

    it('writes nothing and returns null when the many-step save is cancelled', async () => {
        const step = await dated()
        await expect(SaveCalendarFile([step.id], cancel)).resolves.toBeNull()
        expect(await readdir(downloads)).toEqual([])
    })

    describe('usage events', () => {
        afterEach(() => initTelemetry({ crash: null, usage: null }))
        const saveTo: PickSavePath = () => Promise.resolve(path.join(testDir(), 'picked.ics'))

        it('reports whether a step opened in the calendar app or was saved, and not a cancel', async () => {
            const usage = recordUsage()
            const step = await dated()
            await OpenCalendarFile(step.id, () => Promise.resolve(true), cancel)
            await OpenCalendarFile(step.id, () => Promise.resolve(false), saveTo)
            await OpenCalendarFile(step.id, () => Promise.resolve(false), cancel)
            expect(usage.named('calendar added')).toEqual([
                { result: 'opened', origin: 'app' },
                { result: 'saved', origin: 'app' },
            ])
        })

        it.each([
            [1, '1'],
            [2, '2-5'],
            [5, '2-5'],
            [6, '6-20'],
            [21, '21+'],
        ])('reports %i exported events as %s', async (count, range) => {
            const usage = recordUsage()
            const tracker = await makeApplicationTracker()
            const steps = await Promise.all(
                Array.from({ length: count }, () =>
                    makeApplicationTrackerStatus({
                        applicationTrackerId: tracker.id,
                        eventDate: '2026-11-17T00:00:00.000Z',
                    }),
                ),
            )
            await SaveCalendarFile(
                steps.map((s) => s.id),
                saveTo,
            )
            expect(usage.named('events exported')).toEqual([{ count: range, origin: 'app' }])
        })

        it('reports no export when the save is cancelled', async () => {
            const usage = recordUsage()
            const step = await dated()
            await SaveCalendarFile([step.id], cancel)
            expect(usage.named('events exported')).toEqual([])
        })
    })
})
