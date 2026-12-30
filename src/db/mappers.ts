// Converts between DB row shapes (timestamps as ISO text) and the shared
// API shapes (timestamps as Date). Keep this out of src/models, which must
// stay free of node/drizzle imports.
import path from 'node:path'
import * as schema from './schema'
import { isLocale } from '../i18n'
import { GOAL_PERIODS, LOGO_SOURCES, THEMES } from '../models'
import { AI_EFFORTS } from '../shared/ai'
import type {
    User,
    DeviceSettings,
    Company,
    CompanyRef,
    CompanyLocation,
    JobSearch,
    JobListing,
    ApplicationTracker,
    ApplicationTrackerStatus,
    TrackerPartKind,
    ApplicationStatusOption,
    ApplicationProCon,
    ApplicationQuestion,
    ApplicationDocument,
    ApplicationContact,
    ProConRule,
    JobSearchActivity,
    Skill,
    Education,
    Award,
    Certification,
    Compensation,
    CompensationItem,
    Contact,
    JournalEntry,
    WorkExperience,
    WorkExperienceReference,
    NavigatorFolder,
} from '../models'
import { STATUS_KINDS } from '../shared/applicationStatus'
import { CALENDAR_TARGETS } from '../shared/calendar'
import { CONTACT_METHODS } from '../shared/contactMethod'
import { JOB_SEARCH_ACTIVITY_KINDS } from '../shared/jobSearchActivity'
import { normalizeHiddenNetworks, readCompanyProfile } from '../shared/companyProfile'
import { readCompanyResearch } from '../shared/companyResearch'
import { isValidCommuteMiles, isValidCommuteMinutes } from '../shared/commute'
import { COMPENSATION_CATEGORIES, normalizeItemDetails } from '../shared/compensation'
import { normalizeKeyMetrics } from '../shared/journal'
import { DOCUMENT_KINDS } from '../shared/documents'
import { NAVIGATOR_FOLDER_SECTIONS, readDocumentKeys } from '../shared/navigatorFolders'
import { normalizeProfileLinks } from '../shared/profile'
import { readAiPromptSettings } from '../shared/aiPrompts'
import {
    DEFAULT_VALIDATION_SETTINGS,
    normalizeValidationSettings,
} from '../shared/resumeValidation'
import { normalizeCondition, PRO_CON_SIDES } from '../shared/prosCons'
import { normalizeShortcutOverrides } from '../shared/shortcuts'
import { normalizeListingSkills } from '../shared/skills'

export function parseDate(value: string): Date
export function parseDate(value: string | null): Date | null
export function parseDate(value: string | null): Date | null {
    return value === null ? null : new Date(value)
}

/** `table.column` and the row's id, so a read error leads to the bad row without a search. */
const cellName = (column: string, id: string) => `${column} of row ${id}`

/**
 * A text column a CHECK limits to `values`, narrowed to their type. One holding anything
 * else got past the CHECK, so the read fails loudly rather than reading as a value it isn't.
 */
function oneOf<T extends string>(
    values: readonly T[],
    value: string,
    column: string,
    id: string,
): T {
    if ((values as readonly string[]).includes(value)) return value as T
    throw new Error(
        `${cellName(column, id)} holds ${JSON.stringify(value)}, which its CHECK refuses`,
    )
}

function oneOfOrNull<T extends string>(
    values: readonly T[],
    value: string | null,
    column: string,
    id: string,
): T | null {
    return value === null ? null : oneOf(values, value, column, id)
}

/**
 * A JSON text column, parsed; null stays null. Its CHECK refuses malformed JSON, so text that
 * won't parse got past it, and read as empty the row's next save would write empty over it.
 */
function jsonColumn(text: string | null, column: string, id: string): unknown {
    if (text === null) return null
    try {
        return JSON.parse(text)
    } catch {
        throw new Error(`${cellName(column, id)} holds malformed JSON, which its CHECK refuses`)
    }
}

