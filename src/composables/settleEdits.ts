// What happens to unsaved edits before their form goes away: one rule for an application's tab, the
// board's modal and a page with open forms (unsavedEdits.ts).
import { t } from '../i18n'
import { useUserStore } from '../store/user'

/** The parts of `ApplicationTrackerDetails` and `UnsavedChangesDialog` used here, since typed lint can't read a .vue's types. */
type Editor = {
    dirty: boolean
    save: () => Promise<boolean>
    discard: () => void
    /** Asks even with saveEditsWithoutAsking, since Save ends an interview too. */
    alwaysAsk?: boolean
}
export type Asker = {
    ask: (
        text: string,
        options?: { offerAlways?: boolean },
    ) => Promise<'save' | 'alwaysSave' | 'discard' | 'cancel'>
}

/**
 * Resolves false when the user stays, or the save failed and its error needs to stay on
 * screen. With saveEditsWithoutAsking it saves, and asks only if that fails. `show` brings
 * the details on screen before anything is asked about them. A null title asks about the page.
 */
export async function settleEdits(
    editor: Editor | undefined,
    title: string | null,
    asker: Asker | null | undefined,
    show?: () => void,
): Promise<boolean> {
    if (!editor?.dirty) return true
    show?.()
    const userStore = useUserStore()
    const saveAtOnce = userStore.user?.saveEditsWithoutAsking && !editor.alwaysAsk
    if (saveAtOnce && (await editor.save())) return true
    const text =
        title === null
            ? t('ui.unsavedChangesDialog.page')
            : t('application.tabs.unsavedEdits', { title })
    const choice = await (editor.alwaysAsk
        ? asker?.ask(`${text} ${t('ui.unsavedChangesDialog.endsInterview')}`, {
              offerAlways: false,
          })
        : asker?.ask(text))
    if (!choice || choice === 'cancel') return false
    if (choice === 'discard') {
        editor.discard()
        return true
    }
    const saved = await editor.save()
    if (saved && choice === 'alwaysSave') {
        // Only a preference; the edits are saved either way.
        await userStore
            .updateUser({ saveEditsWithoutAsking: true })
            .catch((err) => console.error('[settle] could not remember the choice:', err))
    }
    return saved
}
