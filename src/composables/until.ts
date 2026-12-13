// Waiting on reactive state from plain code, such as a reply ending or a component loading.
import { watch } from 'vue'

/** Resolves true once `ready()` holds, or false when `signal` aborts first. */
export function until(ready: () => boolean, signal: AbortSignal): Promise<boolean> {
    return new Promise((resolve) => {
        if (signal.aborted) return resolve(false)
        if (ready()) return resolve(true)
        const done = (ok: boolean) => {
            stop()
            signal.removeEventListener('abort', aborted)
            resolve(ok)
        }
        const aborted = () => done(false)
        const stop = watch(ready, (ok) => {
            if (ok) done(true)
        })
        signal.addEventListener('abort', aborted)
    })
}
