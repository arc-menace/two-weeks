// Electron entry: process setup, the electron steps around createServices() and
// app lifecycle. Paths, the window, the CLI side and background work live in main/app/.
import { app, BrowserWindow, Menu, dialog, protocol, shell } from 'electron'
import started from 'electron-squirrel-startup'
import path from 'node:path'
import { closeDb } from './db'
import { seedDemoData, seedIfEmpty } from './db/seed'
import { seedMarketingData } from './db/seed/marketing'
import {
    DEMO_PROFILE,
    devProfileDir,
    userDataOverride as userDataOverrideFromEnv,
} from './rpc/paths'
import { startedByCli, withoutCliStart } from './rpc/protocol'
import { registerIpc } from './main/ipc/ipc'
import { createServices } from './main/services'
import { MigrationFailedError, NewerDatabaseError } from './main/backup/migrationBackup'
import { cancelRestore, RestoreFailedError, settleRestore } from './main/backup/restore'
import { stopAllRenders } from './main/render/renderDocument'
import { shutdownAi } from './main/ai/aiTask'
import { stopAllConversations } from './main/ai/aiConversation'
import { RestoreResearchJobs } from './main/ai/companyResearch'
import { chatTranscriptsSettled } from './main/ai/chatTranscripts'
import { transcriptsSettled } from './main/ai/interviewTranscripts'
import { researchJobsSettled } from './main/ai/researchJobsFile'
import { flushSec } from './main/company/registries'
import { aiSessionsClosed } from './main/ai/providers'
import { cancelAllListingReads } from './main/listing/parseListing'
import { AddLaterDefaultStatuses } from './main/handlers/applicationStatusOptionHandler'
import { createSingletonRows, GetDeviceSettings } from './main/handlers/userHandler'
import { WatchResumeFolder } from './main/documents/resumeFolders'
import { DiscardExampleDocuments } from './main/documents/tourExample'
import { flushHistory, hasPendingHistory } from './main/documents/history'
import { handleAssetRequest } from './main/images/assetProtocol'
import { IMAGE_ASSET_SCHEME } from './shared/imageAsset'
import { REPO_URL } from './shared/support'
import { logFile, servicePaths } from './main/app/paths'
import { createWindow, emit, getMainWindow, setThemeChoice } from './main/app/window'
import {
    clearLastExit,
    dropChromiumHeadless,
    hideFromDockIfHeadless,
    launchedByCli,
    markActivity,
    recordExit,
    startCliSocket,
} from './main/app/headless'
import { createLifecycle } from './main/app/lifecycle'
import { checkRenderTools, startGhostSweeps, sweepCaches } from './main/app/background'
import { announceWrites, pushDataChanged } from './main/app/changes'
import { onDataChanges } from './db/changes'
import { watchForRestart } from './main/app/restartWatch'
import { setAutomaticUpdates, startUpdates } from './main/app/autoUpdate'
import { handleInstallerEvent, refreshCommandLine } from './main/app/commandLine'
import {
    handleBrowserInstallerEvent,
    refreshBrowserConnections,
} from './main/app/browserConnections'
import { refreshSafariExtension } from './main/app/safariExtension'
import { captureConsole, initLogFile } from './main/logging/logStore'
import { initBugReport } from './main/bugReport'
import { initLocale, t } from './i18n'
import './i18n/translations'
import { activeMonthSettled, noteActive } from './main/telemetry/activeMonth'
import {
    captureMainErrors,
    captureProcessGone,
    initTelemetry,
    osName,
    sendDocumentEdits,
    setTelemetryConsent,
    telemetryAdapters,
} from './main/telemetry/telemetry'

// Keeps dev data — the database, images, Chromium state — out of the installed
// app's profile, in the repo's profiles/demo/. Has to run before anything else
// reads userData. TWOWEEKS_USER_DATA (the same variable the CLI reads; `npm start
// <name>` sets it) runs a fully separate profile instead: its own lock, database
// and resume folder, so a second run can sit beside an open copy.
const userDataOverride = userDataOverrideFromEnv()
if (userDataOverride) {
    app.setPath('userData', userDataOverride)
} else if (!app.isPackaged) {
    app.setPath('userData', devProfileDir(app.getAppPath(), DEMO_PROFILE))
}

/**
 * Whether to fill a brand-new database with the demo set in db/seed.ts.
 *
 * Dev only by default: a packaged first run belongs to a real user, and handing
 * them five invented applications to delete is worse than an empty list.
 * `TWOWEEKS_SEED=off` skips it in dev, `TWOWEEKS_SEED=on` forces it anywhere —
 * which is what a demo of a packaged build wants. `TWOWEEKS_SEED=marketing`
 * forces the invented set for marketing captures.
 *
 * Neither setting seeds a database that already has rows; seedIfEmpty() decides
 * that, and "empty" there counts soft-deleted rows too.
 */
