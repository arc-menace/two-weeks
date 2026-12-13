// Escape on a form modal with unsaved typing asks before dropping it (sc-659). A deliberate
// Cancel or close button still drops it at once.
import { useTemplateRef } from 'vue'
import type { ConfirmRequest } from '../components/ui/confirmRequest'
import { t } from '../i18n'

/** The part of `ConfirmDialog` used here, since typed lint can't read a .vue's types. */
type Confirmer = { ask: (request: ConfirmRequest) => Promise<boolean> }

/**
 * For the modal `<dialog>`'s `@keydown` and `@cancel`, with a `<ConfirmDialog ref="discardConfirm" />`
 * inside it. An unchanged form closes on Escape at once; one with a save in flight stays open, so its
 * failure shows in the modal.
 */
export function useEscapeDiscard(options: { dirty: () => boolean; busy?: () => boolean }) {
    const confirm = useTemplateRef<Confirmer>('discardConfirm')
    const keepOpen = () => options.dirty() || !!options.busy?.()

    // The key, not `cancel`: Chromium lets a page cancel a dialog's close only once per user
    // activation, so a second Escape after "Keep editing" would close the form regardless.
    function onKeydown(event: KeyboardEvent) {
        if (event.key !== 'Escape' || event.defaultPrevented) return
        const dialog = event.currentTarget as HTMLDialogElement
        const target = event.target as Element
        // A nested dialog or an open popover (focus can't be in a closed one) takes its own Escape.
        if (target.closest('dialog') !== dialog || target.closest('[popover]')) return
        if (!keepOpen()) return
        event.preventDefault()
        if (options.busy?.()) return
        void confirm.value
            ?.ask({
                title: t('ui.discardDraft.title'),
                message: t('ui.discardDraft.message'),
                confirm: t('common.discard'),
                cancel: t('ui.discardDraft.keepEditing'),
                danger: true,
            })
            .then((yes) => yes && dialog.close())
    }

    /** Any other close request (Escape is handled above): one that can be refused is, while there's something to lose. */
    function onCancel(event: Event) {
        if (keepOpen()) event.preventDefault()
    }

    return { onKeydown, onCancel }
}
