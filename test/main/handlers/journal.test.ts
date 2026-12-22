// The job journal: work experiences, their entries, and the contacts who can
// vouch for them. All three share the text, month and JSON-column rules in
// main/handlers/shared.ts and shared/journal.ts.
import { describe, expect, it } from 'vitest'
import * as schema from '../../../src/db/schema'
import {
    CreateAward,
    GetAllAwards,
    GetAward,
    UpdateAward,
} from '../../../src/main/handlers/awardHandler'
import {
    CreateCertification,
    GetAllCertifications,
    GetCertification,
    UpdateCertification,
} from '../../../src/main/handlers/certificationHandler'
import { CreateContact, GetContact, UpdateContact } from '../../../src/main/handlers/contactHandler'
import {
    CreateEducation,
    GetAllEducation,
    GetEducation,
    UpdateEducation,
} from '../../../src/main/handlers/educationHandler'
import {
    CreateJournalEntry,
    DeleteJournalEntry,
    GetJournalEntry,
    GetJournalEntryTypes,
    GetStandaloneJournalEntries,
    RestoreJournalEntry,
    UpdateJournalEntry,
} from '../../../src/main/handlers/journalEntryHandler'
import {
    CreateSkill,
    DeleteSkill,
    GetAllSkills,
    GetJournalSkillNames,
    RestoreSkill,
    UpdateSkill,
} from '../../../src/main/handlers/skillHandler'
import { journalTagId, skillId, workExperienceReferenceId } from '../../../src/db/naturalIds'
import {
    CreateWorkExperience,
    CreateWorkExperienceWithEntries,
    DeleteWorkExperience,
    GetAllWorkExperiences,
    GetWorkExperience,
    RestoreWorkExperience,
    SaveStandaloneEntries,
    SaveWorkExperienceWithEntries,
    UpdateWorkExperience,
} from '../../../src/main/handlers/workExperienceHandler'
import {
    CreateWorkExperienceReference,
    DeleteWorkExperienceReference,
    UpdateWorkExperienceReference,
} from '../../../src/main/handlers/workExperienceReferenceHandler'
import { AppError } from '../../../src/main/handlers/shared'
import { journalSkills, MAX_SKILL_NOTE_LENGTH } from '../../../src/shared/skills'
import type {
    NewAward,
    NewCertification,
    NewContact,
    NewEducation,
    NewJournalEntry,
    NewWorkExperience,
} from '../../../src/models'
import { useFakeClock } from '../helpers/clock'
import { recordUsage } from '../helpers/usage'
import { setupTestDb, writableDb } from '../helpers/db'
import {
    isoDaysFromNow,
    makeAward,
    makeCertification,
    makeCompany,
    makeContact,
    makeEducation,
    makeJournalEntry,
    makeSkill,
    makeWorkExperience,
    makeWorkExperienceReference,
    makeJournalTag,
    rawRow,
    tagRow,
} from '../helpers/factories'

setupTestDb()

/** Month-range and text rules, shared by experiences and entries. */
type Case<T> = [label: string, bad: Partial<T>]

const BAD_MONTHS: Case<{ startMonth: string; endMonth: string }>[] = [
    ['a malformed start month', { startMonth: '2024-3' }],
    ['month 13', { startMonth: '2024-13' }],
    ['a full date', { endMonth: '2024-03-01' }],
    ['an end before the start', { startMonth: '2024-05', endMonth: '2024-04' }],
]

function newExperience(overrides: Partial<NewWorkExperience> = {}): NewWorkExperience {
    return {
        companyId: null,
        title: 'Senior Engineer',
        description: 'Built things.',
        startMonth: '2021-03',
        endMonth: '2024-06',
        tags: ['typescript'],
        ...overrides,
    }
}

const NEW_COMPANY = {
    name: 'Fresh Co',
    url: null,
    description: null,
    phone: null,
    reviewsUrl: null,
    reviewsRating: null,
}

function newEntry(overrides: Partial<NewJournalEntry> = {}): NewJournalEntry {
    return {
        workExperienceId: null,
        type: 'project',
        title: 'Cut CI time in half',
        description: null,
        startMonth: '2023-01',
        endMonth: '2023-04',
        keyMetrics: [{ value: '50%', label: 'faster CI' }],
        tags: [],
        ...overrides,
    }
}

function newContact(overrides: Partial<NewContact> = {}): NewContact {
    return {
        firstName: 'Priya',
        lastName: 'Shah',
        email: 'priya@example.com',
        phone: null,
        profileUrl: null,
        notes: null,
        jobTitle: 'Engineering Manager',
        companyId: null,
        preferredContactMethod: 'email',
        agreedToBeReference: true,
        ...overrides,
    }
}

