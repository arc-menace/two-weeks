// Records usage events as the vendor would get them, consent on, for tests of what a handler sends.
import { vi } from 'vitest'
import { initTelemetry, setTelemetryConsent } from '../../../src/main/telemetry/telemetry'
import type { SentProps, UsageEventName } from '../../../src/main/telemetry/events'

export type SentEvent = { name: UsageEventName; props: SentProps }

/** Call in the test (or a beforeEach); `sent()` lists what left since, `named` just one event's props. */
export function recordUsage() {
    const send = vi.fn((_name: UsageEventName, _props: SentProps) => Promise.resolve())
    initTelemetry({ crash: null, usage: { send } })
    setTelemetryConsent(true)
    const sent = (): SentEvent[] => send.mock.calls.map(([name, props]) => ({ name, props }))
    return {
        send,
        sent,
        named: (name: UsageEventName): SentProps[] =>
            sent()
                .filter((event) => event.name === name)
                .map((event) => event.props),
    }
}
