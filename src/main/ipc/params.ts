// What each channel's arguments must look like at runtime, by channel (sc-352). TypeScript
// stops at the process edge: a renderer bug or a CLI call can send anything, so wrap() in
// ipc.ts and the socket (rpc/server.ts) both run checkParams before the handler. Typed over
// every IpcContract channel, and each field piece satisfies its model's Fields, so a new
// channel, a changed signature or a model field added or dropped won't compile until its entry
// here matches. Shape only: required text and ranges stay the handlers'.
import type {
    ApplicationProCon,
    ApplicationQuestion,
    ApplicationStatusOption,
    ApplicationContactUpdate,
    ApplicationTrackerStatusUpdate,
    ApplicationTrackerUpdate,
    CompanyDeletion,
    CompanyLocationUpdate,
    CompanyUpdate,
    CompensationItemDetails,
    CompensationUpdate,
    JobListingSkill,
    JobListingUpdate,
    JobSearch,
    KeyMetric,
    NavigatorFolder,
    NewApplication,
    NewApplicationContact,
    NewApplicationDocument,
    NewApplicationDocumentLink,
    NewApplicationProCon,
    NewApplicationQuestion,
    NewApplicationStatusOption,
    NewApplicationTrackerStatus,
    NewAward,
    NewCertification,
    NewCompany,
    NewCompanyLocation,
    NewCompensation,
    NewCompensationItem,
    NewContact,
    NewEducation,
    NewJobListing,
    NewJobSearch,
    NewJournalEntry,
    NewNavigatorFolder,
    NewOwnJournalEntry,
    NewProConRule,
    NewJobSearchActivity,
    JobSearchActivityUpdate,
    NewSkill,
    NewWorkExperience,
    NewWorkExperienceReference,
    NewWorkExperienceWithEntries,
    PayWrite,
    PaySlot,
    ProfileLink,
    TrackerPartIds,
    UserPatch,
    WorkExperienceReferenceUpdate,
    WorkExperienceSave,
    EntryChanges,
    WorkExperienceUpdate,
    DeletedFolderContents,
    DeviceSettingsPatch,
} from '../../models'
import { SUPPORTED_LOCALES } from '../../i18n'
import { GOAL_PERIODS, THEMES } from '../../models'
import type { DeletableDbModel } from '../../models/modelAbstractions'
import type { IpcContract, SocketContract } from '../../shared/ipcContract'
import {
    AI_EFFORTS,
    INTERVIEW_KINDS,
    isSectionInterviewKind,
    SECTION_INTERVIEW_KINDS,
    type InterviewAwardFields,
    type InterviewDraftContext,
    type InterviewEducationFields,
    type InterviewEdit,
    type InterviewForm,
    type InterviewEntryFields,
    type InterviewResume,
    type InterviewStartOptions,
    type InterviewTarget,
} from '../../shared/ai'
import {
    AI_PROMPT_TASKS,
    type AiPromptSettingChange,
    type AiPromptsPatch,
    type CustomPromptPart,
} from '../../shared/aiPrompts'
import type {
    ImportChoices,
    ImportMapping,
    ImportStatusChoice,
} from '../../shared/applicationImport'
import { STATUS_KINDS } from '../../shared/applicationStatus'
import { CONTACT_METHODS } from '../../shared/contactMethod'
import { JOB_SEARCH_ACTIVITY_KINDS } from '../../shared/jobSearchActivity'
import { CALENDAR_TARGETS } from '../../shared/calendar'
import type { SocialNetwork } from '../../shared/companyProfile'
import type { CompanyResearchSave } from '../../shared/companyResearch'
import { CLAIM_CHECK_FROM, type ClaimAnswer } from '../../shared/claimCheck'
import { CPU_LEVELS, DATA_LEVELS, NETWORK_LEVELS, type DevThrottle } from '../../shared/devThrottle'
import { UPDATE_PREVIEW_IDS } from '../../shared/appUpdate'
import { BROWSERS, type BrowserChange } from '../../shared/browserExtension'
import type { CommandLineChange } from '../../shared/commandLine'
import { DOCUMENT_KINDS, EDIT_SOURCES, STYLE_FILE, TEMPLATE_FILE } from '../../shared/documents'
import { NAVIGATOR_FOLDER_SECTIONS, type DocumentKey } from '../../shared/navigatorFolders'
import type { ProConCondition } from '../../shared/prosCons'
import type { QuestionChatStartOptions, QuestionChatTurn } from '../../shared/questionChat'
import {
    CHAT_TRANSCRIPT_KINDS,
    REJECTED_EDITS,
    type ResumeChatMessage,
    type ResumeChatStartOptions,
    type ResumeChatTurn,
} from '../../shared/resumeChat'
import type { ResumeBuildInput } from '../../shared/resumeBuild'
import type { ResumeValidationChange, ResumeValidationPatch } from '../../shared/resumeValidation'
import type { ShortcutsChange, ShortcutsPatch } from '../../shared/shortcuts'
import { EXPORT_FORMATS, EXPORT_TABLES, type DataExportOptions } from '../../shared/dataExport'
import type { WorkSearchRange } from '../../shared/workSearchReport'
import { RENDERER_CRASH_ORIGINS, type ErrorParts } from '../../shared/telemetry'
import { chatReviewCheck } from '../ai/chatTranscripts'
import { AppError } from '../handlers/shared'
import {
    absent,
    anyArray,
    anyObject,
    array,
    bool,
    bytes,
    date,
    handlerChecked,
    nullable,
    num,
    object,
    oneOf,
    optional,
    patchOf,
    record,
    str,
    union,
    type Check,
    type Fields,
} from './check'

/** A parameter's name, for the error, and its check. */
type Param<T> = readonly [name: string, check: Check<T>]

/** One Param per element of a signature's parameter tuple, optional ones included. */
export type ParamChecks<P extends readonly unknown[]> = { [I in keyof P]-?: Param<P[I]> }

// ---- Shared pieces

