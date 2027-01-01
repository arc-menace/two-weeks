// The inline add/edit list: one open form, one busy flag, errors kept by the form.
import { describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { useBusy } from '../../../src/composables/busy'
import { useDraftEditor } from '../../../src/composables/draftEditor'
import { useListEditor } from '../../../src/composables/listEditor'

/** A promise the test settles by hand, to look at state mid-write. */
function deferred() {
    let resolve!: () => void
    let reject!: (err: unknown) => void
    const promise = new Promise<void>((res, rej) => {
        resolve = res
        reject = rej
    })
    return { promise, resolve, reject }
}

type Draft = { title: string }

describe('useBusy', () => {
    it('is busy while the action runs and resolves true when it succeeds', async () => {
        const { busy, run } = useBusy()
        const write = deferred()
        const result = run(() => write.promise)
        expect(busy.value).toBe(true)
        write.resolve()
        expect(await result).toBe(true)
        expect(busy.value).toBe(false)
    })

    it('keeps a failure as the message without the IPC prefix', async () => {
        const { busy, error, run } = useBusy()
        const failed = new Error("Error invoking remote method 'x': AppError: Name taken")
        expect(await run(() => Promise.reject(failed))).toBe(false)
        expect(error.value).toBe('Name taken')
        expect(busy.value).toBe(false)
    })

    it('refuses a second write while one is running', async () => {
        const { run } = useBusy()
        const write = deferred()
        const first = run(() => write.promise)
        const second = vi.fn(() => Promise.resolve())
        expect(await run(second)).toBe(false)
        expect(second).not.toHaveBeenCalled()
        write.resolve()
        await first
    })

    it('clears the last error when the next write starts', async () => {
        const { error, run } = useBusy()
        await run(() => Promise.reject(new Error('nope')))
        await run(() => Promise.resolve())
        expect(error.value).toBeNull()
    })

    it('calls onStart for a write that starts, not one it refuses', async () => {
        const onStart = vi.fn()
        const { run } = useBusy({ onStart })
        const write = deferred()
        const first = run(() => write.promise)
        await run(() => Promise.resolve())
        expect(onStart).toHaveBeenCalledTimes(1)
        write.resolve()
        await first
    })
})

describe('useListEditor', () => {
    it('starts with no form open', () => {
        const editor = useListEditor<Draft>()
        expect(editor.mode.value).toEqual({ kind: 'idle' })
        expect(editor.adding.value).toBe(false)
        expect(editor.editingId.value).toBeNull()
        expect(editor.addDraft.value).toBeNull()
        expect(editor.editDraft.value).toBeNull()
    })

    it('closes the add form when a row starts editing', () => {
        const editor = useListEditor<Draft>()
        editor.startAdding({ title: 'new' })
        editor.startEditing('a', { title: 'old' })
        expect(editor.adding.value).toBe(false)
        expect(editor.addDraft.value).toBeNull()
        expect(editor.editingId.value).toBe('a')
        expect(editor.editDraft.value).toEqual({ title: 'old' })
    })

    it('closes the row edit when the add form opens', () => {
        const editor = useListEditor<Draft>()
        editor.startEditing('a', { title: 'old' })
        editor.startAdding({ title: 'new' })
        expect(editor.editingId.value).toBeNull()
        expect(editor.addDraft.value).toEqual({ title: 'new' })
    })

    it('saves the add draft as edited and closes on success', async () => {
        const editor = useListEditor<Draft>()
        editor.startAdding({ title: '' })
        editor.addDraft.value!.title = 'typed'
        const save = vi.fn((_: Draft) => Promise.resolve())
        expect(await editor.submitAdd(save)).toBe(true)
        expect(save).toHaveBeenCalledWith({ title: 'typed' })
        expect(editor.mode.value.kind).toBe('idle')
    })

    it('keeps the form and its draft open with the error when the save fails', async () => {
        const editor = useListEditor<Draft>()
        editor.startEditing('a', { title: 'kept' })
        expect(await editor.submitEdit(() => Promise.reject(new Error('nope')))).toBe(false)
        expect(editor.error.value).toBe('nope')
        expect(editor.editingId.value).toBe('a')
        expect(editor.editDraft.value).toEqual({ title: 'kept' })
    })

    it('hands an edit save the draft and the row id', async () => {
        const editor = useListEditor<Draft, string>()
        editor.startEditing('a7', 'note')
        const save = vi.fn((_draft: string, _id: string) => Promise.resolve())
        await editor.submitEdit(save)
        expect(save).toHaveBeenCalledWith('note', 'a7')
    })

    it('does nothing when the form being saved is not open', async () => {
        const editor = useListEditor<Draft>()
        editor.startEditing('a', { title: 'x' })
        const save = vi.fn(() => Promise.resolve())
        expect(await editor.submitAdd(save)).toBe(false)
        editor.cancel()
        expect(await editor.submitEdit(save)).toBe(false)
        expect(save).not.toHaveBeenCalled()
    })

    it('leaves a form opened during the save open when the save lands', async () => {
        const editor = useListEditor<Draft>()
        editor.startAdding({ title: 'first' })
        const write = deferred()
        const saving = editor.submitAdd(() => write.promise)
        editor.startEditing('b', { title: 'second' })
        write.resolve()
        expect(await saving).toBe(true)
        expect(editor.editingId.value).toBe('b')
    })

    it('clears the error on cancel and when a form opens', async () => {
        const editor = useListEditor<Draft>()
        editor.startAdding({ title: 'x' })
        await editor.submitAdd(() => Promise.reject(new Error('nope')))
        editor.cancel()
        expect(editor.error.value).toBeNull()
        await editor.run(() => Promise.reject(new Error('again')))
        editor.startEditing('a', { title: 'y' })
        expect(editor.error.value).toBeNull()
    })

    it('replaces the open draft through the writable draft refs', () => {
        const editor = useListEditor<Draft>()
        editor.startEditing('a', { title: 'old' })
        editor.editDraft.value = { title: 'replaced' }
        editor.addDraft.value = { title: 'ignored, not adding' }
        expect(editor.mode.value).toEqual({
            kind: 'editing',
            id: 'a',
            draft: { title: 'replaced' },
        })
    })
})

describe('useDraftEditor', () => {
    it('refuses a delete while a save is running, and shows only saving', async () => {
        const write = deferred()
        const remove = vi.fn(() => Promise.resolve())
        const editor = useDraftEditor({
            draftOf: () => ({ title: 'x' }),
            save: () => write.promise,
            remove,
        })
        editor.edit()
        const saving = editor.save()
        await editor.remove()
        expect(remove).not.toHaveBeenCalled()
        expect(editor.saving.value).toBe(true)
        expect(editor.deleting.value).toBe(false)
        write.resolve()
        await saving
        expect(editor.draft.value).toBeNull()
    })

    it('shows deleting, not saving, while a delete runs', async () => {
        const write = deferred()
        const editor = useDraftEditor({
            draftOf: () => ({ title: 'x' }),
            save: () => Promise.resolve(),
            remove: () => write.promise,
        })
        const removing = editor.remove()
        expect(editor.deleting.value).toBe(true)
        expect(editor.saving.value).toBe(false)
        write.reject(new Error('in use'))
        await removing
        expect(editor.error.value).toBe('in use')
        expect(editor.deleting.value).toBe(false)
    })

    it('stays deleting after a delete lands, until the item unmounts', async () => {
        const editor = useDraftEditor({
            draftOf: () => ({ title: 'x' }),
            save: () => Promise.resolve(),
            remove: () => Promise.resolve(),
        })
        await editor.remove()
        expect(editor.deleting.value).toBe(true)
        expect(editor.saving.value).toBe(false)
    })
})

describe('useListEditor with a change from outside (sc-454)', () => {
    type Row = { title: string; notes: string }

    function rowList() {
        const rows = ref<Record<string, Row>>({ a: { title: 'Old', notes: '' } })
        const editor = useListEditor<Row>({
            editDraftOf: (id) => (rows.value[id] ? { ...rows.value[id] } : null),
        })
        editor.startEditing('a', { ...rows.value.a })
        return { rows, editor }
    }

    it('ends an edit whose row is gone, which has no form left to close', async () => {
        const { rows, editor } = rowList()
        editor.editDraft.value = { ...rows.value.a!, title: 'Edited' }
        rows.value = {}
        await nextTick()
        expect(editor.mode.value).toEqual({ kind: 'idle' })
    })

    it('follows into an untouched row draft', async () => {
        const { rows, editor } = rowList()
        rows.value = { a: { title: 'New', notes: '' } }
        await nextTick()
        expect(editor.editDraft.value?.title).toBe('New')
        expect(editor.editEdited.value).toBe(false)
    })

    it('raises changedOutside on an edited one and saves the edits on top of the change', async () => {
        const { rows, editor } = rowList()
        editor.editDraft.value!.notes = 'Mine'
        rows.value = { a: { title: 'New', notes: '' } }
        await nextTick()
        expect(editor.changedOutside.value).toBe(true)

        const save = vi.fn(() => Promise.resolve())
        await editor.submitEdit(save)
        expect(save).toHaveBeenCalledWith({ title: 'New', notes: 'Mine' }, 'a')
        expect(editor.changedOutside.value).toBe(false)
    })

    it('leaves the add form alone', async () => {
        const { rows, editor } = rowList()
        editor.startAdding({ title: 'Draft', notes: '' })
        rows.value = { a: { title: 'New', notes: '' } }
        await nextTick()
        expect(editor.addDraft.value?.title).toBe('Draft')
        expect(editor.changedOutside.value).toBe(false)
    })
})