describe('work experience', () => {
    it('normalizes text and tags on the way in', async () => {
        const id = await CreateWorkExperience(
            newExperience({
                title: '  Staff Engineer  ',
                description: '   ',
                tags: [' Go ', 'go', 'GO', '', 'Rust'],
            }),
        )
        expect(await GetWorkExperience(id)).toMatchObject({
            title: 'Staff Engineer',
            description: null,
            tags: ['Go', 'Rust'],
        })
    })

    it('allows a current role with no end month', async () => {
        const id = await CreateWorkExperience(newExperience({ endMonth: null }))
        expect((await GetWorkExperience(id))?.endMonth).toBeNull()
    })

    it.each<Case<NewWorkExperience>>([
        ...BAD_MONTHS,
        ['a blank title', { title: '  ' }],
        ['tags that are not strings', { tags: [1, 2] as never }],
        ['tags that are not a list', { tags: 'go' as never }],
        ['a description that is not text', { description: 42 as never }],
    ])('refuses %s', async (_label, bad) => {
        await expect(CreateWorkExperience(newExperience(bad))).rejects.toThrow(AppError)
    })

    it('makes newCompany in the same write and links it, on create and update', async () => {
        const newCompany = { ...NEW_COMPANY, name: 'Made Here' }
        const id = await CreateWorkExperience({ ...newExperience(), newCompany })
        expect((await GetWorkExperience(id))?.company?.name).toBe('Made Here')
        const updated = await UpdateWorkExperience({
            ...newExperience(),
            id,
            newCompany: { ...NEW_COMPANY, name: 'Moved To' },
        })
        expect(updated.company?.name).toBe('Moved To')
    })

    it('leaves no company behind when the job or one of its entries is refused', async () => {
        await expect(
            CreateWorkExperience({ ...newExperience({ title: ' ' }), newCompany: NEW_COMPANY }),
        ).rejects.toThrow(AppError)
        await expect(
            CreateWorkExperienceWithEntries({
                ...newExperience(),
                newCompany: NEW_COMPANY,
                entries: [ownEntry('')],
            }),
        ).rejects.toThrow(AppError)
        const row = await makeWorkExperience()
        await expect(
            SaveWorkExperienceWithEntries({
                experience: { ...newExperience(), id: row.id, newCompany: NEW_COMPANY },
                created: [ownEntry('')],
                updated: [],
                removed: [],
            }),
        ).rejects.toThrow(AppError)
        expect(await writableDb().select().from(schema.companyTable)).toEqual([])
    })

    it('refuses a deleted company, on create and update', async () => {
        const dead = await makeCompany({ objectDeleted: isoDaysFromNow(-1) })
        await expect(CreateWorkExperience(newExperience({ companyId: dead.id }))).rejects.toThrow(
            AppError,
        )
        const row = await makeWorkExperience()
        await expect(
            UpdateWorkExperience({ ...newExperience({ companyId: dead.id }), id: row.id }),
        ).rejects.toThrow(AppError)
    })

    it('hydrates its company, live entries in position order, and live references', async () => {
        const company = await makeCompany()
        const experience = await makeWorkExperience({ companyId: company.id })
        // Created first but placed second: position is the order, not creation time.
        const second = await makeJournalEntry({
            workExperienceId: experience.id,
            position: 'a1',
            objectCreated: isoDaysFromNow(-2),
        })
        const first = await makeJournalEntry({
            workExperienceId: experience.id,
            position: 'a0',
            objectCreated: isoDaysFromNow(-1),
        })
        await makeJournalEntry({
            workExperienceId: experience.id,
            objectDeleted: isoDaysFromNow(-1),
        })
        const contact = await makeContact({ companyId: company.id })
        const ref = await makeWorkExperienceReference({
            workExperienceId: experience.id,
            contactId: contact.id,
        })
        await makeWorkExperienceReference({
            workExperienceId: experience.id,
            objectDeleted: isoDaysFromNow(-1),
        })

        const read = await GetWorkExperience(experience.id)

        expect(read?.company?.id).toBe(company.id)
        expect(read?.entries.map((e) => e.id)).toEqual([first.id, second.id])
        expect(read?.references.map((r) => r.id)).toEqual([ref.id])
        expect(read?.references[0]?.contact.company?.id).toBe(company.id)
    })
})

/** An entry as a job-level save sends it, without its job's id. */
function ownEntry(title: string, overrides: Partial<NewJournalEntry> = {}) {
    const { workExperienceId: _, ...entry } = newEntry({ title, ...overrides })
    return entry
}

describe('work experience with entries', () => {
    it('writes a new job and its entries in the order given, under the new job', async () => {
        const other = await makeWorkExperience()
        const titles = ['First', 'Second', 'Third', 'Fourth', 'Fifth']
        const created = await CreateWorkExperienceWithEntries({
            ...newExperience(),
            // A stray id in the payload must not move an entry to another job.
            entries: titles.map((t) => ({ ...ownEntry(t), workExperienceId: other.id }) as never),
        })

        expect(created.title).toBe('Senior Engineer')
        expect(created.entries.map((e) => e.title)).toEqual(titles)
        expect(created.entries.every((e) => e.workExperienceId === created.id)).toBe(true)
        expect(await GetWorkExperience(created.id)).toEqual(created)
    })

    it('writes nothing when one entry is refused', async () => {
        const before = (await GetAllWorkExperiences()).length
        await expect(
            CreateWorkExperienceWithEntries({
                ...newExperience(),
                entries: [ownEntry('Fine'), ownEntry('')],
            }),
        ).rejects.toThrow(AppError)
        expect(await GetAllWorkExperiences()).toHaveLength(before)
    })

    it('refuses entries that are not a list', async () => {
        await expect(
            CreateWorkExperienceWithEntries({ ...newExperience(), entries: {} as never }),
        ).rejects.toThrow(AppError)
    })

    it('names the refused entry in the error', async () => {
        const bad = ownEntry('Launch', { startMonth: '2024-05', endMonth: '2024-01' })
        await expect(
            CreateWorkExperienceWithEntries({ ...newExperience(), entries: [bad] }),
        ).rejects.toThrow(/^Highlight "Launch": /)
        await expect(
            CreateWorkExperienceWithEntries({ ...newExperience(), entries: [ownEntry('')] }),
        ).rejects.toThrow(/^A highlight: /)
    })

    it('refuses a save with no experience', async () => {
        await expect(
            SaveWorkExperienceWithEntries({
                created: [],
                updated: [],
                removed: [],
            } as never),
        ).rejects.toThrow(AppError)
    })

    it('deletes and restores the job with its entries, as one undo does', async () => {
        const created = await CreateWorkExperienceWithEntries({
            ...newExperience(),
            entries: [ownEntry('Kept')],
        })
        await DeleteWorkExperience(created.id)
        expect(await GetJournalEntry(created.entries[0]!.id)).toBeNull()
        await RestoreWorkExperience(created.id)
        expect((await GetWorkExperience(created.id))?.entries.map((e) => e.title)).toEqual(['Kept'])
    })

    it("saves a job's edit, rewrites, removals and additions together", async () => {
        const job = await makeWorkExperience()
        const rewrite = await makeJournalEntry({ workExperienceId: job.id, position: 'a0' })
        const remove = await makeJournalEntry({ workExperienceId: job.id, position: 'a1' })

        const saved = await SaveWorkExperienceWithEntries({
            experience: { ...newExperience({ title: 'Staff Engineer' }), id: job.id },
            created: [ownEntry('Added')],
            updated: [{ ...ownEntry('Rewritten'), id: rewrite.id }],
            removed: [remove.id],
        })

        expect(saved.experience.title).toBe('Staff Engineer')
        expect(saved.experience.entries.map((e) => e.title)).toEqual(['Rewritten', 'Added'])
        expect(saved.createdIds).toEqual([saved.experience.entries[1]!.id])
        expect(saved.removedIds).toEqual([remove.id])
        expect(await GetJournalEntry(remove.id)).toBeNull()
    })

    it("skips a removal of an entry already deleted, or another job's", async () => {
        const job = await makeWorkExperience()
        const gone = await makeJournalEntry({
            workExperienceId: job.id,
            objectDeleted: isoDaysFromNow(-1),
        })
        const elsewhere = await makeJournalEntry({
            workExperienceId: (await makeWorkExperience()).id,
        })

        const saved = await SaveWorkExperienceWithEntries({
            experience: { ...newExperience(), id: job.id },
            created: [],
            updated: [],
            removed: [gone.id, elsewhere.id],
        })

        expect(saved.removedIds).toEqual([])
        expect(await GetJournalEntry(elsewhere.id)).not.toBeNull()
    })

    it("skips a rewrite of an entry deleted meanwhile, or another job's", async () => {
        const job = await makeWorkExperience()
        const gone = await makeJournalEntry({
            workExperienceId: job.id,
            objectDeleted: isoDaysFromNow(-1),
        })
        const elsewhere = await makeJournalEntry({
            workExperienceId: (await makeWorkExperience()).id,
        })

        const saved = await SaveWorkExperienceWithEntries({
            experience: { ...newExperience(), id: job.id },
            created: [ownEntry('Added')],
            updated: [
                { ...ownEntry('Revived'), id: gone.id },
                { ...ownEntry('Stolen'), id: elsewhere.id },
            ],
            removed: [],
        })

        expect(saved.experience.entries.map((e) => e.title)).toEqual(['Added'])
        expect((await GetJournalEntry(elsewhere.id))?.workExperienceId).toBe(
            elsewhere.workExperienceId,
        )
        expect((await GetJournalEntry(elsewhere.id))?.title).toBe(elsewhere.title)
    })

    it('writes nothing when one change is refused', async () => {
        const job = await makeWorkExperience({ title: 'Engineer' })
        const remove = await makeJournalEntry({ workExperienceId: job.id })

        await expect(
            SaveWorkExperienceWithEntries({
                experience: { ...newExperience({ title: 'Staff Engineer' }), id: job.id },
                created: [ownEntry('')],
                updated: [],
                removed: [remove.id],
            }),
        ).rejects.toThrow(AppError)

        const read = await GetWorkExperience(job.id)
        expect(read?.title).toBe('Engineer')
        expect(read?.entries.map((e) => e.id)).toEqual([remove.id])
    })
})

