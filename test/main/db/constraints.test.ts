// The database's own backstops, hit with raw inserts that skip the handlers.
// These are what stop a write made in db:studio or by a buggy handler; the
// handler checks are what turn the same mistakes into readable messages.
import { describe, expect, it } from 'vitest'
import * as schema from '../../../src/db/schema'
import { setupTestDb, writableDb } from '../helpers/db'
import {
    isoDaysFromNow,
    makeApplicationDocument,
    makeApplicationQuestion,
    makeApplicationStatusOption,
    makeApplicationTracker,
    makeApplicationTrackerStatus,
    makeCompany,
    makeCompensation,
    makeCompensationItem,
    makeCompanyLocation,
    makeEducation,
    makeJobListing,
    makeJobSearch,
    makeJobSearchActivity,
    makeJournalEntry,
    makeJournalTag,
    makeNavigatorFolder,
    makeProConRule,
    makeUser,
    makeWorkExperience,
    makeWorkExperienceReference,
} from '../helpers/factories'

setupTestDb()

const MALFORMED = '[{"label": "Site"'

describe('database constraints', () => {
    it('enforce foreign keys', async () => {
        await expect(
            writableDb()
                .insert(schema.applicationTrackerTable)
                .values({ jobSearchId: 'nope', jobListingId: 'nope' }),
        ).rejects.toThrow()
    })

    it.each([
        ['negative minutes', { commuteMinutes: -1 }],
        ['too many minutes', { commuteMinutes: 601 }],
        ['too many miles', { commuteMiles: 1001 }],
    ])('refuse a company location with %s', async (_label, values) => {
        await expect(makeCompanyLocation(values)).rejects.toThrow()
    })

    it.each([
        ['0', 0],
        ['negative', -5],
        ['past the most', 50_001],
    ])('refuse an application question character limit that is %s', async (_label, limit) => {
        await expect(makeApplicationQuestion({ characterLimit: limit })).rejects.toThrow()
    })

    it('refuse a fractional application question character limit', async () => {
        await expect(makeApplicationQuestion({ characterLimit: 2.5 })).rejects.toThrow()
    })

    it.each([
        ['goal period', { applicationGoalPeriod: 'fortnight' }],
        ['calendar target', { calendarTarget: 'icloud' }],
        ['thinking level', { aiEffort: 'extreme' }],
        ['research thinking level', { researchAiEffort: 'extreme' }],
        ['interview thinking level', { interviewAiEffort: 'extreme' }],
        ['resume thinking level', { resumeAiEffort: 'extreme' }],
        ['theme', { theme: 'purple' }],
    ])('refuse a user or device %s outside the list', async (_label, values) => {
        await expect(makeUser(values)).rejects.toThrow()
    })

    it('refuse a company logo source outside the list', async () => {
        await expect(makeCompany({ logoSource: 'scraped-by-hand' })).rejects.toThrow()
    })

    it.each([null, 'interview'])('refuse pay on a step of kind %s', async (kind) => {
        const compensation = await makeCompensation()
        await expect(
            makeApplicationTrackerStatus({ compensationId: compensation.id, kind }),
        ).rejects.toThrow()
    })

    it.each(['offer', 'counter', 'accepted'])('allow pay on a %s step', async (kind) => {
        const compensation = await makeCompensation()
        await expect(
            makeApplicationTrackerStatus({ compensationId: compensation.id, kind }),
        ).resolves.toBeTruthy()
    })

    it('allow an application question with no character limit', async () => {
        await expect(makeApplicationQuestion({ characterLimit: null })).resolves.toBeTruthy()
    })

    it('give a journal tag exactly one owner (sc-334)', async () => {
        const job = await makeWorkExperience()
        const school = await makeEducation()
        const tag = (values: object) =>
            writableDb()
                .insert(schema.journalTagTable)
                .values({ id: crypto.randomUUID(), name: 'Go', ...values })
        await expect(tag({})).rejects.toThrow()
        await expect(tag({ workExperienceId: job.id, educationId: school.id })).rejects.toThrow()
        await expect(tag({ educationId: school.id })).resolves.toBeTruthy()
    })

    it('let a row hold a tag name live only once, ignoring case (sc-334)', async () => {
        const job = await makeWorkExperience()
        await makeJournalTag({ workExperienceId: job.id, name: 'Go', id: 'a' })
        await expect(
            makeJournalTag({ workExperienceId: job.id, name: 'GO', id: 'b' }),
        ).rejects.toThrow()
        await makeJournalTag({
            workExperienceId: job.id,
            name: 'go',
            id: 'c',
            objectDeleted: isoDaysFromNow(-1),
        })
        await expect(makeJournalTag({ name: 'Go', id: 'd' })).resolves.toBeTruthy()
    })

    it('allow exactly one user row', async () => {
        await makeUser()
        await expect(
            writableDb().insert(schema.userTable).values({ id: 'second' }),
        ).rejects.toThrow()
    })

    it('let only one live listing hold a compensation', async () => {
        const pay = await makeCompensation()
        await makeJobListing({ compensationId: pay.id })
        await expect(makeJobListing({ compensationId: pay.id })).rejects.toThrow()
    })

    it('let only one live timeline event hold a compensation', async () => {
        const pay = await makeCompensation()
        await makeApplicationTrackerStatus({ compensationId: pay.id })
        await expect(makeApplicationTrackerStatus({ compensationId: pay.id })).rejects.toThrow()
    })

    it('let a deleted event share a compensation with a live one', async () => {
        const pay = await makeCompensation()
        await makeApplicationTrackerStatus({
            compensationId: pay.id,
            objectDeleted: isoDaysFromNow(-1),
        })
        await expect(
            makeApplicationTrackerStatus({ compensationId: pay.id }),
        ).resolves.toBeDefined()
    })

    it('refuse a compensation item category outside pay and benefit', async () => {
        await expect(makeCompensationItem({ category: 'perk' })).rejects.toThrow()
    })

    it('let a deleted listing share a compensation with a live one', async () => {
        const pay = await makeCompensation()
        await makeJobListing({ compensationId: pay.id, objectDeleted: isoDaysFromNow(-1) })
        await expect(makeJobListing({ compensationId: pay.id })).resolves.toBeDefined()
    })

    it('let only one live tracker own a listing', async () => {
        const tracker = await makeApplicationTracker()
        await expect(
            makeApplicationTracker({ jobListingId: tracker.jobListingId }),
        ).rejects.toThrow()
        await expect(
            makeApplicationTracker({
                jobListingId: tracker.jobListingId,
                objectDeleted: isoDaysFromNow(-1),
            }),
        ).resolves.toBeDefined()
    })

    it('give a document link exactly one target', async () => {
        await expect(
            makeApplicationDocument({ fileName: null, fileHash: null, documentId: null }),
        ).rejects.toThrow()
        await expect(
            makeApplicationDocument({
                fileName: 'a.pdf',
                fileHash: 'h',
                documentId: 'doc-1',
            }),
        ).rejects.toThrow()
        await expect(makeApplicationDocument({ documentId: 'doc-1' })).resolves.toBeDefined()
    })

    it('give an attached file its hash and nothing else one (sc-335)', async () => {
        await expect(
            makeApplicationDocument({ fileName: 'a.pdf', fileHash: null }),
        ).rejects.toThrow()
        await expect(
            makeApplicationDocument({ fileName: null, fileHash: 'h', documentId: 'doc-1' }),
        ).rejects.toThrow()
    })

    it('give only an applications navigator folder a job search (sc-375)', async () => {
        const search = await makeJobSearch()
        await expect(
            makeNavigatorFolder({ section: 'applications', jobSearchId: search.id }),
        ).resolves.toBeDefined()
        await expect(makeNavigatorFolder({ section: 'applications' })).rejects.toThrow()
        await expect(makeNavigatorFolder({ jobSearchId: search.id })).rejects.toThrow()
        await expect(makeNavigatorFolder({ section: 'pdfs' })).rejects.toThrow()
    })

    it('refuse a navigator folder with a blank or long name or a bad color (sc-375)', async () => {
        await expect(makeNavigatorFolder({ color: '#2563eB' })).resolves.toBeDefined()
        await expect(makeNavigatorFolder({ name: '' })).rejects.toThrow()
        await expect(makeNavigatorFolder({ name: 'x'.repeat(101) })).rejects.toThrow()
        await expect(makeNavigatorFolder({ color: 'red' })).rejects.toThrow()
        await expect(makeNavigatorFolder({ color: '#2563eb0' })).rejects.toThrow()
    })

    it('refuse a status kind outside the list on a step or a preset, allowing none (sc-514)', async () => {
        await expect(makeApplicationTrackerStatus({ kind: null })).resolves.toBeDefined()
        await expect(makeApplicationTrackerStatus({ kind: 'hired' })).rejects.toThrow()
        await expect(makeApplicationStatusOption({ kind: null })).resolves.toBeDefined()
        await expect(makeApplicationStatusOption({ kind: 'hired' })).rejects.toThrow()
    })

    it('refuse a timeline step contact method outside the list (sc-500)', async () => {
        await expect(
            makeApplicationTrackerStatus({ contactMethod: 'phone' }),
        ).resolves.toBeDefined()
        await expect(makeApplicationTrackerStatus({ contactMethod: null })).resolves.toBeDefined()
        await expect(makeApplicationTrackerStatus({ contactMethod: 'fax' })).rejects.toThrow()
    })

    it('refuse a work search activity kind or contact method outside the lists (sc-499)', async () => {
        await expect(
            makeJobSearchActivity({ kind: 'workshop', contactMethod: 'inPerson' }),
        ).resolves.toBeDefined()
        await expect(makeJobSearchActivity({ kind: 'party' })).rejects.toThrow()
        await expect(makeJobSearchActivity({ contactMethod: 'fax' })).rejects.toThrow()
    })

    // A list cut off mid-entry, as a crash or a hand edit could leave it.
    it.each([
        ['user links', () => makeUser({ links: MALFORMED })],
        ['hidden profile links', () => makeUser({ hiddenProfileLinks: MALFORMED })],
        ['resume checks', () => makeUser({ resumeValidation: MALFORMED })],
        ['AI prompts', () => makeUser({ aiPrompts: MALFORMED })],
        ['keyboard shortcuts', () => makeUser({ keyboardShortcuts: MALFORMED })],
        ['other resume folders', () => makeUser({ otherResumeFolders: MALFORMED })],
        ['company profile', () => makeCompany({ profile: MALFORMED })],
        ['company research', () => makeCompany({ research: MALFORMED })],
        ['pay item details', () => makeCompensationItem({ details: MALFORMED })],
        ['listing skills', () => makeJobListing({ skills: MALFORMED })],
        ['key metrics', () => makeJournalEntry({ keyMetrics: MALFORMED })],
        ['navigator folder documents', () => makeNavigatorFolder({ documents: MALFORMED })],
        ['pro/con rule condition', () => makeProConRule({ condition: MALFORMED })],
    ])('refuse malformed JSON in %s (sc-707)', async (_label, make) => {
        await expect(make()).rejects.toThrow()
    })

    it('allow no company profile, research or pay item details (sc-707)', async () => {
        await expect(makeCompany({ profile: null, research: null })).resolves.toBeDefined()
        await expect(makeCompensationItem({ details: null })).resolves.toBeDefined()
    })

    it('refuse a document link kind outside resume and cover letter', async () => {
        await expect(makeApplicationDocument({ kind: 'portfolio' })).rejects.toThrow()
    })

    it('let a file or document be linked live to an application only once', async () => {
        const file = await makeApplicationDocument()
        const sameFile = {
            applicationTrackerId: file.applicationTrackerId,
            fileName: 'other name.pdf',
            fileHash: file.fileHash,
        }
        await expect(makeApplicationDocument(sameFile)).rejects.toThrow()
        await expect(
            makeApplicationDocument({ ...sameFile, objectDeleted: isoDaysFromNow(-1) }),
        ).resolves.toBeDefined()

        const doc = await makeApplicationDocument({ documentId: 'doc-1' })
        const sameDoc = { applicationTrackerId: doc.applicationTrackerId, documentId: 'doc-1' }
        await expect(makeApplicationDocument(sameDoc)).rejects.toThrow()
    })

    it('let a contact be a live reference for a job only once', async () => {
        const ref = await makeWorkExperienceReference()
        // Fresh ids, so the partial index is what refuses rather than the natural-key primary key.
        const pair = {
            id: crypto.randomUUID(),
            workExperienceId: ref.workExperienceId,
            contactId: ref.contactId,
        }
        await expect(makeWorkExperienceReference(pair)).rejects.toThrow()

        await expect(
            makeWorkExperienceReference({
                ...pair,
                id: crypto.randomUUID(),
                objectDeleted: isoDaysFromNow(-1),
            }),
        ).resolves.toBeDefined()
    })
})
