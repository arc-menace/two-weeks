// A list whose rows edit in place and which adds through an inline form. One
// mode means at most one form is open, so adding and editing can't share a draft
// or an error, and every write goes through one busy flag.
import { computed, ref, watch, type Ref } from 'vue'

import { useBusy } from './busy'
import { sameDraftFields, useOutsideChange } from './outsideChange'
import { trackUnsavedEdit } from './unsavedEdits'

export type ListEditorMode<Add, Edit = Add> =
    { kind: 'idle' } | { kind: 'adding'; draft: Add } | { kind: 'editing'; id: string; draft: Edit }

export function useListEditor<Add, Edit = Add>(
    options: {
        onStart?: () => void
        /** The open row's draft as the store has it now, so a change from outside follows into an
         *  untouched draft and raises `changedOutside` on an edited one. */
        editDraftOf?: (id: string) => Edit | null
    } = {},
) {
    const { busy, error, run } = useBusy(options)
    const mode = ref({ kind: 'idle' }) as Ref<ListEditorMode<Add, Edit>>

    const adding = computed(() => mode.value.kind === 'adding')
    const editingId = computed(() => (mode.value.kind === 'editing' ? mode.value.id : null))

    // Writable so a form can take the whole draft as its v-model.
    const addDraft = computed<Add | null>({
        get: () => (mode.value.kind === 'adding' ? mode.value.draft : null),
        set: (draft) => {
            if (mode.value.kind === 'adding' && draft !== null) mode.value.draft = draft
        },
    })
    const editDraft = computed<Edit | null>({
        get: () => (mode.value.kind === 'editing' ? mode.value.draft : null),
        set: (draft) => {
            if (mode.value.kind === 'editing' && draft !== null) mode.value.draft = draft
        },
    })

    const outside = useOutsideChange<Edit>({
        draft: editDraft,
        current: () => {
            const open = mode.value
            return open.kind === 'editing' && options.editDraftOf
                ? options.editDraftOf(open.id)
                : null
        },
        saving: () => busy.value,
    })

    /** The add form as it opened. */
    let blank: Add | null = null

    function startAdding(draft: Add) {
        error.value = null
        outside.closed()
        blank = JSON.parse(JSON.stringify(draft)) as Add
        mode.value = { kind: 'adding', draft }
    }

    function startEditing(id: string, draft: Edit) {
        error.value = null
        outside.opened(draft)
        mode.value = { kind: 'editing', id, draft }
    }

    function cancel() {
        error.value = null
        outside.closed()
        mode.value = { kind: 'idle' }
    }

    // A row deleted elsewhere takes its form off the screen, so its edit ends with it.
    watch(
        () => editingId.value !== null && options.editDraftOf?.(editingId.value) === null,
        (gone) => {
            if (gone) cancel()
        },
    )

    /** Runs `action` and closes the form on success, unless another opened meanwhile. */
    async function submit(action: () => Promise<unknown>) {
        const opened = mode.value
        const ok = await run(action)
        if (ok && mode.value === opened) cancel()
        return ok
    }

    /** Saves the add form's draft. False when it isn't open or the write failed. */
    function submitAdd(save: (draft: Add) => Promise<unknown>) {
        const draft = addDraft.value
        return draft === null ? Promise.resolve(false) : submit(() => save(draft))
    }

    /** Saves the open row's draft, rebased onto a change from outside to the fields the user didn't
     *  touch. False when no row is open or the write failed. */
    function submitEdit(save: (draft: Edit, id: string) => Promise<unknown>) {
        const open = mode.value
        if (open.kind !== 'editing') return Promise.resolve(false)
        const { draft } = outside.rebased(open.draft)
        return submit(() => save(draft, open.id))
    }

    /**
     * Has the page ask before it is left with the open form changed (unsavedEdits.ts). `save` is what
     * the form's own button does, and `problem` why it can't yet. Call during setup.
     */
    function askBeforeLeaving(save: () => Promise<unknown>, problem?: () => string | null) {
        trackUnsavedEdit({
            dirty: () =>
                adding.value ? !sameDraftFields(addDraft.value, blank) : outside.edited.value,
            open: () => mode.value.kind !== 'idle',
            async save() {
                await save()
                return mode.value.kind === 'idle'
            },
            discard: cancel,
            problem,
            error: () => error.value,
        })
    }

    return {
        mode,
        adding,
        editingId,
        addDraft,
        editDraft,
        busy,
        error,
        changedOutside: outside.changedOutside,
        /** The open row's draft has changes of the user's. */
        editEdited: outside.edited,
        reload: outside.reload,
        run,
        startAdding,
        startEditing,
        cancel,
        submitAdd,
        submitEdit,
        askBeforeLeaving,
    }
}
