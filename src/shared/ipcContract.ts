// The single source of truth for the IPC wire format. main's ipc.ts wraps
// handlers against IpcContract, and preload.ts invokes these channels to
// build window.api — add a channel here first and both sides type-check
// against it, so a typo or an argument mismatch is a compile error instead
// of a runtime "no handler registered".
import type { DevThrottle } from './devThrottle'
import type { AiTraceEvent } from './aiTrace'
import type { ErrorParts, RendererCrashOrigin } from './telemetry'
import type {
    User,
    UserPatch,
    DeviceSettings,
    DeviceSettingsPatch,
    NewCompany,
    Company,
    CompanyLocation,
    CompanyLocationUpdate,
    NewCompanyLocation,
    CompanyDeletion,
    CompanyUpdate,
    NewJobSearch,
    JobSearch,
    JobListing,
    JobListingUpdate,
    NewApplication,
    ApplicationTracker,
    ApplicationTrackerUpdate,
    TrackerPartIds,
    TrackerParts,
    NewApplicationTrackerStatus,
    ApplicationTrackerStatus,
    ApplicationTrackerStatusUpdate,
    NewApplicationStatusOption,
    ApplicationStatusOption,
    StatusOptionReset,
    ApplicationProCon,
    NewApplicationProCon,
    ApplicationQuestion,
    NewApplicationQuestion,
    NavigatorFolder,
    NewNavigatorFolder,
    DeletedFolderContents,
    ApplicationContact,
    NewApplicationContact,
    ApplicationContactUpdate,
    ApplicationDocument,
    ApplicationDocumentTarget,
    NewApplicationDocument,
    NewApplicationDocumentLink,
    ProConRule,
    NewProConRule,
    ProConRuleUpdate,
    JobSearchActivity,
    NewJobSearchActivity,
    JobSearchActivityUpdate,
    Skill,
    NewSkill,
    SkillUpdate,
    NewCompensation,
    CompensationUpdate,
    Compensation,
    PaySaved,
    PayWrite,
    PaySlot,
    TrashEntry,
    Education,
    NewEducation,
    EducationUpdate,
    Certification,
    NewCertification,
    CertificationUpdate,
    Award,
    NewAward,
    AwardUpdate,
    WorkExperience,
    NewWorkExperience,
    NewWorkExperienceWithEntries,
    WorkExperienceUpdate,
    WorkExperienceSave,
    WorkExperienceSaved,
    EntryChanges,
    StandaloneEntriesSaved,
    JournalEntry,
    NewJournalEntry,
    JournalEntryUpdate,
    Contact,
    NewContact,
    ContactUpdate,
    WorkExperienceReference,
    NewWorkExperienceReference,
    WorkExperienceReferenceUpdate,
} from '../models'
import type {
    AiProviderInfo,
    AiSignInStart,
    InterviewForm,
    InterviewEdit,
    InterviewEditResult,
    InterviewEvent,
    InterviewStartOptions,
    InterviewTarget,
    SavedInterview,
} from './ai'
import type { AiPromptTaskId, AppPrompts } from './aiPrompts'
import type { CompanyLogoDraft, CompanyLogoFind } from './companyLogo'
import type { CompanyResearchSave, ResearchJob } from './companyResearch'
import type {
    ChatStarted,
    ChatTranscriptKind,
    ResumeChatEvent,
    ResumeChatMessage,
    SavedChatReview,
    ResumeChatStartOptions,
    ResumeChatTurn,
} from './resumeChat'
import type { ResumeBuildInput, ResumeBuildResult } from './resumeBuild'
import type { DocumentKey } from './navigatorFolders'
import type { QuestionChatEvent, QuestionChatStartOptions, QuestionChatTurn } from './questionChat'
import type { ResumeFile, ResumeImportProposal } from './resumeImport'
import type { ClaimAnswer, ClaimAnswerResult, ClaimCheckFrom, ClaimCheckResult } from './claimCheck'
import type {
    ImportChoices,
    ImportFile,
    ImportListingsProgress,
    ImportListingsResult,
    ImportMappingSuggestion,
    ImportPreview,
    ImportResult,
    ImportRewriteProgress,
    ImportRewriteResult,
} from './applicationImport'
import type { ParsedListing } from './listingImport'
import type { RenderedPdf, RenderResult, RenderToolsStatus } from './render'
import type { BugReportDetails } from './bugReport'
import type { OpenedBackup } from './backup'
import type { AddedFont, RenamedFont, StyleFormOptions, StyleSchema } from './styleSettings'
import type {
    DeletedDocument,
    DocumentEntry,
    DocumentVersion,
    DocumentFile,
    DocumentKind,
    DocumentNode,
    DocumentStyle,
    EditSource,
    TemplateRole,
} from './documents'
import type { DataChanges } from './dataChanges'
import type { DocumentImport } from './documentPackages'
import type { SavedSignature } from './signature'
import type { TemplateChanges } from './templateChanges'
import type {
    ResumeFolderChange,
    ResumeFolderInfo,
    ResumeFolderPick,
    ResumeFolderRole,
} from './resumeFolders'
import type { LogEntry, LogSnapshot } from './logs'
import type { DataExportCounts, DataExportOptions } from './dataExport'
import type { WorkSearchRange } from './workSearchReport'
import type { Message } from '../i18n'
import type { ValidationResult } from './resumeValidation'
import type { UpdatePreview, UpdateState } from './appUpdate'
import type { BrowserChange, BrowserConnections } from './browserExtension'
import type { CommandLineChange, CommandLineState } from './commandLine'
import type { SafariExtensionState } from './safariExtension'

/** Usage only: set by the journal's resume import, whose saves aren't counted as adds (sc-750). */
type Imported = true

/** Usage only: set by an undo or redo, which isn't counted as the action it repeats (sc-752). */
type Replay = true

