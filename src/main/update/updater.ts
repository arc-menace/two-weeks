// Checks for a newer release on a timer and on request, and holds what it found (docs/build.md, Updates).
// Electron-free: Squirrel arrives as an InstallDriver from main/app/autoUpdate.ts.
import {
    isNewerVersion,
    UPDATE_PREVIEWS,
    type UpdateMode,
    type UpdatePreview,
    type UpdateState,
} from '../../shared/appUpdate'
import { track } from '../telemetry/telemetry'

export type InstallEvent =
    | { kind: 'available' }
    | { kind: 'notAvailable' }
    | { kind: 'downloaded'; version: string | null }
    | { kind: 'error'; error: unknown }

/** Squirrel, through electron's autoUpdater: it finds, downloads and applies a release itself. */
export type InstallDriver = {
    check(): void
    install(): void
    onEvent(listener: (event: InstallEvent) => void): void
}

export type LatestRelease = () => Promise<{ version: string; url: string } | null>

export type UpdaterOptions = {
    mode: UpdateMode
    /** This build's version. */
    version: string
    /** Required in install mode. */
    driver?: InstallDriver
    latestRelease: LatestRelease
    onState: (state: UpdateState) => void
    /** Squirrel holds a lock right after install, so a first run waits a full interval. */
    skipFirstCheck?: boolean
}

/** Late enough not to compete with startup. */
export const FIRST_CHECK_MS = 30_000
export const CHECK_INTERVAL_MS = 6 * 60 * 60_000
/** How long Squirrel gets to say whether there is one; the download itself has no limit. */
export const CHECK_TIMEOUT_MS = 60_000

export type Updater = ReturnType<typeof createUpdater>

export function createUpdater(options: UpdaterOptions) {
    const { mode, driver } = options
    if (mode === 'install' && !driver) throw new Error('install mode needs a driver')
    let state: UpdateState = mode === 'none' ? { kind: 'unsupported' } : { kind: 'idle' }
    let timer: ReturnType<typeof setTimeout> | undefined
    // One check at a time, timed or asked for; a click during a timed one joins it.
    let inFlight = false
    let deadline: ReturnType<typeof setTimeout> | undefined
    // Only a check the user asked for shows its progress and its failure; a timed one that fails
    // keeps what the last one found, so an offline hour doesn't take the sidebar's button away.
    let shown = false
    // Dev tools: shown in place of the real state, which carries on underneath.
    let preview: UpdatePreview | null = null
    const shownState = (): UpdateState => (preview ? UPDATE_PREVIEWS[preview] : state)

    const set = (next: UpdateState) => {
        state = next
        if (!preview) options.onState(next)
    }
    // A timed check that finds nothing says nothing worth counting.
    const report = (result: 'available' | 'upToDate' | 'failed') => {
        if (!inFlight || (!shown && result === 'upToDate')) return
        track('update checked', { source: shown ? 'manual' : 'auto', result })
    }
    const settle = () => {
        inFlight = false
        shown = false
        clearTimeout(deadline)
    }
    const failed = (err: unknown) => {
        console.warn('[update] check failed:', err)
        report('failed')
        // A failed download always shows, or "Downloading" would hold off every later check.
        if (shown || state.kind === 'downloading') set({ kind: 'failed' })
        settle()
    }
    // Once Squirrel has one, checking again would only download it again.
    const holding = () => state.kind === 'downloading' || state.kind === 'ready'

    driver?.onEvent((event) => {
        if (event.kind === 'error') return failed(event.error)
        if (event.kind !== 'downloaded')
            report(event.kind === 'available' ? 'available' : 'upToDate')
        settle()
        if (event.kind === 'available') set({ kind: 'downloading' })
        else if (event.kind === 'notAvailable') set({ kind: 'upToDate' })
        else set({ kind: 'ready', version: event.version })
    })

    async function run(manual: boolean) {
        if (mode === 'none' || holding()) return
        if (inFlight) {
            if (manual && !shown) {
                shown = true
                set({ kind: 'checking' })
            }
            return
        }
        inFlight = true
        shown = manual
        if (manual) set({ kind: 'checking' })
        if (driver) {
            // Squirrel answers only by event; one that never comes mustn't spin the button forever.
            deadline = setTimeout(
                () => failed(new Error('Squirrel never answered')),
                CHECK_TIMEOUT_MS,
            )
            deadline.unref?.()
            try {
                driver.check()
            } catch (err) {
                failed(err)
            }
            return
        }
        try {
            const latest = await options.latestRelease()
            const found = latest && isNewerVersion(latest.version, options.version)
            report(found ? 'available' : 'upToDate')
            settle()
            set(
                found
                    ? { kind: 'available', version: latest.version, url: latest.url }
                    : { kind: 'upToDate' },
            )
        } catch (err) {
            failed(err)
        }
    }

    function stopTimer() {
        clearTimeout(timer)
        timer = undefined
    }

    return {
        state: shownState,
        /** The user's "Check for updates". A preview's buttons do nothing, so it can't install for real. */
        check: () => (preview ? Promise.resolve() : run(true)),
        /** Quits and applies a downloaded release; nothing before one is ready. */
        install() {
            if (preview) console.log('[update] preview: install skipped')
            else if (state.kind === 'ready') driver?.install()
        },
        preview: () => preview,
        /** Dev tools: shows a made-up state, or null for the real one again. */
        setPreview(next: UpdatePreview | null) {
            preview = next
            options.onState(shownState())
        },
        /** The device setting: timed checks on or off. A check the user asks for runs either way. */
        setAutomatic(on: boolean) {
            // Every device settings save calls this; only a change may restart the countdown.
            if (on === (timer !== undefined)) return
            stopTimer()
            if (!on || mode === 'none') return
            const tick = () => {
                void run(false)
                timer = setTimeout(tick, CHECK_INTERVAL_MS)
                timer.unref?.()
            }
            timer = setTimeout(tick, options.skipFirstCheck ? CHECK_INTERVAL_MS : FIRST_CHECK_MS)
            timer.unref?.()
        },
        stop: stopTimer,
    }
}