describe('outside-work entries saved together', () => {
    it('saves rewrites, removals and additions, and returns the list after', async () => {
        const rewrite = await makeJournalEntry({ position: 'a0' })
        const remove = await makeJournalEntry({ position: 'a1' })

        const saved = await SaveStandaloneEntries({
            created: [ownEntry('Added')],
            updated: [{ ...ownEntry('Rewritten'), id: rewrite.id }],
            removed: [remove.id],
        })

        expect(saved.entries.map((e) => e.title)).toEqual(['Rewritten', 'Added'])
        expect(saved.entries.every((e) => e.workExperienceId === null)).toBe(true)
        expect(saved.createdIds).toEqual([saved.entries[1]!.id])
        expect(saved.removedIds).toEqual([remove.id])
        expect(await GetJournalEntry(remove.id)).toBeNull()
    })

    it("skips a job's entries, whatever is asked", async () => {
        const job = await makeWorkExperience()
        const jobs = await makeJournalEntry({ workExperienceId: job.id, title: 'Job work' })

        const saved = await SaveStandaloneEntries({
            created: [],
            updated: [{ ...ownEntry('Stolen'), id: jobs.id }],
            removed: [jobs.id],
        })

        expect(saved.removedIds).toEqual([])
        expect(await GetJournalEntry(jobs.id)).toMatchObject({
            title: 'Job work',
            workExperienceId: job.id,
        })
    })

    it('writes nothing when one change is refused', async () => {
        const remove = await makeJournalEntry()

        await expect(
            SaveStandaloneEntries({ created: [ownEntry('')], updated: [], removed: [remove.id] }),
        ).rejects.toThrow(AppError)

        expect(await GetJournalEntry(remove.id)).not.toBeNull()
    })
})

