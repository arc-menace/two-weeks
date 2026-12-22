// The rules every soft-deletable entity shares, run once per entity:
// soft-deleted rows disappear from reads and refuse updates, and a create or
// update payload cannot write the columns the database manages. Entity-specific
// behaviour lives in the per-handler files.
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { and, eq, getTableName, isNull } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { getDb } from '../../../src/db'
import type { DeletableTable } from '../../../src/db/ownership'
import * as schema from '../../../src/db/schema'
import * as option from '../../../src/main/handlers/applicationStatusOptionHandler'
import * as proCon from '../../../src/main/handlers/applicationProConHandler'
import * as question from '../../../src/main/handlers/applicationQuestionHandler'
import * as appDocument from '../../../src/main/handlers/applicationDocumentHandler'
import * as appContact from '../../../src/main/handlers/applicationContactHandler'
import * as rule from '../../../src/main/handlers/proConRuleHandler'
import * as skill from '../../../src/main/handlers/skillHandler'
import * as education from '../../../src/main/handlers/educationHandler'
import * as certification from '../../../src/main/handlers/certificationHandler'
import * as award from '../../../src/main/handlers/awardHandler'
import * as companyLocation from '../../../src/main/handlers/companyLocationHandler'
import * as tracker from '../../../src/main/handlers/applicationTrackerHandler'
import * as status from '../../../src/main/handlers/applicationTrackerStatusHandler'
import * as company from '../../../src/main/handlers/companyHandler'
import * as compensation from '../../../src/main/handlers/compensationHandler'
import * as contact from '../../../src/main/handlers/contactHandler'
import * as listing from '../../../src/main/handlers/jobListingHandler'
import * as jobSearch from '../../../src/main/handlers/jobSearchHandler'
import * as entry from '../../../src/main/handlers/journalEntryHandler'
import * as experience from '../../../src/main/handlers/workExperienceHandler'
import * as reference from '../../../src/main/handlers/workExperienceReferenceHandler'
import * as folder from '../../../src/main/handlers/navigatorFolderHandler'
import * as searchActivity from '../../../src/main/handlers/jobSearchActivityHandler'
import { AppError } from '../../../src/main/handlers/shared'
import { journalTagId } from '../../../src/db/naturalIds'
import { statusUpdateOf } from '../../../src/shared/applicationStatus'
import type { CompensationItem, NewCompensationItem, NewJobListing } from '../../../src/models'
import { blankCompensationItem } from '../../../src/shared/compensation'
import { jobListingUpdateOf } from '../../../src/shared/jobListing'
import { TEST_DEVICE_ID, useFakeClock } from '../helpers/clock'
import { setupTestDb, testDir } from '../helpers/db'
import {
    makeApplicationTracker,
    makeCompany,
    makeContact,
    makeJobSearch,
    makeWorkExperience,
    makeWorkExperienceReference,
    rawRow,
    versionOf,
} from '../helpers/factories'

setupTestDb()

type Row = { id: string }

let skillCount = 0

type Entity = {
    name: string
    table: DeletableTable
    /** A valid create payload, built fresh per test. */
    newInput: () => object | Promise<object>
    create: (input: never) => Promise<string>
    get: (id: string) => Promise<Row | null>
    getAll?: () => Promise<Row[]>
    /** A valid update payload for a live row. */
    updateInput: (id: string) => object | Promise<object>
    update: (input: never) => Promise<unknown>
    remove: (id: string) => Promise<boolean>
    /** Written by name, with no id to go stale: saving a removed one revives it (journal.test.ts). */
    namedNotIdentified?: true
    /** Read without stamps, as a pay item is (sc-731). */
    readUnstamped?: true
}

async function liveOrThrow<T>(read: Promise<T | null>): Promise<T> {
    const row = await read
    if (!row) throw new Error('expected a live row')
    return row
}