const nullableText = nullable(str)
const nullableNumber = nullable(num)
const nullableDate = nullable(date)
const tags = array(str)
const id: Param<string> = ['id', str]
const imported: Param<true | undefined> = ['imported', optional(oneOf(true))]
const replay: Param<true | undefined> = ['replay', optional(oneOf(true))]

const documentKey = handlerChecked<DocumentKey>((v, p) =>
    typeof v === 'string' && (v.startsWith('id:') || v.startsWith('path:'))
        ? null
        : `${p} must be text starting "id:" or "path:"`,
)

const deletableFields = {
    id: str,
    objectCreated: date,
    objectUpdated: nullableDate,
    objectDeleted: nullableDate,
} satisfies Fields<DeletableDbModel>

const documentKind = oneOf(...DOCUMENT_KINDS)
const statusKind = nullable(oneOf(...STATUS_KINDS))
const proConSide = oneOf('pro', 'con')
const aiEffort = oneOf(...AI_EFFORTS)

// ---- Models

const newCompany = {
    name: str,
    url: nullableText,
    phone: nullableText,
    description: nullableText,
    reviewsUrl: nullableText,
    reviewsRating: nullableNumber,
} satisfies Fields<NewCompany>

// A company made in the same write as what links it (sc-536).
const linkedNewCompany = optional(nullable(object<NewCompany>(newCompany)))

const companyDeletion = object<CompanyDeletion>({
    movedTo: nullableText,
    companyListingIds: array(str),
    hirerListingIds: array(str),
    companyLocationIds: record(str),
})

const newCompanyLocation = {
    label: nullableText,
    address: str,
    commuteMinutes: nullableNumber,
    commuteMiles: nullableNumber,
} satisfies Partial<Fields<NewCompanyLocation>>

const newJobSearch = {
    name: str,
    icon: nullableText,
    startDate: nullableDate,
    endDate: nullableDate,
} satisfies Fields<NewJobSearch>

const newCompensationItem = {
    category: oneOf('pay', 'benefit'),
    kind: str,
    label: nullableText,
    amountMin: nullableNumber,
    amountMax: nullableNumber,
    period: nullableText,
    percentMin: nullableNumber,
    percentMax: nullableNumber,
    percentOf: nullableText,
    quantity: nullableNumber,
    quantityUnit: nullableText,
    isGuaranteed: bool,
    // normalizeItemDetails keeps only the known keys of the right type.
    details: nullable(handlerChecked<CompensationItemDetails>(anyObject)),
    notes: nullableText,
} satisfies Fields<NewCompensationItem>

const newCompensationFields = {
    currency: nullableText,
    hoursPerWeek: nullableNumber,
    notes: nullableText,
    annualOverrideMin: nullableNumber,
    annualOverrideMax: nullableNumber,
} satisfies Partial<Fields<NewCompensation>>

const newCompensation = object<NewCompensation>({
    ...newCompensationFields,
    items: array(object<NewCompensationItem>(newCompensationItem)),
})

const compensationUpdateFields = {
    ...newCompensationFields,
    items: array(
        object<CompensationUpdate['items'][number]>({ ...newCompensationItem, id: optional(str) }),
    ),
} satisfies Fields<Omit<CompensationUpdate, 'id'>>

const payWrite = nullable(object<Exclude<PayWrite, null>>(compensationUpdateFields))

const newJobListing = {
    jobTitle: str,
    description: nullableText,
    jobListingUrl: nullableText,
    datePosted: nullableDate,
    employmentType: nullableText,
    engagementType: nullableText,
    contractLengthMonths: nullableNumber,
    workplaceType: nullableText,
    onsiteDaysPerWeek: nullableNumber,
    location: nullableText,
    companyLocationId: nullableText,
    travelPercent: nullableNumber,
    seniority: nullableText,
    skills: array(object<JobListingSkill>({ name: str, years: nullableNumber })),
    companyId: nullableText,
    hirerId: nullableText,
    compensationId: nullableText,
} satisfies Fields<NewJobListing>

const jobListingUpdate = object<JobListingUpdate>({
    ...newJobListing,
    id: str,
    // Left out when the listing's description was never loaded (sc-474), so the save keeps it.
    description: optional(nullableText),
    newCompany: linkedNewCompany,
    newHirer: linkedNewCompany,
})

const paySlot = union(
    object<Extract<PaySlot, { listingId: string }>>({ listingId: str }),
    object<Extract<PaySlot, { stepId: string }>>({ stepId: str, fromCompany: optional(bool) }),
)

const newStatusFields = {
    status: str,
    title: nullableText,
    eventDate: nullableDate,
    eventHasTime: bool,
    durationMinutes: nullableNumber,
    location: nullableText,
    contactMethod: nullable(oneOf(...CONTACT_METHODS)),
    completed: nullable(bool),
    icon: nullableText,
    color: nullableText,
    kind: statusKind,
    compensationId: nullableText,
} satisfies Partial<Fields<NewApplicationTrackerStatus>>

const statusUpdate = object<ApplicationTrackerStatusUpdate>({
    ...newStatusFields,
    id: str,
    compensationFromCompany: bool,
})

const statusOptionFields = {
    status: str,
    icon: nullableText,
    color: nullableText,
    kind: statusKind,
    sortOrder: str,
} satisfies Partial<Fields<ApplicationStatusOption>>

const proConFields = {
    side: proConSide,
    title: str,
    notes: nullableText,
    weight: num,
} satisfies Partial<Fields<ApplicationProCon>>

const newProConRule = {
    side: proConSide,
    title: nullableText,
    weight: num,
    // normalizeCondition rebuilds it from unknown and refuses one it can't read.
    condition: handlerChecked<ProConCondition>(anyObject),
} satisfies Fields<NewProConRule>

const jobSearchActivityFields = {
    kind: oneOf(...JOB_SEARCH_ACTIVITY_KINDS),
    name: str,
    eventDate: date,
    location: nullableText,
    contact: nullableText,
    contactMethod: nullable(oneOf(...CONTACT_METHODS)),
    notes: nullableText,
} satisfies Partial<Fields<NewJobSearchActivity>>

