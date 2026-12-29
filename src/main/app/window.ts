// The one BrowserWindow: its theme, link guard, and load.
import { app, BrowserWindow, dialog, nativeTheme, shell } from 'electron'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type { DeviceSettings, Theme } from '../../models'
import type { IpcEvents } from '../../shared/ipcContract'
import type { LogLevel } from '../../shared/logs'
import { THEME_ARGUMENT, effectiveTheme } from '../../shared/theme'
import { THEME_COLORS, titleBarOverlay } from '../../shared/themeColors'
import { addLogEntry, onLogEntry } from '../logging/logStore'
import { safeRendererMessage } from '../logging/safeLog'
import { captureProcessGone } from '../telemetry/telemetry'
import { decideLink } from '../navigation'
import { waitForDevServer } from './devServer'
import { windowIcon } from './paths'
import { t } from '../../i18n'

let mainWindow: BrowserWindow | null = null

export function getMainWindow(): BrowserWindow | null {
    return mainWindow
}

// A void event takes no payload argument, so `emit('window:willMove')` reads like the listener.
type EventArgs<K extends keyof IpcEvents> = IpcEvents[K] extends void ? [] : [payload: IpcEvents[K]]

// A push can outlive its window (an AI turn finishing after the close), so a missing or destroyed one drops it.
function sendTo<K extends keyof IpcEvents>(
    win: BrowserWindow | null,
    channel: K,
    ...payload: EventArgs<K>
) {
    if (win && !win.isDestroyed()) win.webContents.send(channel, ...payload)
}

/** Pushes an `IpcEvents` event to the main window, looked up now; dropped when there is none. */
export function emit<K extends keyof IpcEvents>(channel: K, ...payload: EventArgs<K>) {
    sendTo(mainWindow, channel, ...payload)
}

// The saved theme, kept current by main.ts so a window opened later starts in the one the page will show.
let themeChoice: Theme | null = null

export function setThemeChoice(device: Pick<DeviceSettings, 'theme'>) {
    themeChoice = device.theme
    // Windows tints a hovered minimize/maximize black or white by Chromium's light/dark mode, not the
    // overlay color, so the mode follows the app's theme or the hover vanishes on a mismatched OS theme.
    if (process.platform === 'win32') nativeTheme.themeSource = device.theme ?? 'system'
}

/**
 * A new window's theme, by the renderer's own rule and on the same OS signal its
 * prefers-color-scheme reads. Its frame takes the page color, and preload stamps it on
 * <html> before the first paint, so the opening frame is already the page's theme.
 */
function windowTheme() {
    const theme = effectiveTheme(themeChoice, nativeTheme.shouldUseDarkColors)
    return {
        backgroundColor: THEME_COLORS[theme].page,
        titleBarOverlay: titleBarOverlay(theme),
        themeArgument: `${THEME_ARGUMENT}${theme}`,
    }
}

async function loadDevURL(win: BrowserWindow, url: string) {
    await waitForDevServer(url)
    return win.loadURL(url)
}

