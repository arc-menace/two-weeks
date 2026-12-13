// Aptabase by plain POST: its SDK keeps a session id across events and sends OS version and locale.
import { randomInt } from 'node:crypto'
import type { Fetch, TelemetryEnv, UsageAdapter } from './telemetry'

// The region is the key's middle part, `A-EU-1234567890`.
const HOSTS: Record<string, string> = {
    EU: 'https://eu.aptabase.com',
    US: 'https://us.aptabase.com',
}

/** The ingest endpoint for an app key; null when it isn't one. */
export function aptabaseEndpoint(appKey: string): string | null {
    const [prefix, region, id] = appKey.split('-')
    const host = region ? HOSTS[region] : undefined
    return prefix === 'A' && id && host ? `${host}/api/v0/event` : null
}

/** Aptabase wants a session id; a fresh one per event, so no two events can be linked. */
export function oneEventSession(): string {
    return `${Math.floor(Date.now() / 1000)}${String(randomInt(100_000_000)).padStart(8, '0')}`
}

export function createUsageAdapter(
    appKey: string,
    env: TelemetryEnv,
    send: Fetch = fetch,
): UsageAdapter | null {
    const endpoint = aptabaseEndpoint(appKey)
    if (!endpoint) {
        console.warn('[telemetry] the usage key is not an Aptabase app key; usage events are off')
        return null
    }
    return {
        async send(name, props) {
            const response = await send(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'App-Key': appKey,
                    'User-Agent': `two-weeks/${env.appVersion}`,
                },
                body: JSON.stringify({
                    timestamp: new Date().toISOString(),
                    sessionId: oneEventSession(),
                    eventName: name,
                    systemProps: {
                        isDebug: env.debug,
                        osName: env.osName,
                        appVersion: env.appVersion,
                        sdkVersion: `two-weeks@${env.appVersion}`,
                    },
                    props,
                }),
            })
            if (!response.ok) throw new Error(`Aptabase answered ${response.status}`)
        },
    }
}
