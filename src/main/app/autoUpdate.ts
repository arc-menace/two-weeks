// The electron side of updates: Squirrel as the updater's install driver, and the one updater the
// window's channels reach. The rules are in main/update/updater.ts.
import { app, autoUpdater } from 'electron'
import {
    squirrelFeedUrl,
    updateModeFor,
    type UpdatePreview,
    type UpdateState,
} from '../../shared/appUpdate'
import { fetchLatestRelease } from '../update/latestRelease'
import { createUpdater, type InstallDriver, type Updater } from '../update/updater'
import { track } from '../telemetry/telemetry'
import { emit } from './window'

let updater: Updater | null = null

function squirrelDriver(): InstallDriver {
    autoUpdater.setFeedURL({
        url: squirrelFeedUrl(process.platform, process.arch, app.getVersion()),
    })
    return {
        check: () => autoUpdater.checkForUpdates(),
        install: () => autoUpdater.quitAndInstall(),
        onEvent(listener) {
            autoUpdater.on('update-available', () => listener({ kind: 'available' }))
            autoUpdater.on('update-not-available', () => listener({ kind: 'notAvailable' }))
            autoUpdater.on('update-downloaded', (_event, _notes, name) =>
                listener({ kind: 'downloaded', version: name || null }),
            )
            autoUpdater.on('error', (error) => listener({ kind: 'error', error }))
        },
    }
}

/** Once, at startup; `automatic` is the device setting. */
export function startUpdates(automatic: boolean) {
    const mode = updateModeFor(
        process.platform,
        app.isPackaged,
        process.platform !== 'darwin' || app.isInApplicationsFolder(),
    )
    updater = createUpdater({
        mode,
        version: app.getVersion(),
        driver: mode === 'install' ? squirrelDriver() : undefined,
        latestRelease: fetchLatestRelease,
        onState: (state) => emit('app:updateStateChanged', state),
        skipFirstCheck: process.argv.includes('--squirrel-firstrun'),
    })
    updater.setAutomatic(automatic)
}

export function setAutomaticUpdates(on: boolean) {
    updater?.setAutomatic(on)
}

export function GetUpdateState(): Promise<UpdateState> {
    return Promise.resolve(updater?.state() ?? { kind: 'unsupported' })
}

export async function CheckForUpdates(): Promise<void> {
    await updater?.check()
}

export function InstallUpdate(): Promise<void> {
    // Counted only when a real download is ready; the updater ignores the call otherwise.
    if (updater && !updater.preview() && updater.state().kind === 'ready') {
        track('update installed', {})
    }
    updater?.install()
    return Promise.resolve()
}

export function GetUpdatePreview(): Promise<UpdatePreview | null> {
    return Promise.resolve(updater?.preview() ?? null)
}

export function SetUpdatePreview(preview: UpdatePreview | null): Promise<void> {
    updater?.setPreview(preview)
    return Promise.resolve()
}
