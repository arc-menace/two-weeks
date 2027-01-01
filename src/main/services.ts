// The main-process services in their startup order, from one set of paths. main.ts
// passes the app's (main/app/paths.ts); a test passes a temp folder's.
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { initDb } from '../db'
import { newestVersion, startClock } from '../db/startClock'
import type { DocumentChange } from '../shared/documents'
import { initAbout } from './about'
import { createTranscripts, installTranscripts } from './ai/interviewTranscripts'
import { initChatTranscripts } from './ai/chatTranscripts'
import { initPrompts } from './ai/prompts'
import { initResearchJobsFile } from './ai/researchJobsFile'
import { createBackups, installBackups } from './backup/backupState'
import { migrateWithBackup, refuseNewerDatabase } from './backup/migrationBackup'
import { applyPendingRestore } from './backup/restore'
import { initSec } from './company/registries'
import { initSourceSwitch } from './company/sourceSwitch'
import { initDeviceId, readOrCreateDeviceId } from './device'
import { initAttachments } from './documents/attachments'
import { initDocumentPackages } from './documents/documentPackages'
import { createDocumentStore, installDocumentStore } from './documents/documentStoreState'
import { createHistory, installHistory } from './documents/history'
import { initPdfExport } from './documents/pdfExport'
import { initCalendarFiles } from './handlers/calendarHandler'
import { initUserAgent } from './http'
import { initImageStore } from './images/imageStore'
import { initRenderService } from './render/renderDocument'
import { initRenderTools } from './render/tools'
import { initDataExport } from './export/dataExport'
import { initWorkSearchReport } from './report/workSearchReport'
import { initActiveMonth } from './telemetry/activeMonth'

export type ServicePaths = {
    deviceFile: string
    /** The last month 'active-this-month' was sent. */
    activeMonthFile: string
    dbFile: string
    migrationsFolder: string
    imageDir: string
    cacheDir: string
    /** The published sources switch's cache; null leaves every source on, as dev does. */
    sourceSwitchFile: string | null
    promptsFolder: string
    interviewsDir: string
    chatsDir: string
    /** Company research's job list, kept across restarts. */
    researchJobsFile: string
    attachmentsDir: string
    /** The automatic database copies (sc-141). */
    backupsFolder: string
    /** A picked backup, unpacked until the next start puts it in place. */
    restoreFolder: string
    /** Names the app version that last opened the database. */
    appVersionFile: string
    licenseFile: string
    noticesFiles: string[]
    renderToolsFolder: string
    renderCacheFolder: string
    typstTemplatesFolder: string
    historyFolder: string
    defaultResumeFolder: string
    /** userData, which no resume folder may sit inside. */
    dataFolder: string
    documentImportsFolder: string
    pdfExportsFolder: string
    pdfExportSettingsFile: string
    /** The OS Documents folder, where "Save PDF as…" starts the first time. */
    documentsFolder: string
    /** The OS Downloads folder, where an .ics save starts. */
    downloadsFolder: string
    /** Temp, for the .ics files handed to the calendar app. */
    calendarFilesFolder: string
    /** Temp, where a work search report is built before it is saved. */
    reportsFolder: string
}

/** The app version, and the electron calls and pushes the services reach as callbacks (docs/structure.md, Process split). */
export type ServiceOptions = {
    version: string
    trash: (absolutePath: string) => Promise<void>
    /** A restore failed at this start, and the data is as it was before it. */
    onRestoreUndone?: (reason: Error) => void
    onHistoryReset?: () => void
    onDocumentChanges?: (changes: DocumentChange[]) => void
}

/** Opens and migrates the database, then points every other service at its folder. */
export async function createServices(paths: ServicePaths, options: ServiceOptions) {
    // A new profile's folder may not exist yet, and libsql won't make it.
    mkdirSync(path.dirname(paths.dbFile), { recursive: true })
    const backups = createBackups({
        version: options.version,
        dbFile: paths.dbFile,
        migrationsFolder: paths.migrationsFolder,
        backupsFolder: paths.backupsFolder,
        restoreFolder: paths.restoreFolder,
        appVersionFile: paths.appVersionFile,
        folders: {
            images: paths.imageDir,
            attachments: paths.attachmentsDir,
            interviews: paths.interviewsDir,
            chats: paths.chatsDir,
        },
        downloadsFolder: paths.downloadsFolder,
    })
    installBackups(backups)
    refuseNewerDatabase()
    // Before the database opens, since it may replace the file.
    const undone = await applyPendingRestore()
    if (undone) options.onRestoreUndone?.(undone)
    initDb(`file:${paths.dbFile}`)
    console.log('[startup] database opened')
    await migrateWithBackup()
    // After the migrations, so a damaged device file can take its id back from the newest stamp.
    const deviceId = await readOrCreateDeviceId(
        paths.deviceFile,
        async () => (await newestVersion())?.device ?? null,
    )
    initDeviceId(deviceId)
    // Before any write: every stamp comes from it, starting after the newest one saved.
    await startClock(deviceId)
    // None of the rest reads another's state at init, so their order is free; all precede main.ts's seeding.
    initImageStore(paths.imageDir)
    initUserAgent(options.version)
    initActiveMonth(paths.activeMonthFile)
    initSec(paths.cacheDir)
    if (paths.sourceSwitchFile) initSourceSwitch(paths.sourceSwitchFile, options.version)
    initPrompts(paths.promptsFolder)
    const transcripts = createTranscripts(paths.interviewsDir)
    installTranscripts(transcripts)
    initChatTranscripts(paths.chatsDir)
    initResearchJobsFile(paths.researchJobsFile)
    initAttachments(paths.attachmentsDir)
    initAbout({
        version: options.version,
        licenseFile: paths.licenseFile,
        noticesFiles: paths.noticesFiles,
    })
    initRenderTools(paths.renderToolsFolder)
    const history = createHistory({ root: paths.historyFolder, onReset: options.onHistoryReset })
    installHistory(history)
    const documentStore = createDocumentStore({
        defaultFolder: paths.defaultResumeFolder,
        dataFolder: paths.dataFolder,
        startersFolder: path.join(paths.typstTemplatesFolder, 'starters'),
        trash: options.trash,
        onChanges: options.onDocumentChanges,
    })
    installDocumentStore(documentStore)
    initRenderService({
        cacheFolder: paths.renderCacheFolder,
        templateFolder: paths.typstTemplatesFolder,
    })
    await initDocumentPackages({ stagingFolder: paths.documentImportsFolder })
    initPdfExport({
        copiesFolder: paths.pdfExportsFolder,
        settingsFile: paths.pdfExportSettingsFile,
        documentsFolder: paths.documentsFolder,
    })
    initCalendarFiles({
        openFolder: paths.calendarFilesFolder,
        downloadsFolder: paths.downloadsFolder,
    })
    initDataExport({ downloadsFolder: paths.downloadsFolder })
    initWorkSearchReport({
        templateFolder: paths.typstTemplatesFolder,
        workFolder: paths.reportsFolder,
        downloadsFolder: paths.downloadsFolder,
    })
    console.log('[startup] services ready')
    return { backups, history, documentStore, transcripts }
}
