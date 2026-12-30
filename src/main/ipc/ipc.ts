import { app, dialog, ipcMain, shell, type BrowserWindow, type NativeImage } from 'electron'
import type { IpcContract } from '../../shared/ipcContract'
import {
    DraftCompanyLogoFromBytes,
    DraftCompanyLogoFromFile,
    DraftCompanyLogoFromSite,
    SaveCompanyLogo,
} from '../handlers/companyHandler'
import {
    GetResearchJobs,
    RemoveResearchJob,
    ResearchCompanies,
    SaveResearch,
} from '../ai/companyResearch'
import { SetContactPhotoFromFile } from '../handlers/contactHandler'
import { IMAGE_PICK_EXTENSIONS } from '../../shared/imageAsset'
import {
    StartInterview,
    SendInterviewMessage,
    EditInterview,
    SyncInterviewForm,
    StopInterview,
    GetOpenInterview,
    FinishInterview,
    DeleteInterview,
    PurgeInterviews,
    INTERVIEW_PURGE_DAYS,
} from '../ai/interview'
import {
    deleteChatTranscript,
    purgeChatTranscripts,
    readChatReview,
    readChatTranscript,
    writeChatReview,
} from '../ai/chatTranscripts'
import { SendResumeChatMessage, StartResumeChat, StopResumeChat } from '../ai/resumeChat'
import { CreateResumeBuild } from '../ai/resumeBuild'
import { SendQuestionChatMessage, StartQuestionChat, StopQuestionChat } from '../ai/questionChat'
import { setAiTraceSink } from '../ai/aiTrace'
import { ParseListingUrlUsingAi } from '../ai/listingParse'
import { ListAiProviders } from '../ai/providers'
import { CancelAiSignIn, FinishAiSignIn, SendAiSignInCode, StartAiSignIn } from '../ai/signIn'
import { dataHandlers, safeError, type DataChannel, type Handler } from './channels'
import { checkParams } from './params'
import { DocumentAbsolutePath, DocumentClosed, ReadPdf } from '../documents/documentFiles'
import { GetResumeFolder } from '../documents/documentRoots'
import { ProposeResumeFolder } from '../documents/resumeFolders'
import { TakeHistoryNotice } from '../documents/history'
import { PrepareDragPdf, SavePdfAs, StartPdfDrag } from '../documents/pdfExport'
import { onLinkedPdfChange, releaseLinkedPdf, watchLinkedPdf } from '../documents/linkedPdfWatcher'
import {
    ApplicationFilePath,
    LinkApplicationFile,
    ReadApplicationPdf,
} from '../handlers/applicationDocumentHandler'
import { AppError } from '../handlers/shared'
import { encodeWireMessage } from '../../i18n/wire'
import { t, uiLocale } from '../../i18n'
import { LANGUAGE_CHANNEL } from '../../shared/language'
import { OpenCalendarFile, SaveCalendarFile } from '../handlers/calendarHandler'
import { SaveDataExport } from '../export/dataExport'
import { SaveWorkSearchReport } from '../report/workSearchReport'
import { SaveBugReport } from '../bugReport'
import { SaveBackup } from '../backup/backupFile'
import { DiscardBackup, OpenBackup, RestoreBackup } from '../backup/restore'
import { ReadRenderedPdf } from '../render/renderDocument'
import { AddFontFile, FONT_FILE_EXTENSIONS } from '../render/fonts'
import {
    AddSignatureFile,
    RemoveSavedSignature,
    SavedSignatures,
    SaveSignature,
} from '../documents/signature'
import { SIGNATURE_EXTENSIONS } from '../../shared/signature'
import {
    DiscardDocumentImport,
    ExportDocumentAs,
    InstallDocumentPackage,
    OpenDocumentPackage,
} from '../documents/documentPackages'
import { CommitImport, PreviewImport } from '../import/applicationImport'
import { CloseImport } from '../import/session'
import { ReadImportListings, StopImportListings } from '../import/listingReads'
import { OpenImportBytes, OpenImportFile } from '../import/table'
import { RewriteImportRows, StopImportRewrite, SuggestImportMapping } from '../ai/importAssist'
import { IMPORT_EXTENSIONS } from '../../shared/applicationImport'
import { RESUME_IMPORT_EXTENSIONS } from '../../shared/resumeImport'
import { ReadResumeFile } from '../import/resumeFile'
import { ReadResumeWithAi, StopResumeRead } from '../ai/resumeImport'
import { AnswerClaimQuestions, CheckClaims, StopClaimCheck } from '../ai/claimCheck'
import { IsRestartNeeded } from '../app/restartWatch'
import {
    CheckForUpdates,
    GetUpdatePreview,
    GetUpdateState,
    InstallUpdate,
    SetUpdatePreview,
} from '../app/autoUpdate'
import { GetBrowserConnections, SetBrowserConnection } from '../app/browserConnections'
import { GetCommandLine, SetCommandLine } from '../app/commandLine'
import { GetSafariExtension, OpenSafariExtensionSettings } from '../app/safariExtension'
import { emit, openLogWindow } from '../app/window'
import { GetLogs, OpenLogFolder } from '../logging/logStore'
import { captureErrorParts, captureException } from '../telemetry/telemetry'
import { applyCpuThrottle, getDevThrottle, replyDelay, setDevThrottle } from '../app/devThrottle'