/** Sync's stamp stays in main (sc-330), so a mapper that spreads a row drops it first. */
function withoutVersion<T extends { version: string }>({
    version: _version,
    ...rest
}: T): Omit<T, 'version'> {
    return rest
}

export function mapUser({
    laterStatusesAddedAt: _,
    ...row
}: typeof schema.userTable.$inferSelect): User {
    return {
        ...withoutVersion(row),
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        acceptedTosTimeStamp: parseDate(row.acceptedTosTimeStamp),
        onboardingCompletedAt: parseDate(row.onboardingCompletedAt),
        applicationGoalPeriod: oneOf(
            GOAL_PERIODS,
            row.applicationGoalPeriod,
            'user.applicationGoalPeriod',
            row.id,
        ),
        hiddenProfileLinks:
            normalizeHiddenNetworks(
                jsonColumn(row.hiddenProfileLinks, 'user.hiddenProfileLinks', row.id),
            ) ?? [],
        links: listColumn(row.links, normalizeProfileLinks, 'user.links', row.id),
        // A setting out of range reads as every check on, at the default limits.
        resumeValidation: normalizeValidationSettings(
            jsonColumn(row.resumeValidation, 'user.resumeValidation', row.id),
        ) ?? { ...DEFAULT_VALIDATION_SETTINGS },
        calendarTarget: oneOf(CALENDAR_TARGETS, row.calendarTarget, 'user.calendarTarget', row.id),
        calendarCustomLink: row.calendarCustomLink,
        aiPrompts: readAiPromptSettings(jsonColumn(row.aiPrompts, 'user.aiPrompts', row.id)),
    }
}

export function mapDeviceSettings(
    row: typeof schema.deviceSettingsTable.$inferSelect,
): DeviceSettings {
    return {
        ...row,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        theme: oneOfOrNull(THEMES, row.theme, 'deviceSettings.theme', row.id),
        // A language this version lacks (a newer app's database) reads as English rather than stopping startup
        language: isLocale(row.language) ? row.language : null,
        aiEffort: oneOf(AI_EFFORTS, row.aiEffort, 'deviceSettings.aiEffort', row.id),
        researchAiEffort: oneOf(
            AI_EFFORTS,
            row.researchAiEffort,
            'deviceSettings.researchAiEffort',
            row.id,
        ),
        interviewAiEffort: oneOf(
            AI_EFFORTS,
            row.interviewAiEffort,
            'deviceSettings.interviewAiEffort',
            row.id,
        ),
        resumeAiEffort: oneOf(
            AI_EFFORTS,
            row.resumeAiEffort,
            'deviceSettings.resumeAiEffort',
            row.id,
        ),
        keyboardShortcuts:
            normalizeShortcutOverrides(
                jsonColumn(row.keyboardShortcuts, 'deviceSettings.keyboardShortcuts', row.id),
            ) ?? {},
        otherResumeFolders: absolutePaths(
            jsonColumn(row.otherResumeFolders, 'deviceSettings.otherResumeFolders', row.id),
        ),
    }
}

/** Entries that aren't absolute paths are dropped. */
function absolutePaths(value: unknown): string[] {
    return Array.isArray(value)
        ? value.filter((f): f is string => typeof f === 'string' && path.isAbsolute(f))
        : []
}

export function mapCompany({
    deletion: _deletion,
    ...row
}: typeof schema.companyTable.$inferSelect): Company {
    return {
        ...withoutVersion(row),
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        logoSource: oneOfOrNull(LOGO_SOURCES, row.logoSource, 'company.logoSource', row.id),
        logoFetchedAt: parseDate(row.logoFetchedAt),
        profile: readCompanyProfile(jsonColumn(row.profile, 'company.profile', row.id)),
        profileFetchedAt: parseDate(row.profileFetchedAt),
        reviewsCheckedAt: parseDate(row.reviewsCheckedAt),
        research: readCompanyResearch(jsonColumn(row.research, 'company.research', row.id)),
        researchedAt: parseDate(row.researchedAt),
    }
}