describe('journal entry', () => {
    it('normalizes key metrics, dropping rows blank on both sides', async () => {
        const id = await CreateJournalEntry(
            newEntry({
                keyMetrics: [
                    { value: ' 40% ', label: ' faster builds ' },
                    { value: '  ', label: '' },
                    { value: '3', label: '' },
                ],
            }),
        )
        expect((await GetJournalEntry(id))?.keyMetrics).toEqual([
            { value: '40%', label: 'faster builds' },
            { value: '3', label: '' },
        ])
    })

    it.each<Case<NewJournalEntry>>([
        ...BAD_MONTHS,
        ['a blank type', { type: ' ' }],
        ['a blank title', { title: '' }],
        ['metrics that are not a list', { keyMetrics: {} as never }],
        ['a metric missing its label', { keyMetrics: [{ value: '1' }] as never }],
        ['a metric that is not an object', { keyMetrics: ['40%'] as never }],
    ])('refuses %s', async (_label, bad) => {
        await expect(CreateJournalEntry(newEntry(bad))).rejects.toThrow(AppError)
    })

    it('can stand alone, or belong to a live experience', async () => {
        const experience = await makeWorkExperience()
        const standalone = await CreateJournalEntry(newEntry())
        const owned = await CreateJournalEntry(newEntry({ workExperienceId: experience.id }))
        expect((await GetJournalEntry(standalone))?.workExperienceId).toBeNull()
        expect((await GetJournalEntry(owned))?.workExperienceId).toBe(experience.id)
    })

    it("lists live stand-alone entries in position order, leaving out a job's own", async () => {
        const experience = await makeWorkExperience()
        await makeJournalEntry({ title: 'Newer', position: 'a1' })
        await makeJournalEntry({ title: 'Older', position: 'a0' })
        await makeJournalEntry({ title: 'Deleted', objectDeleted: isoDaysFromNow(-1) })
        await makeJournalEntry({ title: 'Job', workExperienceId: experience.id })

        const titles = (await GetStandaloneJournalEntries()).map((e) => e.title)

        expect(titles).toEqual(['Older', 'Newer'])
    })

    it('refuses a deleted experience', async () => {
        const dead = await makeWorkExperience({ objectDeleted: isoDaysFromNow(-1) })
        await expect(CreateJournalEntry(newEntry({ workExperienceId: dead.id }))).rejects.toThrow(
            AppError,
        )
    })

    it('can move to another experience on update', async () => {
        const from = await makeWorkExperience()
        const to = await makeWorkExperience()
        const row = await makeJournalEntry({ workExperienceId: from.id })
        const moved = await UpdateJournalEntry({
            ...newEntry({ workExperienceId: to.id }),
            id: row.id,
        })
        expect(moved.workExperienceId).toBe(to.id)
    })

    it('goes last among the new job’s entries when it moves there', async () => {
        const from = await makeWorkExperience()
        const to = await makeWorkExperience()
        await makeJournalEntry({ workExperienceId: to.id, title: 'Already there', position: 'a5' })
        const row = await makeJournalEntry({ workExperienceId: from.id, position: 'a0' })

        await UpdateJournalEntry({ ...newEntry({ workExperienceId: to.id }), id: row.id })

        expect((await GetWorkExperience(to.id))?.entries.map((e) => e.id).at(-1)).toBe(row.id)
    })

    it('keeps its place when edited without moving', async () => {
        const job = await makeWorkExperience()
        const row = await makeJournalEntry({ workExperienceId: job.id, position: 'a0' })
        await makeJournalEntry({ workExperienceId: job.id, position: 'a1' })

        await UpdateJournalEntry({
            ...newEntry({ workExperienceId: job.id, title: 'Edited' }),
            id: row.id,
        })

        expect((await GetWorkExperience(job.id))?.entries[0]?.id).toBe(row.id)
    })

    it('goes after a deleted entry, so restoring that one keeps both in order', async () => {
        const job = await makeWorkExperience()
        const deleted = await makeJournalEntry({ workExperienceId: job.id, position: 'a3' })
        await DeleteJournalEntry(deleted.id)
        const added = await CreateJournalEntry(newEntry({ workExperienceId: job.id }))
        await RestoreJournalEntry(deleted.id)

        expect((await GetWorkExperience(job.id))?.entries.map((e) => e.id)).toEqual([
            deleted.id,
            added,
        ])
    })

    it('goes last among stand-alone entries, whatever its creation time', async () => {
        await makeJournalEntry({ title: 'Placed', position: 'a2' })
        await CreateJournalEntry(newEntry({ title: 'New' }))

        const titles = (await GetStandaloneJournalEntries()).map((e) => e.title)

        expect(titles).toEqual(['Placed', 'New'])
    })

    it('lists the distinct live types, sorted', async () => {
        await makeJournalEntry({ type: 'shoutout' })
        await makeJournalEntry({ type: 'project' })
        await makeJournalEntry({ type: 'project' })
        await makeJournalEntry({ type: 'talk', objectDeleted: isoDaysFromNow(-1) })
        expect(await GetJournalEntryTypes()).toEqual(['project', 'shoutout'])
    })
})

describe('contact', () => {
    it('trims text and writes blanks as null', async () => {
        const id = await CreateContact(
            newContact({ firstName: ' Priya ', lastName: '  ', email: ' p@example.com ' }),
        )
        expect(await GetContact(id)).toMatchObject({
            firstName: 'Priya',
            lastName: null,
            email: 'p@example.com',
        })
    })

    it.each([
        ['a blank first name', { firstName: '  ' }],
        ['an email that is not text', { email: 5 as unknown as string }],
        ['agreedToBeReference that is not a boolean', { agreedToBeReference: 'yes' as never }],
    ])('refuses %s', async (_label, bad) => {
        await expect(CreateContact(newContact(bad))).rejects.toThrow(AppError)
    })

    it('hydrates a live company and refuses a deleted one', async () => {
        const company = await makeCompany()
        const id = await CreateContact(newContact({ companyId: company.id }))
        expect((await GetContact(id))?.company?.id).toBe(company.id)

        const dead = await makeCompany({ objectDeleted: isoDaysFromNow(-1) })
        await expect(CreateContact(newContact({ companyId: dead.id }))).rejects.toThrow(AppError)
    })

    it('ignores a photo file name in the update payload', async () => {
        const row = await makeContact()
        await UpdateContact({
            ...newContact(),
            id: row.id,
            photoFileName: '../../evil.png',
        } as Parameters<typeof UpdateContact>[0])
        expect((await rawRow(schema.contactTable, row.id))?.photoFileName).toBeNull()
    })
})

describe('work experience reference', () => {
    it('refuses the same person twice for one job, with a readable message', async () => {
        const ref = await makeWorkExperienceReference()
        await expect(
            CreateWorkExperienceReference({
                workExperienceId: ref.workExperienceId,
                contactId: ref.contactId,
                relationship: null,
            }),
        ).rejects.toThrow('That person is already a reference for this job')
    })

    it('gives the pair its natural-key id (sc-332)', async () => {
        const experience = await makeWorkExperience()
        const contact = await makeContact()
        const id = await CreateWorkExperienceReference({
            workExperienceId: experience.id,
            contactId: contact.id,
            relationship: null,
        })
        expect(id).toBe(workExperienceReferenceId(experience.id, contact.id))
    })

    it('revives the deleted link when the pair is added again, listed last (sc-332)', async () => {
        const experience = await makeWorkExperience()
        const ref = await makeWorkExperienceReference({
            workExperienceId: experience.id,
            objectCreated: isoDaysFromNow(-2),
        })
        await makeWorkExperienceReference({
            workExperienceId: experience.id,
            objectCreated: isoDaysFromNow(-1),
        })
        await DeleteWorkExperienceReference(ref.id)
        const id = await CreateWorkExperienceReference({
            workExperienceId: ref.workExperienceId,
            contactId: ref.contactId,
            relationship: ' peer ',
        })
        expect(id).toBe(ref.id)
        expect(await rawRow(schema.workExperienceReferenceTable, id)).toMatchObject({
            objectDeleted: null,
            relationship: 'peer',
        })
        const references = (await GetWorkExperience(experience.id))?.references
        expect(references?.map((r) => r.id).at(-1)).toBe(id)
    })

    it.each([
        [
            'experience',
            async () => ({
                workExperienceId: (await makeWorkExperience({ objectDeleted: isoDaysFromNow(-1) }))
                    .id,
                contactId: (await makeContact()).id,
            }),
        ],
        [
            'contact',
            async () => ({
                workExperienceId: (await makeWorkExperience()).id,
                contactId: (await makeContact({ objectDeleted: isoDaysFromNow(-1) })).id,
            }),
        ],
    ])('refuses a deleted %s', async (_label, ids) => {
        await expect(
            CreateWorkExperienceReference({ ...(await ids()), relationship: null }),
        ).rejects.toThrow(AppError)
    })

    it('updates the relationship, trimmed, and returns the hydrated contact', async () => {
        const ref = await makeWorkExperienceReference()
        const updated = await UpdateWorkExperienceReference({
            id: ref.id,
            relationship: ' client ',
        })
        expect(updated.relationship).toBe('client')
        expect(updated.contact.id).toBe(ref.contactId)

        const blanked = await UpdateWorkExperienceReference({ id: ref.id, relationship: '  ' })
        expect(blanked.relationship).toBeNull()
    })

    it('leaves the contact when the link is deleted', async () => {
        const ref = await makeWorkExperienceReference()
        await DeleteWorkExperienceReference(ref.id)
        expect(await GetContact(ref.contactId)).not.toBeNull()
    })
})

