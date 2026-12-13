// window.api: preload's bridge with every argument made clone-safe on the way out, so no
// caller copies a store row or draft by hand before sending it. Imported first by renderer.ts.
import { isRef, toRaw } from 'vue'
import { apiChannels, type TwoWeeksApi } from './shared/ipcContract'

/**
 * A copy IPC's structured clone accepts: Vue's reactive proxies unwrapped at every depth,
 * since a plain object built from a store row (a spread, a draft) still holds proxies
 * inside. Arrays and plain objects are copied; anything else (Dates, typed arrays) goes
 * as it is, as structured clone sends those itself.
 */
export function cloneSafe<T>(value: T): T {
    // A ref is no plain object, so it would otherwise go out as is and fail to clone.
    if (isRef(value)) return cloneSafe(value.value) as T
    const raw: unknown = toRaw(value)
    if (raw === null || typeof raw !== 'object') return raw as T
    if (Array.isArray(raw)) return raw.map(cloneSafe) as T
    const proto: unknown = Object.getPrototypeOf(raw)
    if (proto !== Object.prototype && proto !== null) return raw as T
    return Object.fromEntries(Object.entries(raw).map(([key, v]) => [key, cloneSafe(v)])) as T
}

/** The bridge with each call's arguments passed through cloneSafe; event listeners as they are. */
export function cloneSafeApi(bridge: TwoWeeksApi): TwoWeeksApi {
    const api: Record<string, unknown> = { ...bridge }
    for (const method of Object.keys(apiChannels) as (keyof typeof apiChannels)[]) {
        const send = bridge[method] as (...args: unknown[]) => unknown
        api[method] = (...args: unknown[]) => send(...args.map(cloneSafe))
    }
    return api as TwoWeeksApi
}

// Missing outside Electron (the dev harness and tests), which set window.api themselves.
if (window.ipcBridge) window.api = cloneSafeApi(window.ipcBridge)