export function mapJobSearch(row: typeof schema.jobSearchTable.$inferSelect): JobSearch {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        name: row.name,
        icon: row.icon,
        startDate: parseDate(row.startDate),
        endDate: parseDate(row.endDate),
    }
}

type CompanyRefRow = Pick<typeof schema.companyTable.$inferSelect, 'id' | 'name'>

const mapCompanyRef = (row: CompanyRefRow): CompanyRef => ({ id: row.id, name: row.name })

// The packages are optional on the row rather than required, because not every
// query that hydrates a listing wants them. A query that omits one reads back
// as null, same as a listing that genuinely has none.
type JobListingRow = Omit<typeof schema.jobListingTable.$inferSelect, 'description'> & {
    company: CompanyRefRow | null
    hirer: CompanyRefRow | null
    /** Read live only, so a deleted office arrives as null. */
    companyLocation: Pick<typeof schema.companyLocationTable.$inferSelect, 'companyId'> | null
    compensation?: CompensationRow | null
}

/** The listing's office, null when deleted. Writes keep it the listing's company's,
 *  so one that isn't is a bug. */
function listingLocationId(row: JobListingRow): string | null {
    const location = row.companyLocation
    if (!location) return null
    if (location.companyId !== row.companyId) {
        console.error(
            `[db] listing ${row.id} names office ${row.companyLocationId} of another company`,
        )
        return null
    }
    return row.companyLocationId
}

export function mapJobListing(row: JobListingRow): JobListing {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        jobTitle: row.jobTitle,
        company: row.company ? mapCompanyRef(row.company) : null,
        hirer: row.hirer ? mapCompanyRef(row.hirer) : null,
        jobListingUrl: row.jobListingUrl,
        datePosted: parseDate(row.datePosted),
        employmentType: row.employmentType,
        engagementType: row.engagementType,
        contractLengthMonths: row.contractLengthMonths,
        workplaceType: row.workplaceType,
        onsiteDaysPerWeek: row.onsiteDaysPerWeek,
        location: row.location,
        companyLocationId: listingLocationId(row),
        travelPercent: row.travelPercent,
        seniority: row.seniority,
        skills: listColumn(row.skills, normalizeListingSkills, 'jobListing.skills', row.id),
        compensation: row.compensation ? mapCompensation(row.compensation) : null,
    }
}

type ApplicationTrackerStatusRow = typeof schema.applicationTrackerStatusTable.$inferSelect & {
    compensation?: CompensationRow | null
}

export function mapApplicationTrackerStatus(
    row: ApplicationTrackerStatusRow,
): ApplicationTrackerStatus {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        status: row.status,
        title: row.title,
        eventDate: parseDate(row.eventDate),
        eventHasTime: row.eventHasTime,
        eventDateSetAt: parseDate(row.eventDateSetAt),
        durationMinutes: row.durationMinutes,
        location: row.location,
        contactMethod: oneOfOrNull(
            CONTACT_METHODS,
            row.contactMethod,
            'applicationTrackerStatus.contactMethod',
            row.id,
        ),
        position: row.position,
        completed: row.completed,
        icon: row.icon,
        color: row.color,
        kind: oneOfOrNull(STATUS_KINDS, row.kind, 'applicationTrackerStatus.kind', row.id),
        compensation: row.compensation ? mapCompensation(row.compensation) : null,
        compensationFromCompany: row.compensationFromCompany,
    }
}

export function mapApplicationStatusOption(
    row: typeof schema.applicationStatusOptionTable.$inferSelect,
): ApplicationStatusOption {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        status: row.status,
        icon: row.icon,
        color: row.color,
        kind: oneOfOrNull(STATUS_KINDS, row.kind, 'applicationStatusOption.kind', row.id),
        sortOrder: row.sortOrder,
    }
}