function newEducation(overrides: Partial<NewEducation> = {}): NewEducation {
    return {
        school: 'University of Colorado',
        degree: 'B.S.',
        fieldOfStudy: 'Computer Science',
        startMonth: '2014-08',
        endMonth: '2018-05',
        graduated: true,
        gpa: '3.7/4.0',
        description: null,
        tags: [],
        ...overrides,
    }
}

function newCertification(overrides: Partial<NewCertification> = {}): NewCertification {
    return {
        name: 'Certified Kubernetes Administrator',
        issuer: 'The Linux Foundation',
        issuedMonth: '2024-02',
        expiresMonth: '2027-02',
        credentialId: 'LF-1',
        url: 'training.linuxfoundation.org',
        description: null,
        tags: [],
        ...overrides,
    }
}

describe('education', () => {
    it('normalizes text and tags on the way in', async () => {
        const id = await CreateEducation(
            newEducation({ school: '  CU Boulder ', degree: ' ', gpa: '', tags: ['Java', 'java'] }),
        )
        expect(await GetEducation(id)).toMatchObject({
            school: 'CU Boulder',
            degree: null,
            gpa: null,
            tags: ['Java'],
        })
    })

    it('stores that the user did not graduate', async () => {
        const id = await CreateEducation(newEducation({ graduated: false }))
        expect((await GetEducation(id))?.graduated).toBe(false)
    })

    it('allows an end month with no start, and no months at all', async () => {
        const graduated = await CreateEducation(newEducation({ startMonth: null }))
        expect((await GetEducation(graduated))?.endMonth).toBe('2018-05')
        const undated = await CreateEducation(newEducation({ startMonth: null, endMonth: null }))
        expect((await GetEducation(undated))?.endMonth).toBeNull()
    })

    it.each<Case<NewEducation>>([
        ...BAD_MONTHS,
        ['a blank school', { school: '  ' }],
        ['tags that are not a list', { tags: 'go' as never }],
        ['a GPA that is not text', { gpa: 3.8 as never }],
        ['graduated that is not a boolean', { graduated: 'no' as never }],
    ])('refuses %s, on create and update', async (_label, bad) => {
        await expect(CreateEducation(newEducation(bad))).rejects.toThrow(AppError)
        const row = await makeEducation()
        await expect(UpdateEducation({ ...newEducation(bad), id: row.id })).rejects.toThrow(
            AppError,
        )
    })

    it('refuses to update a deleted row', async () => {
        const row = await makeEducation({ objectDeleted: isoDaysFromNow(-1) })
        await expect(UpdateEducation({ ...newEducation(), id: row.id })).rejects.toThrow(AppError)
    })
})

describe('certification', () => {
    it('normalizes text and keeps the url as typed', async () => {
        const id = await CreateCertification(
            newCertification({ name: ' CKA ', issuer: '  ', url: ' credly.com/x ' }),
        )
        expect(await GetCertification(id)).toMatchObject({
            name: 'CKA',
            issuer: null,
            url: 'credly.com/x',
        })
    })

    it('allows one that never expires', async () => {
        const id = await CreateCertification(newCertification({ expiresMonth: null }))
        expect((await GetCertification(id))?.expiresMonth).toBeNull()
    })

    it.each<Case<NewCertification>>([
        ['a malformed issue month', { issuedMonth: '2024-3' }],
        ['a full expiry date', { expiresMonth: '2027-02-01' }],
        ['an expiry before the issue', { issuedMonth: '2024-05', expiresMonth: '2024-04' }],
        ['a blank name', { name: '' }],
        ['tags that are not strings', { tags: [1] as never }],
    ])('refuses %s, on create and update', async (_label, bad) => {
        await expect(CreateCertification(newCertification(bad))).rejects.toThrow(AppError)
        const row = await makeCertification()
        await expect(UpdateCertification({ ...newCertification(bad), id: row.id })).rejects.toThrow(
            AppError,
        )
    })

    it('says which month is wrong', async () => {
        await expect(
            CreateCertification(
                newCertification({ issuedMonth: '2024-05', expiresMonth: '2024-04' }),
            ),
        ).rejects.toThrow('expiry is before issue month')
    })
})

