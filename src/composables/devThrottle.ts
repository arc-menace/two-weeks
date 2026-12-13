// The slow-machine simulation as one shared state, so the Dev page and the dev tools panel
// stay in step. Main holds the truth; this mirrors it and sends each change.
import { reactive, ref } from 'vue'
import { DEFAULT_DEV_THROTTLE, type DevThrottle } from '../shared/devThrottle'
import { ipcErrorMessage } from './ipcError'

export const devThrottle = reactive<DevThrottle>(structuredClone(DEFAULT_DEV_THROTTLE))
export const devThrottleError = ref<string | null>(null)

let loaded: Promise<void> | null = null

/** Reads main's state once per renderer load; main keeps it across a reload. */
export function loadDevThrottle() {
    loaded ??= window.api.getDevThrottle().then(
        (state) => void Object.assign(devThrottle, state),
        () => {
            loaded = null
        },
    )
    return loaded
}

/** `level` is a plain string because main checks it against the option's levels. */
export async function updateDevThrottle(
    key: keyof DevThrottle,
    change: { on?: boolean; level?: string },
) {
    devThrottleError.value = null
    Object.assign(devThrottle[key], change)
    try {
        Object.assign(devThrottle, await window.api.setDevThrottle(devThrottle))
    } catch (err) {
        devThrottleError.value = ipcErrorMessage(err)
        // Main may have backed off (the CPU one does), so show what it kept.
        const kept = await window.api.getDevThrottle().catch(() => null)
        if (kept) Object.assign(devThrottle, kept)
    }
}