type TrackerPartsRow = {
    statuses?: ApplicationTrackerStatusRow[]
    prosCons?: (typeof schema.applicationProConTable.$inferSelect)[]
    questions?: (typeof schema.applicationQuestionTable.$inferSelect)[]
    documents?: (typeof schema.applicationDocumentTable.$inferSelect)[]
    contacts?: ApplicationContactRow[]
}

type ApplicationTrackerRow = typeof schema.applicationTrackerTable.$inferSelect &
    TrackerPartsRow & {
        jobListing: JobListingRow
    }

/** A tracker's own lists; a parts re-read maps them the same way (sc-451). */
export function mapTrackerParts(row: TrackerPartsRow) {
    return {
        statuses: (row.statuses ?? []).map(mapApplicationTrackerStatus),
        prosCons: (row.prosCons ?? []).map(mapApplicationProCon),
        questions: (row.questions ?? []).map(mapApplicationQuestion),
        documents: (row.documents ?? []).map(mapApplicationDocument),
        contacts: (row.contacts ?? []).filter(contactIsLive).map(mapApplicationContact),
    } satisfies Pick<ApplicationTracker, TrackerPartKind>
}

/** The newest stamp on the steps and their pay as read, so only live ones count (sc-731). */
export function stepsUpdatedOf(row: Pick<TrackerPartsRow, 'statuses'>): Date | null {
    let latest: number | null = null
    for (const step of row.statuses ?? []) {
        for (const stamped of [step, step.compensation]) {
            if (!stamped) continue
            const at = Date.parse(stamped.objectUpdated ?? stamped.objectCreated)
            if (latest === null || at > latest) latest = at
        }
    }
    return latest === null ? null : new Date(latest)
}

/** Deleting a contact deletes its links too, so a live link to a deleted contact is a bug. */
function contactIsLive(link: ApplicationContactRow): boolean {
    if (link.contact.objectDeleted === null) return true
    console.error(`[db] application contact ${link.id} names deleted contact ${link.contactId}`)
    return false
}

export function mapApplicationTracker(row: ApplicationTrackerRow): ApplicationTracker {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        jobSearchId: row.jobSearchId,
        jobListing: mapJobListing(row.jobListing),
        ...mapTrackerParts(row),
        stepsUpdated: stepsUpdatedOf(row),
        folderId: row.folderId,
        favorite: row.favorite,
        notes: row.notes,
        origin: row.origin,
        celebratedAt: parseDate(row.celebratedAt),
    }
}

/** Throws on anything but a list of keys, since read as empty the folder's next write would save
 *  the empty list over it (sc-508). */
function documentKeysOf(row: typeof schema.navigatorFolderTable.$inferSelect) {
    const column = 'navigatorFolder.documents'
    const keys = readDocumentKeys(jsonColumn(row.documents, column, row.id))
    if (keys === null) throw new Error(`${cellName(column, row.id)} is not a list of document keys`)
    return keys
}

export function mapNavigatorFolder(
    row: typeof schema.navigatorFolderTable.$inferSelect,
): NavigatorFolder {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        section: oneOf(NAVIGATOR_FOLDER_SECTIONS, row.section, 'navigatorFolder.section', row.id),
        jobSearchId: row.jobSearchId,
        parentId: row.parentId,
        name: row.name,
        color: row.color,
        documents: documentKeysOf(row),
    }
}

export function mapApplicationQuestion(
    row: typeof schema.applicationQuestionTable.$inferSelect,
): ApplicationQuestion {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        question: row.question,
        answer: row.answer,
        characterLimit: row.characterLimit,
        blockOverLimit: row.blockOverLimit,
    }
}

export function mapApplicationProCon(
    row: typeof schema.applicationProConTable.$inferSelect,
): ApplicationProCon {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        side: oneOf(PRO_CON_SIDES, row.side, 'applicationProCon.side', row.id),
        title: row.title,
        notes: row.notes,
        weight: row.weight,
    }
}

