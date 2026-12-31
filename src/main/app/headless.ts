// The CLI side of the app: its socket, the headless launch mode, the idle quit
// and the exit record the CLI reads.
import { app } from 'electron'
import path from 'node:path'
import { rmSync, writeFileSync } from 'node:fs'
import { startRpcServer, type RpcServer } from '../../rpc/server'
import { lastExitFile, userDataDir, type LastExit } from '../../rpc/paths'
import { startedByCli } from '../../rpc/protocol'
import { easterEgg, officialCli } from './commandLine'
import { dbFile } from './paths'
import { getMainWindow } from './window'
import type { ExitReason, Lifecycle } from './lifecycle'

// The CLI starts the app with CLI_START_FLAG. Such an app has no window until asked,
// goes back to headless when its window closes, and quits once idle.
export const launchedByCli = startedByCli(process.argv)
const IDLE_MINUTES = Number(process.env.TWOWEEKS_IDLE_MINUTES) || 15
const startedAt = new Date()
let lastActivity = Date.now()

// A headless app stays out of the dock in release. Dev shows it, so a forgotten
// headless instance is easy to spot.
const hidesFromDock = launchedByCli && app.isPackaged

/** Chromium takes the old flag as its own, and under it a window never appears. Dropped here it does, drawn at 1x.
 *  Only once the instance lock is held: a second launch is told apart by its flag. */
export function dropChromiumHeadless() {
    app.commandLine.removeSwitch('headless')
}

/** Starts the idle clock over. */
export function markActivity() {
    lastActivity = Date.now()
}

export function hideFromDockIfHeadless() {
    if (hidesFromDock) app.dock?.hide()
}

/** A new run has no exit yet. */
export function clearLastExit() {
    rmSync(lastExitFile(app.getPath('userData')), { force: true })
}

export function recordExit(reason: ExitReason) {
    const record: LastExit = {
        reason,
        at: new Date().toISOString(),
        idleMinutes: IDLE_MINUTES,
    }
    try {
        writeFileSync(lastExitFile(app.getPath('userData')), JSON.stringify(record))
    } catch (err) {
        console.error('[cli] could not record the exit:', err)
    }
}

type CliOptions = {
    showWindow: () => void
    lifecycle: Lifecycle
    /** The idle quit runs this itself: once it has left running, before-quit no longer flushes. */
    flushBeforeQuit: () => Promise<unknown>
}

/** The CLI socket (see rpc/server.ts), then the idle watch. */
export async function startCliSocket({ showWindow, lifecycle, flushBeforeQuit }: CliOptions) {
    const userData = app.getPath('userData')
    const expected = userDataDir(app.isPackaged ? 'packaged' : 'dev', app.getAppPath())
    if (path.resolve(expected) !== path.resolve(userData)) {
        console.warn('[cli] userData is not where the CLI looks:', userData, expected)
    }
    const rpc = await startRpcServer(userData, {
        status: () => ({
            pid: process.pid,
            version: app.getVersion(),
            packaged: app.isPackaged,
            headless: getMainWindow() === null,
            launchedByCli,
            startedAt,
            idleMinutes: IDLE_MINUTES,
            dbFile: dbFile(),
        }),
        showWindow,
        quit: () => app.quit(),
        onActivity: markActivity,
        officialCli,
        easterEgg,
    })
    watchIdle(rpc, lifecycle, flushBeforeQuit)
}

/** A CLI-started app with no window, request or CLI just connecting quits after IDLE_MINUTES.
 *  The socket closes first, so a call racing the exit starts a new app instead. */
function watchIdle(rpc: RpcServer, lifecycle: Lifecycle, flushBeforeQuit: () => Promise<unknown>) {
    setInterval(() => {
        if (!launchedByCli || getMainWindow() || !lifecycle.isRunning()) return
        if (rpc.inFlight() > 0 || rpc.connecting() > 0) return
        if (Date.now() - lastActivity < IDLE_MINUTES * 60_000) return
        lifecycle.beginQuit('idle')
        console.log(`[cli] idle for ${IDLE_MINUTES} minutes, quitting`)
        // Flushed after the close, so a write from a call that was still finishing goes in too.
        void rpc
            .close()
            .finally(flushBeforeQuit)
            .finally(() => app.quit())
    }, 15_000).unref()
}