const newSkill = {
    name: str,
    yearsOfExperience: nullableNumber,
    note: nullableText,
} satisfies Fields<NewSkill>

const newEducation = {
    school: str,
    degree: nullableText,
    fieldOfStudy: nullableText,
    gpa: nullableText,
    description: nullableText,
    startMonth: nullableText,
    endMonth: nullableText,
    graduated: bool,
    tags,
} satisfies Fields<NewEducation>

const newCertification = {
    name: str,
    issuer: nullableText,
    credentialId: nullableText,
    url: nullableText,
    description: nullableText,
    issuedMonth: nullableText,
    expiresMonth: nullableText,
    tags,
} satisfies Fields<NewCertification>

const newAward = {
    workExperienceId: nullableText,
    name: str,
    issuer: nullableText,
    description: nullableText,
    receivedMonth: nullableText,
    tags,
} satisfies Fields<NewAward>

const newWorkExperience = {
    title: str,
    description: nullableText,
    startMonth: nullableText,
    endMonth: nullableText,
    tags,
    companyId: nullableText,
    newCompany: linkedNewCompany,
} satisfies Fields<NewWorkExperience>

const keyMetrics = array(object<KeyMetric>({ value: str, label: str }))

const newOwnEntryFields = {
    type: str,
    title: str,
    description: nullableText,
    startMonth: nullableText,
    endMonth: nullableText,
    keyMetrics,
    tags,
} satisfies Fields<NewOwnJournalEntry>

const newOwnEntry = object<NewOwnJournalEntry>(newOwnEntryFields)

const entryChangesFields = {
    created: array(newOwnEntry),
    updated: array(object<EntryChanges['updated'][number]>({ ...newOwnEntryFields, id: str })),
    removed: array(str),
} satisfies Fields<EntryChanges>

const newJournalEntry = {
    ...newOwnEntryFields,
    workExperienceId: nullableText,
} satisfies Fields<NewJournalEntry>

const workExperienceUpdate = object<WorkExperienceUpdate>({ ...newWorkExperience, id: str })

const newContact = {
    firstName: str,
    lastName: nullableText,
    email: nullableText,
    phone: nullableText,
    profileUrl: nullableText,
    notes: nullableText,
    jobTitle: nullableText,
    preferredContactMethod: nullableText,
    agreedToBeReference: bool,
    companyId: nullableText,
} satisfies Fields<NewContact>

// A JSON column's checked shape is cast to its `ColumnPatch` brand, which only refuses whole columns at
// compile time (sc-733); the handler drops unknown keys.
const userPatch = patchOf<Required<UserPatch>>({
    firstName: nullableText,
    lastName: nullableText,
    email: nullableText,
    phone: nullableText,
    location: nullableText,
    homeAddress: nullableText,
    links: array(object<ProfileLink>({ label: str, url: str })),
    journalNotes: nullableText,
    acceptedTosTimeStamp: nullableDate,
    onboardingCompletedAt: nullableDate,
    ghostedAfterDays: nullableNumber,
    applicationGoalCount: nullableNumber,
    applicationGoalPeriod: oneOf(...GOAL_PERIODS),
    targetAnnualPay: nullableNumber,
    currency: nullableText,
    autoCompleteStatuses: bool,
    saveEditsWithoutAsking: bool,
    exportLicensedFonts: bool,
    // The handler's *Json helpers keep only what they recognize.
    hiddenProfileLinks: handlerChecked<SocialNetwork[]>(anyArray),
    resumeValidation: handlerChecked<ResumeValidationPatch>(
        patchOf<Required<ResumeValidationChange>>({
            // Unknown check ids are dropped by the handler.
            checks: handlerChecked<ResumeValidationChange['checks'] & object>(record(bool)),
            maxPages: num,
            maxFileSizeKb: num,
        }),
    ),
    calendarTarget: oneOf(...CALENDAR_TARGETS),
    calendarCustomLink: nullableText,
    // Unknown tasks and parts are dropped and lengths checked by the handler.
    aiPrompts: handlerChecked<AiPromptsPatch>(
        record(
            patchOf<Required<AiPromptSettingChange>>({
                notes: str,
                custom: bool,
                parts: record(object<CustomPromptPart>({ text: str, base: str })),
            }),
        ),
    ),
})

const deviceSettingsPatch = patchOf<Required<DeviceSettingsPatch>>({
    telemetryEnabled: bool,
    updateChecksEnabled: bool,
    aiFeaturesEnabled: bool,
    aiWebSearchEnabled: bool,
    aiProvider: str,
    aiModel: nullableText,
    aiEffort,
    listingAiModel: nullableText,
    researchAiModel: nullableText,
    researchAiEffort: aiEffort,
    interviewAiModel: nullableText,
    interviewAiEffort: aiEffort,
    resumeAiModel: nullableText,
    resumeAiEffort: aiEffort,
    resumeAiReview: bool,
    localAiUrl: nullableText,
    localAiContextTokens: num,
    localAiStallMinutes: num,
    theme: nullable(oneOf(...THEMES)),
    language: nullable(oneOf(...SUPPORTED_LOCALES)),
    activeJobSearchId: nullableText,
    keyboardShortcuts: handlerChecked<ShortcutsPatch>(
        patchOf<Required<ShortcutsChange>>({
            set: record(nullableText),
            reset: array(str),
        }),
    ),
})

// ---- Import and AI

const importChoices = object<ImportChoices>({
    sheet: str,
    headerRow: num,
    firstDataRow: num,
    mapping: handlerChecked<ImportMapping>(record(num)),
    statuses: record(
        union(
            object<Extract<ImportStatusChoice, { action: 'option' }>>({
                action: oneOf('option'),
                optionId: str,
            }),
            object<Extract<ImportStatusChoice, { action: 'create' }>>({ action: oneOf('create') }),
            object<Extract<ImportStatusChoice, { action: 'ignore' }>>({ action: oneOf('ignore') }),
        ),
    ),
    jobSearchId: str,
    rewritten: optional(bool),
    readListings: optional(bool),
})