// Registers a handler that only ever rejects the renderer's invoke() promise
// with a safe message (see safeError), and only runs it on arguments that fit
// the channel's signature (params.ts). `channel` is constrained to IpcContract
// and `handler` to that channel's signature, so a typo'd channel or a handler
// with mismatched args/return is a compile error rather than a runtime "no
// handler registered".
//
// Handlers know nothing about electron, so they can be called directly from a
// test; wrap() is the only thing that knows an ipcMain.handle callback leads
// with an event, and it drops it here.
function wrap<K extends keyof IpcContract>(channel: K, handler: Handler<K>) {
    ipcMain.handle(channel, async (_event, ...args) => {
        // Delayed after the handler, so slow replies can arrive out of order but writes never do.
        try {
            checkParams(channel, args)
            const result = await handler(...(args as Parameters<IpcContract[K]>))
            await replyDelay(channel)
            return result
        } catch (err) {
            await replyDelay(channel)
            // An AppError is a refusal the user sees; anything else is a bug.
            if (!(err instanceof AppError)) captureException(err, 'ipc')
            throw wireError(channel, safeError(channel, err))
        }
    })
}

// The renderer translates (docs/i18n.md), so what crosses is the message's key, not its text.
function wireError(channel: string, safe: Error) {
    const message =
        safe instanceof AppError
            ? safe.toMessage()
            : { key: 'errors.common.channelFailed' as const, params: { channel } }
    return Object.assign(new Error(encodeWireMessage(message), { cause: safe.cause }), {
        name: safe.name,
    })
}