/** A listing has no create or delete of its own; both go through its tracker. */
async function createListing(input: NewJobListing) {
    const trackerId = await tracker.CreateApplication({
        jobSearchId: (await makeJobSearch()).id,
        jobListing: input,
    })
    return (await liveOrThrow(tracker.GetApplicationTracker(trackerId))).jobListing.id
}

const EMPTY_PACKAGE = {
    currency: null,
    hoursPerWeek: null,
    notes: null,
    annualOverrideMin: null,
    annualOverrideMax: null,
    items: [],
}

// Items have no channels of their own: they are written through their package.
async function createItem(item: NewCompensationItem) {
    const id = await compensation.CreateCompensation({ ...EMPTY_PACKAGE, items: [item] })
    return (await liveOrThrow(compensation.GetCompensation(id))).items[0]!.id
}

async function getItem(id: string) {
    const row = await rawRow(schema.compensationItemTable, id)
    const pkg = row ? await compensation.GetCompensation(row.compensationId) : null
    return pkg?.items.find((i) => i.id === id) ?? null
}

async function updateItem(input: CompensationItem & { compensationId: string }) {
    const { compensationId, ...item } = input
    const pkg = await liveOrThrow(compensation.GetCompensation(compensationId))
    return compensation.UpdateCompensation({
        ...pkg,
        items: [...pkg.items.filter((i) => i.id !== item.id), item],
    })
}

async function removeItem(id: string) {
    const row = await rawRow(schema.compensationItemTable, id)
    const pkg = row ? await compensation.GetCompensation(row.compensationId) : null
    if (!pkg?.items.some((i) => i.id === id)) return false
    await compensation.UpdateCompensation({ ...pkg, items: pkg.items.filter((i) => i.id !== id) })
    return true
}

// Pros and cons are read through their tracker, rules through the list.
async function getProCon(id: string) {
    const row = await rawRow(schema.applicationProConTable, id)
    const owner = row ? await tracker.GetApplicationTracker(row.applicationTrackerId) : null
    return owner?.prosCons.find((p) => p.id === id) ?? null
}

// Questions have no getter of their own on the renderer side; the chat's lookup reads them.
async function getQuestion(id: string) {
    return (await question.GetApplicationQuestion(id))?.question ?? null
}

let fileCount = 0

async function getAppDocument(id: string) {
    const row = await rawRow(schema.applicationDocumentTable, id)
    const owner = row ? await tracker.GetApplicationTracker(row.applicationTrackerId) : null
    return owner?.documents.find((d) => d.id === id) ?? null
}

// Tags are written through their row (here an education) as names, so the adapter maps back to ids.
const EDUCATION = {
    school: 'State University',
    degree: null,
    fieldOfStudy: null,
    gpa: null,
    description: null,
    startMonth: null,
    endMonth: null,
    graduated: true,
}

async function createTag(input: { name: string }) {
    const owner = await education.CreateEducation({ ...EDUCATION, tags: [input.name] })
    return journalTagId(owner, input.name)
}

async function tagWithOwner(id: string) {
    const row = await rawRow(schema.journalTagTable, id)
    const owner = row?.educationId ? await education.GetEducation(row.educationId) : null
    if (!row || !owner?.tags.some((t) => journalTagId(owner.id, t) === id)) return null
    return { row, owner }
}

async function getTag(id: string) {
    const found = await tagWithOwner(id)
    return found ? { id, objectCreated: new Date(found.row.objectCreated) } : null
}

async function updateTag(input: { id: string; name: string }) {
    const found = await liveOrThrow(tagWithOwner(input.id))
    const tags = found.owner.tags.map((t) =>
        journalTagId(found.owner.id, t) === input.id ? input.name : t,
    )
    return education.UpdateEducation({ ...found.owner, tags })
}

async function removeTag(id: string) {
    const found = await tagWithOwner(id)
    if (!found) return false
    const tags = found.owner.tags.filter((t) => journalTagId(found.owner.id, t) !== id)
    await education.UpdateEducation({ ...found.owner, tags })
    return true
}

