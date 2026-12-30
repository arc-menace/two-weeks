// Every IPC handler that needs no window, by channel. registerIpc() and the CLI
// socket (src/rpc/server.ts) both serve this table, so the CLI gets exactly the
// UI's validation. Electron-free like the handlers it lists.
import { AppError } from '../handlers/shared'
import { GetAppPrompts, GetSystemPrompt } from '../ai/taskPrompts'
import type { IpcContract, SocketContract } from '../../shared/ipcContract'
import {
    GetDeviceSettings,
    GetUser,
    UpdateDeviceSettings,
    UpdateUser,
} from '../handlers/userHandler'
import {
    GetAllCompanies,
    GetCompany,
    CreateCompany,
    UpdateCompany,
    DeleteCompany,
    RestoreCompany,
    ResolveCompanyLogo,
    ClearCompanyLogo,
    ResolveCompanyProfile,
} from '../handlers/companyHandler'
import {
    GetAllCompanyLocations,
    GetCompanyLocation,
    CreateCompanyLocation,
    UpdateCompanyLocation,
    DeleteCompanyLocation,
    RestoreCompanyLocation,
} from '../handlers/companyLocationHandler'
import {
    GetAllJobSearches,
    GetJobSearch,
    CreateJobSearch,
    UpdateJobSearch,
    DeleteJobSearch,
    RestoreJobSearch,
} from '../handlers/jobSearchHandler'
import {
    GetJobListing,
    GetJobListingDescription,
    SaveJobListingWithPay,
    UpdateJobListing,
} from '../handlers/jobListingHandler'
import { CancelParseListingUrl, ParseListingPage, ParseListingUrl } from '../listing/parseListing'
import { CancelReadCompanySiteName, ReadCompanySiteName } from '../company/siteName'
import { PreviewCompanyLogo } from '../images/logoPreview'
import { GetLinkIcon } from '../images/linkIcon'
import {
    GetAllApplicationTrackers,
    GetApplicationTracker,
    GetApplicationTrackerParts,
    CreateApplication,
    UpdateApplicationTracker,
    SetApplicationTrackerFavorite,
    MarkApplicationTrackerCelebrated,
    DeleteApplicationTracker,
    RestoreApplicationTracker,
} from '../handlers/applicationTrackerHandler'
import {
    GetApplicationTrackerStatusesForTracker,
    GetApplicationTrackerStatus,
    CreateApplicationTrackerStatus,
    UpdateApplicationTrackerStatus,
    SaveApplicationTrackerStatusWithPay,
    SetApplicationTrackerStatusesCompleted,
    MoveApplicationTrackerStatus,
    DeleteApplicationTrackerStatus,
    DeleteApplicationTrackerStatusesAfter,
    RestoreApplicationTrackerStatus,
    RestoreApplicationTrackerStatusesAfter,
} from '../handlers/applicationTrackerStatusHandler'
import {
    GetAllApplicationStatusOptions,
    GetApplicationStatusOption,
    CreateApplicationStatusOption,
    UpdateApplicationStatusOption,
    DeleteApplicationStatusOption,
    RestoreApplicationStatusOption,
    ResetApplicationStatusOptions,
    SwapApplicationStatusOptions,
} from '../handlers/applicationStatusOptionHandler'
import {
    CreateApplicationProCon,
    UpdateApplicationProCon,
    DeleteApplicationProCon,
    RestoreApplicationProCon,
} from '../handlers/applicationProConHandler'
import {
    CreateApplicationQuestion,
    UpdateApplicationQuestion,
    DeleteApplicationQuestion,
    RestoreApplicationQuestion,
} from '../handlers/applicationQuestionHandler'
import {
    GetAllNavigatorFolders,
    CreateNavigatorFolder,
    UpdateNavigatorFolder,
    MoveNavigatorFolder,
    MoveApplicationToFolder,
    MoveDocumentToFolder,
    RekeyNavigatorDocument,
    DeleteNavigatorFolder,
    RestoreNavigatorFolder,
} from '../handlers/navigatorFolderHandler'
import {
    CreateApplicationContact,
    UpdateApplicationContact,
    DeleteApplicationContact,
    RestoreApplicationContact,
} from '../handlers/applicationContactHandler'
import {
    LinkApplicationDocument,
    CreateApplicationDocument,
    DeleteApplicationDocument,
    RestoreApplicationDocument,
    ResolveApplicationDocuments,
    DeleteLinkedDocument,
    SetApplicationDocumentSent,
    RenderSentDocument,
    LinkApplicationFile,
} from '../handlers/applicationDocumentHandler'
import {
    GetAllProConRules,
    CreateProConRule,
    UpdateProConRule,
    DeleteProConRule,
    RestoreProConRule,
} from '../handlers/proConRuleHandler'
import {
    GetAllJobSearchActivities,
    CreateJobSearchActivity,
    UpdateJobSearchActivity,
    DeleteJobSearchActivity,
    RestoreJobSearchActivity,
} from '../handlers/jobSearchActivityHandler'
import {
    GetAllSkills,
    GetSkill,
    CreateSkill,
    UpdateSkill,
    DeleteSkill,
    RestoreSkill,
} from '../handlers/skillHandler'
import {
    GetAllEducation,
    GetEducation,
    CreateEducation,
    UpdateEducation,
    DeleteEducation,
    RestoreEducation,
} from '../handlers/educationHandler'
import {
    GetAllCertifications,
    GetCertification,
    CreateCertification,
    UpdateCertification,
    DeleteCertification,
    RestoreCertification,
} from '../handlers/certificationHandler'
import {
    GetAllAwards,
    GetAward,
    CreateAward,
    UpdateAward,
    DeleteAward,
    RestoreAward,
} from '../handlers/awardHandler'
import {
    GetCompensation,
    GetCompensationForListing,
    CreateCompensation,
    UpdateCompensation,
    DeleteCompensation,
} from '../handlers/compensationHandler'
import { RestoreCompensationInto } from '../handlers/payRestoreHandler'
import { ListTrash } from '../handlers/trashHandler'
import {
    GetAllWorkExperiences,
    GetWorkExperience,
    CreateWorkExperience,
    CreateWorkExperienceWithEntries,
    SaveWorkExperienceWithEntries,
    SaveStandaloneEntries,
    UpdateWorkExperience,
    DeleteWorkExperience,
    RestoreWorkExperience,
} from '../handlers/workExperienceHandler'
import {
    GetJournalEntry,
    GetStandaloneJournalEntries,
    CreateJournalEntry,
    UpdateJournalEntry,
    DeleteJournalEntry,
    RestoreJournalEntry,
    GetJournalEntryTypes,
} from '../handlers/journalEntryHandler'
import {
    GetAllContacts,
    GetContact,
    CreateContact,
    UpdateContact,
    DeleteContact,
    RestoreContact,
    ClearContactPhoto,
} from '../handlers/contactHandler'
import {
    CreateWorkExperienceReference,
    UpdateWorkExperienceReference,
    DeleteWorkExperienceReference,
    RestoreWorkExperienceReference,
} from '../handlers/workExperienceReferenceHandler'
import { GetAppVersion, GetLicense, GetThirdPartyNotices } from '../about'
import { GetBugReportDetails } from '../bugReport'
import { GetDeviceIdPrefix } from '../device'
import { GetRenderToolsStatus } from '../render/tools'
import { RenderDocument, StyleSchemaOf, TemplatePreview } from '../render/renderDocument'
import { AddSystemFont, FontPreview, StyleOptions } from '../render/fonts'
import { StylePreview } from '../render/stylePreview'
import { ExportLicensedFonts } from '../documents/documentPackages'
import {
    ReadDocument,
    WriteDocument,
    CreateDocument,
    CreateDocumentFolder,
    RenameDocument,
    MoveDocument,
    DeleteDocument,
    SaveDocumentAs,
    MakeDocument,
    ReadDocumentStyle,
    WriteDocumentStyle,
} from '../documents/documentFiles'
import { ListDocuments, IndexDocuments } from '../documents/documentListing'
import {
    CreateStartersIfEmpty,
    CreateStarter,
    NewFromTemplate,
    SetTemplate,
    ReplaceDocumentStyle,
} from '../documents/documentTemplates'
import { HideExampleDocuments, ShowExampleDocuments } from '../documents/tourExample'
import {
    ConfirmResumeFolder,
    ListResumeFolders,
    ProposeResumeFolderAt,
    MakePrimaryResumeFolder,
    RemoveResumeFolder,
    UseDefaultResumeFolder,
} from '../documents/resumeFolders'
import {
    DocumentVersions,
    ListDeletedDocuments,
    ReadDocumentVersion,
    RenderDocumentVersion,
    RestoreDeletedDocument,
    RestoreDocumentVersion,
} from '../documents/documentVersions'
import { GetTemplateChanges, TemplateUpToDate } from '../documents/templateChanges'
import { CheckDocument } from '../documents/documentChecks'
import { WritePdf } from '../documents/pdfExport'