const experienceFields = {
    title: str,
    companyName: nullableText,
    startMonth: nullableText,
    endMonth: nullableText,
    current: bool,
    description: nullableText,
    tags,
} satisfies Fields<InterviewDraftContext>

// Told apart by their required text field: a job's title, a school, an award's name.
const draftContext = union(
    object<InterviewDraftContext>(experienceFields),
    object<InterviewEducationFields>({
        school: str,
        degree: nullableText,
        fieldOfStudy: nullableText,
        gpa: nullableText,
        startMonth: nullableText,
        endMonth: nullableText,
        graduated: bool,
        description: nullableText,
        tags,
    }),
    object<InterviewAwardFields>({
        name: str,
        issuer: nullableText,
        receivedMonth: nullableText,
        description: nullableText,
        tags,
    }),
)

const interviewResume = object<InterviewResume>({ message: str })

const interviewTarget = object<InterviewTarget>({
    kind: oneOf(...INTERVIEW_KINDS),
    id: nullableText,
})

const interviewBase = {
    model: str,
    effort: aiEffort,
    transcriptId: optional(str),
    resume: optional(interviewResume),
}

// A new item starts from its form; a saved one, or a section, main reads itself.
const interviewStart = union(
    object<Extract<InterviewStartOptions, { draft: InterviewForm }>>({
        ...interviewBase,
        target: object<Extract<InterviewStartOptions, { draft: InterviewForm }>['target']>({
            kind: oneOf(...INTERVIEW_KINDS.filter((k) => !isSectionInterviewKind(k))),
            id: oneOf(null),
        }),
        draft: draftContext,
    }),
    object<Extract<InterviewStartOptions, { target: { kind: 'outsideWork' } }>>({
        ...interviewBase,
        target: object<{ kind: 'outsideWork'; id: null }>({
            kind: oneOf(...SECTION_INTERVIEW_KINDS),
            id: oneOf(null),
        }),
        draft: absent,
    }),
    object<Extract<InterviewStartOptions, { target: { id: string } }>>({
        ...interviewBase,
        target: object<InterviewTarget & { id: string }>({
            kind: oneOf(...INTERVIEW_KINDS),
            id: str,
        }),
        draft: absent,
    }),
)

const interviewEdit = union(
    object<Extract<InterviewEdit, { op: 'set' }>>({ op: oneOf('set'), fields: draftContext }),
    object<Extract<InterviewEdit, { op: 'update' }>>({
        op: oneOf('update'),
        ref: str,
        fields: object<InterviewEntryFields>({
            type: str,
            title: str,
            startMonth: nullableText,
            endMonth: nullableText,
            description: nullableText,
            keyMetrics,
            tags,
        }),
    }),
    object<Extract<InterviewEdit, { op: 'remove' }>>({ op: oneOf('remove'), ref: str }),
    object<Extract<InterviewEdit, { op: 'keep' }>>({ op: oneOf('keep'), ref: str }),
)

const chatTranscriptKind = oneOf(...CHAT_TRANSCRIPT_KINDS)

const chatHistory = array(
    object<ResumeChatMessage>({ role: oneOf('user', 'assistant', 'note'), text: str }),
)

const resumeChatTurnFields = {
    message: str,
    text: str,
    undid: optional(bool),
    rejected: optional(oneOf(...REJECTED_EDITS)),
    shorten: optional(bool),
    style: optional(
        nullable(
            object<NonNullable<ResumeChatTurn['style']>>({
                name: oneOf(STYLE_FILE, TEMPLATE_FILE),
                text: str,
            }),
        ),
    ),
} satisfies Fields<ResumeChatTurn>

const questionChatTurnFields = {
    message: str,
    text: str,
    undid: optional(bool),
    question: str,
    characterLimit: nullableNumber,
} satisfies Fields<QuestionChatTurn>

const devThrottle = object<DevThrottle>({
    data: object<DevThrottle['data']>({ on: bool, level: oneOf(...DATA_LEVELS) }),
    network: object<DevThrottle['network']>({ on: bool, level: oneOf(...NETWORK_LEVELS) }),
    cpu: object<DevThrottle['cpu']>({ on: bool, level: oneOf(...CPU_LEVELS) }),
})

// ---- The table

