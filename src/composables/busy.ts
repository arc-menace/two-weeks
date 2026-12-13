// One write at a time, with its failure kept as a message rather than an
// unhandled rejection, so a component never repeats the busy flag by hand.
import { ref } from 'vue'

import { ipcErrorMessage } from './ipcError'

export function useBusy(options: { onStart?: () => void } = {}) {
    const busy = ref(false)
    const error = ref<string | null>(null)

    /** Runs `action` unless one is already running. True when it succeeded. */
    async function run(action: () => Promise<unknown>): Promise<boolean> {
        if (busy.value) return false
        busy.value = true
        error.value = null
        options.onStart?.()
        try {
            await action()
            return true
        } catch (err) {
            error.value = ipcErrorMessage(err)
            return false
        } finally {
            busy.value = false
        }
    }

    return { busy, error, run }
}