/** The channels the CLI socket doesn't serve; many touch no electron (docs/structure.md, Process split). */
export type WindowChannel =
    | 'company:draftLogoFromSite'
    | 'company:pickLogo'
    | 'company:dropLogo'
    | 'company:saveLogo'
    | 'contact:pickPhoto'
    | 'documents:pickFolder'
    | 'documents:readRenderedPdf'
    | 'documents:readPdf'
    | 'documents:closed'
    | 'documents:historyNotice'
    | 'documents:savePdfAs'
    | 'documents:prepareDrag'
    | 'documents:startDrag'
    | 'applicationDocument:linkFile'
    | 'applicationDocument:openFile'
    | 'calendar:openIcs'
    | 'calendar:saveIcs'
    | 'report:saveWorkSearch'
    | 'bugReport:save'
    | 'logs:openFolder'
    | 'export:save'
    | 'backup:save'
    | 'backup:openFile'
    | 'backup:restore'
    | 'backup:discard'
    | 'applicationDocument:showFile'
    | 'applicationDocument:readPdf'
    | 'applicationDocument:watchPdf'
    | 'applicationDocument:unwatchPdf'
    | 'documents:showInFolder'
    | 'documents:export'
    | 'documents:openPackage'
    | 'documents:addFont'
    | 'documents:pickSignature'
    | 'documents:saveSignature'
    | 'documents:savedSignatures'
    | 'documents:removeSignature'
    | 'documents:installPackage'
    | 'documents:discardPackage'
    | 'import:openFile'
    | 'import:openDropped'
    | 'import:preview'
    | 'import:commit'
    | 'import:discard'
    | 'import:suggestMapping'
    | 'import:rewriteRows'
    | 'import:stopRewrite'
    | 'import:readListings'
    | 'import:stopListings'
    | 'resumeImport:openFile'
    | 'resumeImport:read'
    | 'resumeImport:stop'
    | 'claimCheck:check'
    | 'claimCheck:answer'
    | 'claimCheck:stop'
    | 'ai:providers'
    | 'ai:startInterview'
    | 'ai:sendInterviewMessage'
    | 'ai:editInterview'
    | 'ai:syncInterviewForm'
    | 'ai:stopInterview'
    | 'ai:openInterview'
    | 'ai:finishInterview'
    | 'ai:deleteInterview'
    | 'ai:purgeConversations'
    | 'ai:startResumeChat'
    | 'ai:sendResumeChatMessage'
    | 'ai:stopResumeChat'
    | 'ai:createResumeBuild'
    | 'ai:startQuestionChat'
    | 'ai:sendQuestionChatMessage'
    | 'ai:stopQuestionChat'
    | 'ai:chatTranscript'
    | 'ai:deleteChatTranscript'
    | 'ai:chatReview'
    | 'ai:saveChatReview'
    | 'ai:startSignIn'
    | 'ai:finishSignIn'
    | 'ai:sendSignInCode'
    | 'ai:cancelSignIn'
    | 'ai:researchCompanies'
    | 'ai:researchJobs'
    | 'ai:removeResearchJob'
    | 'company:saveResearch'
    | 'jobListing:parseUrlWithAi'
    | 'window:setTitleBarOverlay'
    | 'window:isFullScreen'
    | 'app:restartNeeded'
    | 'app:updateState'
    | 'app:checkForUpdates'
    | 'app:installUpdate'
    | 'app:commandLine'
    | 'app:setCommandLine'
    | 'app:browserConnections'
    | 'app:setBrowserConnection'
    | 'app:safariExtension'
    | 'app:openSafariExtensionSettings'
    | 'dev:logs'
    | 'dev:openLogWindow'
    | 'dev:throttle'
    | 'dev:setThrottle'
    | 'dev:setAiTrace'
    | 'dev:updatePreview'
    | 'dev:setUpdatePreview'
    | 'spellcheck:addWord'
    | 'telemetry:captureError'