export const PARAMS: { [K in keyof IpcContract]: ParamChecks<Parameters<IpcContract[K]>> } = {
    'user:get': [],
    'user:update': [['patch', userPatch], replay],
    'user:linkIcon': [['url', str]],
    'deviceSettings:get': [],
    'deviceSettings:update': [['patch', deviceSettingsPatch]],

    'company:getAll': [],
    'company:get': [id],
    'company:create': [['input', object<NewCompany>(newCompany)], imported],
    'company:update': [['input', object<CompanyUpdate>({ ...newCompany, id: str })]],
    'company:delete': [id, ['moveTo', optional(nullableText)], replay],
    'company:restore': [id, ['deletion', optional(nullable(companyDeletion))]],
    'company:resolveLogo': [id],
    'company:draftLogoFromSite': [id],
    'company:pickLogo': [id],
    'company:dropLogo': [id, ['bytes', bytes]],
    'company:saveLogo': [id, ['token', str]],
    'company:clearLogo': [id],
    'company:resolveProfile': [id],
    'company:readSiteName': [
        ['requestId', str],
        ['url', str],
    ],
    'company:cancelReadSiteName': [['requestId', str]],
    'company:previewLogo': [['url', str]],

    'companyLocation:getAll': [],
    'companyLocation:get': [id],
    'companyLocation:create': [
        ['input', object<NewCompanyLocation>({ ...newCompanyLocation, companyId: str })],
    ],
    'companyLocation:update': [
        ['input', object<CompanyLocationUpdate>({ ...newCompanyLocation, id: str })],
    ],
    'companyLocation:delete': [id],
    'companyLocation:restore': [id],

    'jobSearch:getAll': [],
    'jobSearch:get': [id],
    'jobSearch:create': [['input', object<NewJobSearch>(newJobSearch)]],
    'jobSearch:update': [['input', object<JobSearch>({ ...deletableFields, ...newJobSearch })]],
    'jobSearch:delete': [id],
    'jobSearch:restore': [id],

    'jobListing:get': [id],
    'jobListing:getDescription': [id],
    'jobListing:update': [['input', jobListingUpdate]],
    'jobListing:saveWithPay': [
        ['input', jobListingUpdate],
        ['pay', payWrite],
    ],
    'jobListing:parseUrl': [
        ['requestId', str],
        ['url', str],
    ],
    'jobListing:cancelParseUrl': [['requestId', str]],
    'jobListing:parseUrlWithAi': [
        ['requestId', str],
        ['url', str],
    ],

    'applicationTracker:getAll': [],
    'applicationTracker:get': [id],
    'applicationTracker:getParts': [
        [
            'asked',
            object<TrackerPartIds>({
                statuses: optional(array(str)),
                prosCons: optional(array(str)),
                questions: optional(array(str)),
                documents: optional(array(str)),
                contacts: optional(array(str)),
            }),
        ],
    ],
    'applicationTracker:create': [
        [
            'input',
            object<NewApplication>({
                jobSearchId: str,
                jobListing: object<NewJobListing>(newJobListing),
                compensation: optional(nullable(newCompensation)),
                newCompany: linkedNewCompany,
                savedAt: optional(date),
                applied: optional(
                    nullable(
                        object<NonNullable<NewApplication['applied']>>({
                            eventDate: nullableDate,
                        }),
                    ),
                ),
                notes: optional(nullableText),
                origin: optional(nullableText),
            }),
        ],
    ],
    'applicationTracker:update': [
        [
            'input',
            object<ApplicationTrackerUpdate>({
                id: str,
                jobSearchId: str,
                notes: nullableText,
                origin: nullableText,
            }),
        ],
    ],
    'applicationTracker:setFavorite': [id, ['favorite', bool]],
    'applicationTracker:markCelebrated': [id],
    'applicationTracker:delete': [id, replay],
    'applicationTracker:restore': [id],

    'applicationTrackerStatus:getForTracker': [['applicationTrackerId', str]],
    'applicationTrackerStatus:get': [id],
    'applicationTrackerStatus:create': [
        [
            'input',
            object<NewApplicationTrackerStatus>({
                ...newStatusFields,
                applicationTrackerId: str,
                compensationFromCompany: optional(bool),
            }),
        ],
    ],
    'applicationTrackerStatus:update': [['input', statusUpdate]],
    'applicationTrackerStatus:saveWithPay': [
        ['input', statusUpdate],
        ['pay', payWrite],
    ],
    'applicationTrackerStatus:markComplete': [
        ['ids', array(str)],
        ['completed', bool],
    ],
    'applicationTrackerStatus:move': [id, ['beforeId', nullableText], ['clearDate', bool]],
    'applicationTrackerStatus:delete': [id],
    'applicationTrackerStatus:deleteAfter': [id, ['laterIds', array(str)]],
    'applicationTrackerStatus:restore': [id, ['afterId', optional(nullableText)]],
    'applicationTrackerStatus:restoreAfter': [id, ['laterIds', array(str)]],

    'applicationStatusOption:getAll': [],
    'applicationStatusOption:get': [id],
    'applicationStatusOption:create': [
        [
            'input',
            object<NewApplicationStatusOption>({ ...statusOptionFields, sortOrder: optional(str) }),
        ],
    ],
    'applicationStatusOption:update': [
        ['input', object<ApplicationStatusOption>({ ...deletableFields, ...statusOptionFields })],
    ],
    'applicationStatusOption:delete': [id],
    'applicationStatusOption:restore': [id],
    'applicationStatusOption:resetToDefaults': [],
    'applicationStatusOption:swap': [
        ['restore', array(str)],
        ['remove', array(str)],
    ],

    'applicationProCon:create': [
        ['input', object<NewApplicationProCon>({ ...proConFields, applicationTrackerId: str })],
    ],
    'applicationProCon:update': [
        ['input', object<ApplicationProCon>({ ...deletableFields, ...proConFields })],
    ],
    'applicationProCon:delete': [id],
    'applicationProCon:restore': [id],

    'applicationQuestion:create': [
        [
            'input',
            object<NewApplicationQuestion>({
                question: str,
                applicationTrackerId: str,
                answer: optional(str),
                characterLimit: optional(nullableNumber),
                blockOverLimit: optional(bool),
            }),
        ],
    ],
    'applicationQuestion:update': [
        [
            'input',
            object<ApplicationQuestion>({
                ...deletableFields,
                question: str,
                answer: str,
                characterLimit: nullableNumber,
                blockOverLimit: bool,
            }),
        ],
    ],
    'applicationQuestion:delete': [id],
    'applicationQuestion:restore': [id],

    'navigatorFolder:getAll': [],
    'navigatorFolder:create': [
        [
            'input',
            object<NewNavigatorFolder>({
                section: oneOf(...NAVIGATOR_FOLDER_SECTIONS),
                jobSearchId: nullableText,
                parentId: nullableText,
                name: str,
                color: optional(nullableText),
            }),
        ],
    ],
    'navigatorFolder:update': [
        [
            'input',
            object<Pick<NavigatorFolder, 'id' | 'name' | 'color'>>({
                id: str,
                name: str,
                color: nullableText,
            }),
        ],
    ],
    'navigatorFolder:move': [id, ['parentId', nullableText]],
    'navigatorFolder:moveApplication': [
        ['trackerId', str],
        ['folderId', nullableText],
    ],
    'navigatorFolder:moveDocument': [
        ['key', documentKey],
        ['folderId', nullableText],
    ],
    'navigatorFolder:rekeyDocument': [
        ['from', documentKey],
        ['to', documentKey],
    ],
    'navigatorFolder:delete': [id],
    'navigatorFolder:restore': [
        id,
        [
            'contents',
            object<DeletedFolderContents>({
                folderIds: array(str),
                trackerIds: array(str),
                documents: array(documentKey),
            }),
        ],
    ],

    'applicationContact:create': [
        [
            'input',
            object<NewApplicationContact>({
                applicationTrackerId: str,
                contactId: str,
                role: nullableText,
                createdContact: optional(bool),
            }),
        ],
    ],
    'applicationContact:update': [
        ['input', object<ApplicationContactUpdate>({ id: str, role: nullableText })],
    ],
    'applicationContact:delete': [id],
    'applicationContact:restore': [id],

    'applicationDocument:link': [
        [
            'input',
            object<NewApplicationDocumentLink>({
                applicationTrackerId: str,
                kind: documentKind,
                path: str,
            }),
        ],
    ],
    'applicationDocument:create': [
        [
            'input',
            object<NewApplicationDocument>({
                applicationTrackerId: str,
                kind: documentKind,
                name: str,
                sourcePath: nullableText,
                via: optional(oneOf('tailor')),
            }),
        ],
    ],
    'applicationDocument:linkFile': [
        ['applicationTrackerId', str],
        ['kind', documentKind],
    ],
    'applicationDocument:openFile': [id],
    'calendar:openIcs': [['statusId', str]],
    'calendar:saveIcs': [['statusIds', array(str)]],
    'report:saveWorkSearch': [
        ['jobSearchId', str],
        ['range', object<WorkSearchRange>({ from: date, to: date })],
    ],
    'applicationDocument:showFile': [id],
    'applicationDocument:readPdf': [id],
    'applicationDocument:watchPdf': [id],
    'applicationDocument:unwatchPdf': [id],
    'applicationDocument:deleteDocument': [['path', str]],
    'applicationDocument:delete': [id],
    'applicationDocument:restore': [id],
    'applicationDocument:resolve': [['applicationTrackerId', str]],
    'applicationDocument:setSent': [id, ['sent', bool], ['from', optional(oneOf('applied_step'))]],
    'applicationDocument:renderSent': [id],

    'proConRule:getAll': [],
    'proConRule:create': [['input', object<NewProConRule>(newProConRule)]],
    'proConRule:update': [
        ['input', object<NewProConRule & { id: string }>({ ...newProConRule, id: str })],
    ],
    'proConRule:delete': [id],
    'proConRule:restore': [id],

    'jobSearchActivity:getAll': [],
    'jobSearchActivity:create': [
        ['input', object<NewJobSearchActivity>({ ...jobSearchActivityFields, jobSearchId: str })],
    ],
    'jobSearchActivity:update': [
        ['input', object<JobSearchActivityUpdate>({ ...jobSearchActivityFields, id: str })],
    ],
    'jobSearchActivity:delete': [id],
    'jobSearchActivity:restore': [id],

    'skill:getAll': [],
    'skill:get': [id],
    'skill:create': [['input', object<NewSkill>(newSkill)], imported],
    'skill:update': [['input', object<NewSkill & { id: string }>({ ...newSkill, id: str })]],
    'skill:delete': [id],
    'skill:restore': [id],

    'compensation:get': [id],
    'compensation:getForListing': [['jobListingId', str]],
    'compensation:create': [['input', newCompensation]],
    'compensation:update': [
        ['input', object<CompensationUpdate>({ ...compensationUpdateFields, id: str })],
    ],
    'compensation:delete': [id],
    'compensation:restoreInto': [['owner', paySlot], id],

    'trash:list': [],

    'workExperience:getAll': [],
    'workExperience:get': [id],
    'workExperience:create': [['input', object<NewWorkExperience>(newWorkExperience)], imported],
    'workExperience:createWithEntries': [
        [
            'input',
            object<NewWorkExperienceWithEntries>({
                ...newWorkExperience,
                entries: array(newOwnEntry),
            }),
        ],
    ],
    'workExperience:update': [['input', workExperienceUpdate]],
    'workExperience:saveWithEntries': [
        [
            'input',
            object<WorkExperienceSave>({ ...entryChangesFields, experience: workExperienceUpdate }),
        ],
    ],
    'workExperience:delete': [id],
    'workExperience:restore': [id],

    'education:getAll': [],
    'education:get': [id],
    'education:create': [['input', object<NewEducation>(newEducation)], imported],
    'education:update': [
        ['input', object<NewEducation & { id: string }>({ ...newEducation, id: str })],
    ],
    'education:delete': [id],
    'education:restore': [id],
    'certification:getAll': [],
    'certification:get': [id],
    'certification:create': [['input', object<NewCertification>(newCertification)], imported],
    'certification:update': [
        ['input', object<NewCertification & { id: string }>({ ...newCertification, id: str })],
    ],
    'certification:delete': [id],
    'certification:restore': [id],

    'award:getAll': [],
    'award:get': [id],
    'award:create': [['input', object<NewAward>(newAward)], imported],
    'award:update': [['input', object<NewAward & { id: string }>({ ...newAward, id: str })]],
    'award:delete': [id],
    'award:restore': [id],

    'journalEntry:get': [id],
    'journalEntry:getStandalone': [],
    'journalEntry:create': [['input', object<NewJournalEntry>(newJournalEntry)], imported],
    'journalEntry:update': [
        ['input', object<NewJournalEntry & { id: string }>({ ...newJournalEntry, id: str })],
    ],
    'journalEntry:delete': [id],
    'journalEntry:restore': [id],
    'journalEntry:saveStandalone': [['input', object<EntryChanges>(entryChangesFields)]],
    'journalEntry:getTypes': [],

    'contact:getAll': [],
    'contact:get': [id],
    'contact:create': [['input', object<NewContact>(newContact)]],
    'contact:update': [['input', object<NewContact & { id: string }>({ ...newContact, id: str })]],
    'contact:delete': [id],
    'contact:restore': [id],
    'contact:pickPhoto': [id],
    'contact:clearPhoto': [id],

    'workExperienceReference:create': [
        [
            'input',
            object<NewWorkExperienceReference>({
                workExperienceId: str,
                contactId: str,
                relationship: nullableText,
            }),
        ],
    ],
    'workExperienceReference:update': [
        ['input', object<WorkExperienceReferenceUpdate>({ id: str, relationship: nullableText })],
    ],
    'workExperienceReference:delete': [id],
    'workExperienceReference:restore': [id],

    'app:version': [],
    'app:license': [],
    'app:thirdPartyNotices': [],
    'app:deviceIdPrefix': [],
    'renderTools:status': [],

    'bugReport:details': [],
    'bugReport:save': [],
    'logs:openFolder': [],

    'export:save': [
        [
            'options',
            object<DataExportOptions>({
                tables: array(oneOf(...EXPORT_TABLES)),
                format: oneOf(...EXPORT_FORMATS),
                jobSearchId: nullableText,
                longText: bool,
            }),
        ],
    ],

    'backup:save': [],
    'backup:openFile': [],
    'backup:restore': [['token', str]],
    'backup:discard': [],

    'documents:folders': [],
    'documents:list': [],
    'documents:index': [],
    'documents:showInFolder': [['path', str]],
    'documents:read': [['path', str]],
    'documents:write': [
        ['path', str],
        ['content', str],
        ['edits', optional(array(oneOf(...EDIT_SOURCES)))],
    ],
    'documents:create': [
        ['path', str],
        ['kind', documentKind],
    ],
    'documents:saveAs': [
        ['path', str],
        ['content', str],
    ],
    'documents:makeDocument': [['path', str]],
    'documents:readStyle': [['path', str]],
    'documents:writeStyle': [
        ['path', str],
        ['content', str],
    ],
    'documents:replaceStyle': [
        ['path', str],
        ['source', str],
    ],
    'documents:createFolder': [['path', str]],
    'documents:rename': [
        ['path', str],
        ['name', str],
    ],
    'documents:move': [
        ['path', str],
        ['toFolder', str],
    ],
    'documents:delete': [['path', str]],
    'documents:createStarters': [],
    'documents:showExample': [],
    'documents:hideExample': [],
    'documents:createStarter': [['kind', documentKind]],
    'documents:newFromTemplate': [
        ['source', str],
        ['toFolder', str],
        ['name', str],
    ],
    'documents:setTemplate': [
        ['path', str],
        ['role', oneOf('default', 'template', null)],
    ],
    'documents:pickFolder': [['role', oneOf('primary', 'other')]],
    'documents:useDefaultFolder': [],
    'documents:confirmFolder': [['token', str]],
    'documents:makePrimaryFolder': [['path', str]],
    'documents:removeFolder': [['path', str]],
    'documents:render': [
        ['path', str],
        ['content', nullableText],
        ['force', optional(bool)],
    ],
    'documents:templatePreview': [['path', str]],
    'documents:stylePreview': [
        ['path', str],
        ['template', str],
    ],
    'documents:styleOptions': [],
    'documents:addSystemFont': [['family', str]],
    'documents:fontPreview': [['family', str]],
    'documents:addFont': [],
    'documents:pickSignature': [['path', str]],
    'documents:saveSignature': [
        ['path', str],
        ['bytes', bytes],
    ],
    'documents:savedSignatures': [
        ['path', str],
        ['image', str],
    ],
    'documents:removeSignature': [['name', str]],
    'documents:styleSchema': [['path', str]],
    'documents:check': [
        ['path', str],
        ['trackerId', nullableText],
    ],
    'documents:readRenderedPdf': [['pdfPath', str]],
    'documents:readPdf': [['path', str]],
    'documents:closed': [],
    'documents:historyNotice': [],
    'documents:savePdfAs': [
        ['path', str],
        ['trackerId', nullableText],
    ],
    'documents:prepareDrag': [
        ['path', str],
        ['trackerId', nullableText],
    ],
    'documents:startDrag': [
        ['path', str],
        ['trackerId', nullableText],
    ],

    'documents:versions': [['path', str]],
    'documents:readVersion': [
        ['oid', str],
        ['versionPath', str],
    ],
    'documents:renderVersion': [
        ['oid', str],
        ['versionPath', str],
    ],
    'documents:restoreVersion': [
        ['path', str],
        ['oid', str],
        ['versionPath', str],
    ],
    'documents:deleted': [],
    'documents:restoreDeleted': [
        ['path', str],
        ['oid', str],
    ],
    'documents:templateChanges': [['path', str]],
    'documents:templateUpToDate': [['path', str]],

    'documents:export': [
        ['path', str],
        ['includeLicensedFonts', optional(bool)],
    ],
    'documents:exportLicensedFonts': [['path', str]],
    'documents:openPackage': [],
    'documents:installPackage': [['token', str]],
    'documents:discardPackage': [['token', str]],

    'import:openFile': [],
    'import:openDropped': [
        ['name', str],
        ['bytes', bytes],
    ],
    'import:preview': [
        ['token', str],
        ['choices', importChoices],
    ],
    'import:commit': [
        ['token', str],
        ['choices', importChoices],
        ['skipRows', array(num)],
    ],
    'import:discard': [['token', str]],
    'import:suggestMapping': [
        ['token', str],
        ['choices', importChoices],
    ],
    'import:rewriteRows': [
        ['token', str],
        ['choices', importChoices],
    ],
    'import:stopRewrite': [['token', str]],
    'import:readListings': [
        ['token', str],
        ['choices', importChoices],
    ],
    'import:stopListings': [['token', str]],

    'resumeImport:openFile': [],
    'resumeImport:read': [
        ['requestId', str],
        ['text', str],
    ],
    'resumeImport:stop': [['requestId', str]],

    'claimCheck:check': [
        ['requestId', str],
        ['request', object<{ path: string; text: string }>({ path: str, text: str })],
        ['from', optional(oneOf(...CLAIM_CHECK_FROM))],
    ],
    'claimCheck:answer': [
        ['requestId', str],
        [
            'request',
            object<{ text: string; answers: ClaimAnswer[] }>({
                text: str,
                answers: array(object<ClaimAnswer>({ quote: str, question: str, answer: str })),
            }),
        ],
    ],
    'claimCheck:stop': [['requestId', str]],

    'ai:providers': [],
    'ai:appPrompts': [],
    'ai:systemPrompt': [
        ['taskId', oneOf(...AI_PROMPT_TASKS.map((t) => t.id))],
        ['withUserSettings', bool],
    ],
    'ai:startSignIn': [['providerId', str]],
    'ai:finishSignIn': [['providerId', str]],
    'ai:sendSignInCode': [
        ['providerId', str],
        ['code', str],
    ],
    'ai:cancelSignIn': [['providerId', str]],
    'ai:startInterview': [
        ['sessionId', str],
        ['options', interviewStart],
    ],
    'ai:sendInterviewMessage': [
        ['sessionId', str],
        ['text', str],
        ['draft', optional(draftContext)],
    ],
    'ai:editInterview': [
        ['transcriptId', str],
        ['edit', interviewEdit],
    ],
    'ai:syncInterviewForm': [
        ['transcriptId', str],
        ['draft', draftContext],
    ],
    'ai:stopInterview': [['sessionId', str]],
    'ai:openInterview': [['target', interviewTarget]],
    'ai:finishInterview': [
        ['transcriptId', str],
        ['itemId', nullableText],
    ],
    'ai:deleteInterview': [['transcriptId', str]],
    'ai:purgeConversations': [],
    'ai:startResumeChat': [
        ['sessionId', str],
        [
            'options',
            object<ResumeChatStartOptions>({
                ...resumeChatTurnFields,
                path: str,
                trackerId: nullableText,
                history: chatHistory,
            }),
        ],
    ],
    'ai:sendResumeChatMessage': [
        ['sessionId', str],
        ['turn', object<ResumeChatTurn>(resumeChatTurnFields)],
    ],
    'ai:stopResumeChat': [['sessionId', str]],
    'ai:createResumeBuild': [
        [
            'input',
            object<ResumeBuildInput>({
                sourcePath: nullableText,
                name: str,
                targetRole: str,
                maxPages: num,
                experienceIds: nullable(array(str)),
                applicationTrackerId: nullableText,
                jobDescription: nullableText,
            }),
        ],
    ],
    'ai:startQuestionChat': [
        ['sessionId', str],
        [
            'options',
            object<QuestionChatStartOptions>({
                ...questionChatTurnFields,
                questionId: str,
                history: chatHistory,
            }),
        ],
    ],
    'ai:sendQuestionChatMessage': [
        ['sessionId', str],
        ['turn', object<QuestionChatTurn>(questionChatTurnFields)],
    ],
    'ai:stopQuestionChat': [['sessionId', str]],
    'ai:chatTranscript': [
        ['kind', chatTranscriptKind],
        ['key', str],
    ],
    'ai:deleteChatTranscript': [
        ['kind', chatTranscriptKind],
        ['key', str],
    ],
    'ai:chatReview': [
        ['kind', chatTranscriptKind],
        ['key', str],
    ],
    'ai:saveChatReview': [
        ['kind', chatTranscriptKind],
        ['key', str],
        ['review', nullable(chatReviewCheck)],
    ],
    'ai:researchCompanies': [['companyIds', array(str)]],
    'ai:researchJobs': [],
    'ai:removeResearchJob': [['jobId', str]],
    // SaveCompanyResearch normalizes every field, as research is model output.
    'company:saveResearch': [id, ['save', handlerChecked<CompanyResearchSave>(anyObject)]],

    'window:setTitleBarOverlay': [
        [
            'colors',
            object<{ color: string; symbolColor: string }>({ color: str, symbolColor: str }),
        ],
    ],
    'window:isFullScreen': [],
    'app:restartNeeded': [],
    'app:updateState': [],
    'app:checkForUpdates': [],
    'app:installUpdate': [],
    'app:commandLine': [],
    'app:setCommandLine': [
        ['change', object<CommandLineChange>({ on: bool, shortName: nullable(str) })],
    ],
    'app:browserConnections': [],
    'app:setBrowserConnection': [
        ['change', object<BrowserChange>({ browser: oneOf(...BROWSERS), on: bool })],
    ],
    'app:safariExtension': [],
    'app:openSafariExtensionSettings': [],
    'dev:logs': [],
    'dev:openLogWindow': [],
    'dev:throttle': [],
    'dev:setThrottle': [['throttle', devThrottle]],
    'dev:setAiTrace': [['on', bool]],
    'dev:updatePreview': [],
    'dev:setUpdatePreview': [['preview', nullable(oneOf(...UPDATE_PREVIEW_IDS))]],
    'spellcheck:addWord': [['word', str]],
    'telemetry:captureError': [
        ['error', object<ErrorParts>({ name: str, message: str, stack: nullable(str) })],
        ['origin', oneOf(...RENDERER_CRASH_ORIGINS)],
    ],
}