function seedFor(): (() => Promise<void>) | null {
    const setting = process.env.TWOWEEKS_SEED
    if (setting === 'marketing') return seedMarketingData
    if (setting === 'on') return seedDemoData
    if (setting === 'off') return null
    return app.isPackaged ? null : seedDemoData
}

// No File/Edit/View/Window bar. The app has its own in-window navigation and
// the default menu is all Electron boilerplate. macOS is left alone: there the
// menu lives in the system bar and a null menu also takes Cmd+Q with it.
if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null)
}

/**
 * Cached images reach the renderer over this scheme rather than file://, which a
 * sandboxed renderer cannot read anyway. Registering it here — before 'ready',
 * which is the only time Electron accepts it — is what lets protocol.handle()
 * in bootstrap() serve one directory and nothing else.
 *
 * `standard` gives the scheme a host component, so the handler can require
 * IMAGE_ASSET_HOST; `secure` keeps it out of the mixed-content rules that would
 * otherwise block these images on the packaged file:// page.
 */
protocol.registerSchemesAsPrivileged([
    {
        scheme: IMAGE_ASSET_SCHEME,
        privileges: { standard: true, secure: true, supportFetchAPI: true },
    },
])

// Handle creating/removing shortcuts, `two-weeks` on PATH and browser connections on Windows when
// installing/uninstalling.
if (started) {
    // Synchronous, so it is done before the quit that follows the shortcut
    const event = process.argv[1] ?? ''
    // Before PATH, whose slow edit could use up the hook's time
    handleBrowserInstallerEvent(event)
    handleInstallerEvent(event)
    app.quit()
}

// Only one instance may run. Two processes opening the same SQLite file would
// contend for the write lock, and each would hold its own stale view of data
// the other had already changed. The loser quits; the winner gets told about
// it via 'second-instance' below and surfaces the window that already exists.
// An installer's hook never asks: holding the lock would make the app the installer starts next quit, and
// losing it would bring the open window forward (sc-183).
const isPrimaryInstance = !started && app.requestSingleInstanceLock()
if (!isPrimaryInstance) {
    app.quit()
} else {
    dropChromiumHeadless()
    // Only a dev run's own terminal gets the raw text: a packaged app's output can end up in a system log.
    captureConsole(console, { rawOutput: !app.isPackaged && !launchedByCli })
    // As early as the lock allows, so startup lines land too; a losing instance must not rotate the winner's file.
    initLogFile(logFile())
    console.log(
        `[startup] two weeks ${app.getVersion()} (${app.isPackaged ? 'packaged' : 'dev'}) on ${osName()}`,
    )
    initTelemetry(
        telemetryAdapters(
            // Baked in at build time (vite.main.config.mts); unset in dev and tests, so nothing is sent.
            { crash: process.env.TWOWEEKS_CRASH_KEY, usage: process.env.TWOWEEKS_USAGE_KEY },
            { appVersion: app.getVersion(), osName: osName(), debug: !app.isPackaged },
        ),
    )
    captureMainErrors()
    app.on('child-process-gone', (_event, { type, reason, exitCode }) => {
        if (reason !== 'clean-exit')
            console.error(`[main] ${type} process gone: ${reason}, exit code ${exitCode}`)
        captureProcessGone(type, reason, exitCode)
    })
}

// A losing instance or an installer's hook never leaves booting, so it opens no window and records no exit.
const lifecycle = createLifecycle({ windowWanted: !launchedByCli })

function openWindow() {
    createWindow({
        onClosed: () => {
            markActivity()
            hideFromDockIfHeadless()
        },
        // Keeping unsaved work also stops any quit under way, which Electron doesn't announce.
        onCloseCancelled: () => {
            cancelRestore()
            lifecycle.cancelQuit()
        },
        // Quit is too late: packaged macOS outlives its window, and a reload or crash quits nothing (sc-227).
        onPageGone: stopAllConversations,
    })
}

