import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
    captureErrorParts,
    captureException,
    captureProcessGone,
    initTelemetry,
    noteDocumentEdits,
    sendDocumentEdits,
    setTelemetryConsent,
    track,
    readForUsage,
    trackOnce,
    withUsageOrigin,
    type CrashAdapter,
    type TelemetryEnv,
    type UsageAdapter,
} from '../../../src/main/telemetry/telemetry'
import { createCrashAdapter, parseDsn, sentryEvent } from '../../../src/main/telemetry/crashAdapter'
import { aptabaseEndpoint, createUsageAdapter } from '../../../src/main/telemetry/usageAdapter'

const ENV: TelemetryEnv = { appVersion: '1.2.3', osName: 'macOS', debug: false }

let crash: { send: ReturnType<typeof vi.fn<CrashAdapter['send']>> }
let usage: { send: ReturnType<typeof vi.fn<UsageAdapter['send']>> }

beforeEach(() => {
    crash = { send: vi.fn<CrashAdapter['send']>().mockResolvedValue(undefined) }
    usage = { send: vi.fn<UsageAdapter['send']>().mockResolvedValue(undefined) }
    initTelemetry({ crash, usage })
})

describe('consent', () => {
    it('sends nothing before consent is given', () => {
        captureException(new Error('boom'), 'main')
        track('pro or con added', { side: 'pro' })
        expect(crash.send).not.toHaveBeenCalled()
        expect(usage.send).not.toHaveBeenCalled()
    })

    it('sends once given, and stops at once when revoked', () => {
        setTelemetryConsent(true)
        captureException(new Error('first'), 'main')
        track('pro or con added', { side: 'pro' })
        setTelemetryConsent(false)
        captureException(new Error('second'), 'main')
        track('pro or con added', { side: 'pro' })
        expect(crash.send).toHaveBeenCalledOnce()
        expect(usage.send).toHaveBeenCalledOnce()
    })

    it('starts off again when re-initialized', () => {
        setTelemetryConsent(true)
        initTelemetry({ crash, usage })
        track('pro or con added', { side: 'pro' })
        expect(usage.send).not.toHaveBeenCalled()
    })
})

describe('crash reports', () => {
    beforeEach(() => setTelemetryConsent(true))

    it('hands the adapter a scrubbed report', () => {
        captureException(new Error("no company 'Acme Rockets'"), 'ipc')
        expect(crash.send).toHaveBeenCalledWith(
            expect.objectContaining({
                type: 'Error',
                message: 'no company <quoted>',
                origin: 'ipc',
            }),
        )
    })

    it('sends the same crash once per launch', () => {
        // One line, so both have the same stack.
        for (let i = 0; i < 2; i++) captureException(new Error('same'), 'main')
        expect(crash.send).toHaveBeenCalledOnce()
    })

    it('stops after a cap, so a loop of errors cannot flood', () => {
        for (let i = 0; i < 100; i++) captureException(new Error(`error ${i}`), 'main')
        expect(crash.send.mock.calls.length).toBeLessThan(100)
    })

    it('reports a dead process by its kind and reason, but not a clean exit', () => {
        captureProcessGone('GPU', 'crashed', 5)
        captureProcessGone('renderer', 'clean-exit', 0)
        expect(crash.send).toHaveBeenCalledOnce()
        expect(crash.send).toHaveBeenCalledWith(
            expect.objectContaining({
                type: 'ProcessGone',
                message: 'GPU crashed, exit code 5',
                origin: 'process-gone',
            }),
        )
    })

    it('survives an adapter that fails', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
        crash.send.mockRejectedValue(new Error('offline'))
        captureErrorParts({ name: 'Error', message: 'x', stack: null }, 'renderer')
        await vi.waitFor(() => expect(warn).toHaveBeenCalled())
        warn.mockRestore()
    })
})

