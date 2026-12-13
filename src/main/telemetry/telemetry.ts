// One choke point for consent and scrubbing, so no caller or adapter can send around them (docs/telemetry.md).
import { errorParts, type ErrorParts } from '../../shared/telemetry'
import { crashReportOf, type CrashOrigin, type CrashReport } from './scrub'
import {
    isUsageEvent,
    scrubProps,
    type SentProps,
    type UsageEventName,
    type UsageProps,
} from './events'
import { createCrashAdapter } from './crashAdapter'
import { createUsageAdapter } from './usageAdapter'

/** What every payload may say about the app itself. Nothing about the machine or the user. */
export type TelemetryEnv = {
    appVersion: string
    /** `macOS`, `Windows` or `Linux`. */
    osName: string
    /** Unpackaged builds, so a dev run with keys set is told apart. */
    debug: boolean
}

/** One vendor's transport. Swapping a vendor rewrites one of these, nothing else. */
export type CrashAdapter = { send(report: CrashReport): Promise<void> }
export type UsageAdapter = { send(name: UsageEventName, props: SentProps): Promise<void> }
/** Injected so tests read the request instead of sending it. */
export type Fetch = (url: string, init: RequestInit) => Promise<Response>

/** The OS by name only; its version says more about the machine than crash grouping needs. */
export function osName(platform: NodeJS.Platform = process.platform) {
    if (platform === 'darwin') return 'macOS'
    return platform === 'win32' ? 'Windows' : 'Linux'
}

export type TelemetryKeys = {
    /** The crash vendor's key, from `TWOWEEKS_CRASH_KEY` at build time. Unset sends no crashes. */
    crash?: string
    /** The usage vendor's key, from `TWOWEEKS_USAGE_KEY`. Unset sends no events. */
    usage?: string
}

// Per launch, so a loop that throws on every frame can't flood the vendor or the user's network.
const MAX_CRASHES = 25
const MAX_EVENTS = 500

let consent = false
let crashAdapter: CrashAdapter | null = null
let usageAdapter: UsageAdapter | null = null
let crashesSent = 0
let eventsSent = 0
const seenCrashes = new Set<string>()

/** One adapter per half whose key the build has; a missing key leaves that half off. */
export function telemetryAdapters(keys: TelemetryKeys, env: TelemetryEnv): TelemetryAdapters {
    return {
        crash: keys.crash ? createCrashAdapter(keys.crash, env) : null,
        usage: keys.usage ? createUsageAdapter(keys.usage, env) : null,
    }
}

export type TelemetryAdapters = { crash: CrashAdapter | null; usage: UsageAdapter | null }

/** Off until setTelemetryConsent: nothing is sent before the device settings are read. */
export function initTelemetry(adapters: TelemetryAdapters) {
    crashAdapter = adapters.crash
    usageAdapter = adapters.usage
    consent = false
    crashesSent = 0
    eventsSent = 0
    seenCrashes.clear()
}

/** From the device settings row, at startup and on every save. Off stops the next send. */
export function setTelemetryConsent(on: boolean) {
    consent = on
}

/** Main's own uncaught errors. Without consent they're dropped, like everything else here. */
export function captureMainErrors() {
    // The monitor only watches, so Electron's own error dialog still shows.
    process.on('uncaughtExceptionMonitor', (err) => captureException(err, 'main'))
    // A listener replaces Electron's warning, so this logs the rejection in its place.
    process.on('unhandledRejection', (reason) => {
        console.error('[main] unhandled rejection:', reason)
        captureException(reason, 'main-rejection')
    })
}

export function captureException(error: unknown, origin: CrashOrigin) {
    captureErrorParts(errorParts(error), origin)
}

/** For an error that arrives as parts (over IPC, or a process that's gone). */
export function captureErrorParts(parts: ErrorParts, origin: CrashOrigin) {
    const adapter = crashAdapter
    if (!consent || !adapter || crashesSent >= MAX_CRASHES) return
    const report = crashReportOf(parts, origin)
    // The same crash again in a launch tells the vendor nothing new.
    const key = `${report.type}|${report.message}|${report.frames[0]?.file}:${report.frames[0]?.line}`
    if (seenCrashes.has(key)) return
    seenCrashes.add(key)
    crashesSent++
    deliver(() => adapter.send(report), 'crash report')
}

/** A renderer, GPU or utility process that died. Electron's names for it say nothing about the user. */
export function captureProcessGone(kind: string, reason: string, exitCode: number) {
    // A clean exit is a page closing with its window, not a crash.
    if (reason === 'clean-exit') return
    captureErrorParts(
        { name: 'ProcessGone', message: `${kind} ${reason}, exit code ${exitCode}`, stack: null },
        'process-gone',
    )
}

export function track<E extends UsageEventName>(name: E, props: UsageProps<E>) {
    trackUnchecked(name, props)
}

/** For an event named over IPC; unknown names are dropped. */
export function trackUnchecked(name: string, props: Record<string, unknown>) {
    const adapter = usageAdapter
    if (!consent || !adapter || eventsSent >= MAX_EVENTS || !isUsageEvent(name)) return
    eventsSent++
    deliver(() => adapter.send(name, scrubProps(name, props)), 'usage event')
}

// Fire and forget: a vendor that's down must never fail what the user was doing.
function deliver(send: () => Promise<void>, what: string) {
    void send().catch((err: unknown) => {
        console.warn(`[telemetry] ${what} not sent:`, err instanceof Error ? err.message : err)
    })
}
