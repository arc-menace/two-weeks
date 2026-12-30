// What happens to an application's unsaved edits before its details close: one rule for a tab
// and for the board's modal.
import { t } from '../i18n'
import { useUserStore } from '../store/user'

/** The parts of `ApplicationTrackerDetails` and `UnsavedChangesDialog` used here, since typed lint can't read a .vue's types. */
type Editor = { dirty: boolean; save: () => Promise<boolean>; discard: () => void }
type Asker = { ask: (text: string) => Promise<'save' | 'alwaysSave' | 'discard' | 'cancel'> }

/**
 * Resolves false when the user stays, or the save failed and its error needs to stay on
 * screen. With saveEditsWithoutAsking it saves, and asks only if that fails. `show` brings
 * the details on screen before anything is asked about them.
 */
export async function settleEdits(
    editor: Editor | undefined,
    title: string,
    asker: Asker | null | undefined,
    show?: () => void,
): Promise<boolean> {
    if (!editor?.dirty) return true
    show?.()
    const userStore = useUserStore()
    if (userStore.user?.saveEditsWithoutAsking && (await editor.save())) return true
    const choice = await asker?.ask(t('application.tabs.unsavedEdits', { title }))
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
