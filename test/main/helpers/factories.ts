// Fixture builders. These insert through drizzle directly rather than through
// the handlers, so a test never uses the code under test for its own arrange
// step, and so it can build states the handlers refuse to produce (a row that
// is already soft-deleted, a link to a deleted contact).
//
//     const company = await makeCompany({ name: 'Initech' })
//     const listing = await makeJobListing({ companyId: company.id })
//     const gone = await makeCompany({ objectDeleted: isoDaysFromNow(-1) })
//
// Build in reference order: the row being pointed at first. Rows come back as
// DB rows (timestamps as ISO text), not mapped models.
import { randomUUID } from 'node:crypto'
import { eq, getTableColumns, type InferSelectModel } from 'drizzle-orm'
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core'
import { getDb } from '../../../src/db'
import { writableDb } from './db'
import * as schema from '../../../src/db/schema'
import {
    applicationContactId,
    journalTagId,
    skillId,
    workExperienceReferenceId,
} from '../../../src/db/naturalIds'
import { PROFILE_VERSION, type CompanyProfile } from '../../../src/shared/companyProfile'
import { firstKeys, keyBetween } from '../../../src/shared/orderKey'

/** ISO timestamp offset from now. Negative is the past. */
export function isoDaysFromNow(days: number) {
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
}

function required<T>(row: T | undefined, what: string): T {
    if (!row) throw new Error(`${what} fixture insert returned no row`)
    return row
}

type Insert<T extends { $inferInsert: unknown }> = Partial<T['$inferInsert']>

type UserAndDevice = Insert<typeof schema.userTable> & Insert<typeof schema.deviceSettingsTable>

const DEVICE_COLUMNS = new Set(Object.keys(getTableColumns(schema.deviceSettingsTable)))
const SHARED_COLUMNS = new Set(['id', 'objectCreated', 'objectUpdated'])

/** Each value to the row that has its column, so a suite needn't know which one holds a setting. */
function splitRows(values: UserAndDevice) {
    const user: Record<string, unknown> = {}
    const device: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(values)) {
        if (SHARED_COLUMNS.has(key)) continue
        ;(DEVICE_COLUMNS.has(key) ? device : user)[key] = value
    }
    return {
        user: user as Insert<typeof schema.userTable>,
        device: device as Insert<typeof schema.deviceSettingsTable>,
    }
}

/** The user and this machine's settings, both made as startup makes them. */
export async function makeUser(overrides: UserAndDevice = {}) {
    const { user, device } = splitRows(overrides)
    const [row] = await writableDb()
        .insert(schema.userTable)
        .values({
            id: schema.USER_ID,
            firstName: 'Test',
            lastName: 'User',
            email: 'test@example.com',
            ...user,
        })
        .returning()
    const [deviceRow] = await writableDb()
        .insert(schema.deviceSettingsTable)
        .values({ id: schema.DEVICE_SETTINGS_ID, ...device })
        .returning()
    return { ...required(deviceRow, 'device settings'), ...required(row, 'user') }
}

/** Changes the user and device rows, for a suite whose setup already made them. */
export async function setUser(values: UserAndDevice) {
    const { user, device } = splitRows(values)
    if (Object.keys(user).length) await writableDb().update(schema.userTable).set(user)
    if (Object.keys(device).length)
        await writableDb().update(schema.deviceSettingsTable).set(device)
}

export async function makeCompany(overrides: Insert<typeof schema.companyTable> = {}) {
    const [row] = await writableDb()
        .insert(schema.companyTable)
        .values({ name: 'Acme Corp', url: 'https://acme.example', ...overrides })
        .returning()
    return required(row, 'company')
}

/** Builds its own company unless given one. */
export async function makeCompanyLocation(
    overrides: Insert<typeof schema.companyLocationTable> = {},
) {
    const companyId = overrides.companyId ?? (await makeCompany()).id
    const [row] = await writableDb()
        .insert(schema.companyLocationTable)
        .values({ address: '1 Main St, Bentonville, AR', companyId, ...overrides })
        .returning()
    return required(row, 'companyLocation')
}