export type IpcContract = {
    //User
    'user:get': () => Promise<User>
    'user:update': (patch: UserPatch, replay?: Replay) => Promise<User>
    /** A data URL of the icon of a profile link's site, or null. Writes nothing. */
    'user:linkIcon': (url: string) => Promise<string | null>
    'deviceSettings:get': () => Promise<DeviceSettings>
    'deviceSettings:update': (patch: DeviceSettingsPatch) => Promise<DeviceSettings>

    //Company
    'company:getAll': () => Promise<Company[]>
    'company:get': (id: string) => Promise<Company | null>
    'company:create': (input: NewCompany, imported?: Imported) => Promise<string>
    'company:update': (input: CompanyUpdate) => Promise<Company>
    /** `moveTo` first moves its listings to that company. Null when the company is missing. */
    'company:delete': (
        id: string,
        moveTo?: string | null,
        replay?: Replay,
    ) => Promise<CompanyDeletion | null>
    /** Undoes a delete; false if the row is live or missing. Every `*:restore` reads the same.
     *  Given the delete's result, it also moves the listings back. */
    'company:restore': (id: string, deletion?: CompanyDeletion | null) => Promise<boolean>
    /** Scrapes the company's own site for an icon and caches it. Resolves to
     *  the updated row either way — a miss is recorded, not thrown. */
    'company:resolveLogo': (id: string) => Promise<Company>
    /** The Logo modal's choices are held in main until Done saves one (company:saveLogo). */
    'company:draftLogoFromSite': (id: string) => Promise<CompanyLogoFind>
    /** Opens the app's file dialog; null when the user cancels it. */
    'company:pickLogo': (id: string) => Promise<CompanyLogoDraft | null>
    /** An image dropped on the Logo modal. */
    'company:dropLogo': (id: string, bytes: Uint8Array) => Promise<CompanyLogoDraft>
    'company:saveLogo': (id: string, token: string) => Promise<Company>
    'company:clearLogo': (id: string) => Promise<Company>
    /** Reads the site, DNS, job board and public registries into `profile`. Throws only for a
     *  company with no usable url; a source that fails is recorded in the profile. */
    'company:resolveProfile': (id: string) => Promise<Company>
    /** The homepage's own name for a company not yet created. Null when it has none or was cancelled. */
    'company:readSiteName': (requestId: string, url: string) => Promise<string | null>
    'company:cancelReadSiteName': (requestId: string) => Promise<void>
    /** A data URL of the site's icon for a company not yet created, or null. Writes nothing. */
    'company:previewLogo': (url: string) => Promise<string | null>

    //Company location — an office its listings can be at (sc-322)
    'companyLocation:getAll': () => Promise<CompanyLocation[]>
    'companyLocation:get': (id: string) => Promise<CompanyLocation | null>
    'companyLocation:create': (input: NewCompanyLocation) => Promise<string>
    'companyLocation:update': (input: CompanyLocationUpdate) => Promise<CompanyLocation>
    'companyLocation:delete': (id: string) => Promise<boolean>
    'companyLocation:restore': (id: string) => Promise<boolean>

    //Job Search
    'jobSearch:getAll': () => Promise<JobSearch[]>
    'jobSearch:get': (id: string) => Promise<JobSearch | null>
    'jobSearch:create': (input: NewJobSearch) => Promise<string>
    'jobSearch:update': (input: JobSearch) => Promise<JobSearch>
    'jobSearch:delete': (id: string) => Promise<boolean>
    'jobSearch:restore': (id: string) => Promise<boolean>

    //Job Listing
    'jobListing:get': (id: string) => Promise<JobListing | null>
    /** Listing reads leave the description out; this loads it for the views that show it. */
    'jobListing:getDescription': (id: string) => Promise<string | null>
    'jobListing:update': (input: JobListingUpdate) => Promise<JobListing>
    /** The listing and its stated pay in one transaction; null pay removes the package. */
    'jobListing:saveWithPay': (
        input: JobListingUpdate,
        pay: PayWrite,
    ) => Promise<PaySaved<JobListing>>
    /** Reads a pasted listing url. `requestId` is a uuid the renderer picks so
     *  it can cancel; a cancelled read resolves null. */
    'jobListing:parseUrl': (requestId: string, url: string) => Promise<ParsedListing | null>
    'jobListing:cancelParseUrl': (requestId: string) => Promise<void>
    /** Same request ids as parseUrl; cancelParseUrl stops it. */
    'jobListing:parseUrlWithAi': (requestId: string, url: string) => Promise<ParsedListing | null>

    //Application Tracker
    'applicationTracker:getAll': () => Promise<ApplicationTracker[]>
    'applicationTracker:get': (id: string) => Promise<ApplicationTracker | null>
    /** Only the asked rows of trackers' lists, with each list's ids (sc-451). */
    'applicationTracker:getParts': (asked: TrackerPartIds) => Promise<TrackerParts>
    /** Creates the listing and the tracker together. Resolves to the tracker's id. */
    'applicationTracker:create': (input: NewApplication) => Promise<string>
    'applicationTracker:update': (input: ApplicationTrackerUpdate) => Promise<ApplicationTracker>
    'applicationTracker:setFavorite': (id: string, favorite: boolean) => Promise<void>
    /** Stamps celebratedAt once; later calls leave the first stamp. */
    'applicationTracker:markCelebrated': (id: string) => Promise<void>
    'applicationTracker:delete': (id: string, replay?: Replay) => Promise<boolean>
    'applicationTracker:restore': (id: string) => Promise<boolean>

    //Application Tracker Status
    'applicationTrackerStatus:getForTracker': (
        applicationTrackerId: string,
    ) => Promise<ApplicationTrackerStatus[]>
    'applicationTrackerStatus:get': (id: string) => Promise<ApplicationTrackerStatus | null>
    'applicationTrackerStatus:create': (input: NewApplicationTrackerStatus) => Promise<string>
    'applicationTrackerStatus:update': (
        input: ApplicationTrackerStatusUpdate,
    ) => Promise<ApplicationTrackerStatus>
    /** The step and its pay in one transaction; null pay removes the package. */
    'applicationTrackerStatus:saveWithPay': (
        input: ApplicationTrackerStatusUpdate,
        pay: PayWrite,
    ) => Promise<PaySaved<ApplicationTrackerStatus>>
    'applicationTrackerStatus:markComplete': (
        ids: string[],
        completed: boolean,
    ) => Promise<ApplicationTrackerStatus[]>
    'applicationTrackerStatus:move': (
        id: string,
        beforeId: string | null,
        clearDate: boolean,
    ) => Promise<ApplicationTrackerStatus>
    'applicationTrackerStatus:delete': (id: string) => Promise<boolean>
    /** Deletes every step after `id`, refusing when those are no longer exactly `laterIds`.
     *  Resolves to the deleted ids in timeline order, as `restoreAfter` takes them. */
    'applicationTrackerStatus:deleteAfter': (id: string, laterIds: string[]) => Promise<string[]>
    /** `afterId` is the step it came after when deleted, null if first. */
    'applicationTrackerStatus:restore': (id: string, afterId?: string | null) => Promise<boolean>
    /** All or none; false when any of them is live or missing. */
    'applicationTrackerStatus:restoreAfter': (id: string, laterIds: string[]) => Promise<boolean>

    //Application Status Option — the user's configured list of statuses
    'applicationStatusOption:getAll': () => Promise<ApplicationStatusOption[]>
    'applicationStatusOption:get': (id: string) => Promise<ApplicationStatusOption | null>
    'applicationStatusOption:create': (input: NewApplicationStatusOption) => Promise<string>
    'applicationStatusOption:update': (
        input: ApplicationStatusOption,
    ) => Promise<ApplicationStatusOption>
    'applicationStatusOption:delete': (id: string) => Promise<boolean>
    'applicationStatusOption:restore': (id: string) => Promise<boolean>
    /** Replaces the whole list with the defaults; returns them and the replaced ids, for the undo. */
    'applicationStatusOption:resetToDefaults': () => Promise<StatusOptionReset>
    /** Restores one id set and deletes the other in one transaction; returns the list after. */
    'applicationStatusOption:swap': (
        restore: string[],
        remove: string[],
    ) => Promise<ApplicationStatusOption[]>

    //Application Pro/Con — the user's own, hydrated on the tracker
    'applicationProCon:create': (input: NewApplicationProCon) => Promise<string>
    'applicationProCon:update': (input: ApplicationProCon) => Promise<ApplicationProCon>
    'applicationProCon:delete': (id: string) => Promise<boolean>
    'applicationProCon:restore': (id: string) => Promise<boolean>

    //Application Question — the application form's questions, hydrated on the tracker (sc-429)
    'applicationQuestion:create': (input: NewApplicationQuestion) => Promise<string>
    'applicationQuestion:update': (input: ApplicationQuestion) => Promise<ApplicationQuestion>
    'applicationQuestion:delete': (id: string) => Promise<boolean>
    'applicationQuestion:restore': (id: string) => Promise<boolean>

    //Navigator Folder — the resume navigator's virtual folders (sc-375)
    'navigatorFolder:getAll': () => Promise<NavigatorFolder[]>
    'navigatorFolder:create': (input: NewNavigatorFolder) => Promise<string>
    'navigatorFolder:update': (
        input: Pick<NavigatorFolder, 'id' | 'name' | 'color'>,
    ) => Promise<NavigatorFolder>
    'navigatorFolder:move': (id: string, parentId: string | null) => Promise<NavigatorFolder>
    'navigatorFolder:moveApplication': (
        trackerId: string,
        folderId: string | null,
    ) => Promise<boolean>
    'navigatorFolder:moveDocument': (key: DocumentKey, folderId: string | null) => Promise<boolean>
    'navigatorFolder:rekeyDocument': (from: DocumentKey, to: DocumentKey) => Promise<boolean>
    'navigatorFolder:delete': (id: string) => Promise<DeletedFolderContents | null>
    'navigatorFolder:restore': (id: string, contents: DeletedFolderContents) => Promise<boolean>

    //Application Contact — the link between an application and a contact
    'applicationContact:create': (input: NewApplicationContact) => Promise<string>
    'applicationContact:update': (input: ApplicationContactUpdate) => Promise<ApplicationContact>
    'applicationContact:delete': (id: string) => Promise<boolean>
    'applicationContact:restore': (id: string) => Promise<boolean>

    //Application Document — a resume or cover letter linked to an application
    /** Links a markdown file in the resume folder, adding an `id` to it if it has none. */
    'applicationDocument:link': (input: NewApplicationDocumentLink) => Promise<string>
    /** Copies the default template (or another document) into the application's folder and links it. */
    'applicationDocument:create': (input: NewApplicationDocument) => Promise<DocumentFile>
    /** Opens a file dialog and attaches a copy of the pick (sc-335); null when cancelled. */
    'applicationDocument:linkFile': (
        applicationTrackerId: string,
        kind: DocumentKind,
    ) => Promise<string | null>
    /** Opens an attached file's copy with the OS default app. */
    'applicationDocument:openFile': (id: string) => Promise<void>
    /** Falls back to a save dialog when nothing opens .ics; null when that is cancelled. */
    'calendar:openIcs': (statusId: string) => Promise<'opened' | 'saved' | null>
    /** Saves one .ics of these steps through a save dialog; how many it holds, or null when cancelled (sc-424). */
    'calendar:saveIcs': (statusIds: string[]) => Promise<number | null>
    /** Saves a job search's work search report as a PDF through a save dialog; how many activities it lists, or null when cancelled (sc-498). */
    'report:saveWorkSearch': (jobSearchId: string, range: WorkSearchRange) => Promise<number | null>
    /** Shows an attached file's copy in the OS file manager. */
    'applicationDocument:showFile': (id: string) => Promise<void>
    /** A linked PDF file's bytes, for the read-only tab (sc-300). */
    'applicationDocument:readPdf': (id: string) => Promise<Uint8Array>
    /** Watches a linked PDF's file while its tab is open; changes come as `applicationDocument:pdfChanged` (sc-323). */
    'applicationDocument:watchPdf': (id: string) => Promise<void>
    /** Lets go of `applicationDocument:watchPdf`'s watch, when the tab closes. */
    'applicationDocument:unwatchPdf': (id: string) => Promise<void>
    /** Sends a resume-folder document to the OS trash and unlinks it from every application. */
    'applicationDocument:deleteDocument': (path: string) => Promise<void>
    /** Unlinks; never touches the file. */
    'applicationDocument:delete': (id: string) => Promise<boolean>
    'applicationDocument:restore': (id: string) => Promise<boolean>
    'applicationDocument:resolve': (
        applicationTrackerId: string,
    ) => Promise<ApplicationDocumentTarget[]>
    /**
     * Marks a link sent now, committing a document's history and keeping that commit (sc-259); false clears it.
     * `from` is for usage only: the Applied step marks its resume sent through this same call.
     */
    'applicationDocument:setSent': (
        id: string,
        sent: boolean,
        from?: 'applied_step',
    ) => Promise<ApplicationDocument>
    /** Renders the version a document link was sent as. */
    'applicationDocument:renderSent': (id: string) => Promise<RenderResult>

    //Pro/Con Rule — auto pros and cons, matched live against each application
    'proConRule:getAll': () => Promise<ProConRule[]>
    'proConRule:create': (input: NewProConRule) => Promise<string>
    'proConRule:update': (input: ProConRuleUpdate) => Promise<ProConRule>
    'proConRule:delete': (id: string) => Promise<boolean>
    'proConRule:restore': (id: string) => Promise<boolean>

    //Job Search Activity — work search activity that belongs to no application (sc-499)
    'jobSearchActivity:getAll': () => Promise<JobSearchActivity[]>
    'jobSearchActivity:create': (input: NewJobSearchActivity) => Promise<string>
    'jobSearchActivity:update': (input: JobSearchActivityUpdate) => Promise<JobSearchActivity>
    'jobSearchActivity:delete': (id: string) => Promise<boolean>
    'jobSearchActivity:restore': (id: string) => Promise<boolean>

    //Skill — the user's years with a skill, read by journal tags and listing skills by name
    'skill:getAll': () => Promise<Skill[]>
    'skill:get': (id: string) => Promise<Skill | null>
    'skill:create': (input: NewSkill, imported?: Imported) => Promise<string>
    'skill:update': (input: SkillUpdate) => Promise<Skill>
    'skill:delete': (id: string) => Promise<boolean>
    'skill:restore': (id: string) => Promise<boolean>

    //Compensation
    'compensation:get': (id: string) => Promise<Compensation | null>
    /** Reads through the listing, which is the side holding the key. */
    'compensation:getForListing': (jobListingId: string) => Promise<Compensation | null>
    'compensation:create': (input: NewCompensation) => Promise<string>
    'compensation:update': (input: CompensationUpdate) => Promise<Compensation>
    'compensation:delete': (id: string) => Promise<boolean>
    /** Back into the slot it was removed from, in one write; see RestoreCompensationInto. */
    'compensation:restoreInto': (owner: PaySlot, id: string) => Promise<boolean>

    //Trash
    /** Soft-deleted rows a restore can bring back now, newest first; for `trash list`. */
    'trash:list': () => Promise<TrashEntry[]>

    //Work Experience — reads hydrate company, entries, and references with their contacts
    'workExperience:getAll': () => Promise<WorkExperience[]>
    'workExperience:get': (id: string) => Promise<WorkExperience | null>
    'workExperience:create': (input: NewWorkExperience, imported?: Imported) => Promise<string>
    /** A new job's Save, entries included, in one transaction. */
    'workExperience:createWithEntries': (
        input: NewWorkExperienceWithEntries,
    ) => Promise<WorkExperience>
    'workExperience:update': (input: WorkExperienceUpdate) => Promise<WorkExperience>
    /** A saved job's interview Save: the job and each entry change, in one transaction. */
    'workExperience:saveWithEntries': (input: WorkExperienceSave) => Promise<WorkExperienceSaved>
    'workExperience:delete': (id: string) => Promise<boolean>
    'workExperience:restore': (id: string) => Promise<boolean>

    //Education and Certification — journal sections with no relations
    'education:getAll': () => Promise<Education[]>
    'education:get': (id: string) => Promise<Education | null>
    'education:create': (input: NewEducation, imported?: Imported) => Promise<string>
    'education:update': (input: EducationUpdate) => Promise<Education>
    'education:delete': (id: string) => Promise<boolean>
    'education:restore': (id: string) => Promise<boolean>
    'certification:getAll': () => Promise<Certification[]>
    'certification:get': (id: string) => Promise<Certification | null>
    'certification:create': (input: NewCertification, imported?: Imported) => Promise<string>
    'certification:update': (input: CertificationUpdate) => Promise<Certification>
    'certification:delete': (id: string) => Promise<boolean>
    'certification:restore': (id: string) => Promise<boolean>

    //Award — may point at the job it came from
    'award:getAll': () => Promise<Award[]>
    'award:get': (id: string) => Promise<Award | null>
    'award:create': (input: NewAward, imported?: Imported) => Promise<string>
    'award:update': (input: AwardUpdate) => Promise<Award>
    'award:delete': (id: string) => Promise<boolean>
    'award:restore': (id: string) => Promise<boolean>

    //Journal Entry
    'journalEntry:get': (id: string) => Promise<JournalEntry | null>
    /** Live entries with no work experience: side projects, volunteering and the like. */
    'journalEntry:getStandalone': () => Promise<JournalEntry[]>
    'journalEntry:create': (input: NewJournalEntry, imported?: Imported) => Promise<string>
    'journalEntry:update': (input: JournalEntryUpdate) => Promise<JournalEntry>
    'journalEntry:delete': (id: string) => Promise<boolean>
    'journalEntry:restore': (id: string) => Promise<boolean>
    /** The outside-work interview's Save: each change to entries outside a job, in one transaction. */
    'journalEntry:saveStandalone': (input: EntryChanges) => Promise<StandaloneEntriesSaved>
    /** Distinct types on live entries, for the type field's suggestions. */
    'journalEntry:getTypes': () => Promise<string[]>

    //Contact
    'contact:getAll': () => Promise<Contact[]>
    'contact:get': (id: string) => Promise<Contact | null>
    'contact:create': (input: NewContact) => Promise<string>
    'contact:update': (input: ContactUpdate) => Promise<Contact>
    /** Also removes the contact from every experience it is a reference for. */
    'contact:delete': (id: string) => Promise<boolean>
    /** Brings back the reference links its delete removed. */
    'contact:restore': (id: string) => Promise<boolean>
    /** Opens the app's file dialog; null when the user cancels it. */
    'contact:pickPhoto': (id: string) => Promise<Contact | null>
    'contact:clearPhoto': (id: string) => Promise<Contact>

    //Work Experience Reference — the link between an experience and a contact
    'workExperienceReference:create': (input: NewWorkExperienceReference) => Promise<string>
    'workExperienceReference:update': (
        input: WorkExperienceReferenceUpdate,
    ) => Promise<WorkExperienceReference>
    'workExperienceReference:delete': (id: string) => Promise<boolean>
    'workExperienceReference:restore': (id: string) => Promise<boolean>

    //About
    'app:version': () => Promise<string>
    'app:license': () => Promise<string>
    'app:thirdPartyNotices': () => Promise<string>
    /** The first characters of this install's device id (sc-336). */
    'app:deviceIdPrefix': () => Promise<string>
    /** `--version` on the bundled pandoc and typst. */
    'renderTools:status': () => Promise<RenderToolsStatus>

    //Bug report (sc-86) — diagnostics and scrubbed log lines, never job-search data
    'bugReport:details': () => Promise<BugReportDetails>
    /** Saves the report zip through a dialog; false when it is cancelled. */
    'bugReport:save': () => Promise<boolean>
    /** Shows the folder main.log is in. */
    'logs:openFolder': () => Promise<void>

    //Data Export (sc-67)
    /** Saves a workbook, or a folder of csvs, where its dialog says; rows per table, or null when cancelled. */
    'export:save': (options: DataExportOptions) => Promise<DataExportCounts | null>

    //Backup (sc-141) — see docs/data.md, "Backups"
    /** Saves everything the app stores as a zip through a dialog; false when it is cancelled. */
    'backup:save': () => Promise<boolean>
    /** Opens the file dialog, unpacks the pick and checks it; null when cancelled. Replaces nothing. */
    'backup:openFile': () => Promise<OpenedBackup | null>
    /** Backs up the current data, then quits so the next start puts the opened backup in its place. */
    'backup:restore': (token: string) => Promise<void>
    /** Deletes the opened backup's unpacked copy, for a no. */
    'backup:discard': () => Promise<void>

    //Documents — resumes and cover letters in the resume folders, each a folder of its
    //own (sc-316). Paths are relative to the primary folder and `/`-separated; another
    //folder's start with its mount, `.<folder name>` (sc-372). One that leaves its
    //folder is refused. A document's path is its folder's.
    /** Every resume folder, the primary first. */
    'documents:folders': () => Promise<ResumeFolderInfo[]>
    'documents:list': () => Promise<DocumentNode[]>
    /** Every document and loose markdown and PDF file with its front matter id, kind and template role. */
    'documents:index': () => Promise<DocumentEntry[]>
    /** Shows the document's folder or the file in the OS file manager. */
    'documents:showInFolder': (path: string) => Promise<void>
    /** A document's `document.md`. */
    'documents:read': (path: string) => Promise<DocumentFile>
    /** Atomic. Adds an `id` to the front matter when there is none. */
    'documents:write': (
        path: string,
        content: string,
        /** Usage only: whose edits the save holds, which main can't tell from the text. */
        edits?: EditSource[],
    ) => Promise<DocumentFile>
    /** A new document folder with the default look; refuses an existing one. */
    'documents:create': (path: string, kind: DocumentKind) => Promise<DocumentFile>
    /** Like create, but with the given content (keeping its id). For a document deleted while open. */
    'documents:saveAs': (path: string, content: string) => Promise<DocumentFile>
    /** Wraps a loose markdown file in a document folder with the default look. */
    'documents:makeDocument': (path: string) => Promise<DocumentFile>
    /** The document's style.typ or pandoc-template.typ (sc-318). */
    'documents:readStyle': (path: string) => Promise<DocumentStyle>
    /** Atomic, over whichever of the two the document has. */
    'documents:writeStyle': (path: string, content: string) => Promise<DocumentStyle>
    /** Copies `source`'s look file over the document's, removing the other kind (sc-318). */
    'documents:replaceStyle': (path: string, source: string) => Promise<DocumentStyle>
    /** Resolves to the new folder's path. */
    'documents:createFolder': (path: string) => Promise<string>
    /** Resolves to the new path. */
    'documents:rename': (path: string, name: string) => Promise<string>
    /** `toFolder` '' is the primary folder itself. Only within one folder. Resolves to the new path. */
    'documents:move': (path: string, toFolder: string) => Promise<string>
    /** Moves to the OS trash. */
    'documents:delete': (path: string) => Promise<void>
    /** Writes the starter templates when the folder is empty; the defaults' paths, else []. */
    'documents:createStarters': () => Promise<string[]>
    /** Makes an empty temp folder the only resume folder, for the tour's example (sc-124). */
    'documents:showExample': () => Promise<void>
    /** Puts the user's folders back and deletes the example's. */
    'documents:hideExample': () => Promise<void>
    /** Writes a starter template of `kind` at the top of the folder; the default when that kind has none. */
    'documents:createStarter': (kind: DocumentKind) => Promise<DocumentFile>
    /** Copies the document `source` with a new id and without its template keys; refuses an existing one. */
    'documents:newFromTemplate': (
        source: string,
        toFolder: string,
        name: string,
    ) => Promise<DocumentFile>
    /** Makes the document a template, its kind's default (the old default stays a template), or neither. */
    'documents:setTemplate': (path: string, role: TemplateRole) => Promise<void>
    /** Opens a folder dialog and uses the pick as the primary folder or adds it (sc-372). Files don't move. */
    'documents:pickFolder': (role: ResumeFolderRole) => Promise<ResumeFolderPick>
    /** The default folder as the primary, through the same checks as a pick. */
    'documents:useDefaultFolder': () => Promise<ResumeFolderPick>
    /** Saves a pick that came back as `confirm`. */
    'documents:confirmFolder': (token: string) => Promise<ResumeFolderChange>
    /** One of the other folders becomes the primary; the old primary joins the others. */
    'documents:makePrimaryFolder': (path: string) => Promise<ResumeFolderChange>
    /** Stops using one of the other folders; nothing on disk changes. */
    'documents:removeFolder': (path: string) => Promise<ResumeFolderChange>
    /** Renders `content` (the editor's buffer), or the saved file when null, after an
     *  800ms debounce. Null when a later call for the same document replaced it. Unless
     *  `force`, a cached PDF made from the same inputs comes back without a render (sc-272):
     *  at once, or after the debounce when the call replaced one. */
    'documents:render': (
        path: string,
        content: string | null,
        force?: boolean,
    ) => Promise<RenderResult | null>
    /** The saved document's cached PDF, rendered first if out of date, for a template
     *  thumbnail (sc-303). Null when it fails. */
    'documents:templatePreview': (path: string) => Promise<RenderedPdf | null>
    /** The saved document in a template's style, rendered in a scratch folder, for "Copy style from…" (sc-413). Null when it fails. */
    'documents:stylePreview': (path: string, template: string) => Promise<RenderedPdf | null>
    /** The Style form's font families (sc-319). */
    'documents:styleOptions': () => Promise<StyleFormOptions>
    /** Copies an installed family from the last `styleOptions` into `.fonts/` (sc-417); the files put under new names (sc-524). */
    'documents:addSystemFont': (family: string) => Promise<RenamedFont[]>
    /** The file of a family from the last `styleOptions` that only renders have, to draw its name with; null when there's none. */
    'documents:fontPreview': (family: string) => Promise<Uint8Array | null>
    /** Opens a file dialog for a .ttf/.otf and copies it into `.fonts/`; null when cancelled. */
    'documents:addFont': () => Promise<AddedFont | null>
    /** Opens an image dialog and copies the pick into the letter's folder as its signature (sc-792); its name there, or null when cancelled. */
    'documents:pickSignature': (path: string) => Promise<string | null>
    /** Writes a drawn or saved signature into the letter's folder and keeps it for others; its name there. */
    'documents:saveSignature': (path: string, bytes: Uint8Array) => Promise<string>
    /** Every signature kept in the resume folder's `.signatures/`, newest first; `image` is the letter's `signature-image`, to mark the one it uses. */
    'documents:savedSignatures': (path: string, image: string) => Promise<SavedSignature[]>
    /** Moves a kept signature to the trash; letters signed with it keep theirs. */
    'documents:removeSignature': (name: string) => Promise<void>
    /** The settings the document's saved style.typ declares (sc-320), cached per file stamp. */
    'documents:styleSchema': (path: string) => Promise<StyleSchema>
    /** The resume checks on the saved file's PDF, with the user's settings; `trackerId`'s listing skills feed Listing skills (sc-448). */
    'documents:check': (path: string, trackerId: string | null) => Promise<ValidationResult[]>
    /** A `pdfPath` from a render result. */
    'documents:readRenderedPdf': (pdfPath: string) => Promise<Uint8Array>
    /** A `.pdf` in the resume folder, for the read-only preview. */
    'documents:readPdf': (path: string) => Promise<Uint8Array>
    /** A document tab closed; its changes go into the folder's history now (sc-155). */
    'documents:closed': () => Promise<void>
    /** The notice that the folder's history started over, once; null otherwise. */
    'documents:historyNotice': () => Promise<Message | null>
    /** Saves the saved file's PDF through a save dialog, named for `trackerId`'s company
     *  (sc-259). The file name written, null when cancelled. */
    'documents:savePdfAs': (path: string, trackerId: string | null) => Promise<string | null>
    /** Writes the named copy of the saved file's PDF a drag hands out; its file name. */
    'documents:prepareDrag': (path: string, trackerId: string | null) => Promise<string>
    /** Starts dragging the copy `documents:prepareDrag` wrote, for a `dragstart`; writes it again when it's gone (sc-323). */
    'documents:startDrag': (path: string, trackerId: string | null) => Promise<void>

    //Version history (sc-156) — see docs/documents.md
    /** The document's versions, newest first, through renames. Commits pending changes first. */
    'documents:versions': (path: string) => Promise<DocumentVersion[]>
    /** A version's `document.md`; `versionPath` is the folder it had then. */
    'documents:readVersion': (oid: string, versionPath: string) => Promise<string>
    /** Renders a version with its own template. */
    'documents:renderVersion': (oid: string, versionPath: string) => Promise<RenderResult>
    /** Writes a version's markdown and template over the document and commits. */
    'documents:restoreVersion': (
        path: string,
        oid: string,
        versionPath: string,
    ) => Promise<DocumentFile>
    /** Documents deleted in recent history and not back, newest first. */
    'documents:deleted': () => Promise<DeletedDocument[]>
    /** Recreates a deleted document's folder at its old path; refuses an occupied one. */
    'documents:restoreDeleted': (path: string, oid: string) => Promise<DocumentFile>
    /** What changed in the template the document was copied from since then (sc-157); null for none. */
    'documents:templateChanges': (path: string) => Promise<TemplateChanges | null>
    /** The `forkedFrom` value marking the document up to date with its template. Commits history. */
    'documents:templateUpToDate': (path: string) => Promise<string>

    //Shared templates (sc-302, sc-316) — see docs/documents.md, "Sharing templates"
    /** Opens a save dialog and writes the document as a `.zip`, licensed fonts only when asked; false when cancelled. */
    'documents:export': (path: string, includeLicensedFonts?: boolean) => Promise<boolean>
    /** The families export would leave out unless asked, as their license may not allow sharing them (sc-417). */
    'documents:exportLicensedFonts': (path: string) => Promise<string[]>
    /** Opens the file dialog, checks the pick and renders a preview; null when cancelled. Installs nothing. */
    'documents:openPackage': () => Promise<DocumentImport | null>
    /** Installs an opened package as a new template; resolves to it. */
    'documents:installPackage': (token: string) => Promise<DocumentFile>
    'documents:discardPackage': (token: string) => Promise<void>

    //Import — the file stays in main under a token; see docs/applications.md, "Spreadsheet import"
    /** Opens the file dialog and reads the pick; null when cancelled. */
    'import:openFile': () => Promise<ImportFile | null>
    /** Reads a file dropped on the dialog from its bytes; the renderer never sends a path. */
    'import:openDropped': (name: string, bytes: Uint8Array) => Promise<ImportFile>
    'import:preview': (token: string, choices: ImportChoices) => Promise<ImportPreview>
    /** `skipRows` are spreadsheet row numbers. Drops the token. */
    'import:commit': (
        token: string,
        choices: ImportChoices,
        skipRows: number[],
    ) => Promise<ImportResult>
    'import:discard': (token: string) => Promise<void>
    /** Sends the header and the first rows to the user's AI model (sc-164). */
    'import:suggestMapping': (
        token: string,
        choices: ImportChoices,
    ) => Promise<ImportMappingSuggestion>
    /** Resolves when the run ends; progress arrives on 'import:rewriteProgress'. */
    'import:rewriteRows': (token: string, choices: ImportChoices) => Promise<ImportRewriteResult>
    'import:stopRewrite': (token: string) => Promise<void>
    /** Resolves when the run ends; progress arrives on 'import:listingsProgress'. */
    'import:readListings': (token: string, choices: ImportChoices) => Promise<ImportListingsResult>
    'import:stopListings': (token: string) => Promise<void>

    //Resume import into the journal (sc-327) — see docs/ai.md, "Resume import"
    /** Opens the file dialog at the resume folder and reads the pick to text; null when cancelled. */
    'resumeImport:openFile': () => Promise<ResumeFile | null>
    /** `requestId` is a uuid the renderer picks so it can stop the read; a stopped read resolves null. */
    'resumeImport:read': (requestId: string, text: string) => Promise<ResumeImportProposal | null>
    'resumeImport:stop': (requestId: string) => Promise<void>

    //Claim check (sc-295) — see docs/ai.md, "Check claims"
    /** `requestId` is a uuid the renderer picks so it can stop the check; a stopped one resolves null. */
    'claimCheck:check': (
        requestId: string,
        request: { path: string; text: string },
        from?: ClaimCheckFrom,
    ) => Promise<ClaimCheckResult | null>
    'claimCheck:answer': (
        requestId: string,
        request: { text: string; answers: ClaimAnswer[] },
    ) => Promise<ClaimAnswerResult | null>
    'claimCheck:stop': (requestId: string) => Promise<void>

    //AI — the interview runs in main; its output arrives on 'ai:interviewEvent'
    /** Every registered provider, with whether it is installed. */
    'ai:providers': () => Promise<AiProviderInfo[]>
    /** The app's instruction files for each AI task, for Settings' notes and own prompts (sc-114). */
    'ai:appPrompts': () => Promise<AppPrompts>
    /** A task's whole system prompt: the app's own, or as it runs now with the user's own prompt and notes (sc-745). */
    'ai:systemPrompt': (taskId: AiPromptTaskId, withUserSettings: boolean) => Promise<string>
    /** Runs the provider's sign-in in the background (sc-391); resolves once its page is known. */
    'ai:startSignIn': (providerId: string) => Promise<AiSignInStart>
    /** Resolves once the sign-in started last succeeds; throws with the reason when it fails. */
    'ai:finishSignIn': (providerId: string) => Promise<void>
    /** The code the sign-in page shows, for when it couldn't reach the CLI itself. */
    'ai:sendSignInCode': (providerId: string, code: string) => Promise<void>
    'ai:cancelSignIn': (providerId: string) => Promise<void>
    /** `sessionId` is a uuid the renderer picks, so it can filter events from the first one. */
    'ai:startInterview': (sessionId: string, options: InterviewStartOptions) => Promise<void>
    /** `draft` is the new item's form now, kept with its transcript. */
    'ai:sendInterviewMessage': (
        sessionId: string,
        text: string,
        draft?: InterviewForm,
    ) => Promise<void>
    /** The user's edit to an open interview's working copy, between turns. */
    'ai:editInterview': (transcriptId: string, edit: InterviewEdit) => Promise<InterviewEditResult>
    /** The new-experience form as it is now; null when its company needed no edit. */
    'ai:syncInterviewForm': (
        transcriptId: string,
        draft: InterviewForm,
    ) => Promise<InterviewEditResult | null>
    'ai:stopInterview': (sessionId: string) => Promise<void>
    /** The unfinished interview on a saved item, or on the new item's form when its id is null. */
    'ai:openInterview': (target: InterviewTarget) => Promise<SavedInterview | null>
    /** Keeps the transcript as the saved item's history, or its section's (null), once saved. */
    'ai:finishInterview': (transcriptId: string, itemId: string | null) => Promise<void>
    'ai:deleteInterview': (transcriptId: string) => Promise<void>
    /** Deletes interviews and chats idle for 30 days; returns how many. */
    'ai:purgeConversations': () => Promise<number>
    /** The AI chat under a document (sc-292); its output arrives on 'ai:resumeChatEvent'. Starts with the first message. */
    'ai:startResumeChat': (
        sessionId: string,
        options: ResumeChatStartOptions,
    ) => Promise<ChatStarted>
    'ai:sendResumeChatMessage': (sessionId: string, turn: ResumeChatTurn) => Promise<void>
    /** Ends the session, which is how a reply is stopped. */
    'ai:stopResumeChat': (sessionId: string) => Promise<void>
    /** "New resume with AI" (sc-297): makes the document; its chat's first message builds it. */
    'ai:createResumeBuild': (input: ResumeBuildInput) => Promise<ResumeBuildResult>
    /** The AI chat under an application question (sc-429); output on 'ai:questionChatEvent'. */
    'ai:startQuestionChat': (
        sessionId: string,
        options: QuestionChatStartOptions,
    ) => Promise<ChatStarted>
    'ai:sendQuestionChatMessage': (sessionId: string, turn: QuestionChatTurn) => Promise<void>
    'ai:stopQuestionChat': (sessionId: string) => Promise<void>
    /** A chat as last saved, by document front matter id or question id (sc-298); empty when none. */
    'ai:chatTranscript': (kind: ChatTranscriptKind, key: string) => Promise<ResumeChatMessage[]>
    /** "New chat": forgets the saved conversation. */
    'ai:deleteChatTranscript': (kind: ChatTranscriptKind, key: string) => Promise<void>
    /** Edits a chat left waiting for review (sc-291), kept so they outlive a restart; null when none. */
    'ai:chatReview': (kind: ChatTranscriptKind, key: string) => Promise<SavedChatReview | null>
    /** Keeps the chat's edits waiting for review; null once the review is over. */
    'ai:saveChatReview': (
        kind: ChatTranscriptKind,
        key: string,
        review: SavedChatReview | null,
    ) => Promise<void>
    /** Queues company research (sc-82); the job list arrives on 'ai:researchJobsChanged'. */
    'ai:researchCompanies': (companyIds: string[]) => Promise<void>
    'ai:researchJobs': () => Promise<ResearchJob[]>
    /** Cancels a queued or running job, or dismisses a finished one. */
    'ai:removeResearchJob': (jobId: string) => Promise<void>
    /** Writes what the user kept from a research proposal and drops its job. */
    'company:saveResearch': (id: string, save: CompanyResearchSave) => Promise<Company>

    //Window
    /** Recolors the native min/maximize/close overlay (see main.ts's hidden
     *  title bar) to match the effective theme. */
    'window:setTitleBarOverlay': (colors: { color: string; symbolColor: string }) => Promise<void>
    'window:isFullScreen': () => Promise<boolean>
    /** Dev only: the main bundle or migrations changed since this process started. */
    'app:restartNeeded': () => Promise<boolean>
    /** What the last update check found (sc-134, shared/appUpdate.ts); changes arrive on 'app:updateStateChanged'. */
    'app:updateState': () => Promise<UpdateState>
    /** Checks now, whatever the automatic setting; resolves once a notify-mode check is done. */
    'app:checkForUpdates': () => Promise<void>
    /** Quits and applies a downloaded update. */
    'app:installUpdate': () => Promise<void>
    /** Whether `two-weeks` is on PATH, and under which short name (shared/commandLine.ts). */
    'app:commandLine': () => Promise<CommandLineState>
    /** Puts it there or takes it out, and answers with what is true now; a cancelled password prompt changes nothing. */
    'app:setCommandLine': (change: CommandLineChange) => Promise<CommandLineState>
    /** Which browsers' extensions can reach this app (shared/browserExtension.ts). */
    'app:browserConnections': () => Promise<BrowserConnections>
    /** Connects or disconnects one, and answers with what is true now. */
    'app:setBrowserConnection': (change: BrowserChange) => Promise<BrowserConnections>
    /** macOS: whether this copy's Safari extension can be turned on (shared/safariExtension.ts). */
    'app:safariExtension': () => Promise<SafariExtensionState>
    /** Opens Safari's settings at the extension. */
    'app:openSafariExtensionSettings': () => Promise<void>
    /** Developer features: the recent log lines main keeps; new ones arrive on 'dev:log'. */
    'dev:logs': () => Promise<LogSnapshot>
    /** Developer features: opens the log window, or focuses it. */
    'dev:openLogWindow': () => Promise<void>
    /** Developer features: the slow-machine simulation (shared/devThrottle.ts). */
    'dev:throttle': () => Promise<DevThrottle>
    /** Developer features: changes the simulation and returns what was kept. */
    'dev:setThrottle': (throttle: DevThrottle) => Promise<DevThrottle>
    /** Developer features: while on, every AI conversation's full messages arrive on 'dev:aiTrace'. */
    'dev:setAiTrace': (on: boolean) => Promise<void>
    /** Developer features: the made-up update state shown in place of the real one, if any. */
    'dev:updatePreview': () => Promise<UpdatePreview | null>
    /** Null shows the real state again. */
    'dev:setUpdatePreview': (preview: UpdatePreview | null) => Promise<void>
    /** A renderer error for main to scrub and report; dropped without the user's consent. */
    'telemetry:captureError': (error: ErrorParts, origin: RendererCrashOrigin) => Promise<void>
    /** Electron's custom dictionary (the OS one on macOS). Checks run in preload, see shared/spellcheck.ts. */
    'spellcheck:addWord': (word: string) => Promise<void>
}