// The only page the window may show: the dev server, or the packaged index.html.
// __dirname is the bundle's, .vite/build, whichever source file this is.
const RENDERER_INDEX = path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`)
const APP_URL = MAIN_WINDOW_VITE_DEV_SERVER_URL || pathToFileURL(RENDERER_INDEX).href

/**
 * Links open in the user's default browser. Left alone, a target=_blank link
 * opens a bare Electron window and a plain one navigates the app away from
 * itself. Only isExternalLink() schemes reach the OS; anything else, and any
 * link into the app's own origin (a relative href), is dropped. The decision
 * itself is decideLink() in main/navigation.ts.
 */
function keepLinksOutOfTheApp(win: BrowserWindow) {
    win.webContents.setWindowOpenHandler(({ url }) => {
        if (decideLink(url, APP_URL) === 'external') openExternal(url)
        return { action: 'deny' }
    })
    win.webContents.on('will-navigate', (event, url) => {
        const decision = decideLink(url, APP_URL)
        if (decision === 'allow') return
        event.preventDefault()
        if (decision === 'external') openExternal(url)
    })
}

// Rejects when nothing handles the scheme, e.g. sms: on most Windows and Linux setups.
function openExternal(url: string) {
    shell
        .openExternal(url)
        .catch((err) =>
            console.error(`[links] could not open a ${new URL(url).protocol} link:`, err),
        )
}

export type WindowHooks = {
    /** The window is gone. */
    onClosed: () => void
    /** The user kept unsaved work rather than close. */
    onCloseCancelled: () => void
    /** The page is gone (closed, reloaded, navigated away or crashed), and so is anything it was showing. */
    onPageGone: () => void
}

export function createWindow({ onClosed, onCloseCancelled, onPageGone }: WindowHooks) {
    const theme = windowTheme()
    const win = new BrowserWindow({
        // 800x600 (the Forge starter default) leaves onboarding and the
        // application list both scrolling for want of a couple of hundred
        // pixels. The minimums are where onboarding stops fitting at all.
        width: 1100,
        height: 760,
        minWidth: 720,
        minHeight: 560,
        icon: windowIcon(),
        backgroundColor: theme.backgroundColor,
        // Kept off screen until the renderer has a frame to show (see
        // 'ready-to-show' below). Shown immediately, the window spends the
        // renderer's whole startup as an empty pane and then flashes as the
        // page paints over it.
        show: false,
        // Hides the native title bar (which Windows draws itself, ignoring app
        // theme, and highlights blue on focus) while keeping the native
        // minimize/maximize/close buttons as a themed overlay. The renderer
        // supplies its own draggable strip in App.vue in place of the drag
        // handle a normal title bar would provide.
        titleBarStyle: 'hidden',
        // The page color, so the strip disappears into it (App.vue's drag strip is unpainted too).
        titleBarOverlay: { ...theme.titleBarOverlay, height: 32 },
        webPreferences: {
            preload: path.join(__dirname, 'preload.cjs'),
            additionalArguments: [theme.themeArgument],
            // Every one of these is already the Electron default. Stated anyway,
            // because the whole renderer/node split rests on them and a default
            // is invisible: nothing in a review of this file would show that the
            // renderer is sandboxed, and a later edit to this object could drop
            // one without anything looking wrong. contextIsolation keeps
            // preload's `window.api` on its own bridge rather than sharing a
            // realm with page scripts; nodeIntegration off and sandbox on mean a
            // renderer compromise has no `require` to reach for.
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
        },
    })
    mainWindow = win
    void app.dock?.show()
    keepLinksOutOfTheApp(win)
    // A page with unsaved work cancels its unload (ResumesPage); Electron shows
    // no prompt of its own, so ask here. preventDefault lets the close go ahead.
    win.webContents.on('will-prevent-unload', (event) => {
        const choice = dialog.showMessageBoxSync(win, {
            type: 'warning',
            buttons: [t('dialogs.unsavedChanges.discard'), t('dialogs.unsavedChanges.cancel')],
            defaultId: 1,
            cancelId: 1,
            message: t('dialogs.unsavedChanges.message'),
            detail: t('dialogs.unsavedChanges.detail'),
        })
        if (choice === 0) event.preventDefault()
        else onCloseCancelled()
    })
    // Fires once the renderer has painted its first frame, so the window
    // arrives already showing the themed page rather than becoming visible
    // empty and filling in afterwards.
    win.once('ready-to-show', () => win.show())
    // Presses on App.vue's drag strip never reach the page or any hookable
    // window message, so popups can't close on them. Dragging the window is
    // the one signal we get.
    win.on('will-move', () => sendTo(win, 'window:willMove'))
    // macOS hides the traffic lights in full screen, so App.vue drops its strip.
    win.on('enter-full-screen', () => sendTo(win, 'window:fullScreenChanged', true))
    win.on('leave-full-screen', () => sendTo(win, 'window:fullScreenChanged', false))
    const onDictionary = (_event: Electron.Event, language: string) =>
        sendTo(win, 'spellcheck:dictionaryLoaded', language)
    const spellSession = win.webContents.session
    spellSession.on('spellcheck-dictionary-initialized', onDictionary)
    captureRendererConsole(win)
    // On commit, not start: a reload the user cancels over unsaved work keeps its page.
    win.webContents.on('did-navigate', () => onPageGone())
    win.webContents.on('render-process-gone', (_event, details) => {
        console.error(`[window] renderer gone: ${details.reason}, exit code ${details.exitCode}`)
        captureProcessGone('renderer', details.reason, details.exitCode)
        onPageGone()
        offerReload(win, details.reason)
    })
    win.on('closed', () => {
        spellSession.off('spellcheck-dictionary-initialized', onDictionary)
        if (mainWindow === win) mainWindow = null
        onPageGone()
        onClosed()
    })

    // Both calls return a promise that rejects when the page cannot be loaded —
    // dev server not up, renderer bundle missing from the package. Unhandled,
    // that surfaces as a bare unhandled rejection behind a blank window.
    const loaded = MAIN_WINDOW_VITE_DEV_SERVER_URL
        ? loadDevURL(win, MAIN_WINDOW_VITE_DEV_SERVER_URL)
        : win.loadFile(RENDERER_INDEX)

    loaded.catch((err: unknown) => {
        console.error('[window] renderer failed to load:', err)
        // 'ready-to-show' never fires for a page that failed to load, so show
        // the (empty) window anyway rather than leaving a running process with
        // nothing but the dialog below to represent it.
        win.show()
        dialog.showErrorBox(
            t('dialogs.windowLoadFailed'),
            err instanceof Error ? err.message : String(err),
        )
    })
}

// A crashed page leaves a blank window that nothing in it can recover.
function offerReload(win: BrowserWindow, reason: Electron.RenderProcessGoneDetails['reason']) {
    // A clean exit is the page shutting down with its window, not a crash.
    if (reason === 'clean-exit' || win.isDestroyed()) return
    void dialog
        .showMessageBox(win, {
            type: 'error',
            buttons: [t('dialogs.crashed.reload'), t('dialogs.crashed.close')],
            defaultId: 0,
            cancelId: 1,
            message: t('dialogs.crashed.message'),
            detail: t('dialogs.crashed.detail'),
        })
        .then(({ response }) => {
            if (win.isDestroyed()) return
            if (response === 0) win.webContents.reload()
            else win.close()
        })
}

const RENDERER_LEVELS: Record<string, LogLevel> = {
    debug: 'debug',
    info: 'info',
    warning: 'warn',
    error: 'error',
}

// The renderer's console otherwise only reaches its own DevTools, which a log window or tail can't see.
function captureRendererConsole(win: BrowserWindow) {
    win.webContents.on('console-message', ({ level, message, sourceId, lineNumber }) => {
        const text = safeRendererMessage(message, sourceId, lineNumber)
        addLogEntry(RENDERER_LEVELS[level] ?? 'info', 'renderer', text)
    })
}

let logWindow: BrowserWindow | null = null

/** The dev log window: the same renderer, which mounts its log view for the #logs hash. */
export function openLogWindow() {
    if (logWindow && !logWindow.isDestroyed()) {
        if (logWindow.isMinimized()) logWindow.restore()
        logWindow.focus()
        return
    }
    const theme = windowTheme()
    const win = new BrowserWindow({
        width: 900,
        height: 600,
        title: t('dialogs.logWindowTitle'),
        icon: windowIcon(),
        backgroundColor: theme.backgroundColor,
        webPreferences: {
            preload: path.join(__dirname, 'preload.cjs'),
            additionalArguments: [theme.themeArgument],
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
        },
    })
    logWindow = win
    keepLinksOutOfTheApp(win)
    const unsubscribe = onLogEntry((entry) => sendTo(win, 'dev:log', entry))
    win.on('closed', () => {
        unsubscribe()
        if (logWindow === win) logWindow = null
    })
    const loaded = MAIN_WINDOW_VITE_DEV_SERVER_URL
        ? loadDevURL(win, `${MAIN_WINDOW_VITE_DEV_SERVER_URL}#logs`)
        : win.loadFile(RENDERER_INDEX, { hash: 'logs' })
    loaded.catch((err: unknown) => console.error('[window] log window failed to load:', err))
}
