// Where a failed write is said when nothing near its control can: FailureNotice.vue shows it over the page.
// A write with its own error line uses useBusy instead.
import { ref } from 'vue'

import { ipcErrorMessage } from './ipcError'

/** What the notice says; null once dismissed. */
export const failureNotice = ref<string | null>(null)

export function showFailure(message: string) {
    failureNotice.value = message
}

/** For a control that writes as it changes: its failure is shown, and the control goes back to what is saved. */
export function showIfFailed(write: Promise<unknown>): void {
    write.catch((err: unknown) => {
        console.error('[write] failed:', err)
        showFailure(ipcErrorMessage(err))
    })
}