const SHOW_BACKUP_MS = 5000
const RELEASES_URL = `${REPO_URL}/releases`
async function showStartFailed(err: unknown) {
    const title = t('dialogs.startFailed.title')
    const error = err instanceof Error ? err.message : String(err)
    if (err instanceof NewerDatabaseError) {
        // The updater never starts here either.
        dialog.showErrorBox(title, t('dialogs.startFailed.newerData', { url: RELEASES_URL }))
        return
    }
    let backup: string
    let detail: string
    if (err instanceof MigrationFailedError) {
        backup = err.backup
        // The updater never starts here, so a fixed version has to be fetched by hand.
        detail = t('dialogs.startFailed.updateFailed', {
            error,
            backup,
            url: RELEASES_URL,
        })
    } else if (err instanceof RestoreFailedError) {
        backup = err.previous
        detail = t('dialogs.startFailed.restoreFailed', { error, backup })
    } else {
        dialog.showErrorBox(title, t('dialogs.startFailed.detail', { error }))
        return
    }
    const choice = dialog.showMessageBoxSync({
        type: 'error',
        message: title,
        detail,
        buttons: [t('dialogs.startFailed.showBackup'), t('dialogs.startFailed.quit')],
        defaultId: 0,
        cancelId: 1,
    })
    if (choice !== 0) return
    // Awaited, so not showItemInFolder: the caller exits next, which would drop a call still under way.
    const failed = await withTimeout(shell.openPath(path.dirname(backup)), SHOW_BACKUP_MS)
    if (failed) console.error('[startup] backups folder not opened:', failed)
}

/** Opens the window, or surfaces the one already open. */
function showWindow() {
    if (!lifecycle.requestWindow()) return
    const win = getMainWindow()
    if (!win) {
        openWindow()
        return
    }
    if (win.isMinimized()) win.restore()
    win.focus()
}

// Fired in the instance holding the lock whenever another launch is attempted.
// A CLI start here means the app was already running, so it stays as it is.
app.on('second-instance', (_event, argv) => {
    if (!startedByCli(argv)) showWindow()
})

// Everything that must happen before a window exists. Extracted from the
// 'ready' listener because an async listener returns a promise the emitter
// neither awaits nor rejects on.
async function bootstrap() {
    try {
        hideFromDockIfHeadless()
        clearLastExit()
        await createServices(servicePaths(), {
            version: app.getVersion(),
            trash: (target) => shell.trashItem(target),
            onRestoreUndone: ({ message }) =>
                dialog.showErrorBox(
                    t('dialogs.restoreUndone.title'),
                    t('dialogs.restoreUndone.detail', { error: message }),
                ),
            onHistoryReset: () => emit('documents:historyReset'),
            onDocumentChanges: (documents) => pushDataChanged({ documents }),
        })
        initBugReport({
            version: app.getVersion(),
            packaged: app.isPackaged,
            systemVersion: process.getSystemVersion(),
            downloadsFolder: app.getPath('downloads'),
        })
        protocol.handle(IMAGE_ASSET_SCHEME, handleAssetRequest)
        announceWrites()
        const seed = seedFor()
        if (seed && (await seedIfEmpty(seed))) {
            console.log('[startup] empty database — seeded with demo data')
        }
        // After seeding, which needs an empty database to start; before any reader, so none handles a missing row.
        await createSingletonRows()
        // The window needs its theme before it opens, and one opened later (macOS, a CLI-started app) the current one.
        const device = await GetDeviceSettings()
        setThemeChoice(device)
        initLocale(app.getLocale(), device.language)
        // After the locale, which words them. A failure retries next start rather than stopping this one.
        await AddLaterDefaultStatuses().catch((err: unknown) =>
            console.warn('[startup] new default statuses not added:', err),
        )
        onDataChanges((changes) => {
            if (!changes.deviceSettings?.length) return
            GetDeviceSettings().then(
                (settings) => {
                    setThemeChoice(settings)
                    setAutomaticUpdates(settings.updateChecksEnabled)
                },
                (err: unknown) => console.warn('[startup] device settings not applied:', err),
            )
        })
        setTelemetryConsent(device.telemetryEnabled)
        void WatchResumeFolder().catch((err: unknown) =>
            console.warn('[startup] resume folder not watched:', err),
        )
        // A tour a crash or quit cut short leaves its example documents behind.
        void DiscardExampleDocuments().catch((err: unknown) =>
            console.warn('[startup] tour example documents not deleted:', err),
        )
        if (!app.isPackaged) {
            void checkRenderTools()
            watchForRestart()
        }
        registerIpc(getMainWindow)
        startUpdates(device.updateChecksEnabled)
        refreshCommandLine()
        refreshBrowserConnections()
        refreshSafariExtension()
        void RestoreResearchJobs((jobs) => emit('ai:researchJobsChanged', jobs))
        await startGhostSweeps()
        sweepCaches()
        console.log('[startup] ready')
    } catch (err) {
        // Nothing here is recoverable, and a window opened anyway would render
        // against a data layer that cannot answer. Without this the rejection is
        // unhandled, no window is ever created, and the app is a live process
        // with no UI and no message — fail loudly instead.
        console.error('[startup] failed:', err)
        await showStartFailed(err)
        app.exit(1)
        return
    }

    try {
        await startCliSocket({ showWindow, lifecycle, flushBeforeQuit: flushPendingHistory })
    } catch (err) {
        // The window works without it; a headless app has nothing left to do.
        console.error('[cli] socket failed to start:', err)
        if (launchedByCli) {
            app.exit(1)
            return
        }
    }

    if (lifecycle.finishBoot()) openWindow()
}

