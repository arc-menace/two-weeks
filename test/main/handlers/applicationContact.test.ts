// The people on an application. Delete and restore across contacts and
// trackers are in cascade.test.ts and restore.test.ts.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
    CreateApplicationContact,
    DeleteApplicationContact,
    RestoreApplicationContact,
    UpdateApplicationContact,
} from '../../../src/main/handlers/applicationContactHandler'
import {
    DeleteApplicationTracker,
    GetApplicationTracker,
    RestoreApplicationTracker,
} from '../../../src/main/handlers/applicationTrackerHandler'
import { applicationContactId } from '../../../src/db/naturalIds'
import { GetContact } from '../../../src/main/handlers/contactHandler'
import { AppError } from '../../../src/main/handlers/shared'
import { useFakeClock } from '../helpers/clock'
import { initTelemetry } from '../../../src/main/telemetry/telemetry'
import { setupTestDb } from '../helpers/db'
import {
    isoDaysFromNow,
    makeApplicationContact,
    makeApplicationTracker,
    makeContact,
} from '../helpers/factories'
import { recordUsage } from '../helpers/usage'

setupTestDb()

describe('CreateApplicationContact', () => {
    it('links the person with a trimmed role, read back on the tracker', async () => {
        const tracker = await makeApplicationTracker()
        const contact = await makeContact()
        const id = await CreateApplicationContact({
            applicationTrackerId: tracker.id,
            contactId: contact.id,
            role: ' recruiter ',
        })
        expect((await GetApplicationTracker(tracker.id))?.contacts).toEqual([
            expect.objectContaining({ id, contactId: contact.id, role: 'recruiter' }),
        ])
    })

    it('refuses the same person twice on one application, with a readable message', async () => {
        const link = await makeApplicationContact()
        await expect(
            CreateApplicationContact({
                applicationTrackerId: link.applicationTrackerId,
                contactId: link.contactId,
                role: null,
            }),
        ).rejects.toThrow('That person is already on this application')
    })

    it('gives the pair its natural-key id, the same on any device (sc-332)', async () => {
        const tracker = await makeApplicationTracker()
        const contact = await makeContact()
        const id = await CreateApplicationContact({
            applicationTrackerId: tracker.id,
            contactId: contact.id,
            role: null,
        })
        expect(id).toBe(applicationContactId(tracker.id, contact.id))
    })

    it('revives the deleted link when the pair is added again, listed last (sc-332)', async () => {
        const tracker = await makeApplicationTracker()
        const link = await makeApplicationContact({
            applicationTrackerId: tracker.id,
            objectCreated: isoDaysFromNow(-2),
        })
        const other = await makeApplicationContact({
            applicationTrackerId: tracker.id,
            objectCreated: isoDaysFromNow(-1),
        })
        await DeleteApplicationContact(link.id)
        const id = await CreateApplicationContact({
            applicationTrackerId: link.applicationTrackerId,
            contactId: link.contactId,
            role: 'interviewer',
        })
        expect(id).toBe(link.id)
        expect((await GetApplicationTracker(tracker.id))?.contacts).toEqual([
            expect.objectContaining({ id: other.id }),
            expect.objectContaining({ id, role: 'interviewer' }),
        ])
    })

    it('revives a link removed before its tracker was deleted and restored (sc-332)', async () => {
        // A frozen wall puts both deletes in one millisecond, which must not read as one cascade (sc-554).
        useFakeClock(Date.UTC(2030, 0, 1))
        const tracker = await makeApplicationTracker()
        const link = await makeApplicationContact({ applicationTrackerId: tracker.id })
        expect(await DeleteApplicationContact(link.id)).toBe(true)
        await DeleteApplicationTracker(tracker.id)
        expect(await RestoreApplicationTracker(tracker.id)).toBe(true)
        // Deleted on its own first, so the tracker restore leaves it; re-adding revives it.
        expect((await GetApplicationTracker(tracker.id))?.contacts).toEqual([])
        expect(
            await CreateApplicationContact({
                applicationTrackerId: tracker.id,
                contactId: link.contactId,
                role: null,
            }),
        ).toBe(link.id)
        expect((await GetApplicationTracker(tracker.id))?.contacts).toHaveLength(1)
    })

    it.each([
        [
            'application',
            async () => ({
                applicationTrackerId: (
                    await makeApplicationTracker({ objectDeleted: isoDaysFromNow(-1) })
                ).id,
                contactId: (await makeContact()).id,
            }),
        ],
        [
            'contact',
            async () => ({
                applicationTrackerId: (await makeApplicationTracker()).id,
                contactId: (await makeContact({ objectDeleted: isoDaysFromNow(-1) })).id,
            }),
        ],
    ])('refuses a deleted %s', async (_label, ids) => {
        await expect(CreateApplicationContact({ ...(await ids()), role: null })).rejects.toThrow(
            AppError,
        )
    })
})