describe('award', () => {
    function newAward(overrides: Partial<NewAward> = {}): NewAward {
        return {
            workExperienceId: null,
            name: 'Employee of the Year',
            issuer: 'Acme',
            description: null,
            receivedMonth: '2024-03',
            tags: [],
            ...overrides,
        }
    }

    it('normalizes text', async () => {
        const id = await CreateAward(newAward({ name: ' MVP ', issuer: '  ' }))
        expect(await GetAward(id)).toMatchObject({ name: 'MVP', issuer: null })
    })

    it('can stand alone, or belong to a live experience', async () => {
        const experience = await makeWorkExperience()
        const standalone = await CreateAward(newAward())
        const linked = await CreateAward(newAward({ workExperienceId: experience.id }))
        expect((await GetAward(standalone))?.workExperienceId).toBeNull()
        expect((await GetAward(linked))?.workExperienceId).toBe(experience.id)
    })

    it.each<Case<NewAward>>([
        ['a blank name', { name: ' ' }],
        ['a malformed month', { receivedMonth: '2024-3' }],
        ['a full date', { receivedMonth: '2024-03-01' }],
        ['tags that are not strings', { tags: [1] as never }],
    ])('refuses %s, on create and update', async (_label, bad) => {
        await expect(CreateAward(newAward(bad))).rejects.toThrow(AppError)
        const row = await makeAward()
        await expect(UpdateAward({ ...newAward(bad), id: row.id })).rejects.toThrow(AppError)
    })

    it('refuses a deleted experience, on create and update', async () => {
        const dead = await makeWorkExperience({ objectDeleted: isoDaysFromNow(-1) })
        await expect(CreateAward(newAward({ workExperienceId: dead.id }))).rejects.toThrow(AppError)
        const row = await makeAward()
        await expect(
            UpdateAward({ ...newAward({ workExperienceId: dead.id }), id: row.id }),
        ).rejects.toThrow(AppError)
    })

    it('outlives its experience, which it still names', async () => {
        const experience = await makeWorkExperience()
        const id = await CreateAward(newAward({ workExperienceId: experience.id }))
        await DeleteWorkExperience(experience.id)
        const award = await GetAward(id)
        expect(award).not.toBeNull()
        expect(award?.workExperienceId).toBe(experience.id)
        expect((await rawRow(schema.awardTable, id))?.objectDeleted).toBeNull()
    })

    it('can be saved again after its experience is deleted, with the link dropped', async () => {
        const experience = await makeWorkExperience()
        const row = await makeAward({ workExperienceId: experience.id })
        await DeleteWorkExperience(experience.id)
        const updated = await UpdateAward({ ...newAward(), id: row.id })
        expect(updated.workExperienceId).toBeNull()
    })
})

describe('skill restore', () => {
    it('brings a deleted skill back with its years', async () => {
        const id = await CreateSkill({ name: 'Rust', yearsOfExperience: 2, note: null })
        await DeleteSkill(id)
        expect(await RestoreSkill(id)).toBe(true)
        expect(await GetAllSkills()).toMatchObject([{ id, name: 'Rust', yearsOfExperience: 2 }])
    })

    it('is false once the name was added again, which revived the same row (sc-332)', async () => {
        const id = await CreateSkill({ name: 'Rust', yearsOfExperience: 2, note: null })
        await DeleteSkill(id)
        expect(await CreateSkill({ name: 'rust', yearsOfExperience: null, note: null })).toBe(id)
        expect(await RestoreSkill(id)).toBe(false)
        expect(await GetAllSkills()).toMatchObject([{ id, name: 'rust', yearsOfExperience: null }])
    })

    it('is false for a live or missing skill', async () => {
        const id = await CreateSkill({ name: 'Rust', yearsOfExperience: null, note: null })
        expect(await RestoreSkill(id)).toBe(false)
        expect(await RestoreSkill(crypto.randomUUID())).toBe(false)
    })
})

describe('skill ids (sc-332)', () => {
    const skill = (name: string, yearsOfExperience: number | null = null) => ({
        name,
        yearsOfExperience,
        note: null,
    })

    it('gives the same name the same id, however it is cased or padded', async () => {
        const id = await CreateSkill(skill('React'))
        expect(id).toBe(skillId('React'))
        expect(skillId(' REACT ')).toBe(id)
        await expect(CreateSkill(skill(' REACT '))).rejects.toThrow("'REACT' is already a skill")
    })

    it('revives a deleted skill when the name is added again, with the new values', async () => {
        const id = await CreateSkill({ name: 'Rust', yearsOfExperience: 2, note: 'old' })
        await DeleteSkill(id)
        expect(await CreateSkill(skill('RUST', 5))).toBe(id)
        expect(await rawRow(schema.skillTable, id)).toMatchObject({
            name: 'RUST',
            yearsOfExperience: 5,
            note: null,
            objectDeleted: null,
        })
    })

    it('renames to a new id and leaves a tombstone at the old one', async () => {
        const id = await CreateSkill(skill('Rust', 3))
        const renamed = await UpdateSkill({ ...skill('Go', 3), id })
        expect(renamed).toMatchObject({ id: skillId('Go'), name: 'Go', yearsOfExperience: 3 })
        expect((await rawRow(schema.skillTable, id))?.objectDeleted).toEqual(expect.any(String))
        expect(await GetAllSkills()).toMatchObject([{ id: skillId('Go'), name: 'Go' }])
    })

    it('keeps the id when only the case changes', async () => {
        const id = await CreateSkill(skill('react'))
        expect(await UpdateSkill({ ...skill('React', 1), id })).toMatchObject({ id, name: 'React' })
    })

    it('refuses a rename onto a live skill, leaving both', async () => {
        const rust = await CreateSkill(skill('Rust'))
        const go = await CreateSkill(skill('Go'))
        await expect(UpdateSkill({ ...skill('go'), id: rust })).rejects.toThrow('already a skill')
        expect((await GetAllSkills()).map((s) => s.id).sort()).toEqual([rust, go].sort())
    })

    it('revives the old row on a rename back, and a restore brings the other name back too', async () => {
        const rust = await CreateSkill(skill('Rust', 3))
        await UpdateSkill({ ...skill('Go', 3), id: rust })
        const back = await UpdateSkill({ ...skill('Rust', 4), id: skillId('Go') })
        expect(back).toMatchObject({ id: rust, yearsOfExperience: 4 })
        expect(await RestoreSkill(skillId('Go'))).toBe(true)
        expect((await GetAllSkills()).map((s) => s.name)).toEqual(['Go', 'Rust'])
    })
})