export type DataChannel = Exclude<keyof IpcContract, WindowChannel>

// Exactly the channel's contract signature — no IpcMainInvokeEvent.
export type Handler<K extends keyof IpcContract> = (
    ...args: Parameters<IpcContract[K]>
) => ReturnType<IpcContract[K]>

// Typed over every DataChannel, so a new channel is a compile error until it is
// listed here or in WindowChannel.
export const dataHandlers: { [K in DataChannel]: Handler<K> } = {
    'user:get': GetUser,
    'user:update': UpdateUser,
    'ai:appPrompts': GetAppPrompts,
    'ai:systemPrompt': GetSystemPrompt,
    'user:linkIcon': GetLinkIcon,
    'deviceSettings:get': GetDeviceSettings,
    'deviceSettings:update': UpdateDeviceSettings,

    'company:getAll': GetAllCompanies,
    'company:get': GetCompany,
    'company:create': CreateCompany,
    'company:update': UpdateCompany,
    'company:delete': DeleteCompany,
    'company:restore': RestoreCompany,
    'company:resolveLogo': ResolveCompanyLogo,
    'company:clearLogo': ClearCompanyLogo,
    'company:resolveProfile': (id) => ResolveCompanyProfile(id),
    'company:readSiteName': ReadCompanySiteName,
    'company:cancelReadSiteName': CancelReadCompanySiteName,
    'company:previewLogo': PreviewCompanyLogo,

    'companyLocation:getAll': GetAllCompanyLocations,
    'companyLocation:get': GetCompanyLocation,
    'companyLocation:create': CreateCompanyLocation,
    'companyLocation:update': UpdateCompanyLocation,
    'companyLocation:delete': DeleteCompanyLocation,
    'companyLocation:restore': RestoreCompanyLocation,

    'jobSearch:getAll': GetAllJobSearches,
    'jobSearch:get': GetJobSearch,
    'jobSearch:create': CreateJobSearch,
    'jobSearch:update': UpdateJobSearch,
    'jobSearch:delete': DeleteJobSearch,
    'jobSearch:restore': RestoreJobSearch,

    'jobListing:get': GetJobListing,
    'jobListing:getDescription': GetJobListingDescription,
    'jobListing:update': UpdateJobListing,
    'jobListing:saveWithPay': SaveJobListingWithPay,
    'jobListing:parseUrl': ParseListingUrl,
    'jobListing:cancelParseUrl': CancelParseListingUrl,

    'applicationTracker:getAll': GetAllApplicationTrackers,
    'applicationTracker:get': GetApplicationTracker,
    'applicationTracker:getParts': GetApplicationTrackerParts,
    'applicationTracker:create': CreateApplication,
    'applicationTracker:update': UpdateApplicationTracker,
    'applicationTracker:setFavorite': SetApplicationTrackerFavorite,
    'applicationTracker:markCelebrated': MarkApplicationTrackerCelebrated,
    'applicationTracker:delete': DeleteApplicationTracker,
    'applicationTracker:restore': RestoreApplicationTracker,

    'applicationTrackerStatus:getForTracker': GetApplicationTrackerStatusesForTracker,
    'applicationTrackerStatus:get': GetApplicationTrackerStatus,
    'applicationTrackerStatus:create': CreateApplicationTrackerStatus,
    'applicationTrackerStatus:update': UpdateApplicationTrackerStatus,
    'applicationTrackerStatus:saveWithPay': SaveApplicationTrackerStatusWithPay,
    'applicationTrackerStatus:markComplete': SetApplicationTrackerStatusesCompleted,
    'applicationTrackerStatus:move': MoveApplicationTrackerStatus,
    'applicationTrackerStatus:delete': DeleteApplicationTrackerStatus,
    'applicationTrackerStatus:deleteAfter': DeleteApplicationTrackerStatusesAfter,
    'applicationTrackerStatus:restore': RestoreApplicationTrackerStatus,
    'applicationTrackerStatus:restoreAfter': RestoreApplicationTrackerStatusesAfter,

    'applicationStatusOption:getAll': GetAllApplicationStatusOptions,
    'applicationStatusOption:get': GetApplicationStatusOption,
    'applicationStatusOption:create': CreateApplicationStatusOption,
    'applicationStatusOption:update': UpdateApplicationStatusOption,
    'applicationStatusOption:delete': DeleteApplicationStatusOption,
    'applicationStatusOption:restore': RestoreApplicationStatusOption,
    'applicationStatusOption:resetToDefaults': ResetApplicationStatusOptions,
    'applicationStatusOption:swap': SwapApplicationStatusOptions,

    'applicationProCon:create': CreateApplicationProCon,
    'applicationProCon:update': UpdateApplicationProCon,
    'applicationProCon:delete': DeleteApplicationProCon,
    'applicationProCon:restore': RestoreApplicationProCon,

    'applicationQuestion:create': CreateApplicationQuestion,
    'applicationQuestion:update': UpdateApplicationQuestion,
    'applicationQuestion:delete': DeleteApplicationQuestion,
    'applicationQuestion:restore': RestoreApplicationQuestion,

    'navigatorFolder:getAll': GetAllNavigatorFolders,
    'navigatorFolder:create': CreateNavigatorFolder,
    'navigatorFolder:update': UpdateNavigatorFolder,
    'navigatorFolder:move': MoveNavigatorFolder,
    'navigatorFolder:moveApplication': MoveApplicationToFolder,
    'navigatorFolder:moveDocument': MoveDocumentToFolder,
    'navigatorFolder:rekeyDocument': RekeyNavigatorDocument,
    'navigatorFolder:delete': DeleteNavigatorFolder,
    'navigatorFolder:restore': RestoreNavigatorFolder,

    'applicationContact:create': CreateApplicationContact,
    'applicationContact:update': UpdateApplicationContact,
    'applicationContact:delete': DeleteApplicationContact,
    'applicationContact:restore': RestoreApplicationContact,

    'applicationDocument:link': LinkApplicationDocument,
    'applicationDocument:create': CreateApplicationDocument,
    'applicationDocument:delete': DeleteApplicationDocument,
    'applicationDocument:restore': RestoreApplicationDocument,
    'applicationDocument:resolve': ResolveApplicationDocuments,
    'applicationDocument:setSent': SetApplicationDocumentSent,
    'applicationDocument:renderSent': RenderSentDocument,
    'applicationDocument:deleteDocument': DeleteLinkedDocument,

    'proConRule:getAll': GetAllProConRules,
    'proConRule:create': CreateProConRule,
    'proConRule:update': UpdateProConRule,
    'proConRule:delete': DeleteProConRule,
    'proConRule:restore': RestoreProConRule,

    'jobSearchActivity:getAll': GetAllJobSearchActivities,
    'jobSearchActivity:create': CreateJobSearchActivity,
    'jobSearchActivity:update': UpdateJobSearchActivity,
    'jobSearchActivity:delete': DeleteJobSearchActivity,
    'jobSearchActivity:restore': RestoreJobSearchActivity,

    'skill:getAll': GetAllSkills,
    'skill:get': GetSkill,
    'skill:create': CreateSkill,
    'skill:update': UpdateSkill,
    'skill:delete': DeleteSkill,
    'skill:restore': RestoreSkill,

    'compensation:get': GetCompensation,
    'compensation:getForListing': GetCompensationForListing,
    'compensation:create': CreateCompensation,
    'compensation:update': UpdateCompensation,
    'compensation:delete': DeleteCompensation,
    'compensation:restoreInto': RestoreCompensationInto,

    'trash:list': ListTrash,

    'workExperience:getAll': GetAllWorkExperiences,
    'workExperience:get': GetWorkExperience,
    'workExperience:create': CreateWorkExperience,
    'workExperience:createWithEntries': CreateWorkExperienceWithEntries,
    'workExperience:update': UpdateWorkExperience,
    'workExperience:saveWithEntries': SaveWorkExperienceWithEntries,
    'workExperience:delete': DeleteWorkExperience,
    'workExperience:restore': RestoreWorkExperience,

    'education:getAll': GetAllEducation,
    'education:get': GetEducation,
    'education:create': CreateEducation,
    'education:update': UpdateEducation,
    'education:delete': DeleteEducation,
    'education:restore': RestoreEducation,
    'certification:getAll': GetAllCertifications,
    'certification:get': GetCertification,
    'certification:create': CreateCertification,
    'certification:update': UpdateCertification,
    'certification:delete': DeleteCertification,
    'certification:restore': RestoreCertification,
    'award:getAll': GetAllAwards,
    'award:get': GetAward,
    'award:create': CreateAward,
    'award:update': UpdateAward,
    'award:delete': DeleteAward,
    'award:restore': RestoreAward,

    'journalEntry:get': GetJournalEntry,
    'journalEntry:getStandalone': GetStandaloneJournalEntries,
    'journalEntry:create': CreateJournalEntry,
    'journalEntry:update': UpdateJournalEntry,
    'journalEntry:delete': DeleteJournalEntry,
    'journalEntry:restore': RestoreJournalEntry,
    'journalEntry:saveStandalone': SaveStandaloneEntries,
    'journalEntry:getTypes': GetJournalEntryTypes,

    'contact:getAll': GetAllContacts,
    'contact:get': GetContact,
    'contact:create': CreateContact,
    'contact:update': UpdateContact,
    'contact:delete': DeleteContact,
    'contact:restore': RestoreContact,
    'contact:clearPhoto': ClearContactPhoto,

    'workExperienceReference:create': CreateWorkExperienceReference,
    'workExperienceReference:update': UpdateWorkExperienceReference,
    'workExperienceReference:delete': DeleteWorkExperienceReference,
    'workExperienceReference:restore': RestoreWorkExperienceReference,

    'app:version': GetAppVersion,
    'app:license': GetLicense,
    'app:thirdPartyNotices': GetThirdPartyNotices,
    'app:deviceIdPrefix': GetDeviceIdPrefix,
    'renderTools:status': GetRenderToolsStatus,
    'bugReport:details': GetBugReportDetails,

    'documents:folders': ListResumeFolders,
    'documents:list': ListDocuments,
    'documents:index': IndexDocuments,
    'documents:read': ReadDocument,
    'documents:write': WriteDocument,
    'documents:create': CreateDocument,
    'documents:createFolder': CreateDocumentFolder,
    'documents:saveAs': SaveDocumentAs,
    'documents:makeDocument': MakeDocument,
    'documents:readStyle': ReadDocumentStyle,
    'documents:writeStyle': WriteDocumentStyle,
    'documents:replaceStyle': ReplaceDocumentStyle,
    'documents:rename': RenameDocument,
    'documents:move': MoveDocument,
    'documents:delete': DeleteDocument,
    'documents:createStarters': CreateStartersIfEmpty,
    'documents:showExample': ShowExampleDocuments,
    'documents:hideExample': HideExampleDocuments,
    'documents:createStarter': CreateStarter,
    'documents:newFromTemplate': NewFromTemplate,
    'documents:setTemplate': SetTemplate,
    'documents:useDefaultFolder': UseDefaultResumeFolder,
    'documents:confirmFolder': ConfirmResumeFolder,
    'documents:makePrimaryFolder': MakePrimaryResumeFolder,
    'documents:removeFolder': RemoveResumeFolder,
    'documents:render': RenderDocument,
    'documents:templatePreview': TemplatePreview,
    'documents:stylePreview': StylePreview,
    'documents:styleOptions': StyleOptions,
    'documents:addSystemFont': AddSystemFont,
    'documents:fontPreview': FontPreview,
    'documents:exportLicensedFonts': ExportLicensedFonts,
    'documents:styleSchema': StyleSchemaOf,
    'documents:check': CheckDocument,
    'documents:versions': DocumentVersions,
    'documents:readVersion': ReadDocumentVersion,
    'documents:renderVersion': RenderDocumentVersion,
    'documents:restoreVersion': RestoreDocumentVersion,
    'documents:deleted': ListDeletedDocuments,
    'documents:restoreDeleted': RestoreDeletedDocument,
    'documents:templateChanges': GetTemplateChanges,
    'documents:templateUpToDate': TemplateUpToDate,
}