describe('UpdateApplicationContact', () => {
    it('updates the role, trimmed, with blank as null', async () => {
        const link = await makeApplicationContact()
        const updated = await UpdateApplicationContact({ id: link.id, role: ' hiring manager ' })
        expect(updated).toMatchObject({
            role: 'hiring manager',
            contactId: link.contactId,
            applicationTrackerId: link.applicationTrackerId,
        })
        expect((await UpdateApplicationContact({ id: link.id, role: '  ' })).role).toBeNull()
    })

    it('refuses a deleted link', async () => {
        const link = await makeApplicationContact({ objectDeleted: isoDaysFromNow(-1) })
        await expect(UpdateApplicationContact({ id: link.id, role: 'x' })).rejects.toThrow(AppError)
    })
})

describe('DeleteApplicationContact', () => {
    it('removes the link and leaves the contact', async () => {
        const link = await makeApplicationContact()
        expect(await DeleteApplicationContact(link.id)).toBe(true)
        expect((await GetApplicationTracker(link.applicationTrackerId))?.contacts).toEqual([])
        expect(await GetContact(link.contactId)).not.toBeNull()
    })
})

describe('RestoreApplicationContact', () => {
    it('brings the link back', async () => {
        const link = await makeApplicationContact()
        await DeleteApplicationContact(link.id)
        expect(await RestoreApplicationContact(link.id)).toBe(true)
        expect((await GetApplicationTracker(link.applicationTrackerId))?.contacts).toHaveLength(1)
    })

    it('returns false for a live link', async () => {
        const link = await makeApplicationContact()
        expect(await RestoreApplicationContact(link.id)).toBe(false)
    })

    it('throws when its contact is deleted', async () => {
        const contact = await makeContact({ objectDeleted: isoDaysFromNow(-1) })
        const link = await makeApplicationContact({
            contactId: contact.id,
            objectDeleted: isoDaysFromNow(-2),
        })
        await expect(RestoreApplicationContact(link.id)).rejects.toThrow(AppError)
    })

    it('is false once the same person was added again, which revived the link (sc-332)', async () => {
        const removed = await makeApplicationContact({ objectDeleted: isoDaysFromNow(-1) })
        await CreateApplicationContact({
            applicationTrackerId: removed.applicationTrackerId,
            contactId: removed.contactId,
            role: null,
        })
        expect(await RestoreApplicationContact(removed.id)).toBe(false)
        expect((await GetApplicationTracker(removed.applicationTrackerId))?.contacts).toHaveLength(
            1,
        )
    })
})

describe('reading a tracker', () => {
    it('lists live links oldest first', async () => {
        const tracker = await makeApplicationTracker()
        const first = await makeApplicationContact({
            applicationTrackerId: tracker.id,
            objectCreated: isoDaysFromNow(-2),
        })
        const second = await makeApplicationContact({
            applicationTrackerId: tracker.id,
            objectCreated: isoDaysFromNow(-1),
        })
        await makeApplicationContact({
            applicationTrackerId: tracker.id,
            objectDeleted: isoDaysFromNow(-1),
        })
        expect((await GetApplicationTracker(tracker.id))?.contacts.map((c) => c.id)).toEqual([
            first.id,
            second.id,
        ])
    })

    it('logs and drops a live link to a deleted contact, made outside the app (sc-509)', async () => {
        const tracker = await makeApplicationTracker()
        const contact = await makeContact({ objectDeleted: isoDaysFromNow(-1) })
        const link = await makeApplicationContact({
            applicationTrackerId: tracker.id,
            contactId: contact.id,
        })
        const error = vi.spyOn(console, 'error').mockImplementation(() => {})

        const read = await GetApplicationTracker(tracker.id)
        const logged = error.mock.calls.map(([message]) => String(message))
        error.mockRestore()

        expect(read?.contacts).toEqual([])
        expect(logged).toEqual([
            `[db] application contact ${link.id} names deleted contact ${contact.id}`,
        ])
    })
})

describe('person linked usage', () => {
    afterEach(() => initTelemetry({ crash: null, usage: null }))

    async function link(role: string | null, createdContact?: boolean) {
        await CreateApplicationContact({
            applicationTrackerId: (await makeApplicationTracker()).id,
            contactId: (await makeContact()).id,
            role,
            createdContact,
        })
    }

    it.each([
        [' Recruiter ', 'recruiter'],
        ['hiring manager', 'hiring-manager'],
        ['INTERVIEWER', 'interviewer'],
        ['referrer', 'referrer'],
        ['Hiring lead', 'other'],
        [null, 'none'],
        ['   ', 'none'],
    ])('reports the role %j as %s, never its text', async (role, sent) => {
        const usage = recordUsage()
        await link(role)
        expect(usage.named('person linked').map((e) => e.role)).toEqual([sent])
    })

    it('reports a new contact only when the caller says the add made it', async () => {
        const usage = recordUsage()
        await link(null, true)
        await link(null, false)
        await link(null)
        expect(usage.named('person linked').map((e) => e.created_contact)).toEqual([
            'yes',
            'no',
            'no',
        ])
    })
})