export function mapApplicationDocument(
    row: typeof schema.applicationDocumentTable.$inferSelect,
): ApplicationDocument {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        kind: oneOf(DOCUMENT_KINDS, row.kind, 'applicationDocument.kind', row.id),
        fileName: row.fileName,
        documentId: row.documentId,
        sentAt: parseDate(row.sentAt),
        sentCommit: row.sentCommit,
    }
}

type ApplicationContactRow = typeof schema.applicationContactTable.$inferSelect & {
    contact: { objectDeleted: string | null }
}

export function mapApplicationContact(
    row: typeof schema.applicationContactTable.$inferSelect,
): ApplicationContact {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        applicationTrackerId: row.applicationTrackerId,
        contactId: row.contactId,
        role: row.role,
    }
}

export function mapSkill(row: typeof schema.skillTable.$inferSelect): Skill {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        name: row.name,
        yearsOfExperience: row.yearsOfExperience,
        note: row.note,
    }
}

export function mapJobSearchActivity(
    row: typeof schema.jobSearchActivityTable.$inferSelect,
): JobSearchActivity {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        jobSearchId: row.jobSearchId,
        kind: oneOf(JOB_SEARCH_ACTIVITY_KINDS, row.kind, 'jobSearchActivity.kind', row.id),
        name: row.name,
        eventDate: parseDate(row.eventDate),
        location: row.location,
        contact: row.contact,
        contactMethod: oneOfOrNull(
            CONTACT_METHODS,
            row.contactMethod,
            'jobSearchActivity.contactMethod',
            row.id,
        ),
        notes: row.notes,
    }
}

export function mapProConRule(row: typeof schema.proConRuleTable.$inferSelect): ProConRule {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        side: oneOf(PRO_CON_SIDES, row.side, 'proConRule.side', row.id),
        title: row.title,
        weight: row.weight,
        // A condition of an unknown shape reads as null, which never matches.
        condition: normalizeCondition(jsonColumn(row.condition, 'proConRule.condition', row.id)),
    }
}

// Items are optional for the same reason as a listing's packages.
type CompensationRow = typeof schema.compensationTable.$inferSelect & {
    items?: (typeof schema.compensationItemTable.$inferSelect)[]
}

export function mapCompensation(row: CompensationRow): Compensation {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        currency: row.currency,
        hoursPerWeek: row.hoursPerWeek,
        notes: row.notes,
        annualOverrideMin: row.annualOverrideMin,
        annualOverrideMax: row.annualOverrideMax,
        estimatedAnnualMin: row.estimatedAnnualMin,
        estimatedAnnualMax: row.estimatedAnnualMax,
        items: (row.items ?? []).map(mapCompensationItem),
    }
}

export function mapCompensationItem(
    row: typeof schema.compensationItemTable.$inferSelect,
): CompensationItem {
    return {
        id: row.id,
        category: oneOf(COMPENSATION_CATEGORIES, row.category, 'compensationItem.category', row.id),
        kind: row.kind,
        label: row.label,
        amountMin: row.amountMin,
        amountMax: row.amountMax,
        period: row.period,
        percentMin: row.percentMin,
        percentMax: row.percentMax,
        percentOf: row.percentOf,
        quantity: row.quantity,
        quantityUnit: row.quantityUnit,
        isGuaranteed: row.isGuaranteed,
        details: normalizeItemDetails(jsonColumn(row.details, 'compensationItem.details', row.id)),
        notes: row.notes,
    }
}

/** A JSON list column; one that parses but isn't a list reads as empty, as the normalizer
 *  drops entries of the wrong shape. */
function listColumn<T>(
    text: string,
    normalize: (value: unknown) => T[] | null,
    column: string,
    id: string,
): T[] {
    return normalize(jsonColumn(text, column, id)) ?? []
}

/** A journal row's live tags, as `journalTagsWith` reads them: names in display order. */
type Tagged = { tags: { name: string }[] }

const tagNames = (row: Tagged) => row.tags.map((t) => t.name)

type ContactRow = typeof schema.contactTable.$inferSelect & {
    company: typeof schema.companyTable.$inferSelect | null
}