export function isDataChannel(name: string): name is DataChannel {
    return Object.hasOwn(dataHandlers, name)
}

export type SocketChannel = keyof SocketContract

// The socket serves these beside dataHandlers; registerIpc never sees them (see SocketContract).
export const socketHandlers: {
    [K in SocketChannel]: (...args: Parameters<SocketContract[K]>) => ReturnType<SocketContract[K]>
} = {
    'documents:proposeFolder': ProposeResumeFolderAt,
    'documents:writePdf': WritePdf,
    'applicationDocument:linkPath': LinkApplicationFile,
    'jobListing:parsePage': ParseListingPage,
}

export function isSocketChannel(name: string): name is SocketChannel {
    return Object.hasOwn(socketHandlers, name)
}

/**
 * What may leave the process: an AppError's message as-is; anything else (a raw
 * driver/Drizzle Error, which can carry SQL text and bound parameters) is logged
 * here and replaced with a generic one. `cause` keeps the original for anything
 * in main that catches it — it does not cross IPC or the socket.
 */
export function safeError(channel: string, err: unknown): Error {
    if (err instanceof AppError) {
        // The key only: the message can quote what the user typed.
        console.info(`[ipc] ${channel} refused: ${err.key}`)
        return err
    }
    console.error(`[ipc] ${channel} failed:`, err)
    return new Error(`${channel} failed`, { cause: err })
}
