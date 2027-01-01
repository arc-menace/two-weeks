// Where a failed write is said when nothing near its control can: FailureNotice.vue shows it over the page.
// A write with its own error line uses useBusy instead.
import { shallowRef } from 'vue'

import { t } from '../i18n'
import { ipcErrorMessage } from './ipcError'

/** What the notice says; null once dismissed. An object, so the same failure twice still comes to the front. */
export const failureNotice = shallowRef<{ text: string } | null>(null)

/** `why` a change wasn't saved. */
export function showFailure(why: string) {
    failureNotice.value = { text: t('layout.failureNotice.notSaved', { error: why }) }
}

/** For a control that writes as it changes: its failure is shown, and the control goes back to what is saved. */
export function showIfFailed(write: Promise<unknown>): void {
    write.catch((err: unknown) => {
        console.error('[write] failed:', err)
        showFailure(ipcErrorMessage(err))
    })
}

/** For a click that opens an application, which changes nothing to save. */
export function showIfNotOpened(opening: Promise<unknown>): void {
    opening.catch((err: unknown) => {
        console.error('[open] failed:', err)
        failureNotice.value = {
            text: t('layout.failureNotice.notOpened', { error: ipcErrorMessage(err) }),
        }
    })
}
