// The view/edit cycle every journal item shares: a draft until Save, dropped on Cancel, errors kept
// beside the item, and a change from outside the window handled by useOutsideChange.
import { computed, ref, type Ref } from 'vue'

import { useBusy } from './busy'
import { removeRow } from './deleteFocus'
import { trackOpenEdit } from './openEdits'
import { useOutsideChange } from './outsideChange'
import { trackUnsavedEdit, type UnsavedEdit } from './unsavedEdits'

export function useDraftEditor<D>(options: {
    draftOf: () => D
    /** `opened` is the row's draft the edits sit on (as it opened, or as a change from outside left
     *  it), so a save can leave alone what wasn't edited. */
    save: (draft: D, opened: D) => Promise<unknown>
    remove?: () => Promise<unknown>
    /** The item's `data-focus-row` element, so a delete hands focus to its neighbour. */
    row?: () => Element | null | undefined
    /** A draft for a new item: saving it can't overwrite another write, so it isn't an open edit. */
    newItem?: boolean
    /** Why the draft can't be saved yet, as its form says it. */
    problem?: (draft: D) => string | null
    /** What leaving the page does differently for this form (unsavedEdits.ts). */
    leaving?: Partial<Pick<UnsavedEdit, 'discard' | 'alwaysAsk'>>
}) {
    const draft = ref(null) as Ref<D | null>
    if (!options.newItem) trackOpenEdit(draft)
    const { busy, error, run } = useBusy()
    // Which write is running, so the right button spins; useBusy keeps them from overlapping.
    // Stays true after a delete lands, so Delete doesn't re-enable before the item unmounts.
    const removing = ref(false)
    const saving = computed(() => busy.value && !removing.value)
    const deleting = computed(() => removing.value)
    const outside = useOutsideChange({
        draft,
        // A new item has no row that could change under it.
        current: () => (options.newItem ? null : options.draftOf()),
        saving: () => busy.value,
    })

    function edit() {
        const built = options.draftOf()
        outside.opened(built)
        draft.value = built
        error.value = null
    }

    function cancel() {
        draft.value = null
        outside.closed()
        error.value = null
    }

    async function save() {
        const edited = draft.value
        if (edited === null || busy.value) return
        const { draft: saved, base } = outside.rebased(edited)
        removing.value = false
        if (await run(() => options.save(saved, base))) {
            draft.value = null
            outside.closed()
        }
    }

    async function remove() {
        const action = options.remove
        if (!action || busy.value) return false
        removing.value = true
        const ok = await removeRow(options.row?.(), () => run(action))
        if (!ok) removing.value = false
        return ok
    }

    const problem = () => (draft.value === null ? null : (options.problem?.(draft.value) ?? null))
    trackUnsavedEdit({
        dirty: () => outside.edited.value,
        async save() {
            if (problem() !== null) return false
            await save()
            return draft.value === null
        },
        discard: cancel,
        problem: () => problem() ?? error.value,
        ...options.leaving,
    })

    return {
        draft,
        saving,
        deleting,
        error,
        changedOutside: outside.changedOutside,
        reload: outside.reload,
        /** Counts `at` as kept elsewhere, so only typing past it is unsaved. */
        keptAt: outside.opened,
        edit,
        cancel,
        save,
        remove,
    }
}
