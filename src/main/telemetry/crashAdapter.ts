// Sentry by plain POST: its SDK's own handlers, breadcrumbs and sessions would bypass the scrubber.
import { randomUUID } from 'node:crypto'
import type { CrashAdapter, Fetch, TelemetryEnv } from './telemetry'
import type { CrashReport } from './scrub'

/** The DSN's ingest endpoint and public key; null when it isn't a DSN. */
export function parseDsn(dsn: string): { endpoint: string; key: string } | null {
    let url: URL
    try {
        url = new URL(dsn)
    } catch {
        return null
    }
    const parts = url.pathname.split('/').filter(Boolean)
    const project = parts.pop()
    if (!url.username || !project) return null
    const prefix = parts.length ? `/${parts.join('/')}` : ''
    return {
        endpoint: `${url.protocol}//${url.host}${prefix}/api/${project}/envelope/`,
        key: url.username,
    }
}

/**
 * Sentry looks up source maps only for a frame whose path is absolute, which ours never are, and an uploaded
 * `~/app.asar/...` matches `app:///app.asar/...` (docs/telemetry.md, "Source maps").
 */
function sourceMapPath(file: string | null): string | undefined {
    if (file === null || file.startsWith('node:')) return undefined
    return `app:///${file.replace(/^\/+/, '')}`
}

/** Sentry's event: no user, no server name, no breadcrumbs, no request; only the scrubbed report. */
export function sentryEvent(report: CrashReport, env: TelemetryEnv, eventId: string) {
    return {
        event_id: eventId,
        timestamp: Date.now() / 1000,
        platform: 'node',
        level: 'error',
        release: `two-weeks@${env.appVersion}`,
        // Each OS's build has its own source maps under the same file names; the release workflow uploads them so
        dist: env.osName.toLowerCase(),
        environment: env.debug ? 'development' : 'production',
        tags: { origin: report.origin },
        contexts: { os: { name: env.osName } },
        exception: {
            values: [
                {
                    type: report.type,
                    value: report.message,
                    mechanism: { type: report.origin, handled: false },
                    // Sentry lists frames outermost first; V8 innermost first.
                    stacktrace: {
                        frames: report.frames.toReversed().map((frame) => ({
                            function: frame.function ?? '?',
                            filename: frame.file ?? '<other>',
                            abs_path: sourceMapPath(frame.file),
                            lineno: frame.line ?? undefined,
                            colno: frame.column ?? undefined,
                            in_app: frame.file !== null && !frame.file.startsWith('node:'),
                        })),
                    },
                },
            ],
        },
    }
}

export function createCrashAdapter(
    dsn: string,
    env: TelemetryEnv,
    send: Fetch = fetch,
): CrashAdapter | null {
    const target = parseDsn(dsn)
    if (!target) {
        console.warn('[telemetry] the crash key is not a Sentry DSN; crash reports are off')
        return null
    }
    return {
        async send(report) {
            const eventId = randomUUID().replaceAll('-', '')
            const body = [
                JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString() }),
                JSON.stringify({ type: 'event' }),
                JSON.stringify(sentryEvent(report, env, eventId)),
            ].join('\n')
            const response = await send(target.endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-sentry-envelope',
                    'User-Agent': `two-weeks/${env.appVersion}`,
                    'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${target.key}, sentry_client=two-weeks/${env.appVersion}`,
                },
                body,
            })
            if (!response.ok) throw new Error(`Sentry answered ${response.status}`)
        },
    }
}