describe('skill note', () => {
    it('is trimmed, with blank stored as null', async () => {
        const id = await CreateSkill({
            name: 'Go',
            yearsOfExperience: null,
            note: '  Mostly backend ',
        })
        const blank = await CreateSkill({ name: 'Rust', yearsOfExperience: null, note: '  ' })
        const skills = await GetAllSkills()
        expect(skills.find((s) => s.id === id)?.note).toBe('Mostly backend')
        expect(skills.find((s) => s.id === blank)?.note).toBeNull()
    })

    it.each([
        ['not text', 42],
        ['too long', 'x'.repeat(MAX_SKILL_NOTE_LENGTH + 1)],
    ])('refuses a note that is %s', async (_label, note) => {
        await expect(
            CreateSkill({ name: 'Go', yearsOfExperience: null, note: note as never }),
        ).rejects.toThrow(AppError)
    })
})

describe('journal skill names (sc-171)', () => {
    it('lists what journalSkills lists, skipping deleted rows and their entries', async () => {
        const gone = isoDaysFromNow(-1)
        await CreateSkill({ name: 'JavaScript', yearsOfExperience: 4, note: null })
        await makeSkill({ name: 'Cobol', objectDeleted: gone })
        const live = await makeWorkExperience()
        await tagRow({ workExperienceId: live.id }, 'javascript', 'Postgres')
        await makeJournalTag({ workExperienceId: live.id, name: 'Removed', objectDeleted: gone })
        const kafka = await makeJournalEntry({ workExperienceId: live.id })
        await tagRow({ journalEntryId: kafka.id }, 'Kafka')
        const erased = await makeJournalEntry({ workExperienceId: live.id, objectDeleted: gone })
        await tagRow({ journalEntryId: erased.id }, 'Erased')
        const dead = await makeWorkExperience({ objectDeleted: gone })
        await tagRow({ workExperienceId: dead.id }, 'Perl')
        const orphan = await makeJournalEntry({ workExperienceId: dead.id })
        await tagRow({ journalEntryId: orphan.id }, 'Orphan')
        await tagRow({ journalEntryId: (await makeJournalEntry()).id }, 'Redis')
        await tagRow({ educationId: (await makeEducation()).id }, 'Statistics')
        const latin = await makeEducation({ objectDeleted: gone })
        await tagRow({ educationId: latin.id }, 'Latin')
        await tagRow({ certificationId: (await makeCertification()).id }, 'AWS')
        await tagRow({ awardId: (await makeAward()).id }, 'Speaking')

        const names = await GetJournalSkillNames()
        expect(names).toEqual([
            'AWS',
            'JavaScript',
            'Kafka',
            'Postgres',
            'Redis',
            'Speaking',
            'Statistics',
        ])
        const [workExperiences, standaloneEntries, education, certifications, awards, skills] =
            await Promise.all([
                GetAllWorkExperiences(),
                GetStandaloneJournalEntries(),
                GetAllEducation(),
                GetAllCertifications(),
                GetAllAwards(),
                GetAllSkills(),
            ])
        const full = journalSkills({
            workExperiences,
            standaloneEntries,
            education,
            certifications,
            awards,
            skills,
        })
        expect(names).toEqual(full.map((s) => s.name))
    })
})