// Fired once Electron has finished initialization; some APIs are only usable
// after this point.
app.on('ready', () => {
    // app.quit() above is not guaranteed to land before 'ready' fires, and neither a
    // losing instance nor an installer's hook may touch the database.
    if (!isPrimaryInstance) return
    // app.getLocale() is only reliable once ready. English until bootstrap() has read the user's language
    initLocale(app.getLocale())

    // `void`, not an async listener: 'ready' expects a void return, and an async
    // one hands back a promise nothing awaits. bootstrap() owns its own failure
    // path, so there is nothing here left to handle.
    void bootstrap()
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q. Dev always quits: a lingering process holds the
// single instance lock and blocks the next debug launch.
app.on('window-all-closed', () => {
    // A CLI-started app goes back to headless (see main/app/headless.ts).
    if (launchedByCli) return
    if (process.platform !== 'darwin' || !app.isPackaged) {
        app.quit()
    }
})

// Stopping the debugger kills electron-forge, not Electron, which is left
// orphaned. Quit on the signal if it gets passed along, or once the parent
// is gone if it doesn't.
if (!app.isPackaged) {
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
        process.on(signal, () => app.quit())
    }
    const parentPid = process.ppid
    setInterval(() => {
        try {
            process.kill(parentPid, 0)
        } catch {
            app.quit()
        }
    }, 1000).unref()
}
// A stuck write must not keep the app from exiting.
function withTimeout(work: Promise<unknown>, ms: number): Promise<unknown> {
    const timeout = new Promise((resolve) => setTimeout(resolve, ms))
    return Promise.race([work, timeout])
}

// Stops this quit, then quits again once `work` settles.
function holdQuit(event: Electron.Event, work: Promise<unknown>) {
    event.preventDefault()
    // A task later: work that settles at once would quit while Electron still counts the held quit
    // as running, which drops the call, and the app would sit windowless forever
    void work.finally(() => setTimeout(() => app.quit()))
}

// Noted changes go into the resume folder's history before a quit (sc-155), at most a
// few seconds. Anything saved after this is committed on the next start.
const HISTORY_FLUSH_MS = 5000
function flushPendingHistory(): Promise<unknown> {
    return hasPendingHistory() ? withTimeout(flushHistory(), HISTORY_FLUSH_MS) : Promise.resolve()
}

app.on('before-quit', (event) => {
    // Only the quit that leaves running flushes; the held quit's re-run finds it flushing.
    if (!lifecycle.beginQuit('quit') || !hasPendingHistory()) return
    holdQuit(event, flushPendingHistory())
})

// libsql closes lazily and the process would exit first, leaving the WAL beside the file.
const DB_CLOSE_MS = 5000
// A vendor that doesn't answer mustn't hold the quit as long as the database may.
const ACTIVE_MONTH_MS = 2000
app.on('will-quit', (event) => {
    if (lifecycle.isQuitting()) return
    shutdownAi()
    cancelAllListingReads()
    stopAllRenders()
    const reason = lifecycle.finishQuit()
    if (reason === null) return
    recordExit(reason)
    // Dev only quits: its Vite server goes with this process. Without the CLI's flag, since a window asked for it.
    if (settleRestore() && app.isPackaged)
        app.relaunch({ args: withoutCliStart(process.argv.slice(1)) })
    const closing = closeDb().catch((err: unknown) =>
        console.warn('[quit] database not closed cleanly:', err),
    )
    // The research list too, or a proposal dismissed just before quitting comes back; the SEC
    // pause, or a quit mid-write forgets the block; the AI scratch folders, or they pile up in temp.
    // And transcripts, which calling a restore off above may only just have let through.
    const settled = [
        closing,
        researchJobsSettled(),
        flushSec(),
        aiSessionsClosed(),
        transcriptsSettled(),
        chatTranscriptsSettled(),
        sendDocumentEdits(),
        withTimeout(activeMonthSettled(), ACTIVE_MONTH_MS),
    ]
    holdQuit(event, withTimeout(Promise.all(settled), DB_CLOSE_MS))
})

// Focus rather than launch: a window can stay open into a new month, and an unattended one isn't use.
app.on('browser-window-focus', () => void noteActive())

app.on('activate', () => {
    // On OS X it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) {
        showWindow()
    }
})