export const SOCKET_PARAMS: {
    [K in keyof SocketContract]: ParamChecks<Parameters<SocketContract[K]>>
} = {
    'documents:proposeFolder': [
        ['folder', str],
        ['role', oneOf('primary', 'other')],
    ],
    'documents:writePdf': [
        ['path', str],
        ['trackerId', nullableText],
        ['target', str],
        ['replace', optional(bool)],
    ],
    'applicationDocument:linkPath': [
        ['applicationTrackerId', str],
        ['kind', documentKind],
        ['filePath', str],
    ],
    'jobListing:parsePage': [
        ['url', str],
        ['html', str],
    ],
}

/** Throws an AppError naming the channel and the first argument that doesn't fit its signature. */
export function checkParams(
    channel: keyof IpcContract | keyof SocketContract,
    args: readonly unknown[],
) {
    const params = (
        channel in SOCKET_PARAMS
            ? SOCKET_PARAMS[channel as keyof SocketContract]
            : PARAMS[channel as keyof IpcContract]
    ) as readonly Param<unknown>[]
    if (args.length > params.length) {
        throw params.length === 0
            ? new AppError('errors.ipc.params.takesNoArguments', { channel, count: args.length })
            : new AppError('errors.ipc.params.takesAtMost', {
                  channel,
                  max: params.length,
                  count: args.length,
              })
    }
    for (const [i, [name, check]] of params.entries()) {
        // The problem is check.ts's description of the value: a developer's diagnostic, left English
        const problem = check(args[i], name)
        if (problem) throw new AppError('errors.ipc.params.badArgument', { channel, problem })
    }
}