describe('journal tags (sc-334)', () => {
    const tagRows = async (ownerId: string) => {
        const t = schema.journalTagTable
        const ids = (await GetWorkExperience(ownerId))!.tags.map((name) =>
            journalTagId(ownerId, name),
        )
        return Promise.all(ids.map((id) => rawRow(t, id).then((row) => row!)))
    }

    it.each([
        [
            'a job',
            async (tags: string[]) => CreateWorkExperience(newExperience({ tags })),
            GetWorkExperience,
            async (id: string, tags: string[]) =>
                UpdateWorkExperience({ ...newExperience({ tags }), id }),
        ],
        [
            'an entry',
            async (tags: string[]) => CreateJournalEntry(newEntry({ tags })),
            GetJournalEntry,
            async (id: string, tags: string[]) => UpdateJournalEntry({ ...newEntry({ tags }), id }),
        ],
        [
            'an education',
            async (tags: string[]) => CreateEducation(newEducation({ tags })),
            GetEducation,
            async (id: string, tags: string[]) =>
                UpdateEducation({ ...newEducation({ tags }), id }),
        ],
        [
            'a certification',
            async (tags: string[]) => CreateCertification(newCertification({ tags })),
            GetCertification,
            async (id: string, tags: string[]) =>
                UpdateCertification({ ...newCertification({ tags }), id }),
        ],
        [
            'an award',
            async (tags: string[]) =>
                CreateAward({
                    workExperienceId: null,
                    name: 'MVP',
                    issuer: null,
                    description: null,
                    receivedMonth: null,
                    tags,
                }),
            GetAward,
            async (id: string, tags: string[]) =>
                UpdateAward({
                    id,
                    workExperienceId: null,
                    name: 'MVP',
                    issuer: null,
                    description: null,
                    receivedMonth: null,
                    tags,
                }),
        ],
    ])(
        'reads back %s tags in the order saved, on create and update',
        async (_, create, get, update) => {
            const id = await create(['Vue', 'Go', 'Rust'])
            expect((await get(id))?.tags).toEqual(['Vue', 'Go', 'Rust'])
            const updated = (await update(id, ['Rust', 'Kafka', 'Vue'])) as { tags: string[] }
            expect(updated.tags).toEqual(['Rust', 'Kafka', 'Vue'])
            expect((await get(id))?.tags).toEqual(['Rust', 'Kafka', 'Vue'])
        },
    )

    it('gives each tag the id of its owner and name', async () => {
        const id = await CreateWorkExperience(newExperience({ tags: ['Go'] }))
        expect(await rawRow(schema.journalTagTable, journalTagId(id, 'go'))).toMatchObject({
            workExperienceId: id,
            name: 'Go',
        })
    })

    it('writes only the tag added, so the others keep their rows untouched', async () => {
        const id = await CreateWorkExperience(newExperience({ tags: ['Go', 'Rust'] }))
        const before = await tagRows(id)
        await UpdateWorkExperience({ ...newExperience({ tags: ['Go', 'Kafka', 'Rust'] }), id })
        const after = await tagRows(id)
        expect([after[0], after[2]]).toEqual(before)
        expect(after[1]).toMatchObject({ name: 'Kafka', objectUpdated: null })
    })

    it('rewrites only the moved tag on a reorder', async () => {
        const id = await CreateWorkExperience(newExperience({ tags: ['Go', 'Rust', 'Vue'] }))
        const [go, rust, vue] = await tagRows(id)
        await UpdateWorkExperience({ ...newExperience({ tags: ['Rust', 'Vue', 'Go'] }), id })
        const [rust2, vue2, go2] = await tagRows(id)
        expect([rust2, vue2]).toEqual([rust, vue])
        expect(go2!.sortOrder).not.toBe(go!.sortOrder)
        expect(go2!.objectUpdated).not.toBeNull()
    })

    it('keeps the row on a respelling, with the new spelling', async () => {
        const id = await CreateWorkExperience(newExperience({ tags: ['react'] }))
        const [before] = await tagRows(id)
        const saved = await UpdateWorkExperience({ ...newExperience({ tags: ['React'] }), id })
        expect(saved.tags).toEqual(['React'])
        const [after] = await tagRows(id)
        expect(after).toMatchObject({ id: before!.id, name: 'React' })
    })

    it('stamps a removed tag deleted, and revives the same row when it is added back', async () => {
        const id = await CreateWorkExperience(newExperience({ tags: ['Go', 'Rust'] }))
        await UpdateWorkExperience({ ...newExperience({ tags: ['Go'] }), id })
        const rustId = journalTagId(id, 'Rust')
        expect((await rawRow(schema.journalTagTable, rustId))?.objectDeleted).not.toBeNull()

        await UpdateWorkExperience({ ...newExperience({ tags: ['Go', 'rust'] }), id })
        expect(await rawRow(schema.journalTagTable, rustId)).toMatchObject({
            name: 'rust',
            objectDeleted: null,
        })
        expect((await GetWorkExperience(id))?.tags).toEqual(['Go', 'rust'])
    })

    it.each([
        ['not a list', 'Go'],
        ['a list with a number', ['Go', 1]],
    ])('refuses tags that are %s, writing nothing', async (_, tags) => {
        await expect(CreateEducation(newEducation({ tags: tags as never }))).rejects.toThrow(
            'tags must be a list of strings',
        )
        expect(await GetAllEducation()).toEqual([])
        const id = await CreateEducation(newEducation({ school: 'Kept', tags: ['Go'] }))
        await expect(
            UpdateEducation({ ...newEducation({ school: 'Changed', tags: tags as never }), id }),
        ).rejects.toThrow(AppError)
        expect(await GetEducation(id)).toMatchObject({ school: 'Kept', tags: ['Go'] })
    })

    it('go with a deleted job and its entries, and come back with its restore', async () => {
        // A frozen wall puts the removal and the delete in one millisecond, the case that flaked (sc-644).
        useFakeClock(Date.UTC(2030, 0, 1))
        const created = await CreateWorkExperienceWithEntries({
            ...newExperience({ tags: ['Go', 'Rust'] }),
            entries: [ownEntry('Kept', { tags: ['Kafka'] })],
        })
        // Removed before the delete, so the restore leaves it removed.
        await UpdateWorkExperience({ ...newExperience({ tags: ['Go'] }), id: created.id })
        await DeleteWorkExperience(created.id)
        const entryTag = journalTagId(created.entries[0]!.id, 'Kafka')
        expect((await rawRow(schema.journalTagTable, entryTag))?.objectDeleted).not.toBeNull()
        expect(await GetJournalSkillNames()).toEqual([])

        await RestoreWorkExperience(created.id)
        const job = await GetWorkExperience(created.id)
        expect(job?.tags).toEqual(['Go'])
        expect(job?.entries[0]?.tags).toEqual(['Kafka'])
    })
})

describe('journal item added (usage event)', () => {
    const sections = (usage: ReturnType<typeof recordUsage>) =>
        usage.named('journal item added').map((p) => p.section)

    it('names the section each create adds to', async () => {
        const experience = await makeWorkExperience()
        const contact = await makeContact()
        const usage = recordUsage()

        await CreateWorkExperience(newExperience())
        await CreateJournalEntry(newEntry({ workExperienceId: experience.id }))
        await CreateJournalEntry(newEntry({ workExperienceId: null }))
        await CreateEducation(newEducation())
        await CreateCertification(newCertification())
        await CreateAward({
            workExperienceId: null,
            name: 'MVP',
            issuer: null,
            description: null,
            receivedMonth: null,
            tags: [],
        })
        await CreateSkill({ name: 'Rust', yearsOfExperience: null, note: null })
        await CreateWorkExperienceReference({
            workExperienceId: experience.id,
            contactId: contact.id,
            relationship: null,
        })

        expect(sections(usage)).toEqual([
            'experience',
            'highlight',
            'outside_work',
            'education',
            'certification',
            'award',
            'skill',
            'reference',
        ])
        expect(usage.named('journal item added')[0]).toEqual({
            section: 'experience',
            origin: 'app',
        })
    })

    it('counts a new job saved with its highlights as the job and each highlight', async () => {
        const usage = recordUsage()
        await CreateWorkExperienceWithEntries({
            ...newExperience(),
            entries: [ownEntry('One'), ownEntry('Two')],
        })
        expect(sections(usage)).toEqual(['experience', 'highlight', 'highlight'])
    })

    it("counts none of a resume import's creates, which the import's AI session covers", async () => {
        const experience = await makeWorkExperience()
        const usage = recordUsage()

        await CreateWorkExperience(newExperience(), true)
        await CreateJournalEntry(newEntry({ workExperienceId: experience.id }), true)
        await CreateJournalEntry(newEntry({ workExperienceId: null }), true)
        await CreateEducation(newEducation(), true)
        await CreateCertification(newCertification(), true)
        await CreateAward(
            {
                workExperienceId: null,
                name: 'MVP',
                issuer: null,
                description: null,
                receivedMonth: null,
                tags: [],
            },
            true,
        )
        await CreateSkill({ name: 'Rust', yearsOfExperience: null, note: null }, true)

        expect(sections(usage)).toEqual([])
    })

    it('sends nothing for a create that is refused', async () => {
        const usage = recordUsage()
        await expect(CreateWorkExperience(newExperience({ title: ' ' }))).rejects.toThrow(AppError)
        await expect(
            CreateWorkExperienceWithEntries({ ...newExperience(), entries: [ownEntry('')] }),
        ).rejects.toThrow(AppError)
        expect(sections(usage)).toEqual([])
    })
})
