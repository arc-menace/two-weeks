// The updater's rules (sc-134): what each check finds in notify and install mode, that only a
// check the user asked for shows progress and failure, when the timer runs, and the dev preview.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UPDATE_PREVIEWS, type UpdateState } from '../../../src/shared/appUpdate'
import {
    CHECK_INTERVAL_MS,
    CHECK_TIMEOUT_MS,
    createUpdater,
    FIRST_CHECK_MS,
    type InstallEvent,
    type LatestRelease,
    type UpdaterOptions,
} from '../../../src/main/update/updater'

const RELEASE = { version: '1.1.0', url: 'https://github.com/o/r/releases/tag/v1.1.0' }

let states: UpdateState[]

beforeEach(() => {
    states = []
    vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
})

function notifier(latestRelease: LatestRelease, extra: Partial<UpdaterOptions> = {}) {
    return createUpdater({
        mode: 'notify',
        version: '1.0.0',
        latestRelease,
        onState: (state) => states.push(state),
        ...extra,
    })
}

/** A Squirrel stand-in: `emit` plays an autoUpdater event. */
function installer() {
    let listener: (event: InstallEvent) => void = () => {}
    const driver = {
        check: vi.fn(),
        install: vi.fn(),
        onEvent: (next: (event: InstallEvent) => void) => (listener = next),
    }
    const updater = createUpdater({
        mode: 'install',
        version: '1.0.0',
        driver,
        latestRelease: () => Promise.reject(new Error('install mode asks Squirrel')),
        onState: (state) => states.push(state),
    })
    return { updater, driver, emit: (event: InstallEvent) => listener(event) }
}

describe('notify mode', () => {
    it('offers a newer release with its page', async () => {
        const updater = notifier(() => Promise.resolve(RELEASE))
        await updater.check()
        expect(states).toEqual([
            { kind: 'checking' },
            { kind: 'available', version: '1.1.0', url: RELEASE.url },
        ])
    })

    it('is up to date when the latest is this version, older, or there is none', async () => {
        for (const latest of [
            { ...RELEASE, version: '1.0.0' },
            { ...RELEASE, version: '0.9.0' },
            null,
        ]) {
            const updater = notifier(() => Promise.resolve(latest))
            await updater.check()
            expect(updater.state()).toEqual({ kind: 'upToDate' })
        }
    })

    it('shows a failed check the user asked for', async () => {
        const updater = notifier(() => Promise.reject(new Error('offline')))
        await updater.check()
        expect(updater.state()).toEqual({ kind: 'failed' })
    })
})

describe('install mode', () => {
    it('downloads, then is ready under the name Squirrel gives', async () => {
        const { updater, driver, emit } = installer()
        await updater.check()
        expect(driver.check).toHaveBeenCalledOnce()
        emit({ kind: 'available' })
        emit({ kind: 'downloaded', version: '1.1.0' })
        expect(states).toEqual([
            { kind: 'checking' },
            { kind: 'downloading' },
            { kind: 'ready', version: '1.1.0' },
        ])
    })

    it('installs only once one is ready', async () => {
        const { updater, driver, emit } = installer()
        updater.install()
        expect(driver.install).not.toHaveBeenCalled()
        await updater.check()
        emit({ kind: 'downloaded', version: null })
        updater.install()
        expect(driver.install).toHaveBeenCalledOnce()
    })

    it("doesn't check again while one downloads or waits for a restart", async () => {
        const { updater, driver, emit } = installer()
        await updater.check()
        emit({ kind: 'available' })
        await updater.check()
        emit({ kind: 'downloaded', version: '1.1.0' })
        await updater.check()
        expect(driver.check).toHaveBeenCalledOnce()
    })

    it('shows a Squirrel error after a check the user asked for', async () => {
        const { updater, emit } = installer()
        await updater.check()
        emit({ kind: 'error', error: new Error('feed down') })
        expect(updater.state()).toEqual({ kind: 'failed' })
    })

    it('fails a check Squirrel refuses to start', async () => {
        const { updater, driver } = installer()
        driver.check.mockImplementation(() => {
            throw new Error('no feed url')
        })
        await updater.check()
        expect(updater.state()).toEqual({ kind: 'failed' })
    })

    it('fails a download that errors, even from a timed check, so the next check runs', async () => {
        vi.useFakeTimers()
        const { updater, driver, emit } = installer()
        updater.setAutomatic(true)
        await vi.advanceTimersByTimeAsync(FIRST_CHECK_MS)
        emit({ kind: 'available' })
        emit({ kind: 'error', error: new Error('download cut off') })
        expect(updater.state()).toEqual({ kind: 'failed' })
        await updater.check()
        expect(driver.check).toHaveBeenCalledTimes(2)
    })

    it('fails a check Squirrel never answers, and the next one runs', async () => {
        vi.useFakeTimers()
        const { updater, driver } = installer()
        await updater.check()
        await vi.advanceTimersByTimeAsync(CHECK_TIMEOUT_MS)
        expect(updater.state()).toEqual({ kind: 'failed' })
        await updater.check()
        expect(driver.check).toHaveBeenCalledTimes(2)
    })

    it('gives the download no time limit once Squirrel found one', async () => {
        vi.useFakeTimers()
        const { updater, emit } = installer()
        await updater.check()
        emit({ kind: 'available' })
        await vi.advanceTimersByTimeAsync(CHECK_TIMEOUT_MS * 10)
        expect(updater.state()).toEqual({ kind: 'downloading' })
    })
})