describe('usage events', () => {
    beforeEach(() => setTelemetryConsent(true))

    it('hands the adapter only the declared fields, marked as from the app', () => {
        const props = { side: 'pro', text: 'Remote' } as unknown as { side: 'pro' }
        track('pro or con added', props)
        expect(usage.send).toHaveBeenCalledWith('pro or con added', { side: 'pro', origin: 'app' })
    })

    it('marks an event fired inside a CLI or MCP request with its origin', async () => {
        await withUsageOrigin('mcp', async () => {
            await Promise.resolve()
            track('pro or con added', { side: 'con' })
        })
        withUsageOrigin('cli', () => track('pro or con added', { side: 'pro' }))
        track('pro or con added', { side: 'pro' })
        expect(usage.send.mock.calls.map(([, props]) => props.origin)).toEqual([
            'mcp',
            'cli',
            'app',
        ])
    })

    it('sends a once-per-launch event the first time its key is seen', () => {
        trackOnce('drag', 'document exported', { format: 'pdf', route: 'drag' })
        trackOnce('drag', 'document exported', { format: 'pdf', route: 'drag' })
        expect(usage.send).toHaveBeenCalledOnce()
        initTelemetry({ crash, usage })
        setTelemetryConsent(true)
        trackOnce('drag', 'document exported', { format: 'pdf', route: 'drag' })
        expect(usage.send).toHaveBeenCalledTimes(2)
    })

    it('reads for usage only with consent, and turns a failed read into null', async () => {
        const read = vi.fn(() => Promise.resolve('kind'))
        vi.spyOn(console, 'warn').mockImplementation(() => undefined)
        expect(await readForUsage(() => Promise.reject(new Error('gone')))).toBeNull()
        expect(await readForUsage(read)).toBe('kind')
        setTelemetryConsent(false)
        expect(await readForUsage(read)).toBeNull()
        expect(read).toHaveBeenCalledOnce()
    })

    it('does not spend a once-per-launch key while consent is off', () => {
        setTelemetryConsent(false)
        trackOnce('drag', 'document exported', { format: 'pdf', route: 'drag' })
        setTelemetryConsent(true)
        trackOnce('drag', 'document exported', { format: 'pdf', route: 'drag' })
        expect(usage.send).toHaveBeenCalledOnce()
    })
})

describe('document edited', () => {
    beforeEach(() => setTelemetryConsent(true))
    const sent = () => usage.send.mock.calls.map(([, props]) => props.how)

    it('sends one event per document at quit, `both` when separate saves held each kind', async () => {
        noteDocumentEdits('a', ['hand'])
        noteDocumentEdits('b', ['ai'])
        noteDocumentEdits('c', ['hand'])
        noteDocumentEdits('c', ['hand'])
        noteDocumentEdits('c', ['ai'])
        expect(usage.send).not.toHaveBeenCalled()
        await sendDocumentEdits()
        expect(sent()).toEqual(['hand', 'ai', 'both'])
        await sendDocumentEdits()
        expect(usage.send).toHaveBeenCalledTimes(3)
    })

    it('sends only `how` and the origin, never which document', async () => {
        noteDocumentEdits('jobs/Acme/Resume', ['hand'])
        await sendDocumentEdits()
        expect(usage.send).toHaveBeenCalledExactlyOnceWith('document edited', {
            how: 'hand',
            origin: 'app',
        })
    })

    it("sends nothing for a document whose saves held only the Style form's or no edits", async () => {
        noteDocumentEdits('a', ['style-form'])
        noteDocumentEdits('b', [])
        await sendDocumentEdits()
        expect(usage.send).not.toHaveBeenCalled()
    })

    it('never sends an edit from before consent was withdrawn, or from while it was off', async () => {
        noteDocumentEdits('a', ['hand'])
        setTelemetryConsent(false)
        noteDocumentEdits('b', ['ai'])
        setTelemetryConsent(true)
        await sendDocumentEdits()
        expect(usage.send).not.toHaveBeenCalled()
    })

    it('waits for the events to leave, but not past its limit', async () => {
        let deliver!: () => void
        usage.send.mockReturnValueOnce(new Promise<void>((resolve) => (deliver = resolve)))
        noteDocumentEdits('a', ['hand'])
        let left = false
        const leaving = sendDocumentEdits().then(() => (left = true))
        await Promise.resolve()
        expect(left).toBe(false)
        deliver()
        await leaving

        usage.send.mockReturnValueOnce(new Promise<void>(() => undefined))
        noteDocumentEdits('a', ['hand'])
        await sendDocumentEdits(1)
    })
})

type Json = Record<string, unknown>
const parse = (line: string) => JSON.parse(line) as Json
/** The envelope's lines: header, item header, event. */
const envelope = (body: string) => body.split('\n').map(parse)

/** A fetch that records each body and answers 200. */
function recordingFetch() {
    const bodies: string[] = []
    const urls: string[] = []
    const fetch = vi.fn((url: string, init: RequestInit) => {
        urls.push(url)
        bodies.push(typeof init.body === 'string' ? init.body : '')
        return Promise.resolve(new Response(null, { status: 200 }))
    })
    return { fetch, bodies, urls }
}