export function mapContact(row: ContactRow): Contact {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        firstName: row.firstName,
        lastName: row.lastName,
        email: row.email,
        phone: row.phone,
        profileUrl: row.profileUrl,
        notes: row.notes,
        jobTitle: row.jobTitle,
        company: row.company ? mapCompany(row.company) : null,
        preferredContactMethod: row.preferredContactMethod,
        agreedToBeReference: row.agreedToBeReference,
        photoFileName: row.photoFileName,
    }
}

export type JournalEntryRow = typeof schema.journalEntryTable.$inferSelect & Tagged

export function mapJournalEntry(row: JournalEntryRow): JournalEntry {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        workExperienceId: row.workExperienceId,
        type: row.type,
        title: row.title,
        description: row.description,
        startMonth: row.startMonth,
        endMonth: row.endMonth,
        keyMetrics: listColumn(
            row.keyMetrics,
            normalizeKeyMetrics,
            'journalEntry.keyMetrics',
            row.id,
        ),
        tags: tagNames(row),
    }
}

type WorkExperienceReferenceRow = typeof schema.workExperienceReferenceTable.$inferSelect & {
    contact: ContactRow
}

export function mapWorkExperienceReference(
    row: WorkExperienceReferenceRow,
): WorkExperienceReference {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        workExperienceId: row.workExperienceId,
        contact: mapContact(row.contact),
        relationship: row.relationship,
    }
}

type WorkExperienceRow = typeof schema.workExperienceTable.$inferSelect &
    Tagged & {
        company: typeof schema.companyTable.$inferSelect | null
        entries: JournalEntryRow[]
        references: WorkExperienceReferenceRow[]
    }

export function mapWorkExperience(row: WorkExperienceRow): WorkExperience {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        company: row.company ? mapCompany(row.company) : null,
        title: row.title,
        description: row.description,
        startMonth: row.startMonth,
        endMonth: row.endMonth,
        tags: tagNames(row),
        entries: row.entries.map(mapJournalEntry),
        references: row.references.map(mapWorkExperienceReference),
    }
}

export function mapEducation(row: typeof schema.educationTable.$inferSelect & Tagged): Education {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        school: row.school,
        degree: row.degree,
        fieldOfStudy: row.fieldOfStudy,
        gpa: row.gpa,
        description: row.description,
        startMonth: row.startMonth,
        endMonth: row.endMonth,
        graduated: row.graduated,
        tags: tagNames(row),
    }
}

export function mapAward(row: typeof schema.awardTable.$inferSelect & Tagged): Award {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        workExperienceId: row.workExperienceId,
        name: row.name,
        issuer: row.issuer,
        description: row.description,
        receivedMonth: row.receivedMonth,
        tags: tagNames(row),
    }
}

export function mapCertification(
    row: typeof schema.certificationTable.$inferSelect & Tagged,
): Certification {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        name: row.name,
        issuer: row.issuer,
        credentialId: row.credentialId,
        url: row.url,
        description: row.description,
        issuedMonth: row.issuedMonth,
        expiresMonth: row.expiresMonth,
        tags: tagNames(row),
    }
}

/** A figure out of range reads as not entered rather than shown wrong. */
const commuteFigure = (value: number | null, valid: (n: number) => boolean) =>
    value !== null && valid(value) ? value : null

export function mapCompanyLocation(
    row: typeof schema.companyLocationTable.$inferSelect,
): CompanyLocation {
    return {
        id: row.id,
        objectCreated: parseDate(row.objectCreated),
        objectUpdated: parseDate(row.objectUpdated),
        objectDeleted: parseDate(row.objectDeleted),
        companyId: row.companyId,
        label: row.label,
        address: row.address,
        commuteMinutes: commuteFigure(row.commuteMinutes, isValidCommuteMinutes),
        commuteMiles: commuteFigure(row.commuteMiles, isValidCommuteMiles),
    }
}