export async function makeJobSearch(overrides: Insert<typeof schema.jobSearchTable> = {}) {
    const [row] = await writableDb()
        .insert(schema.jobSearchTable)
        .values({ startDate: isoDaysFromNow(-30), ...overrides })
        .returning()
    return required(row, 'jobSearch')
}

export async function makeCompensation(overrides: Insert<typeof schema.compensationTable> = {}) {
    const [row] = await writableDb().insert(schema.compensationTable).values(overrides).returning()
    return required(row, 'compensation')
}

/** Builds its own package unless given one. */
export async function makeCompensationItem(
    overrides: Insert<typeof schema.compensationItemTable> = {},
) {
    const compensationId = overrides.compensationId ?? (await makeCompensation()).id
    const [row] = await writableDb()
        .insert(schema.compensationItemTable)
        .values({ category: 'pay', kind: 'base', compensationId, ...overrides })
        .returning()
    return required(row, 'compensationItem')
}

export async function makeJobListing(overrides: Insert<typeof schema.jobListingTable> = {}) {
    const [row] = await writableDb()
        .insert(schema.jobListingTable)
        .values({
            jobTitle: 'Software Engineer',
            description: 'A job.',
            jobListingUrl: 'https://acme.example/jobs/1',
            datePosted: isoDaysFromNow(-7),
            ...overrides,
        })
        .returning()
    return required(row, 'jobListing')
}

/** Builds its own job search and listing unless given them. */
export async function makeApplicationTracker(
    overrides: Insert<typeof schema.applicationTrackerTable> = {},
) {
    const jobSearchId = overrides.jobSearchId ?? (await makeJobSearch()).id
    const jobListingId = overrides.jobListingId ?? (await makeJobListing()).id
    const [row] = await writableDb()
        .insert(schema.applicationTrackerTable)
        .values({ jobSearchId, jobListingId, ...overrides })
        .returning()
    return required(row, 'applicationTracker')
}

/** A file link on its own tracker unless given one; no copy is written. */
export async function makeApplicationDocument(
    overrides: Insert<typeof schema.applicationDocumentTable> = {},
) {
    const applicationTrackerId =
        overrides.applicationTrackerId ?? (await makeApplicationTracker()).id
    const target =
        'documentId' in overrides || 'fileName' in overrides
            ? {}
            : { fileName: `${randomUUID()}.pdf`, fileHash: randomUUID() }
    const [row] = await writableDb()
        .insert(schema.applicationDocumentTable)
        .values({ applicationTrackerId, kind: 'resume', ...target, ...overrides })
        .returning()
    return required(row, 'applicationDocument')
}

/** An application question (sc-429) on its own tracker unless given one. */
export async function makeApplicationQuestion(
    overrides: Insert<typeof schema.applicationQuestionTable> = {},
) {
    const applicationTrackerId =
        overrides.applicationTrackerId ?? (await makeApplicationTracker()).id
    const [row] = await writableDb()
        .insert(schema.applicationQuestionTable)
        .values({ applicationTrackerId, question: 'Why us?', ...overrides })
        .returning()
    return required(row, 'applicationQuestion')
}

/** A pro on its own tracker unless given one. */
export async function makeApplicationProCon(
    overrides: Insert<typeof schema.applicationProConTable> = {},
) {
    const applicationTrackerId =
        overrides.applicationTrackerId ?? (await makeApplicationTracker()).id
    const [row] = await writableDb()
        .insert(schema.applicationProConTable)
        .values({ applicationTrackerId, side: 'pro', title: 'Remote', weight: 3, ...overrides })
        .returning()
    return required(row, 'applicationProCon')
}

/** An other-documents navigator folder (sc-375) unless given a section and search. */
export async function makeNavigatorFolder(
    overrides: Insert<typeof schema.navigatorFolderTable> = {},
) {
    const [row] = await writableDb()
        .insert(schema.navigatorFolderTable)
        .values({ section: 'other', name: 'Drafts', ...overrides })
        .returning()
    return required(row, 'navigatorFolder')
}

