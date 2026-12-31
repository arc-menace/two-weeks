// One choke point for consent and scrubbing, so no caller or adapter can send around them (docs/telemetry.md).
import { AsyncLocalStorage } from 'node:async_hooks'
import type { EditSource } from '../../shared/documents'
import { errorParts, type ErrorParts } from '../../shared/telemetry'
import { crashReportOf, type CrashOrigin, type CrashReport } from './scrub'
import {
    scrubProps,
    type SentProps,
    type UsageEventName,
    type UsageOrigin,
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
const sentOnce = new Set<string>()
/** Whose edits each document's saves held this launch, until quit: only then is `both` known. */
const documentEdits = new Map<string, Set<'hand' | 'ai'>>()
const sending = new Set<Promise<boolean>>()
// The socket server sets it for a request; anything else (the window, a timer it started) is the app.
const requestOrigin = new AsyncLocalStorage<UsageOrigin>()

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
    sentOnce.clear()
    documentEdits.clear()
}

/** From the device settings row, at startup and on every save. Off stops the next send. */
export function setTelemetryConsent(on: boolean) {
    consent = on
    // Turned back on, it must not send what was noted before it went off.
    if (!on) documentEdits.clear()
}

/** Main's own uncaught errors. They always reach the log; without consent nothing is sent. */
export function captureMainErrors() {
    // The monitor only watches, so Electron's own error dialog still shows.
    process.on('uncaughtExceptionMonitor', (err) => {
        console.error('[main] uncaught exception:', err)
        captureException(err, 'main')
    })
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
    void deliver(() => adapter.send(report), 'crash report')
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

/** Runs `fn` as a CLI or MCP request, so the events it fires say so. */
export function withUsageOrigin<T>(origin: UsageOrigin, fn: () => T): T {
    return requestOrigin.run(origin, fn)
}

export const usageOrigin = (): UsageOrigin => requestOrigin.getStore() ?? 'app'

/** Call after the write commits: an event for a save that rolled back would count what didn't happen. */
export function track<E extends UsageEventName>(name: E, props: UsageProps<E>) {
    const adapter = usageAdapter
    if (!consent || !adapter || eventsSent >= MAX_EVENTS) return
    eventsSent++
    const sent = { ...scrubProps(name, props), origin: usageOrigin() }
    void deliver(() => adapter.send(name, sent), 'usage event')
}

/**
 * `track` for an event that must arrive: whether it did, or null when usage events are off.
 * Outside the launch cap, which an app left open for weeks can reach; the caller limits its sends.
 */
export async function trackConfirmed<E extends UsageEventName>(
    name: E,
    props: UsageProps<E>,
): Promise<boolean | null> {
    const adapter = usageAdapter
    if (!consent || !adapter) return null
    const sent = { ...scrubProps(name, props), origin: usageOrigin() }
    return deliver(() => adapter.send(name, sent), 'usage event')
}

/**
 * A read only a usage event needs. Null without consent, so nothing is read for nothing, and
 * null when it fails: the write it follows has landed and mustn't be reported as failed.
 */
export async function readForUsage<T>(read: () => Promise<T>): Promise<T | null> {
    if (!consent || !usageAdapter) return null
    try {
        return await read()
    } catch (err) {
        console.warn('[telemetry] usage read failed:', err)
        return null
    }
}

/** For what repeats without saying more each time (a drag, a style edit): the first per `key` a launch. */
export function trackOnce<E extends UsageEventName>(key: string, name: E, props: UsageProps<E>) {
    if (!consent || sentOnce.has(key)) return
    sentOnce.add(key)
    track(name, props)
}

/** Call after a document's save. `document` only tells documents apart here and is never sent. */
export function noteDocumentEdits(document: string, edits: readonly EditSource[]) {
    if (!consent || !usageAdapter) return
    for (const source of edits) {
        // The Style form has `style editor used`.
        if (source === 'style-form') continue
        const noted = documentEdits.get(document) ?? new Set()
        documentEdits.set(document, noted.add(source))
    }
}

/** At quit: one event per document edited. Waits up to `ms` for them to leave, or the exit would drop them. */
export async function sendDocumentEdits(ms = 2000) {
    const edited = [...documentEdits.values()]
    documentEdits.clear()
    if (!edited.length) return
    for (const [first, second] of edited)
        track('document edited', { how: second ? 'both' : first! })
    let timer: NodeJS.Timeout | undefined
    const timeout = new Promise<void>((resolve) => (timer = setTimeout(resolve, ms)))
    await Promise.race([Promise.all(sending), timeout])
    clearTimeout(timer)
}

// Never rejects: a vendor that's down must never fail what the user was doing.
function deliver(send: () => Promise<void>, what: string): Promise<boolean> {
    const sent = send()
        .then(
            () => true,
            (err: unknown) => {
                console.warn(`[telemetry] ${what} not sent:`, err)
                return false
            },
        )
        .finally(() => sending.delete(sent))
    sending.add(sent)
    return sent
}
