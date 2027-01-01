// main.ts as the Windows installer starts it, to add or remove shortcuts (sc-183).
import { expect, it, vi } from 'vitest'

const app = vi.hoisted(() => ({
    isPackaged: true,
    on: vi.fn<(event: string, listener: () => void) => void>(),
    quit: vi.fn(),
    requestSingleInstanceLock: vi.fn(() => true),
    getPath: () => '',
    getAppPath: () => '',
    getVersion: () => '1.0.0',
    getLocale: () => 'en',
    commandLine: { removeSwitch: vi.fn() },
}))
const createServices = vi.hoisted(() => vi.fn())

vi.mock('electron', () => ({
    app,
    autoUpdater: { on: vi.fn() },
    BrowserWindow: { getAllWindows: () => [] },
    dialog: {},
    ipcMain: {},
    Menu: { setApplicationMenu: vi.fn() },
    nativeTheme: {},
    protocol: { registerSchemesAsPrivileged: vi.fn() },
    shell: {},
}))
vi.mock('electron-squirrel-startup', () => ({ default: true }))
vi.mock('../../src/main/services', () => ({ createServices }))
// These change the real PATH and registry.
vi.mock('../../src/main/app/commandLine', () => ({ handleInstallerEvent: vi.fn() }))
vi.mock('../../src/main/app/browserConnections', () => ({ handleBrowserInstallerEvent: vi.fn() }))

it('leaves the data and the instance lock to the app the installer starts next', async () => {
    vi.stubGlobal('MAIN_WINDOW_VITE_NAME', 'main_window')
    vi.stubGlobal('MAIN_WINDOW_VITE_DEV_SERVER_URL', undefined)
    await import('../../src/main')
    expect(app.quit).toHaveBeenCalled()
    expect(app.requestSingleInstanceLock).not.toHaveBeenCalled()

    // The quit can land after 'ready'.
    const ready = app.on.mock.calls.filter(([event]) => event === 'ready')
    expect(ready).toHaveLength(1)
    ready[0]![1]()
    expect(createServices).not.toHaveBeenCalled()
})