/** A job fair on its own search unless given one (sc-499). */
export async function makeJobSearchActivity(
    overrides: Insert<typeof schema.jobSearchActivityTable> = {},
) {
    const jobSearchId = overrides.jobSearchId ?? (await makeJobSearch()).id
    const [row] = await writableDb()
        .insert(schema.jobSearchActivityTable)
        .values({
            kind: 'jobFair',
            name: 'Denver Tech Job Fair',
            eventDate: new Date(2026, 10, 4).toISOString(),
            jobSearchId,
            ...overrides,
        })
        .returning()
    return required(row, 'jobSearchActivity')
}

// Each made row sorts after the one before, since equal keys fall back to the random id.
let lastKey: string | null = null
const nextKey = () => (lastKey = keyBetween(lastKey, null))

/** Builds its own tracker unless given one. */
export async function makeApplicationTrackerStatus(
    overrides: Insert<typeof schema.applicationTrackerStatusTable> = {},
) {
    const applicationTrackerId =
        overrides.applicationTrackerId ?? (await makeApplicationTracker()).id
    const [row] = await writableDb()
        .insert(schema.applicationTrackerStatusTable)
        .values({
            // A CHECK lets only offer, counter and accepted steps carry pay.
            ...(overrides.compensationId
                ? { status: 'Offer', kind: 'offer' }
                : { status: 'Applied', kind: 'applied' }),
            applicationTrackerId,
            position: nextKey(),
            ...overrides,
        })
        .returning()
    return required(row, 'applicationTrackerStatus')
}

export async function makeApplicationStatusOption(
    overrides: Insert<typeof schema.applicationStatusOptionTable> = {},
) {
    const [row] = await writableDb()
        .insert(schema.applicationStatusOptionTable)
        .values({ status: 'Applied', kind: 'applied', sortOrder: nextKey(), ...overrides })
        .returning()
    return required(row, 'applicationStatusOption')
}

export async function makeProConRule(overrides: Insert<typeof schema.proConRuleTable> = {}) {
    const [row] = await writableDb()
        .insert(schema.proConRuleTable)
        .values({ side: 'pro', weight: 3, condition: '{"type":"noBenefits"}', ...overrides })
        .returning()
    return required(row, 'proConRule')
}

export async function makeWorkExperience(
    overrides: Insert<typeof schema.workExperienceTable> = {},
) {
    const [row] = await writableDb()
        .insert(schema.workExperienceTable)
        .values({ title: 'Engineer', startMonth: '2020-01', endMonth: '2022-06', ...overrides })
        .returning()
    return required(row, 'workExperience')
}

export async function makeEducation(overrides: Insert<typeof schema.educationTable> = {}) {
    const [row] = await writableDb()
        .insert(schema.educationTable)
        .values({ school: 'State University', ...overrides })
        .returning()
    return required(row, 'education')
}

export async function makeCertification(overrides: Insert<typeof schema.certificationTable> = {}) {
    const [row] = await writableDb()
        .insert(schema.certificationTable)
        .values({ name: 'Certified Thing', ...overrides })
        .returning()
    return required(row, 'certification')
}

export async function makeAward(overrides: Insert<typeof schema.awardTable> = {}) {
    const [row] = await writableDb()
        .insert(schema.awardTable)
        .values({ name: 'Employee of the Year', ...overrides })
        .returning()
    return required(row, 'award')
}

export async function makeSkill(overrides: Insert<typeof schema.skillTable> = {}) {
    const name = overrides.name ?? 'TypeScript'
    const [row] = await writableDb()
        .insert(schema.skillTable)
        .values({ ...overrides, name, id: overrides.id ?? skillId(name) })
        .returning()
    return required(row, 'skill')
}

export async function makeJournalEntry(overrides: Insert<typeof schema.journalEntryTable> = {}) {
    const [row] = await writableDb()
        .insert(schema.journalEntryTable)
        .values({
            type: 'project',
            title: 'Rebuilt the pipeline',
            position: nextKey(),
            ...overrides,
        })
        .returning()
    return required(row, 'journalEntry')
}