/**
 * Renderer-facing method name -> wire channel. The one place that maps a
 * friendlier `window.api.getCompany()` onto its `'company:get'` channel.
 * `TwoWeeksApi` and preload's `api` object are both derived from this, so a
 * method here with a channel that doesn't exist on `IpcContract` is a
 * compile error.
 */
export const apiChannels = {
    //User
    getUser: 'user:get',
    updateUser: 'user:update',
    getLinkIcon: 'user:linkIcon',
    getDeviceSettings: 'deviceSettings:get',
    updateDeviceSettings: 'deviceSettings:update',

    //Company
    getAllCompanies: 'company:getAll',
    getCompany: 'company:get',
    createCompany: 'company:create',
    updateCompany: 'company:update',
    deleteCompany: 'company:delete',
    restoreCompany: 'company:restore',
    resolveCompanyLogo: 'company:resolveLogo',
    draftCompanyLogoFromSite: 'company:draftLogoFromSite',
    pickCompanyLogo: 'company:pickLogo',
    dropCompanyLogo: 'company:dropLogo',
    saveCompanyLogo: 'company:saveLogo',
    clearCompanyLogo: 'company:clearLogo',
    resolveCompanyProfile: 'company:resolveProfile',
    readCompanySiteName: 'company:readSiteName',
    cancelReadCompanySiteName: 'company:cancelReadSiteName',
    previewCompanyLogo: 'company:previewLogo',

    //Company location
    getAllCompanyLocations: 'companyLocation:getAll',
    getCompanyLocation: 'companyLocation:get',
    createCompanyLocation: 'companyLocation:create',
    updateCompanyLocation: 'companyLocation:update',
    deleteCompanyLocation: 'companyLocation:delete',
    restoreCompanyLocation: 'companyLocation:restore',

    //Job Search
    getAllJobSearches: 'jobSearch:getAll',
    getJobSearch: 'jobSearch:get',
    createJobSearch: 'jobSearch:create',
    updateJobSearch: 'jobSearch:update',
    deleteJobSearch: 'jobSearch:delete',
    restoreJobSearch: 'jobSearch:restore',

    //Job Listing
    getJobListing: 'jobListing:get',
    getJobListingDescription: 'jobListing:getDescription',
    updateJobListing: 'jobListing:update',
    saveJobListingWithPay: 'jobListing:saveWithPay',
    parseListingUrl: 'jobListing:parseUrl',
    cancelParseListingUrl: 'jobListing:cancelParseUrl',
    parseListingUrlWithAi: 'jobListing:parseUrlWithAi',

    //Application Tracker
    getAllApplicationTrackers: 'applicationTracker:getAll',
    getApplicationTracker: 'applicationTracker:get',
    getApplicationTrackerParts: 'applicationTracker:getParts',
    createApplication: 'applicationTracker:create',
    updateApplicationTracker: 'applicationTracker:update',
    setApplicationTrackerFavorite: 'applicationTracker:setFavorite',
    markApplicationTrackerCelebrated: 'applicationTracker:markCelebrated',
    deleteApplicationTracker: 'applicationTracker:delete',
    restoreApplicationTracker: 'applicationTracker:restore',

    //Application Tracker Status
    getStatusesForApplicationTracker: 'applicationTrackerStatus:getForTracker',
    getApplicationTrackerStatus: 'applicationTrackerStatus:get',
    createApplicationTrackerStatus: 'applicationTrackerStatus:create',
    updateApplicationTrackerStatus: 'applicationTrackerStatus:update',
    saveApplicationTrackerStatusWithPay: 'applicationTrackerStatus:saveWithPay',
    markApplicationTrackerStatusesComplete: 'applicationTrackerStatus:markComplete',
    moveApplicationTrackerStatus: 'applicationTrackerStatus:move',
    deleteApplicationTrackerStatus: 'applicationTrackerStatus:delete',
    deleteApplicationTrackerStatusesAfter: 'applicationTrackerStatus:deleteAfter',
    restoreApplicationTrackerStatus: 'applicationTrackerStatus:restore',
    restoreApplicationTrackerStatusesAfter: 'applicationTrackerStatus:restoreAfter',

    //Application Status Option
    getAllApplicationStatusOptions: 'applicationStatusOption:getAll',
    getApplicationStatusOption: 'applicationStatusOption:get',
    createApplicationStatusOption: 'applicationStatusOption:create',
    updateApplicationStatusOption: 'applicationStatusOption:update',
    deleteApplicationStatusOption: 'applicationStatusOption:delete',
    restoreApplicationStatusOption: 'applicationStatusOption:restore',
    resetApplicationStatusOptions: 'applicationStatusOption:resetToDefaults',
    swapApplicationStatusOptions: 'applicationStatusOption:swap',

    //Application Pro/Con
    createApplicationProCon: 'applicationProCon:create',
    updateApplicationProCon: 'applicationProCon:update',
    deleteApplicationProCon: 'applicationProCon:delete',
    restoreApplicationProCon: 'applicationProCon:restore',

    //Application Question
    createApplicationQuestion: 'applicationQuestion:create',
    updateApplicationQuestion: 'applicationQuestion:update',
    deleteApplicationQuestion: 'applicationQuestion:delete',
    restoreApplicationQuestion: 'applicationQuestion:restore',

    //Navigator Folder
    getAllNavigatorFolders: 'navigatorFolder:getAll',
    createNavigatorFolder: 'navigatorFolder:create',
    updateNavigatorFolder: 'navigatorFolder:update',
    moveNavigatorFolder: 'navigatorFolder:move',
    moveApplicationToFolder: 'navigatorFolder:moveApplication',
    moveDocumentToFolder: 'navigatorFolder:moveDocument',
    rekeyNavigatorDocument: 'navigatorFolder:rekeyDocument',
    deleteNavigatorFolder: 'navigatorFolder:delete',
    restoreNavigatorFolder: 'navigatorFolder:restore',

    //Application Contact
    createApplicationContact: 'applicationContact:create',
    updateApplicationContact: 'applicationContact:update',
    deleteApplicationContact: 'applicationContact:delete',
    restoreApplicationContact: 'applicationContact:restore',

    //Application Document
    linkApplicationDocument: 'applicationDocument:link',
    createApplicationDocument: 'applicationDocument:create',
    linkApplicationFile: 'applicationDocument:linkFile',
    openApplicationFile: 'applicationDocument:openFile',
    openCalendarFile: 'calendar:openIcs',
    saveCalendarFile: 'calendar:saveIcs',
    saveWorkSearchReport: 'report:saveWorkSearch',
    showApplicationFile: 'applicationDocument:showFile',
    readApplicationPdf: 'applicationDocument:readPdf',
    watchApplicationPdf: 'applicationDocument:watchPdf',
    unwatchApplicationPdf: 'applicationDocument:unwatchPdf',
    deleteLinkedDocument: 'applicationDocument:deleteDocument',
    deleteApplicationDocument: 'applicationDocument:delete',
    restoreApplicationDocument: 'applicationDocument:restore',
    resolveApplicationDocuments: 'applicationDocument:resolve',
    setApplicationDocumentSent: 'applicationDocument:setSent',
    renderSentDocument: 'applicationDocument:renderSent',

    //Pro/Con Rule
    getAllProConRules: 'proConRule:getAll',
    createProConRule: 'proConRule:create',
    updateProConRule: 'proConRule:update',
    deleteProConRule: 'proConRule:delete',
    restoreProConRule: 'proConRule:restore',

    //Job Search Activity
    getAllJobSearchActivities: 'jobSearchActivity:getAll',
    createJobSearchActivity: 'jobSearchActivity:create',
    updateJobSearchActivity: 'jobSearchActivity:update',
    deleteJobSearchActivity: 'jobSearchActivity:delete',
    restoreJobSearchActivity: 'jobSearchActivity:restore',

    //Skill
    getAllSkills: 'skill:getAll',
    getSkill: 'skill:get',
    createSkill: 'skill:create',
    updateSkill: 'skill:update',
    deleteSkill: 'skill:delete',
    restoreSkill: 'skill:restore',

    //Compensation
    getCompensation: 'compensation:get',
    getCompensationForListing: 'compensation:getForListing',
    createCompensation: 'compensation:create',
    updateCompensation: 'compensation:update',
    deleteCompensation: 'compensation:delete',
    restoreCompensationInto: 'compensation:restoreInto',

    //Trash
    listTrash: 'trash:list',

    //Work Experience
    getAllWorkExperiences: 'workExperience:getAll',
    getWorkExperience: 'workExperience:get',
    createWorkExperience: 'workExperience:create',
    createWorkExperienceWithEntries: 'workExperience:createWithEntries',
    updateWorkExperience: 'workExperience:update',
    saveWorkExperienceWithEntries: 'workExperience:saveWithEntries',
    deleteWorkExperience: 'workExperience:delete',
    restoreWorkExperience: 'workExperience:restore',

    //Education and Certification
    getAllEducation: 'education:getAll',
    getEducation: 'education:get',
    createEducation: 'education:create',
    updateEducation: 'education:update',
    deleteEducation: 'education:delete',
    restoreEducation: 'education:restore',
    getAllCertifications: 'certification:getAll',
    getCertification: 'certification:get',
    createCertification: 'certification:create',
    updateCertification: 'certification:update',
    deleteCertification: 'certification:delete',
    restoreCertification: 'certification:restore',

    //Award
    getAllAwards: 'award:getAll',
    getAward: 'award:get',
    createAward: 'award:create',
    updateAward: 'award:update',
    deleteAward: 'award:delete',
    restoreAward: 'award:restore',

    //Journal Entry
    getJournalEntry: 'journalEntry:get',
    getStandaloneJournalEntries: 'journalEntry:getStandalone',
    createJournalEntry: 'journalEntry:create',
    updateJournalEntry: 'journalEntry:update',
    deleteJournalEntry: 'journalEntry:delete',
    restoreJournalEntry: 'journalEntry:restore',
    saveStandaloneJournalEntries: 'journalEntry:saveStandalone',
    getJournalEntryTypes: 'journalEntry:getTypes',

    //Contact
    getAllContacts: 'contact:getAll',
    getContact: 'contact:get',
    createContact: 'contact:create',
    updateContact: 'contact:update',
    deleteContact: 'contact:delete',
    restoreContact: 'contact:restore',
    pickContactPhoto: 'contact:pickPhoto',
    clearContactPhoto: 'contact:clearPhoto',

    //Work Experience Reference
    createWorkExperienceReference: 'workExperienceReference:create',
    updateWorkExperienceReference: 'workExperienceReference:update',
    deleteWorkExperienceReference: 'workExperienceReference:delete',
    restoreWorkExperienceReference: 'workExperienceReference:restore',

    //About
    getAppVersion: 'app:version',
    getLicense: 'app:license',
    getThirdPartyNotices: 'app:thirdPartyNotices',
    getDeviceIdPrefix: 'app:deviceIdPrefix',
    getRenderToolsStatus: 'renderTools:status',

    //Bug report
    getBugReportDetails: 'bugReport:details',
    saveBugReport: 'bugReport:save',
    openLogFolder: 'logs:openFolder',
    //Data Export
    saveDataExport: 'export:save',

    //Backup
    saveBackup: 'backup:save',
    openBackup: 'backup:openFile',
    restoreBackup: 'backup:restore',
    discardBackup: 'backup:discard',

    //Documents
    listResumeFolders: 'documents:folders',
    listDocuments: 'documents:list',
    indexDocuments: 'documents:index',
    showDocumentInFolder: 'documents:showInFolder',
    readDocument: 'documents:read',
    writeDocument: 'documents:write',
    createDocument: 'documents:create',
    createDocumentFolder: 'documents:createFolder',
    saveDocumentAs: 'documents:saveAs',
    makeDocument: 'documents:makeDocument',
    readDocumentStyle: 'documents:readStyle',
    writeDocumentStyle: 'documents:writeStyle',
    replaceDocumentStyle: 'documents:replaceStyle',
    renameDocument: 'documents:rename',
    moveDocument: 'documents:move',
    deleteDocument: 'documents:delete',
    createStarterDocuments: 'documents:createStarters',
    showExampleDocuments: 'documents:showExample',
    hideExampleDocuments: 'documents:hideExample',
    createStarterDocument: 'documents:createStarter',
    newDocumentFromTemplate: 'documents:newFromTemplate',
    setDocumentTemplate: 'documents:setTemplate',
    pickResumeFolder: 'documents:pickFolder',
    useDefaultResumeFolder: 'documents:useDefaultFolder',
    confirmResumeFolder: 'documents:confirmFolder',
    makePrimaryResumeFolder: 'documents:makePrimaryFolder',
    removeResumeFolder: 'documents:removeFolder',
    documentClosed: 'documents:closed',
    takeHistoryNotice: 'documents:historyNotice',
    savePdfAs: 'documents:savePdfAs',
    preparePdfDrag: 'documents:prepareDrag',
    startPdfDrag: 'documents:startDrag',
    renderDocument: 'documents:render',
    checkDocument: 'documents:check',
    templatePreview: 'documents:templatePreview',
    stylePreview: 'documents:stylePreview',
    styleOptions: 'documents:styleOptions',
    addSystemFont: 'documents:addSystemFont',
    fontPreview: 'documents:fontPreview',
    addFont: 'documents:addFont',
    pickSignature: 'documents:pickSignature',
    saveSignature: 'documents:saveSignature',
    savedSignatures: 'documents:savedSignatures',
    removeSignature: 'documents:removeSignature',
    styleSchema: 'documents:styleSchema',
    readRenderedPdf: 'documents:readRenderedPdf',
    readPdf: 'documents:readPdf',
    documentVersions: 'documents:versions',
    readDocumentVersion: 'documents:readVersion',
    renderDocumentVersion: 'documents:renderVersion',
    restoreDocumentVersion: 'documents:restoreVersion',
    deletedDocuments: 'documents:deleted',
    restoreDeletedDocument: 'documents:restoreDeleted',
    templateChanges: 'documents:templateChanges',
    templateUpToDate: 'documents:templateUpToDate',

    //Shared templates
    exportDocument: 'documents:export',
    exportLicensedFonts: 'documents:exportLicensedFonts',
    openDocumentPackage: 'documents:openPackage',
    installDocumentPackage: 'documents:installPackage',
    discardDocumentPackage: 'documents:discardPackage',

    //Import
    openImportFile: 'import:openFile',
    openDroppedImportFile: 'import:openDropped',
    previewImport: 'import:preview',
    commitImport: 'import:commit',
    discardImport: 'import:discard',
    suggestImportMapping: 'import:suggestMapping',
    rewriteImportRows: 'import:rewriteRows',
    stopImportRewrite: 'import:stopRewrite',
    readImportListings: 'import:readListings',
    stopImportListings: 'import:stopListings',
    openResumeFile: 'resumeImport:openFile',
    readResumeWithAi: 'resumeImport:read',
    stopResumeRead: 'resumeImport:stop',
    checkClaims: 'claimCheck:check',
    answerClaimQuestions: 'claimCheck:answer',
    stopClaimCheck: 'claimCheck:stop',

    //AI
    listAiProviders: 'ai:providers',
    getAppPrompts: 'ai:appPrompts',
    getSystemPrompt: 'ai:systemPrompt',
    startInterview: 'ai:startInterview',
    sendInterviewMessage: 'ai:sendInterviewMessage',
    editInterview: 'ai:editInterview',
    syncInterviewForm: 'ai:syncInterviewForm',
    stopInterview: 'ai:stopInterview',
    getOpenInterview: 'ai:openInterview',
    finishInterview: 'ai:finishInterview',
    deleteInterview: 'ai:deleteInterview',
    purgeAiConversations: 'ai:purgeConversations',
    startResumeChat: 'ai:startResumeChat',
    sendResumeChatMessage: 'ai:sendResumeChatMessage',
    stopResumeChat: 'ai:stopResumeChat',
    createResumeBuild: 'ai:createResumeBuild',
    startQuestionChat: 'ai:startQuestionChat',
    sendQuestionChatMessage: 'ai:sendQuestionChatMessage',
    stopQuestionChat: 'ai:stopQuestionChat',
    getChatTranscript: 'ai:chatTranscript',
    deleteChatTranscript: 'ai:deleteChatTranscript',
    getChatReview: 'ai:chatReview',
    saveChatReview: 'ai:saveChatReview',
    startAiSignIn: 'ai:startSignIn',
    finishAiSignIn: 'ai:finishSignIn',
    sendAiSignInCode: 'ai:sendSignInCode',
    cancelAiSignIn: 'ai:cancelSignIn',
    researchCompanies: 'ai:researchCompanies',
    getResearchJobs: 'ai:researchJobs',
    removeResearchJob: 'ai:removeResearchJob',
    saveCompanyResearch: 'company:saveResearch',

    //Window
    setTitleBarOverlay: 'window:setTitleBarOverlay',
    isFullScreen: 'window:isFullScreen',
    isRestartNeeded: 'app:restartNeeded',
    getUpdateState: 'app:updateState',
    checkForUpdates: 'app:checkForUpdates',
    installUpdate: 'app:installUpdate',
    getCommandLine: 'app:commandLine',
    setCommandLine: 'app:setCommandLine',
    getBrowserConnections: 'app:browserConnections',
    setBrowserConnection: 'app:setBrowserConnection',
    getSafariExtension: 'app:safariExtension',
    openSafariExtensionSettings: 'app:openSafariExtensionSettings',
    getLogs: 'dev:logs',
    openLogWindow: 'dev:openLogWindow',
    getDevThrottle: 'dev:throttle',
    setDevThrottle: 'dev:setThrottle',
    setAiTrace: 'dev:setAiTrace',
    getUpdatePreview: 'dev:updatePreview',
    setUpdatePreview: 'dev:setUpdatePreview',
    addSpellcheckWord: 'spellcheck:addWord',
    captureRendererError: 'telemetry:captureError',
} as const satisfies Record<string, keyof IpcContract>

