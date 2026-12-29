// The dev throttle's state and effects (shared/devThrottle.ts says what each option is).
// Electron-free apart from types, so http.ts and its tests can import it.
import type { WebContents } from 'electron'
import {
    CPU_LEVELS,
    DATA_LEVELS,
    DEFAULT_DEV_THROTTLE,
    NETWORK_LEVELS,
    type CpuLevel,
    type DataLevel,
    type DevThrottle,
    type NetworkLevel,
} from '../../shared/devThrottle'

let throttle: DevThrottle = structuredClone(DEFAULT_DEV_THROTTLE)

const DATA_MS: Record<DataLevel, number> = { '300 ms': 300, '1 s': 1000, '3 s': 3000 }
const CPU_RATES: Record<CpuLevel, number> = { '4×': 4, '6×': 6, '20×': 20 }

export function getDevThrottle(): DevThrottle {
    return structuredClone(throttle)
}

/** Validates the renderer's copy field by field; anything malformed keeps its current value. */
export function setDevThrottle(next: unknown): DevThrottle {
    const input = (next ?? {}) as Partial<
        Record<keyof DevThrottle, { on?: unknown; level?: unknown }>
    >
    const pick = <L extends string>(
        current: { on: boolean; level: L },
        given: { on?: unknown; level?: unknown } | undefined,
        levels: readonly L[],
    ) => ({
        on: typeof given?.on === 'boolean' ? given.on : current.on,
        level: levels.includes(given?.level as L) ? (given!.level as L) : current.level,
    })
    throttle = {
        data: pick(throttle.data, input.data, DATA_LEVELS),
        network: pick(throttle.network, input.network, NETWORK_LEVELS),
        cpu: pick(throttle.cpu, input.cpu, CPU_LEVELS),
    }
    return getDevThrottle()
}

/** Resets to defaults; for tests. */
export function resetDevThrottle() {
    throttle = structuredClone(DEFAULT_DEV_THROTTLE)
}

// The reason is a DOMException for abort() and timeouts; typed `any`, so pin it to an Error.
function abortReason(signal: AbortSignal): Error {
    const reason: unknown = signal.reason
    return reason instanceof Error ? reason : new Error(String(reason))
}

function sleep(ms: number, signal?: AbortSignal | null): Promise<void> {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) return reject(abortReason(signal))
        const timer = setTimeout(() => {
            signal?.removeEventListener('abort', onAbort)
            resolve()
        }, ms)
        function onAbort() {
            clearTimeout(timer)
            reject(abortReason(signal!))
        }
        signal?.addEventListener('abort', onAbort, { once: true })
    })
}

// ±50% so replies can land out of order, which a fixed delay never shows.
function jitter(ms: number) {
    return Math.round(ms * (0.5 + Math.random()))
}

/** The wait before an IPC reply goes back. The panel's own and the window's channels stay quick. */
export function replyDelay(channel: string): Promise<void> | null {
    if (!throttle.data.on || channel.startsWith('dev:') || channel.startsWith('window:'))
        return null
    return sleep(jitter(DATA_MS[throttle.data.level]))
}

/** Waits like a slow connection would, or fails like Node's fetch does when offline.
 *  Null when off, so the caller can fetch in the same tick and a cancel can't slip in first. */
export function networkDelay(signal?: AbortSignal | null): Promise<void> | null {
    return throttle.network.on ? slowNetwork(throttle.network.level, signal) : null
}

async function slowNetwork(level: NetworkLevel, signal?: AbortSignal | null): Promise<void> {
    const offline = () =>
        new TypeError('fetch failed', { cause: new Error(`Dev throttle: network ${level}`) })
    switch (level) {
        case '2 s':
            return sleep(jitter(2000), signal)
        case '8 s':
            return sleep(jitter(8000), signal)
        case 'Flaky':
            await sleep(1000 + Math.random() * 3000, signal)
            if (Math.random() < 1 / 3) throw offline()
            return
        case 'Offline':
            await sleep(200, signal)
            throw offline()
    }
}

// Re-applied after each load, since a reload can drop the emulation.
const reapplying = new WeakSet<WebContents>()

/** Sets Chromium's CPU throttle on a window to match the state; detaching when off clears it. */
export async function applyCpuThrottle(contents: WebContents): Promise<void> {
    const dbg = contents.debugger
    if (!throttle.cpu.on) {
        if (dbg.isAttached()) dbg.detach()
        return
    }
    if (!dbg.isAttached()) dbg.attach('1.3')
    if (!reapplying.has(contents)) {
        reapplying.add(contents)
        contents.on('did-finish-load', () => {
            applyCpuThrottle(contents).catch((err) =>
                console.warn('[dev] CPU throttle not re-applied:', err),
            )
        })
    }
    await dbg.sendCommand('Emulation.setCPUThrottlingRate', {
        rate: CPU_RATES[throttle.cpu.level],
    })
}