/** A tag on a new work experience unless an owner is given; its id comes from owner and name. */
export async function makeJournalTag(overrides: Insert<typeof schema.journalTagTable> = {}) {
    const owners = [
        overrides.workExperienceId,
        overrides.journalEntryId,
        overrides.educationId,
        overrides.certificationId,
        overrides.awardId,
    ]
    const workExperienceId = owners.some(Boolean)
        ? overrides.workExperienceId
        : (await makeWorkExperience()).id
    const ownerId = owners.find(Boolean) ?? workExperienceId!
    const name = overrides.name ?? 'TypeScript'
    const [row] = await writableDb()
        .insert(schema.journalTagTable)
        .values({
            ...overrides,
            workExperienceId,
            name,
            id: overrides.id ?? journalTagId(ownerId, name),
        })
        .returning()
    return required(row, 'journalTag')
}

/** Tags on a row, as the handlers would write them, for arranging a read. */
export async function tagRow(
    owner: Pick<
        Insert<typeof schema.journalTagTable>,
        'workExperienceId' | 'journalEntryId' | 'educationId' | 'certificationId' | 'awardId'
    >,
    ...names: string[]
) {
    const keys = firstKeys(names.length)
    for (const [i, name] of names.entries())
        await makeJournalTag({ ...owner, name, sortOrder: keys[i] })
}

export async function makeContact(overrides: Insert<typeof schema.contactTable> = {}) {
    const [row] = await writableDb()
        .insert(schema.contactTable)
        .values({ firstName: 'Priya', lastName: 'Shah', ...overrides })
        .returning()
    return required(row, 'contact')
}

/** Builds its own experience and contact unless given them. */
export async function makeWorkExperienceReference(
    overrides: Insert<typeof schema.workExperienceReferenceTable> = {},
) {
    const workExperienceId = overrides.workExperienceId ?? (await makeWorkExperience()).id
    const contactId = overrides.contactId ?? (await makeContact()).id
    const [row] = await writableDb()
        .insert(schema.workExperienceReferenceTable)
        .values({
            id: workExperienceReferenceId(workExperienceId, contactId),
            workExperienceId,
            contactId,
            relationship: 'manager',
            ...overrides,
        })
        .returning()
    return required(row, 'workExperienceReference')
}

/** Builds its own tracker and contact unless given them. */
export async function makeApplicationContact(
    overrides: Insert<typeof schema.applicationContactTable> = {},
) {
    const applicationTrackerId =
        overrides.applicationTrackerId ?? (await makeApplicationTracker()).id
    const contactId = overrides.contactId ?? (await makeContact()).id
    const [row] = await writableDb()
        .insert(schema.applicationContactTable)
        .values({
            id: applicationContactId(applicationTrackerId, contactId),
            applicationTrackerId,
            contactId,
            role: 'recruiter',
            ...overrides,
        })
        .returning()
    return required(row, 'applicationContact')
}

/** Enough of a PNG for the image store, which sniffs only the magic number. */
export const PNG_BYTES = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
])

/** A profile with every source empty, for the company's JSON column or a mocked lookup. */
export function buildCompanyProfile(overrides: Partial<CompanyProfile> = {}): CompanyProfile {
    return {
        version: PROFILE_VERSION,
        url: 'https://acme.example/',
        site: null,
        links: {},
        jobs: null,
        dns: null,
        wikidata: null,
        sec: null,
        gleif: null,
        sources: {
            site: 'none',
            jobs: 'none',
            dns: 'none',
            wikidata: 'none',
            sec: 'skipped',
            gleif: 'skipped',
        },
        ...overrides,
    }
}

/** The raw row, deleted or not, for asserting on what a handler actually wrote. */
export async function rawRow<T extends SQLiteTable & { id: SQLiteColumn }>(table: T, id: string) {
    const rows = await getDb().select().from(table).where(eq(table.id, id))
    return rows[0] as InferSelectModel<T> | undefined
}

/** A row's sync version (`db/version.ts`), which no read hands back. */
export async function versionOf<T extends SQLiteTable & { id: SQLiteColumn }>(
    table: T,
    id: string,
) {
    const row = (await rawRow(table, id)) as { version: string } | undefined
    if (!row) throw new Error(`no row ${id}`)
    return row.version
}