async function getRule(id: string) {
    return (await rule.GetAllProConRules()).find((r) => r.id === id) ?? null
}

async function removeListing(id: string) {
    const t = schema.applicationTrackerTable
    const [owner] = await getDb()
        .select({ id: t.id })
        .from(t)
        .where(and(eq(t.jobListingId, id), isNull(t.objectDeleted)))
    return owner ? tracker.DeleteApplicationTracker(owner.id) : false
}

const ENTITIES: Entity[] = [
    {
        name: 'company',
        table: schema.companyTable,
        newInput: () => ({
            name: 'Initech',
            url: null,
            description: null,
            phone: null,
            reviewsUrl: null,
            reviewsRating: null,
        }),
        create: company.CreateCompany,
        get: company.GetCompany,
        getAll: company.GetAllCompanies,
        updateInput: (id) => liveOrThrow(company.GetCompany(id)),
        update: company.UpdateCompany,
        remove: async (id) => (await company.DeleteCompany(id)) !== null,
    },
    {
        name: 'jobSearch',
        table: schema.jobSearchTable,
        newInput: () => ({ name: 'Search', icon: null, startDate: new Date(), endDate: null }),
        create: jobSearch.CreateJobSearch,
        get: jobSearch.GetJobSearch,
        getAll: jobSearch.GetAllJobSearches,
        updateInput: (id) => liveOrThrow(jobSearch.GetJobSearch(id)),
        update: jobSearch.UpdateJobSearch,
        // A spare search, since the last one can't be deleted (SET-27).
        remove: async (id) => {
            await makeJobSearch()
            return jobSearch.DeleteJobSearch(id)
        },
    },
    {
        name: 'jobListing',
        table: schema.jobListingTable,
        newInput: () => ({
            jobTitle: 'Engineer',
            companyId: null,
            hirerId: null,
            description: null,
            jobListingUrl: null,
            datePosted: null,
            employmentType: null,
            engagementType: null,
            contractLengthMonths: null,
            workplaceType: null,
            onsiteDaysPerWeek: null,
            travelPercent: null,
            seniority: null,
            location: null,
            skills: [],
            compensationId: null,
        }),
        create: createListing,
        // No getAll: listings load inside their trackers.
        get: listing.GetJobListing,
        updateInput: async (id) => jobListingUpdateOf(await liveOrThrow(listing.GetJobListing(id))),
        update: listing.UpdateJobListing,
        remove: removeListing,
    },
    {
        name: 'applicationTracker',
        table: schema.applicationTrackerTable,
        newInput: async () => ({
            jobSearchId: (await makeJobSearch()).id,
            jobListing: {
                jobTitle: 'Engineer',
                companyId: null,
                hirerId: null,
                description: null,
                jobListingUrl: null,
                datePosted: null,
                employmentType: null,
                engagementType: null,
                contractLengthMonths: null,
                workplaceType: null,
                onsiteDaysPerWeek: null,
                travelPercent: null,
                seniority: null,
                location: null,
                skills: [],
                compensationId: null,
            },
        }),
        create: tracker.CreateApplication,
        get: tracker.GetApplicationTracker,
        getAll: tracker.GetAllApplicationTrackers,
        updateInput: (id) => liveOrThrow(tracker.GetApplicationTracker(id)),
        update: tracker.UpdateApplicationTracker,
        remove: tracker.DeleteApplicationTracker,
    },
    {
        name: 'applicationTrackerStatus',
        table: schema.applicationTrackerStatusTable,
        newInput: async () => ({
            applicationTrackerId: (await makeApplicationTracker()).id,
            status: 'Applied',
            eventDate: null,
            eventHasTime: false,
            durationMinutes: null,
            location: null,
            contactMethod: null,
            completed: null,
            icon: null,
            color: null,
            kind: 'applied',
            compensationId: null,
        }),
        create: status.CreateApplicationTrackerStatus,
        get: status.GetApplicationTrackerStatus,
        updateInput: async (id) =>
            statusUpdateOf(await liveOrThrow(status.GetApplicationTrackerStatus(id))),
        update: status.UpdateApplicationTrackerStatus,
        remove: status.DeleteApplicationTrackerStatus,
    },
    {
        name: 'applicationStatusOption',
        table: schema.applicationStatusOptionTable,
        newInput: () => ({
            status: 'Phone screen',
            icon: null,
            color: null,
            kind: 'interview',
            sortOrder: 'a0',
        }),
        create: option.CreateApplicationStatusOption,
        get: option.GetApplicationStatusOption,
        getAll: option.GetAllApplicationStatusOptions,
        updateInput: (id) => liveOrThrow(option.GetApplicationStatusOption(id)),
        update: option.UpdateApplicationStatusOption,
        remove: option.DeleteApplicationStatusOption,
    },
    {
        name: 'applicationProCon',
        table: schema.applicationProConTable,
        newInput: async () => ({
            applicationTrackerId: (await makeApplicationTracker()).id,
            side: 'pro',
            title: 'Small team',
            notes: null,
            weight: 3,
        }),
        create: proCon.CreateApplicationProCon,
        get: getProCon,
        updateInput: (id) => liveOrThrow(getProCon(id)),
        update: proCon.UpdateApplicationProCon,
        remove: proCon.DeleteApplicationProCon,
    },
    {
        name: 'applicationQuestion',
        table: schema.applicationQuestionTable,
        newInput: async () => ({
            applicationTrackerId: (await makeApplicationTracker()).id,
            question: 'Why do you want to work here?',
            answer: 'The team ships every week.',
            characterLimit: 500,
            blockOverLimit: false,
        }),
        create: question.CreateApplicationQuestion,
        get: getQuestion,
        updateInput: (id) => liveOrThrow(getQuestion(id)),
        update: question.UpdateApplicationQuestion,
        remove: question.DeleteApplicationQuestion,
    },
    {
        name: 'applicationContact',
        table: schema.applicationContactTable,
        newInput: async () => ({
            applicationTrackerId: (await makeApplicationTracker()).id,
            contactId: (await makeContact()).id,
            role: 'recruiter',
        }),
        create: appContact.CreateApplicationContact,
        // No get channel: links are read through their tracker.
        get: async (id) => {
            const row = await rawRow(schema.applicationContactTable, id)
            if (!row) return null
            const owner = await tracker.GetApplicationTracker(row.applicationTrackerId)
            return owner?.contacts.find((c) => c.id === id) ?? null
        },
        updateInput: (id) => ({ id, role: 'interviewer' }),
        update: appContact.UpdateApplicationContact,
        remove: appContact.DeleteApplicationContact,
    },
    {
        name: 'applicationDocument',
        table: schema.applicationDocumentTable,
        // Contents are unique per application, and some tests create two.
        newInput: async () => {
            const filePath = path.join(testDir(), `acme ${++fileCount}.pdf`)
            await writeFile(filePath, `pdf ${fileCount}`)
            return { applicationTrackerId: (await makeApplicationTracker()).id, filePath }
        },
        // File links take their path from main's dialog, so the channel takes no payload.
        create: (input: { applicationTrackerId: string; filePath: string }) =>
            appDocument.LinkApplicationFile(input.applicationTrackerId, 'resume', input.filePath),
        get: getAppDocument,
        // Marking sent is a link's only update since attached copies can't be repointed (sc-335).
        updateInput: (id) => ({ id, sent: true }),
        update: (input: { id: string; sent: boolean }) =>
            appDocument.SetApplicationDocumentSent(input.id, input.sent),
        remove: appDocument.DeleteApplicationDocument,
    },
    {
        name: 'proConRule',
        table: schema.proConRuleTable,
        newInput: () => ({
            side: 'con',
            title: null,
            weight: 2,
            condition: { type: 'noBenefits' },
        }),
        create: rule.CreateProConRule,
        get: getRule,
        getAll: rule.GetAllProConRules,
        updateInput: (id) => liveOrThrow(getRule(id)),
        update: rule.UpdateProConRule,
        remove: rule.DeleteProConRule,
    },
    {
        name: 'skill',
        table: schema.skillTable,
        // Names are unique, and some tests create two.
        newInput: () => ({ name: `Skill ${++skillCount}`, yearsOfExperience: 4, note: null }),
        create: skill.CreateSkill,
        get: skill.GetSkill,
        getAll: skill.GetAllSkills,
        updateInput: (id) => liveOrThrow(skill.GetSkill(id)),
        update: skill.UpdateSkill,
        remove: skill.DeleteSkill,
    },
    {
        name: 'education',
        table: schema.educationTable,
        newInput: () => ({
            school: 'State University',
            degree: null,
            fieldOfStudy: null,
            gpa: null,
            description: null,
            startMonth: null,
            endMonth: null,
            graduated: true,
            tags: [],
        }),
        create: education.CreateEducation,
        get: education.GetEducation,
        getAll: education.GetAllEducation,
        updateInput: (id) => liveOrThrow(education.GetEducation(id)),
        update: education.UpdateEducation,
        remove: education.DeleteEducation,
    },
    {
        name: 'certification',
        table: schema.certificationTable,
        newInput: () => ({
            name: 'Certified Thing',
            issuer: null,
            credentialId: null,
            url: null,
            description: null,
            issuedMonth: null,
            expiresMonth: null,
            tags: [],
        }),
        create: certification.CreateCertification,
        get: certification.GetCertification,
        getAll: certification.GetAllCertifications,
        updateInput: (id) => liveOrThrow(certification.GetCertification(id)),
        update: certification.UpdateCertification,
        remove: certification.DeleteCertification,
    },
    {
        name: 'award',
        table: schema.awardTable,
        newInput: () => ({
            workExperienceId: null,
            name: 'Employee of the Year',
            issuer: null,
            description: null,
            receivedMonth: null,
            tags: [],
        }),
        create: award.CreateAward,
        get: award.GetAward,
        getAll: award.GetAllAwards,
        updateInput: (id) => liveOrThrow(award.GetAward(id)),
        update: award.UpdateAward,
        remove: award.DeleteAward,
    },
    {
        name: 'companyLocation',
        table: schema.companyLocationTable,
        newInput: async () => ({
            companyId: (await makeCompany()).id,
            label: 'HQ',
            address: '1 Main St',
            commuteMinutes: 30,
            commuteMiles: 12,
        }),
        create: companyLocation.CreateCompanyLocation,
        get: companyLocation.GetCompanyLocation,
        getAll: companyLocation.GetAllCompanyLocations,
        updateInput: (id) => liveOrThrow(companyLocation.GetCompanyLocation(id)),
        update: companyLocation.UpdateCompanyLocation,
        remove: companyLocation.DeleteCompanyLocation,
    },
    {
        name: 'compensation',
        table: schema.compensationTable,
        newInput: () => ({ ...EMPTY_PACKAGE }),
        create: compensation.CreateCompensation,
        get: compensation.GetCompensation,
        updateInput: (id) => ({ ...EMPTY_PACKAGE, id }),
        update: compensation.UpdateCompensation,
        remove: compensation.DeleteCompensation,
    },
    {
        name: 'compensationItem',
        table: schema.compensationItemTable,
        newInput: () => blankCompensationItem('pay', 'base', { amountMin: 5000, period: 'hour' }),
        create: createItem,
        get: getItem,
        updateInput: async (id) => ({
            ...(await liveOrThrow(getItem(id))),
            compensationId: (await rawRow(schema.compensationItemTable, id))!.compensationId,
            label: 'Renamed',
        }),
        update: updateItem,
        remove: removeItem,
        readUnstamped: true,
    },
    {
        name: 'journalTag',
        table: schema.journalTagTable,
        newInput: () => ({ name: 'Rust' }),
        create: createTag,
        get: getTag,
        // A respelling keeps the row, since its id ignores case.
        updateInput: async (id) => ({
            id,
            name: (await rawRow(schema.journalTagTable, id))!.name.toUpperCase(),
        }),
        update: updateTag,
        remove: removeTag,
        namedNotIdentified: true,
    },
    {
        name: 'workExperience',
        table: schema.workExperienceTable,
        newInput: () => ({
            companyId: null,
            title: 'Engineer',
            description: null,
            startMonth: '2020-01',
            endMonth: null,
            tags: [],
        }),
        create: experience.CreateWorkExperience,
        get: experience.GetWorkExperience,
        getAll: experience.GetAllWorkExperiences,
        updateInput: async (id) => {
            const {
                company,
                entries: _e,
                references: _r,
                ...rest
            } = await liveOrThrow(experience.GetWorkExperience(id))
            return { ...rest, companyId: company?.id ?? null }
        },
        update: experience.UpdateWorkExperience,
        remove: experience.DeleteWorkExperience,
    },
    {
        name: 'journalEntry',
        table: schema.journalEntryTable,
        newInput: () => ({
            workExperienceId: null,
            type: 'project',
            title: 'Shipped it',
            description: null,
            startMonth: null,
            endMonth: null,
            keyMetrics: [],
            tags: [],
        }),
        create: entry.CreateJournalEntry,
        get: entry.GetJournalEntry,
        updateInput: (id) => liveOrThrow(entry.GetJournalEntry(id)),
        update: entry.UpdateJournalEntry,
        remove: entry.DeleteJournalEntry,
    },
    {
        name: 'contact',
        table: schema.contactTable,
        newInput: () => ({
            firstName: 'Priya',
            lastName: null,
            email: null,
            phone: null,
            profileUrl: null,
            notes: null,
            jobTitle: null,
            companyId: null,
            preferredContactMethod: null,
            agreedToBeReference: false,
        }),
        create: contact.CreateContact,
        get: contact.GetContact,
        getAll: contact.GetAllContacts,
        updateInput: async (id) => {
            const {
                company,
                photoFileName: _p,
                ...rest
            } = await liveOrThrow(contact.GetContact(id))
            return { ...rest, companyId: company?.id ?? null }
        },
        update: contact.UpdateContact,
        remove: contact.DeleteContact,
    },
    {
        name: 'workExperienceReference',
        table: schema.workExperienceReferenceTable,
        newInput: async () => ({
            workExperienceId: (await makeWorkExperience()).id,
            contactId: (await makeContact()).id,
            relationship: 'peer',
        }),
        create: reference.CreateWorkExperienceReference,
        // No get channel: references are read through their experience.
        get: async (id) => {
            const row = await rawRow(schema.workExperienceReferenceTable, id)
            if (!row) return null
            const parent = await experience.GetWorkExperience(row.workExperienceId)
            return parent?.references.find((r) => r.id === id) ?? null
        },
        updateInput: (id) => ({ id, relationship: 'manager' }),
        update: reference.UpdateWorkExperienceReference,
        remove: reference.DeleteWorkExperienceReference,
    },
    {
        name: 'navigatorFolder',
        table: schema.navigatorFolderTable,
        newInput: () => ({ section: 'other', jobSearchId: null, parentId: null, name: 'Drafts' }),
        create: folder.CreateNavigatorFolder,
        // No get channel: the renderer holds every folder.
        get: async (id) => (await folder.GetAllNavigatorFolders()).find((f) => f.id === id) ?? null,
        getAll: folder.GetAllNavigatorFolders,
        updateInput: (id) => ({ id, name: 'Renamed', color: null }),
        update: folder.UpdateNavigatorFolder,
        remove: async (id) => (await folder.DeleteNavigatorFolder(id)) !== null,
    },
    {
        name: 'jobSearchActivity',
        table: schema.jobSearchActivityTable,
        newInput: async () => ({
            jobSearchId: (await makeJobSearch()).id,
            kind: 'jobFair',
            name: 'Denver Tech Job Fair',
            eventDate: new Date(2026, 10, 4),
            location: null,
            contact: null,
            contactMethod: null,
            notes: null,
        }),
        create: searchActivity.CreateJobSearchActivity,
        // No get channel: the renderer holds every activity.
        get: async (id) =>
            (await searchActivity.GetAllJobSearchActivities()).find((a) => a.id === id) ?? null,
        getAll: searchActivity.GetAllJobSearchActivities,
        updateInput: async (id) => {
            const all = await searchActivity.GetAllJobSearchActivities()
            const { jobSearchId: _search, ...rest } = await liveOrThrow(
                Promise.resolve(all.find((a) => a.id === id) ?? null),
            )
            return { ...rest, name: 'Renamed' }
        },
        update: searchActivity.UpdateJobSearchActivity,
        remove: searchActivity.DeleteJobSearchActivity,
    },
]

