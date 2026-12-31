// Every path main resolves, packaged vs dev. The modules below take these as
// arguments so they stay free of electron.
import { app } from 'electron'
import path from 'node:path'
import { packagedLogFile, userDataOverride } from '../../rpc/paths'
import { appIconName, buildChannelFor } from '../../shared/buildChannel'
import type { ServicePaths } from '../services'

/** A folder shipped outside the asar via `extraResource` in config/forge.config.ts,
 *  or the repo root's copy in dev. */
function resource(name: string) {
    return app.isPackaged
        ? path.join(process.resourcesPath, name)
        : path.join(app.getAppPath(), name)
}

/** Generated SQL in ./drizzle at the repo root. */
export function migrationsFolder() {
    return resource('drizzle')
}

/** Agent instructions in ./prompts. */
export function promptsFolder() {
    return resource('prompts')
}

/** The pandoc templates and Lua filter that style resumes. */
export function typstTemplatesFolder() {
    return resource('typst-templates')
}

export function licenseFile() {
    return resource('LICENSE')
}

/** The hand-kept pandoc/typst notices, then the npm ones scripts/generate-notices.ts writes, then
 *  those of the Node inside the shipped CLI, which only a packaged app carries. */
export function noticesFiles() {
    return [
        resource('THIRD_PARTY_NOTICES.txt'),
        app.isPackaged
            ? resource('npm-notices.txt')
            : path.join(app.getAppPath(), '.generated', 'npm-notices.txt'),
        ...(app.isPackaged ? [resource('node-notices.txt')] : []),
    ]
}

/** Bundled pandoc and typst. Packaging copies only the target's vendor/<platform>-<arch>/
 *  (see config/forge.config.ts); dev runs whatever `npm run tools:fetch` put there. */
export function renderToolsFolder() {
    return app.isPackaged
        ? path.join(process.resourcesPath, 'vendor')
        : path.join(app.getAppPath(), 'vendor', `${process.platform}-${process.arch}`)
}

export function renderCacheFolder() {
    return path.join(app.getPath('userData'), 'render-cache')
}

/** Named PDF copies a drag hands out (sc-259), and the last export folder. */
export function pdfExportsFolder() {
    return path.join(app.getPath('userData'), 'pdf-exports')
}

export function pdfExportSettingsFile() {
    return path.join(app.getPath('userData'), 'pdf-export.json')
}

/** This install's id (sc-336). Per profile, so a TWOWEEKS_USER_DATA run is a device of its own. */
export function deviceFile() {
    return path.join(app.getPath('userData'), 'device.json')
}

/** The last month the monthly usage event was sent (see telemetry/activeMonth.ts). */
export function activeMonthFile() {
    return path.join(app.getPath('userData'), 'active-month.json')
}

/** The resume folder's version history, one gitdir per folder (sc-155). */
export function historyFolder() {
    return path.join(app.getPath('userData'), 'history')
}

/** Template packages waiting for the user's yes; emptied each launch. */
export function documentImportsFolder() {
    return path.join(app.getPath('userData'), 'template-imports')
}

/** Where resumes go until the user picks a folder. Dev keeps its own so test files stay apart,
 *  and a TWOWEEKS_USER_DATA profile keeps everything inside that folder. */
export function defaultResumeFolder() {
    if (userDataOverride()) return path.join(app.getPath('userData'), 'Documents')
    return path.join(app.getPath('documents'), resumeFolderName())
}

function resumeFolderName() {
    return app.isPackaged ? 'two weeks' : 'two weeks Dev'
}

/** Linux windows don't take their icon from the package. macOS and Windows do,
 *  but Windows dev runs the stock electron.exe (macOS dev is patched by dev-app-icon). */
export function windowIcon() {
    const icon = appIconName(buildChannelFor(app.getVersion(), app.isPackaged))
    if (process.platform === 'win32' && !app.isPackaged)
        return path.join(app.getAppPath(), 'assets', 'app-icon', `${icon}.ico`)
    if (process.platform !== 'linux') return undefined
    return app.isPackaged
        ? path.join(process.resourcesPath, `${icon}.png`)
        : path.join(app.getAppPath(), 'assets', 'app-icon', `${icon}.png`)
}