describe('the Sentry adapter', () => {
    const DSN = 'https://abc123@o42.ingest.de.sentry.io/77'

    it('reads a DSN', () => {
        expect(parseDsn(DSN)).toEqual({
            endpoint: 'https://o42.ingest.de.sentry.io/api/77/envelope/',
            key: 'abc123',
        })
        expect(parseDsn('not a dsn')).toBeNull()
        expect(parseDsn('https://o42.ingest.de.sentry.io/77')).toBeNull()
    })

    it('is off for a key that is not a DSN', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
        expect(createCrashAdapter('nope', ENV)).toBeNull()
        warn.mockRestore()
    })

    it('posts an envelope with no user, no machine and a fresh event id each time', async () => {
        const { fetch, bodies, urls } = recordingFetch()
        initTelemetry({ crash: createCrashAdapter(DSN, ENV, fetch), usage: null })
        setTelemetryConsent(true)
        const error = new Error(`saving 'Acme Rockets' for jane@acme.com`)
        error.stack = `Error: ${error.message}\n    at save (/Users/jane/Documents/two weeks/main.js:1:1)`
        captureException(error, 'main')
        captureException(new Error('second'), 'main')
        await vi.waitFor(() => expect(bodies).toHaveLength(2))

        expect(urls[0]).toBe('https://o42.ingest.de.sentry.io/api/77/envelope/')
        for (const text of ['Acme', 'jane', 'Documents']) expect(bodies[0]).not.toContain(text)
        const [header, item, event] = envelope(bodies[0]!)
        expect(item).toEqual({ type: 'event' })
        expect(event?.event_id).toBe(header?.event_id)
        expect(event).not.toHaveProperty('user')
        expect(event).not.toHaveProperty('server_name')
        expect(event).toMatchObject({
            release: 'two-weeks@1.2.3',
            environment: 'production',
            contexts: { os: { name: 'macOS' } },
            exception: { values: [{ type: 'Error', value: 'saving <quoted> for <email>' }] },
        })
        expect(envelope(bodies[1]!)[0]?.event_id).not.toBe(header?.event_id)
    })

    // What the release workflow uploads the source maps under: `~/app.asar/.vite/...`, one dist per OS
    it("gives the app's own frames the path and dist its source maps are uploaded under", async () => {
        const { fetch, bodies } = recordingFetch()
        const windows = { ...ENV, osName: 'Windows' }
        initTelemetry({ crash: createCrashAdapter(DSN, windows, fetch), usage: null })
        setTelemetryConsent(true)
        const error = new Error('boom')
        error.stack = [
            'Error: boom',
            '    at a (C:\\Users\\jane\\app-1.2.3\\resources\\app.asar\\.vite\\build\\main.cjs:1:20)',
            '    at b (file:///C:/Users/jane/resources/app.asar/.vite/renderer/main_window/assets/x-1.js:2:30)',
            '    at c (node:events:3:40)',
            '    at d (C:\\Users\\jane\\other.js:4:50)',
        ].join('\n')
        captureException(error, 'main')
        await vi.waitFor(() => expect(bodies).toHaveLength(1))

        expect(bodies[0]).not.toContain('jane')
        const event = envelope(bodies[0]!)[2] as unknown as ReturnType<typeof sentryEvent>
        expect(event.dist).toBe('windows')
        const frames = event.exception.values[0]!.stacktrace.frames.toReversed()
        expect(frames.map((frame) => frame.abs_path)).toEqual([
            'app:///app.asar/.vite/build/main.cjs',
            'app:///app.asar/.vite/renderer/main_window/assets/x-1.js',
            undefined,
            undefined,
        ])
    })
})

describe('the Aptabase adapter', () => {
    it('picks the region from the key', () => {
        expect(aptabaseEndpoint('A-EU-1234567890')).toBe('https://eu.aptabase.com/api/v0/event')
        expect(aptabaseEndpoint('A-US-1234567890')).toBe('https://us.aptabase.com/api/v0/event')
        expect(aptabaseEndpoint('A-XX-1')).toBeNull()
        expect(aptabaseEndpoint('nope')).toBeNull()
    })

    it('posts the event with a session id that links nothing', async () => {
        const { fetch, bodies } = recordingFetch()
        initTelemetry({ crash: null, usage: createUsageAdapter('A-EU-1234567890', ENV, fetch) })
        setTelemetryConsent(true)
        track('pro or con added', { side: 'pro' })
        track('pro or con added', { side: 'con' })
        await vi.waitFor(() => expect(bodies).toHaveLength(2))

        const [first, second] = bodies.map(parse)
        expect(first).toMatchObject({
            eventName: 'pro or con added',
            props: { side: 'pro', origin: 'app' },
            systemProps: { isDebug: false, osName: 'macOS', appVersion: '1.2.3' },
        })
        expect(Object.keys(first ?? {}).sort()).toEqual(
            ['eventName', 'props', 'sessionId', 'systemProps', 'timestamp'].sort(),
        )
        expect(first?.systemProps).not.toHaveProperty('locale')
        expect(first?.systemProps).not.toHaveProperty('osVersion')
        expect(first?.sessionId).not.toBe(second?.sessionId)
    })
})
