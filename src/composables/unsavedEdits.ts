// The open forms on the page on screen whose typing a route change would lose (sc-185). Each form
// registers itself, so the page asks once about all of them without knowing its sections.
import { onScopeDispose, useTemplateRef } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'

import { t } from '../i18n'
import { showFailure } from './failureNotice'
import { settleEdits, type Asker } from './settleEdits'

export type UnsavedEdit = {
    dirty: () => boolean
    /** Resolves false when nothing was saved and the form stays open. */
    save: () => Promise<boolean>
    discard: () => void
    /** Why the form can't be saved as it is. Checked on every form before any is saved. */
    problem?: () => string | null
    /** Why its last save failed. */
    error?: () => string | null
    /** Its save can mount other forms again, which would lose what is typed in them, so it goes after them. */
    saveLast?: boolean
    /** Its save ends something else too, so "save without asking" doesn't cover it. */
    alwaysAsk?: () => boolean
}

const edits = new Set<UnsavedEdit>()

/** Call during setup. */
export function trackUnsavedEdit(edit: UnsavedEdit) {
    edits.add(edit)
    onScopeDispose(() => edits.delete(edit))
}

/**
 * Asks before the page is left with an open form changed; the page holds an
 * `<UnsavedChangesDialog ref="unsaved" />`. Returns the question, for a page that does something
 * before it leaves. Not set in leaveGuard.ts: a job search switch doesn't touch these forms.
 */
export function useUnsavedEditsGuard(title: () => string | null = () => null) {
    const asker = useTemplateRef<Asker>('unsaved')
    let settling: Promise<boolean> | null = null

    const dirty = () => [...edits].filter((edit) => edit.dirty())

    async function settle(): Promise<boolean> {
        let problem: string | null = null

        /** In turn, stopping at the first that fails; none when one can't be saved yet. */
        async function save() {
            const open = dirty()
            problem =
                open.map((edit) => edit.problem?.() ?? null).find((why) => why !== null) ?? null
            if (problem !== null) return false
            const last = (edit: UnsavedEdit) => Number(edit.saveLast ?? false)
            for (const edit of open.toSorted((a, b) => last(a) - last(b))) {
                if (await edit.save()) continue
                problem = edit.error?.() ?? t('composables.unsavedEdits.checkForm')
                return false
            }
            return true
        }

        const left = await settleEdits(
            {
                dirty: dirty().length > 0,
                alwaysAsk: dirty().some((edit) => edit.alwaysAsk?.()),
                save,
                discard: () => dirty().forEach((edit) => edit.discard()),
            },
            title(),
            asker.value,
        )
        // The form may be scrolled away or in a collapsed section, so its own error isn't enough.
        if (!left && problem) showFailure(problem)
        return left
    }

    /** A second leave while the first is being asked waits for the same answer. */
    function confirmLeave(): Promise<boolean> {
        settling ??= settle().finally(() => (settling = null))
        return settling
    }

    onBeforeRouteLeave(confirmLeave)
    return confirmLeave
}