async function createLive(entity: Entity) {
    return entity.create((await entity.newInput()) as never)
}

/** Deep, since a read hydrates rows of other tables (a tracker's listing, steps and pay). */
function hasVersionKey(value: unknown): boolean {
    if (Array.isArray(value)) return value.some(hasVersionKey)
    if (typeof value !== 'object' || value === null || value instanceof Date) return false
    return Object.entries(value).some(([key, v]) => key === 'version' || hasVersionKey(v))
}

describe.each(ENTITIES.map((e) => [e.name, e] as const))('%s', (_name, entity) => {
    it('reads back what it created, with Date timestamps', async () => {
        const id = await createLive(entity)
        const row = (await entity.get(id)) as { id: string; objectCreated: unknown } | null
        expect(row?.id).toBe(id)
        if (entity.readUnstamped) expect(row).not.toHaveProperty('objectCreated')
        else expect(row?.objectCreated).toBeInstanceOf(Date)
    })

    it('stamps objectUpdated on update', async () => {
        const id = await createLive(entity)
        await entity.update((await entity.updateInput(id)) as never)
        const raw = (await rawRow(entity.table, id)) as { objectUpdated: string | null }
        expect(raw.objectUpdated).not.toBeNull()
    })

    it('moves the sync version on create, update and delete', async () => {
        const id = await createLive(entity)
        const created = await versionOf(entity.table, id)
        expect(created).not.toBe('')

        await entity.update((await entity.updateInput(id)) as never)
        const updated = await versionOf(entity.table, id)
        expect(updated > created).toBe(true)

        await entity.remove(id)
        expect((await versionOf(entity.table, id)) > updated).toBe(true)
    })

    it('takes every stamp from the one clock, which never goes back', async () => {
        const at = Date.UTC(2030, 0, 1)
        const iso = (ms: number) => new Date(ms).toISOString()
        const stamps = async () =>
            (await rawRow(entity.table, id)) as {
                objectCreated: string
                objectUpdated: string | null
                objectDeleted: string | null
                version: string
            }
        const clock = useFakeClock(at)
        const id = await createLive(entity)
        const created = await stamps()
        expect(created.objectCreated).toBe(iso(at))
        expect(created.version).toMatch(new RegExp(`^${iso(at)}-[0-9a-f]{4}-${TEST_DEVICE_ID}$`))

        clock.set(at - 86_400_000)
        await entity.update((await entity.updateInput(id)) as never)
        const updated = await stamps()
        expect(updated.objectUpdated).toBe(iso(at))
        expect(updated.version > created.version).toBe(true)

        clock.set(at + 1000)
        await entity.remove(id)
        // A delete steps past readings its own call already took, so allow a few milliseconds (sc-554).
        const deletedMs = Date.parse((await stamps()).objectDeleted!) - (at + 1000)
        expect(deletedMs).toBeGreaterThanOrEqual(0)
        expect(deletedMs).toBeLessThan(5)
    })

    it('never hands the sync version to a read', async () => {
        const id = await createLive(entity)
        expect(hasVersionKey(await entity.get(id))).toBe(false)
        if (entity.getAll) expect(hasVersionKey(await entity.getAll())).toBe(false)
    })

    it('hides a deleted row from get and getAll', async () => {
        const kept = await createLive(entity)
        const gone = await createLive(entity)
        expect(await entity.remove(gone)).toBe(true)

        expect(await entity.get(gone)).toBeNull()
        if (entity.getAll) {
            const ids = (await entity.getAll()).map((r) => r.id)
            expect(ids).toContain(kept)
            expect(ids).not.toContain(gone)
        }
    })

    it.skipIf(entity.namedNotIdentified)(
        'refuses to update a deleted row, with an AppError',
        async () => {
            const id = await createLive(entity)
            const payload = await entity.updateInput(id)
            await entity.remove(id)
            await expect(entity.update(payload as never)).rejects.toThrow(AppError)
        },
    )

    it.skipIf(entity.namedNotIdentified)(
        'refuses to update a row that never existed, with an AppError',
        async () => {
            const id = await createLive(entity)
            const payload = { ...(await entity.updateInput(id)), id: crypto.randomUUID() }
            await expect(entity.update(payload as never)).rejects.toThrow(AppError)
        },
    )

    it('returns false deleting a row that never existed', async () => {
        expect(await entity.remove(crypto.randomUUID())).toBe(false)
    })

    it('ignores id and timestamps smuggled into a create payload', async () => {
        const smuggled = {
            ...(await entity.newInput()),
            id: 'chosen-by-renderer',
            objectCreated: new Date(0),
            objectDeleted: new Date(0),
            version: 'zzzz',
        }
        const id = await entity.create(smuggled as never)
        expect(id).not.toBe('chosen-by-renderer')
        expect(await versionOf(entity.table, id)).not.toBe('zzzz')

        const raw = (await rawRow(entity.table, id)) as {
            objectCreated: string
            objectDeleted: string | null
        }
        expect(raw.objectDeleted).toBeNull()
        expect(raw.objectCreated).not.toBe(new Date(0).toISOString())
    })

    it('ignores timestamps smuggled into an update payload', async () => {
        const id = await createLive(entity)
        const before = (await rawRow(entity.table, id)) as { objectCreated: string }
        await entity.update({
            ...(await entity.updateInput(id)),
            objectCreated: new Date(0),
            objectDeleted: new Date(0),
            version: 'zzzz',
        } as never)
        expect(await versionOf(entity.table, id)).not.toBe('zzzz')

        const after = (await rawRow(entity.table, id)) as {
            objectCreated: string
            objectDeleted: string | null
        }
        expect(after.objectDeleted).toBeNull()
        expect(after.objectCreated).toBe(before.objectCreated)
    })
})