/**
 * Channels only the CLI socket serves. Most take a path on this machine (sc-448), which
 * the window only ever gets from a dialog, and run what that dialog's channel runs.
 * The renderer never sees them, so main still takes no path from it (docs/cli.md).
 */
export type SocketContract = {
    /** `documents:pickFolder` with `folder` as the pick; refuses one that isn't a folder. */
    'documents:proposeFolder': (folder: string, role: ResumeFolderRole) => Promise<ResumeFolderPick>
    /** The saved file's PDF written to `target`, or into it under the export name when it is a folder; the file written. Refuses to replace a file unless `replace`. */
    'documents:writePdf': (
        path: string,
        trackerId: string | null,
        target: string,
        replace?: boolean,
    ) => Promise<string>
    /** `applicationDocument:linkFile` with `filePath` as the pick; the link's id. */
    'applicationDocument:linkPath': (
        applicationTrackerId: string,
        kind: DocumentKind,
        filePath: string,
    ) => Promise<string>
    /** `jobListing:parseUrl` for a page the caller already has: the browser extension's open tab (docs/extension.md). */
    'jobListing:parsePage': (url: string, html: string) => Promise<ParsedListing>
}

/** Main -> renderer pushes: channel -> payload. */
export type IpcEvents = {
    'ai:interviewEvent': InterviewEvent
    'ai:resumeChatEvent': ResumeChatEvent
    'ai:questionChatEvent': QuestionChatEvent
    'ai:researchJobsChanged': ResearchJob[]
    'import:rewriteProgress': ImportRewriteProgress
    'import:listingsProgress': ImportListingsProgress
    'window:willMove': void
    'window:fullScreenChanged': boolean
    'app:restartNeeded': boolean
    'app:updateStateChanged': UpdateState
    /** Sent only to the log window. */
    'dev:log': LogEntry
    /** Sent only after 'dev:setAiTrace' turned it on; see shared/aiTrace.ts. */
    'dev:aiTrace': AiTraceEvent
    /** What committed writes and other programs changed; see docs/data.md, "Every committed write announces what it changed". */
    'data:changed': DataChanges
    /** The folder's history had to start over; read the notice with `takeHistoryNotice`. */
    'documents:historyReset': void
    /** A watched linked PDF's file changed on disk; the link's id (sc-323). */
    'applicationDocument:pdfChanged': string
    /** A spellchecker dictionary finished loading (Hunspell, off macOS); earlier checks passed every word. */
    'spellcheck:dictionaryLoaded': string
}