describe('a check the user asks for during a timed one', () => {
    beforeEach(() => vi.useFakeTimers())

    it('joins it instead of asking Squirrel twice, and shows its progress', async () => {
        const { updater, driver } = installer()
        updater.setAutomatic(true)
        await vi.advanceTimersByTimeAsync(FIRST_CHECK_MS)
        await updater.check()
        expect(driver.check).toHaveBeenCalledOnce()
        expect(updater.state()).toEqual({ kind: 'checking' })
    })

    it("joins it in notify mode, and shows the timed check's failure as its own", async () => {
        let reject: (err: Error) => void = () => {}
        const latest = vi.fn<LatestRelease>(() => new Promise((_resolve, fail) => (reject = fail)))
        const updater = notifier(latest)
        updater.setAutomatic(true)
        await vi.advanceTimersByTimeAsync(FIRST_CHECK_MS)
        await updater.check()
        reject(new Error('offline'))
        await vi.advanceTimersByTimeAsync(0)
        expect(latest).toHaveBeenCalledOnce()
        expect(updater.state()).toEqual({ kind: 'failed' })
    })
})

describe('timed checks', () => {
    beforeEach(() => vi.useFakeTimers())

    it('run after startup settles, then on the interval', async () => {
        const latest = vi.fn<LatestRelease>().mockResolvedValue(null)
        notifier(latest).setAutomatic(true)
        await vi.advanceTimersByTimeAsync(FIRST_CHECK_MS - 1)
        expect(latest).not.toHaveBeenCalled()
        await vi.advanceTimersByTimeAsync(1)
        expect(latest).toHaveBeenCalledOnce()
        await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS)
        expect(latest).toHaveBeenCalledTimes(2)
    })

    it('wait a full interval on the first run after install', async () => {
        const latest = vi.fn<LatestRelease>().mockResolvedValue(null)
        notifier(latest, { skipFirstCheck: true }).setAutomatic(true)
        await vi.advanceTimersByTimeAsync(FIRST_CHECK_MS)
        expect(latest).not.toHaveBeenCalled()
        await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS)
        expect(latest).toHaveBeenCalledOnce()
    })

    it("don't show progress, and a failure keeps what the last check found", async () => {
        const latest = vi.fn<LatestRelease>().mockResolvedValueOnce(RELEASE)
        latest.mockRejectedValue(new Error('offline'))
        const updater = notifier(latest)
        updater.setAutomatic(true)
        await vi.advanceTimersByTimeAsync(FIRST_CHECK_MS + CHECK_INTERVAL_MS)
        expect(latest).toHaveBeenCalledTimes(2)
        expect(states).toEqual([{ kind: 'available', version: '1.1.0', url: RELEASE.url }])
    })

    it('stop when turned off, and turning on again restarts the countdown only on a change', async () => {
        const latest = vi.fn<LatestRelease>().mockResolvedValue(null)
        const updater = notifier(latest)
        updater.setAutomatic(true)
        await vi.advanceTimersByTimeAsync(FIRST_CHECK_MS / 2)
        // Another device setting saved: same value, the countdown goes on.
        updater.setAutomatic(true)
        await vi.advanceTimersByTimeAsync(FIRST_CHECK_MS / 2)
        expect(latest).toHaveBeenCalledOnce()
        updater.setAutomatic(false)
        await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS * 2)
        expect(latest).toHaveBeenCalledOnce()
    })

    it('never run in a dev build, which reads as unsupported', async () => {
        const latest = vi.fn<LatestRelease>()
        const updater = notifier(latest, { mode: 'none' })
        updater.setAutomatic(true)
        await updater.check()
        await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS * 2)
        expect(latest).not.toHaveBeenCalled()
        expect(updater.state()).toEqual({ kind: 'unsupported' })
    })
})

describe("the dev tools' preview", () => {
    it('shows its state in a dev build, and the real one again when cleared', () => {
        const updater = notifier(vi.fn<LatestRelease>(), { mode: 'none' })
        updater.setPreview('available')
        expect(updater.state()).toEqual(UPDATE_PREVIEWS.available)
        expect(updater.preview()).toBe('available')
        updater.setPreview(null)
        expect(updater.state()).toEqual({ kind: 'unsupported' })
        expect(states).toEqual([UPDATE_PREVIEWS.available, { kind: 'unsupported' }])
    })

    it('holds back what a real check finds until cleared', async () => {
        vi.useFakeTimers()
        const updater = notifier(() => Promise.resolve(RELEASE))
        updater.setPreview('failed')
        updater.setAutomatic(true)
        await vi.advanceTimersByTimeAsync(FIRST_CHECK_MS)
        expect(states).toEqual([UPDATE_PREVIEWS.failed])
        updater.setPreview(null)
        expect(updater.state()).toEqual({ kind: 'available', version: '1.1.0', url: RELEASE.url })
    })

    it("can't check or install for real while set", async () => {
        vi.spyOn(console, 'log').mockImplementation(() => {})
        const { updater, driver, emit } = installer()
        await updater.check()
        emit({ kind: 'downloaded', version: '1.1.0' })
        updater.setPreview('ready')
        updater.install()
        await updater.check()
        expect(driver.install).not.toHaveBeenCalled()
        expect(driver.check).toHaveBeenCalledOnce()
    })
})