/** Cached images: company logos and contact photos. */
export function imageDir() {
    return path.join(app.getPath('userData'), 'images')
}

/** Attached files (sc-335); not `documents`, which is a TWOWEEKS_USER_DATA profile's resume folder. */
export function attachmentsDir() {
    return path.join(app.getPath('userData'), 'attachments')
}

/** Automatic copies of the database, from before a migration or a restore (sc-141). */
export function backupsFolder() {
    return path.join(app.getPath('userData'), 'backups')
}

/** A backup picked for a restore, unpacked until the next start puts it in place. */
export function restoreFolder() {
    return path.join(app.getPath('userData'), 'restore')
}

/** The app version that last opened the database, for naming its backups. */
export function appVersionFile() {
    return path.join(app.getPath('userData'), 'app-version')
}

/** AI interview transcripts, one file each (see interviewTranscripts.ts). Beside images, for the same reasons. */
export function interviewsDir() {
    return path.join(app.getPath('userData'), 'interviews')
}

/** The resume and question chats, one file each (see chatTranscripts.ts). */
export function chatsDir() {
    return path.join(app.getPath('userData'), 'chats')
}

/** Company research's queue and unsaved proposals (see researchJobsFile.ts). */
export function researchJobsFile() {
    return path.join(app.getPath('userData'), 'research-jobs.json')
}

/** SEC's ticker table, kept between launches (see registries.ts). */
/** Downloaded copies that can be fetched again: the SEC ticker table, the sources switch. */
export function cacheDir() {
    return path.join(app.getPath('userData'), 'cache')
}

/** main.log: main's console and the window's. Dev puts it in the repo's gitignored logs/
 *  beside dev-headless.log so `tail -f logs/main.log` works; elsewhere it lives with the profile. */
export function logFile() {
    return app.isPackaged || userDataOverride()
        ? packagedLogFile(app.getPath('userData'))
        : path.join(app.getAppPath(), 'logs', 'main.log')
}

/** Everything createServices() opens, for this run. */
export function servicePaths(): ServicePaths {
    return {
        deviceFile: deviceFile(),
        activeMonthFile: activeMonthFile(),
        dbFile: dbFile(),
        migrationsFolder: migrationsFolder(),
        imageDir: imageDir(),
        cacheDir: cacheDir(),
        // Dev leaves every source on rather than following the published switch.
        sourceSwitchFile: app.isPackaged ? path.join(cacheDir(), 'sources.json') : null,
        promptsFolder: promptsFolder(),
        interviewsDir: interviewsDir(),
        chatsDir: chatsDir(),
        researchJobsFile: researchJobsFile(),
        attachmentsDir: attachmentsDir(),
        backupsFolder: backupsFolder(),
        restoreFolder: restoreFolder(),
        appVersionFile: appVersionFile(),
        licenseFile: licenseFile(),
        noticesFiles: noticesFiles(),
        renderToolsFolder: renderToolsFolder(),
        renderCacheFolder: renderCacheFolder(),
        typstTemplatesFolder: typstTemplatesFolder(),
        historyFolder: historyFolder(),
        defaultResumeFolder: defaultResumeFolder(),
        dataFolder: app.getPath('userData'),
        documentImportsFolder: documentImportsFolder(),
        pdfExportsFolder: pdfExportsFolder(),
        pdfExportSettingsFile: pdfExportSettingsFile(),
        documentsFolder: app.getPath('documents'),
        downloadsFolder: app.getPath('downloads'),
        calendarFilesFolder: path.join(app.getPath('temp'), 'two weeks calendar'),
        reportsFolder: path.join(app.getPath('temp'), 'two weeks reports'),
    }
}

/** In userData for every profile; dev's is profiles/demo/, where drizzle-kit looks by default. */
export function dbFile() {
    return path.join(app.getPath('userData'), 'two-weeks.db')
}
