// emit() against a fake electron: every push in main goes through it, so this is the one
// place a missing, destroyed or replaced window is checked. Also when the window reports its
// page gone, which is what stops the AI conversations that page started (sc-227).
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataChanges } from '../../../src/shared/dataChanges'

const fake = vi.hoisted(() => {
    // Forge defines these at build time; window.ts reads them at import.
    Object.assign(globalThis, {
        MAIN_WINDOW_VITE_DEV_SERVER_URL: 'http://localhost:5173',
        MAIN_WINDOW_VITE_NAME: 'main_window',
    })
    type Listener = (...args: unknown[]) => void
    class BrowserWindow {
        static opened: BrowserWindow[] = []
        destroyed = false
        listeners = new Map<string, Listener>()
        pageListeners = new Map<string, Listener>()
        closed = false
        webContents = {
            send: (..._args: unknown[]) => undefined as void,
            setWindowOpenHandler: () => undefined,
            on: (event: string, listener: Listener) => {
                this.pageListeners.set(event, listener)
            },
            reload: () => undefined as void,
            session: { on: () => undefined, off: () => undefined },
        }
        constructor() {
            BrowserWindow.opened.push(this)
        }
        isDestroyed() {
            return this.destroyed
        }
        on(event: string, listener: Listener) {
            this.listeners.set(event, listener)
            return this
        }
        once(event: string, listener: Listener) {
            return this.on(event, listener)
        }
        show() {}
        close() {
            this.closed = true
        }
        loadURL() {
            return Promise.resolve()
        }
    }
    const dialog = { showMessageBox: (..._args: unknown[]) => Promise.resolve({ response: 0 }) }
    const nativeTheme = { shouldUseDarkColors: false, themeSource: 'system' }
    return { BrowserWindow, dialog, nativeTheme }
})

vi.mock('electron', () => ({
    app: {},
    BrowserWindow: fake.BrowserWindow,
    dialog: fake.dialog,
    nativeTheme: fake.nativeTheme,
    shell: {},
}))

// Its path lookups need a real electron app.
vi.mock('../../../src/main/app/paths', () => ({ windowIcon: () => undefined }))
// No dev server runs under test; devServer.test.ts covers the wait.
vi.mock('../../../src/main/app/devServer', () => ({ waitForDevServer: () => Promise.resolve() }))

import { createWindow, emit, setThemeChoice } from '../../../src/main/app/window'

type FakeWindow = InstanceType<typeof fake.BrowserWindow>

function openWindow(onPageGone: () => void = () => undefined): FakeWindow {
    createWindow({ onClosed: () => undefined, onCloseCancelled: () => undefined, onPageGone })
    const win = fake.BrowserWindow.opened.at(-1)!
    vi.spyOn(win.webContents, 'send')
    return win
}

const changes: DataChanges = { documents: [] }

describe('emit', () => {
    beforeEach(() => {
        fake.BrowserWindow.opened.length = 0
    })

    // First, while the module has never opened a window.
    it('drops the event when no window has opened', () => {
        expect(() => emit('data:changed', changes)).not.toThrow()
    })

    it('sends the channel and payload to the open window', () => {
        const win = openWindow()
        emit('data:changed', changes)
        expect(win.webContents.send).toHaveBeenCalledWith('data:changed', changes)
    })

    it('sends a void event with no payload', () => {
        const win = openWindow()
        emit('documents:historyReset')
        expect(win.webContents.send).toHaveBeenCalledWith('documents:historyReset')
    })

    it('drops the event once the window is destroyed', () => {
        const win = openWindow()
        win.destroyed = true
        expect(() => emit('app:restartNeeded', true)).not.toThrow()
        expect(win.webContents.send).not.toHaveBeenCalled()
    })

    it('drops the event after the window closes, and reaches the next one', () => {
        const first = openWindow()
        first.listeners.get('closed')?.()
        emit('app:restartNeeded', true)
        expect(first.webContents.send).not.toHaveBeenCalled()

        const second = openWindow()
        emit('app:restartNeeded', false)
        expect(second.webContents.send).toHaveBeenCalledWith('app:restartNeeded', false)
    })
})

describe('the page going away', () => {
    beforeEach(() => {
        fake.BrowserWindow.opened.length = 0
        vi.restoreAllMocks()
        vi.spyOn(console, 'error').mockImplementation(() => undefined)
    })

    function watched() {
        const onPageGone = vi.fn()
        return { win: openWindow(onPageGone), onPageGone }
    }

    const crash = { reason: 'crashed', exitCode: 11 }

    it('reports it when the window closes', () => {
        const { win, onPageGone } = watched()
        win.listeners.get('closed')?.()
        expect(onPageGone).toHaveBeenCalledOnce()
    })

    it('reports it when the page reloads or navigates', () => {
        const { win, onPageGone } = watched()
        win.pageListeners.get('did-navigate')?.({}, 'http://localhost:5173/')
        expect(onPageGone).toHaveBeenCalledOnce()
    })

    it('reports it when the renderer crashes, and offers a reload', async () => {
        const ask = vi.spyOn(fake.dialog, 'showMessageBox')
        const { win, onPageGone } = watched()
        const reload = vi.spyOn(win.webContents, 'reload')
        win.pageListeners.get('render-process-gone')?.({}, crash)
        expect(onPageGone).toHaveBeenCalledOnce()
        expect(ask).toHaveBeenCalledWith(
            win,
            expect.objectContaining({ buttons: ['Reload', 'Close window'] }),
        )
        await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce())
    })

    it('closes the window when the user turns the reload down', async () => {
        vi.spyOn(fake.dialog, 'showMessageBox').mockResolvedValue({ response: 1 })
        const { win } = watched()
        win.pageListeners.get('render-process-gone')?.({}, crash)
        await vi.waitFor(() => expect(win.closed).toBe(true))
    })

    it('offers no reload for a renderer that exited cleanly', () => {
        const ask = vi.spyOn(fake.dialog, 'showMessageBox')
        const { win, onPageGone } = watched()
        win.pageListeners.get('render-process-gone')?.({}, { reason: 'clean-exit', exitCode: 0 })
        expect(onPageGone).toHaveBeenCalledOnce()
        expect(ask).not.toHaveBeenCalled()
    })
})

// Windows' caption button hover follows Chromium's light/dark mode (sc-109).
describe("the app's theme on the native frame", () => {
    function onPlatform(platform: NodeJS.Platform) {
        vi.spyOn(process, 'platform', 'get').mockReturnValue(platform)
    }

    beforeEach(() => {
        vi.restoreAllMocks()
        fake.nativeTheme.themeSource = 'system'
    })

    it("follows the chosen theme on Windows, and the OS's with none chosen", () => {
        onPlatform('win32')
        setThemeChoice({ theme: 'dark' })
        expect(fake.nativeTheme.themeSource).toBe('dark')
        setThemeChoice({ theme: 'light' })
        expect(fake.nativeTheme.themeSource).toBe('light')
        setThemeChoice({ theme: null })
        expect(fake.nativeTheme.themeSource).toBe('system')
    })

    it('leaves macOS and Linux on the OS theme', () => {
        for (const platform of ['darwin', 'linux'] as const) {
            onPlatform(platform)
            setThemeChoice({ theme: 'dark' })
            expect(fake.nativeTheme.themeSource).toBe('system')
        }
    })
})