/** Renderer-facing subscribe method -> event channel. Each method takes a
 *  listener and returns its unsubscribe. */
export const eventChannels = {
    onInterviewEvent: 'ai:interviewEvent',
    onResumeChatEvent: 'ai:resumeChatEvent',
    onQuestionChatEvent: 'ai:questionChatEvent',
    onResearchJobsChanged: 'ai:researchJobsChanged',
    onImportRewriteProgress: 'import:rewriteProgress',
    onImportListingsProgress: 'import:listingsProgress',
    onWindowWillMove: 'window:willMove',
    onFullScreenChanged: 'window:fullScreenChanged',
    onRestartNeeded: 'app:restartNeeded',
    onUpdateStateChanged: 'app:updateStateChanged',
    onLog: 'dev:log',
    onAiTrace: 'dev:aiTrace',
    onDataChanged: 'data:changed',
    onHistoryReset: 'documents:historyReset',
    onApplicationPdfChanged: 'applicationDocument:pdfChanged',
    onSpellcheckDictionaryLoaded: 'spellcheck:dictionaryLoaded',
} as const satisfies Record<string, keyof IpcEvents>

/**
 * The surface preload exposes on `window.api`, derived from `apiChannels` so
 * each method's signature always matches its channel's entry in `IpcContract`.
 *
 * `getAll*` always resolves to an array (empty when there is nothing) and
 * `create*` always resolves to the new id — both throw rather than resolve null,
 * so neither needs a null check at the call site. A `get*` by id still returns
 * null, which is the one case that genuinely means "no such row".
 */
export type TwoWeeksApi = {
    [K in keyof typeof apiChannels]: IpcContract[(typeof apiChannels)[K]]
} & {
    [K in keyof typeof eventChannels]: (
        listener: (payload: IpcEvents[(typeof eventChannels)[K]]) => void,
    ) => () => void
}