// Takes a getter rather than the window itself: at registerIpc() time
// (main.ts's bootstrap, before createWindow()) there is no window yet, and
// the renderer can toggle theme any time the window is alive.
export function registerIpc(getWindow: () => BrowserWindow | null) {
    // Outside the contract, whose channels are all async: preload waits on this one (shared/language.ts)
    ipcMain.on(LANGUAGE_CHANNEL, (event) => {
        event.returnValue = uiLocale()
    })

    // The dialog is the one part of an image pick that needs electron, so it
    // stays here and the handlers take an already-chosen path. That also keeps
    // the file picker out of the renderer's reach entirely: the path is never
    // something a renderer message supplied. Null when the user cancels.
    async function pickPath(options: Electron.OpenDialogOptions) {
        // With a parent window the dialog is sheet/modal; without one (only
        // possible on macOS, where the app outlives its last window) it is
        // free-floating, which is the right fallback rather than no dialog.
        const window = getWindow()
        const { canceled, filePaths } = window
            ? await dialog.showOpenDialog(window, options)
            : await dialog.showOpenDialog(options)
        return canceled || !filePaths[0] ? null : filePaths[0]
    }

    // A PickSavePath for the module: it chooses where the dialog starts, this keeps the rest.
    function pickSavePath(options: Omit<Electron.SaveDialogOptions, 'defaultPath'>) {
        return async (defaultPath: string) => {
            const window = getWindow()
            const all = { ...options, defaultPath }
            const { canceled, filePath } = window
                ? await dialog.showSaveDialog(window, all)
                : await dialog.showSaveDialog(all)
            return canceled || !filePath ? null : filePath
        }
    }

    function pickImageFile(title: string) {
        return pickPath({
            title,
            properties: ['openFile'],
            filters: [
                { name: t('dialogs.filters.images'), extensions: [...IMAGE_PICK_EXTENSIONS] },
            ],
        })
    }

    for (const channel of Object.keys(dataHandlers) as DataChannel[]) {
        wrap(channel, dataHandlers[channel] as Handler<typeof channel>)
    }

    // The Logo modal's drafts live in this window's main process, so the CLI has no use for them.
    wrap('company:draftLogoFromSite', DraftCompanyLogoFromSite)
    wrap('company:pickLogo', async (id) => {
        const path = await pickImageFile(t('dialogs.pick.logo'))
        return path ? DraftCompanyLogoFromFile(id, path) : null
    })
    wrap('company:dropLogo', DraftCompanyLogoFromBytes)
    wrap('company:saveLogo', SaveCompanyLogo)
    wrap('contact:pickPhoto', async (id) => {
        const path = await pickImageFile(t('dialogs.pick.photo'))
        return path ? SetContactPhotoFromFile(id, path) : null
    })

    // Like the image picks, the folder comes from the dialog, never a renderer message.
    wrap('documents:pickFolder', async (role) => {
        const folder = await pickPath({
            title: t(
                role === 'primary'
                    ? 'dialogs.pick.primaryResumeFolder'
                    : 'dialogs.pick.resumeFolder',
            ),
            properties: ['openDirectory', 'createDirectory'],
        })
        return folder ? ProposeResumeFolder(folder, role) : { status: 'cancelled' as const }
    })
    wrap('documents:readRenderedPdf', ReadRenderedPdf)
    wrap('documents:closed', DocumentClosed)
    wrap('documents:historyNotice', () => Promise.resolve(TakeHistoryNotice()))

    // Exports (sc-259): the saved file's PDF, never the buffer.
    wrap('documents:savePdfAs', (relative, trackerId) =>
        SavePdfAs(
            relative,
            trackerId,
            pickSavePath({
                title: t('dialogs.pick.savePdf'),
                filters: [{ name: t('dialogs.filters.pdf'), extensions: ['pdf'] }],
            }),
        ),
    )
    // macOS refuses a drag without an icon: a PDF's, looked up on the first prepare.
    let dragIcon: NativeImage | null = null
    wrap('documents:prepareDrag', async (relative, trackerId) => {
        const { name, file } = await PrepareDragPdf(relative, trackerId)
        if (!dragIcon || dragIcon.isEmpty())
            dragIcon = await app.getFileIcon(file).catch(() => null)
        return name
    })
    wrap('documents:startDrag', (relative, trackerId) =>
        StartPdfDrag(relative, trackerId, (file) => {
            const window = getWindow()
            if (!window || !dragIcon || dragIcon.isEmpty())
                throw new AppError('errors.ipc.ipc.dragFailed')
            window.webContents.startDrag({ file, icon: dragIcon })
        }),
    )

    // Linked files: the path only ever comes from the dialog.
    function pickLinkedFile(title: string) {
        return pickPath({
            title,
            properties: ['openFile'],
            filters: [
                {
                    name: t('dialogs.filters.documents'),
                    extensions: ['pdf', 'docx', 'doc', 'md', 'odt', 'rtf', 'txt'],
                },
                { name: t('dialogs.filters.allFiles'), extensions: ['*'] },
            ],
        })
    }
    wrap('applicationDocument:linkFile', async (trackerId, kind) => {
        const path = await pickLinkedFile(
            t(kind === 'resume' ? 'dialogs.pick.attachResume' : 'dialogs.pick.attachCoverLetter'),
        )
        return path ? LinkApplicationFile(trackerId, kind, path) : null
    })
    wrap('applicationDocument:openFile', async (id) => {
        const error = await shell.openPath(await ApplicationFilePath(id))
        // The OS's own reason, in its language
        if (error) throw new AppError('errors.ipc.ipc.openFileFailed', { error })
    })
    // openPath resolves to an error message, empty when something opened the file.
    wrap('calendar:openIcs', (statusId) =>
        OpenCalendarFile(
            statusId,
            async (file) => !(await shell.openPath(file)),
            pickSavePath({
                title: t('dialogs.pick.saveCalendarEvent'),
                filters: [{ name: t('dialogs.filters.calendarEvent'), extensions: ['ics'] }],
            }),
        ),
    )
    wrap('calendar:saveIcs', (statusIds) =>
        SaveCalendarFile(
            statusIds,
            pickSavePath({
                title: t('dialogs.pick.exportEvents'),
                filters: [{ name: t('dialogs.filters.calendarFile'), extensions: ['ics'] }],
            }),
        ),
    )
    wrap('report:saveWorkSearch', (jobSearchId, range) =>
        SaveWorkSearchReport(
            jobSearchId,
            range,
            pickSavePath({
                title: t('dialogs.pick.saveWorkSearchReport'),
                filters: [{ name: t('dialogs.filters.pdf'), extensions: ['pdf'] }],
            }),
        ),
    )
    wrap('bugReport:save', () =>
        SaveBugReport(
            pickSavePath({
                title: t('dialogs.pick.saveBugReport'),
                filters: [{ name: t('dialogs.filters.zip'), extensions: ['zip'] }],
            }),
        ),
    )
    wrap('logs:openFolder', () => OpenLogFolder((folder) => shell.openPath(folder)))
    wrap('export:save', (options) =>
        SaveDataExport(
            options,
            (defaultPath) =>
                pickPath({
                    title: t('dialogs.pick.exportFolder'),
                    defaultPath,
                    properties: ['openDirectory', 'createDirectory'],
                }),
            pickSavePath({
                title: t('dialogs.pick.exportWorkbook'),
                filters: [{ name: t('dialogs.filters.workbook'), extensions: ['xlsx'] }],
            }),
        ),
    )
    wrap('backup:save', () =>
        SaveBackup(
            pickSavePath({
                title: t('dialogs.pick.saveBackup'),
                filters: [{ name: t('dialogs.filters.zip'), extensions: ['zip'] }],
            }),
        ),
    )
    wrap('backup:openFile', async () => {
        const path = await pickPath({
            title: t('dialogs.pick.openBackup'),
            properties: ['openFile'],
            filters: [{ name: t('dialogs.filters.backups'), extensions: ['zip', 'db'] }],
        })
        return path ? OpenBackup(path) : null
    })
    wrap('backup:restore', (token) => RestoreBackup(token, () => app.quit()))
    wrap('backup:discard', DiscardBackup)
    wrap('applicationDocument:showFile', async (id) => {
        shell.showItemInFolder(await ApplicationFilePath(id))
    })
    wrap('applicationDocument:readPdf', ReadApplicationPdf)
    // Like readPdf, the path is the link's, never the renderer's (sc-323).
    onLinkedPdfChange((id) => emit('applicationDocument:pdfChanged', id))
    wrap('applicationDocument:watchPdf', async (id) =>
        watchLinkedPdf(id, await ApplicationFilePath(id)),
    )
    wrap('applicationDocument:unwatchPdf', (id) => Promise.resolve(releaseLinkedPdf(id)))
    wrap('documents:readPdf', ReadPdf)
    wrap('documents:showInFolder', async (relative) => {
        shell.showItemInFolder(await DocumentAbsolutePath(relative))
    })

    // Like the spreadsheet import, the package path comes from the dialog and the renderer gets a token.
    wrap('documents:openPackage', async () => {
        const path = await pickPath({
            title: t('dialogs.pick.importTemplate'),
            properties: ['openFile'],
            filters: [{ name: t('dialogs.filters.templates'), extensions: ['zip'] }],
        })
        return path ? OpenDocumentPackage(path) : null
    })
    wrap('documents:addFont', async () => {
        const path = await pickPath({
            title: t('dialogs.pick.addFont'),
            properties: ['openFile'],
            filters: [{ name: t('dialogs.filters.fonts'), extensions: [...FONT_FILE_EXTENSIONS] }],
        })
        return path ? AddFontFile(path) : null
    })
    wrap('documents:pickSignature', async (relative) => {
        const path = await pickPath({
            title: t('dialogs.pick.signature'),
            properties: ['openFile'],
            filters: [{ name: t('dialogs.filters.images'), extensions: [...SIGNATURE_EXTENSIONS] }],
        })
        return path ? AddSignatureFile(relative, path) : null
    })
    wrap('documents:saveSignature', SaveSignature)
    wrap('documents:savedSignatures', SavedSignatures)
    wrap('documents:removeSignature', RemoveSavedSignature)
    wrap('documents:installPackage', InstallDocumentPackage)
    wrap('documents:discardPackage', DiscardDocumentImport)
    wrap('documents:export', (relative, includeLicensedFonts) =>
        ExportDocumentAs(
            relative,
            includeLicensedFonts,
            pickSavePath({
                title: t('dialogs.pick.exportDocument'),
                filters: [{ name: t('dialogs.filters.templates'), extensions: ['zip'] }],
            }),
        ),
    )

    // The path comes from the dialog and stays in main; the renderer gets a token.
    wrap('import:openFile', async () => {
        const path = await pickPath({
            title: t('dialogs.pick.importApplications'),
            properties: ['openFile'],
            filters: [
                { name: t('dialogs.filters.spreadsheets'), extensions: [...IMPORT_EXTENSIONS] },
            ],
        })
        return path ? OpenImportFile(path) : null
    })
    wrap('import:openDropped', (name, bytes) => Promise.resolve(OpenImportBytes(name, bytes)))
    wrap('import:preview', PreviewImport)
    wrap('import:commit', CommitImport)
    wrap('import:discard', CloseImport)
    wrap('import:suggestMapping', SuggestImportMapping)
    wrap('import:rewriteRows', (token, choices) =>
        RewriteImportRows(token, choices, (progress) => emit('import:rewriteProgress', progress)),
    )
    wrap('import:stopRewrite', StopImportRewrite)
    wrap('import:readListings', (token, choices) =>
        ReadImportListings(token, choices, (progress) => emit('import:listingsProgress', progress)),
    )
    wrap('import:stopListings', StopImportListings)

    // Starts in the resume folder, so the app's own resumes are one click away.
    wrap('resumeImport:openFile', async () => {
        const path = await pickPath({
            title: t('dialogs.pick.importResume'),
            defaultPath: await GetResumeFolder().catch(() => undefined),
            properties: ['openFile'],
            filters: [
                { name: t('dialogs.filters.resumes'), extensions: [...RESUME_IMPORT_EXTENSIONS] },
            ],
        })
        return path ? ReadResumeFile(path) : null
    })
    wrap('resumeImport:read', ReadResumeWithAi)
    wrap('resumeImport:stop', StopResumeRead)
    wrap('claimCheck:check', CheckClaims)
    wrap('claimCheck:answer', AnswerClaimQuestions)
    wrap('claimCheck:stop', StopClaimCheck)

    //AI
    wrap('ai:providers', ListAiProviders)
    wrap('ai:startSignIn', StartAiSignIn)
    wrap('ai:finishSignIn', FinishAiSignIn)
    wrap('ai:sendSignInCode', SendAiSignInCode)
    wrap('ai:cancelSignIn', CancelAiSignIn)
    wrap('ai:startInterview', (sessionId, options) =>
        StartInterview(sessionId, options, (event) => emit('ai:interviewEvent', event)),
    )
    wrap('ai:sendInterviewMessage', SendInterviewMessage)
    wrap('ai:editInterview', EditInterview)
    wrap('ai:syncInterviewForm', SyncInterviewForm)
    wrap('ai:stopInterview', StopInterview)
    wrap('ai:openInterview', GetOpenInterview)
    wrap('ai:finishInterview', FinishInterview)
    wrap('ai:deleteInterview', DeleteInterview)
    wrap(
        'ai:purgeConversations',
        async () => (await PurgeInterviews()) + (await purgeChatTranscripts(INTERVIEW_PURGE_DAYS)),
    )
    wrap('ai:startResumeChat', (sessionId, options) =>
        StartResumeChat(sessionId, options, (event) => emit('ai:resumeChatEvent', event)),
    )
    wrap('ai:sendResumeChatMessage', SendResumeChatMessage)
    wrap('ai:stopResumeChat', StopResumeChat)
    wrap('ai:createResumeBuild', CreateResumeBuild)
    wrap('ai:startQuestionChat', (sessionId, options) =>
        StartQuestionChat(sessionId, options, (event) => emit('ai:questionChatEvent', event)),
    )
    wrap('ai:sendQuestionChatMessage', SendQuestionChatMessage)
    wrap('ai:stopQuestionChat', StopQuestionChat)
    wrap('ai:chatTranscript', readChatTranscript)
    wrap('ai:deleteChatTranscript', deleteChatTranscript)
    wrap('ai:chatReview', readChatReview)
    wrap('ai:saveChatReview', writeChatReview)
    wrap('jobListing:parseUrlWithAi', ParseListingUrlUsingAi)
    wrap('ai:researchCompanies', (companyIds) =>
        ResearchCompanies(companyIds, (jobs) => emit('ai:researchJobsChanged', jobs)),
    )
    wrap('ai:researchJobs', GetResearchJobs)
    wrap('ai:removeResearchJob', RemoveResearchJob)
    wrap('company:saveResearch', SaveResearch)

    //Window
    wrap('window:setTitleBarOverlay', (colors) => {
        // Windows/Linux only; macOS draws its own traffic lights
        if (process.platform !== 'darwin') getWindow()?.setTitleBarOverlay(colors)
        return Promise.resolve()
    })
    wrap('window:isFullScreen', () => Promise.resolve(getWindow()?.isFullScreen() ?? false))
    wrap('app:restartNeeded', IsRestartNeeded)
    wrap('app:updateState', GetUpdateState)
    wrap('app:checkForUpdates', CheckForUpdates)
    wrap('app:installUpdate', InstallUpdate)
    wrap('app:commandLine', GetCommandLine)
    wrap('app:setCommandLine', SetCommandLine)
    wrap('app:browserConnections', GetBrowserConnections)
    wrap('app:setBrowserConnection', SetBrowserConnection)
    wrap('app:safariExtension', GetSafariExtension)
    wrap('app:openSafariExtensionSettings', OpenSafariExtensionSettings)
    wrap('dev:logs', GetLogs)
    wrap('dev:openLogWindow', () => {
        openLogWindow()
        return Promise.resolve()
    })
    wrap('dev:throttle', () => Promise.resolve(getDevThrottle()))
    wrap('dev:setThrottle', async (next) => {
        const kept = setDevThrottle(next)
        const window = getWindow()
        if (!window || window.isDestroyed()) return kept
        try {
            await applyCpuThrottle(window.webContents)
        } catch (err) {
            // Back off so the switch doesn't claim a throttle that isn't running.
            setDevThrottle({ ...kept, cpu: { ...kept.cpu, on: false } })
            throw new AppError('errors.ipc.ipc.throttleFailed', {
                error: err instanceof Error ? err.message : String(err),
            })
        }
        return kept
    })
    wrap('dev:setAiTrace', (on) => {
        setAiTraceSink(on ? (event) => emit('dev:aiTrace', event) : null)
        return Promise.resolve()
    })
    wrap('dev:updatePreview', GetUpdatePreview)
    wrap('dev:setUpdatePreview', SetUpdatePreview)

    wrap('telemetry:captureError', (error, origin) => {
        captureErrorParts(error, origin)
        return Promise.resolve()
    })

    wrap('spellcheck:addWord', (word) => {
        if (!/^\S{1,100}$/.test(word)) {
            throw new AppError('errors.ipc.ipc.notAWord')
        }
        getWindow()?.webContents.session.addWordToSpellCheckerDictionary(word)
        return Promise.resolve()
    })
}