it('covers every soft-deletable table', () => {
    const covered = new Set(ENTITIES.map((e) => e.table))
    const deletable = Object.values(schema).filter(
        (t) => typeof t === 'object' && t !== null && 'objectDeleted' in t,
    )
    expect(deletable.filter((t) => !covered.has(t as DeletableTable))).toEqual([])
    expect(deletable.length).toBe(ENTITIES.length)
})

it('gives every synced table a version, and the device settings none', () => {
    const tables = Object.values(schema).filter(
        (t): t is typeof t & { objectCreated: unknown } =>
            typeof t === 'object' && t !== null && 'objectCreated' in t,
    )
    // Cloud sync never sends the device row (docs/data.md), so it has nothing to version.
    const unversioned = tables.filter((t) => !('version' in t))
    expect(unversioned.map((t) => getTableName(t as never))).toEqual(['deviceSettings_table'])
    // The soft-deletable ones, plus the user and device rows.
    expect(tables.length).toBe(ENTITIES.length + 2)
})

it("the reference adapter's get finds a live reference", async () => {
    // Guards the `get` adapter above, which no handler provides.
    const ref = await makeWorkExperienceReference()
    const adapter = ENTITIES.find((e) => e.name === 'workExperienceReference')!
    expect((await adapter.get(ref.id))?.id).toBe(ref.id)
})
