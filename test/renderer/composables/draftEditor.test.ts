// The journal items' view/edit cycle (sc-312), including sc-362's rule that a save and a delete never overlap.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref, type EffectScope } from 'vue'
import { useDraftEditor } from '../../../src/composables/draftEditor'
import { hasOpenEdit } from '../../../src/composables/openEdits'

type Draft = { title: string }

/** A promise the test settles by hand, to look at the editor while a write runs. */
function deferred() {
    let resolve!: () => void
    const promise = new Promise<void>((res) => (resolve = res))
    return { promise, resolve }
}

// Each editor runs in a scope, as in a component, so one left open doesn't count as an open edit later.
const scopes: EffectScope[] = []
afterEach(() => scopes.splice(0).forEach((scope) => scope.stop()))

/** Runs `fn` in a scope stopped after the test; `unmount` stops it early. */
function inScope<T extends object>(fn: () => T) {
    const scope = effectScope()
    scopes.push(scope)
    return { ...scope.run(fn)!, unmount: () => scope.stop() }
}

function editor(
    overrides: {
        save?: (draft: Draft, opened: Draft) => Promise<unknown>
        remove?: () => Promise<unknown>
        newItem?: boolean
    } = {},
) {
    const save = vi.fn(overrides.save ?? (() => Promise.resolve()))
    const draftOf = vi.fn(() => ({ title: 'Saved title' }))
    const remove = overrides.remove && vi.fn(overrides.remove)
    return {
        onSave: save,
        draftOf,
        onRemove: remove,
        ...inScope(() =>
            useDraftEditor<Draft>({ draftOf, save, remove, newItem: overrides.newItem }),
        ),
    }
}

const ipcFailure = new Error(
    "Error invoking remote method 'journal:save': AppError: Title is required",
)

describe('edit', () => {
    it('starts a draft from the item', () => {
        const e = editor()
        e.edit()
        expect(e.draft.value).toEqual({ title: 'Saved title' })
        expect(e.draftOf).toHaveBeenCalledOnce()
    })

    it('clears an error left from before', async () => {
        const e = editor({ save: () => Promise.reject(ipcFailure) })
        e.edit()
        await e.save()
        e.edit()
        expect(e.error.value).toBeNull()
    })
})

describe('cancel', () => {
    it('drops the draft and the error without saving', async () => {
        const e = editor({ save: () => Promise.reject(ipcFailure) })
        e.edit()
        await e.save()
        e.onSave.mockClear()
        e.cancel()
        expect(e.draft.value).toBeNull()
        expect(e.error.value).toBeNull()
        expect(e.onSave).not.toHaveBeenCalled()
    })
})

describe('save', () => {
    it('saves the edited draft and closes it', async () => {
        const e = editor()
        e.edit()
        e.draft.value!.title = 'New title'
        await e.save()
        expect(e.onSave).toHaveBeenCalledExactlyOnceWith(
            { title: 'New title' },
            { title: 'Saved title' },
        )
        expect(e.draft.value).toBeNull()
        expect(e.error.value).toBeNull()
    })

    it('hands save the draft as it opened, untouched by the edits', async () => {
        const e = editor()
        e.edit()
        e.draft.value!.title = 'Edited'
        await e.save()
        expect(e.onSave.mock.calls[0][1]).toEqual({ title: 'Saved title' })
    })

    it('does nothing with no draft open', async () => {
        const e = editor()
        await e.save()
        expect(e.onSave).not.toHaveBeenCalled()
    })

    it('shows saving while the write runs', async () => {
        const write = deferred()
        const e = editor({ save: () => write.promise })
        e.edit()
        const saving = e.save()
        expect(e.saving.value).toBe(true)
        expect(e.deleting.value).toBe(false)
        write.resolve()
        await saving
        expect(e.saving.value).toBe(false)
    })

    it('keeps the draft and shows the message without electron prefix when the write fails', async () => {
        const e = editor({ save: () => Promise.reject(ipcFailure) })
        e.edit()
        e.draft.value!.title = ''
        await e.save()
        expect(e.draft.value).toEqual({ title: '' })
        expect(e.error.value).toBe('Title is required')
        expect(e.saving.value).toBe(false)
    })

    it('clears the last error when saving again', async () => {
        const write = deferred()
        const e = editor({ save: () => Promise.reject(ipcFailure) })
        e.edit()
        await e.save()
        e.onSave.mockImplementation(() => write.promise)
        const retry = e.save()
        expect(e.error.value).toBeNull()
        write.resolve()
        await retry
    })

    it('ignores a second save while one is running', async () => {
        const write = deferred()
        const e = editor({ save: () => write.promise })
        e.edit()
        const first = e.save()
        await e.save()
        expect(e.onSave).toHaveBeenCalledOnce()
        write.resolve()
        await first
        expect(e.draft.value).toBeNull()
    })
})

describe('remove', () => {
    it('does nothing for an item that cannot be deleted', async () => {
        const e = editor()
        await e.remove()
        expect(e.deleting.value).toBe(false)
        expect(e.error.value).toBeNull()
    })

    it('stays deleting after the delete lands, until the item unmounts', async () => {
        const e = editor({ remove: () => Promise.resolve() })
        await e.remove()
        expect(e.onRemove).toHaveBeenCalledOnce()
        expect(e.deleting.value).toBe(true)
        expect(e.error.value).toBeNull()
    })

    it('shows the message and re-enables Delete when the delete fails', async () => {
        const failure = new Error(
            "Error invoking remote method 'journal:delete': AppError: Still in use",
        )
        const e = editor({ remove: () => Promise.reject(failure) })
        await e.remove()
        expect(e.error.value).toBe('Still in use')
        expect(e.deleting.value).toBe(false)
    })

    it('clears an earlier error when it starts', async () => {
        const write = deferred()
        const e = editor({ save: () => Promise.reject(ipcFailure), remove: () => write.promise })
        e.edit()
        await e.save()
        const removing = e.remove()
        expect(e.error.value).toBeNull()
        expect(e.deleting.value).toBe(true)
        write.resolve()
        await removing
    })

    it('is ignored while a save runs', async () => {
        const write = deferred()
        const e = editor({ save: () => write.promise, remove: () => Promise.resolve() })
        e.edit()
        const saving = e.save()
        await e.remove()
        expect(e.onRemove).not.toHaveBeenCalled()
        expect(e.saving.value).toBe(true)
        write.resolve()
        await saving
    })
})

describe('save during a delete', () => {
    it('is ignored', async () => {
        const write = deferred()
        const e = editor({ remove: () => write.promise })
        e.edit()
        const removing = e.remove()
        await e.save()
        expect(e.onSave).not.toHaveBeenCalled()
        expect(e.draft.value).not.toBeNull()
        write.resolve()
        await removing
    })
})

// sc-397: resume import holds off while an edit draft is open.
describe('open edits', () => {
    it('counts a draft from edit until save or cancel', async () => {
        const e = editor()
        expect(hasOpenEdit.value).toBe(false)
        e.edit()
        expect(hasOpenEdit.value).toBe(true)
        await e.save()
        expect(hasOpenEdit.value).toBe(false)
        e.edit()
        e.cancel()
        expect(hasOpenEdit.value).toBe(false)
    })

    it('stops counting a draft left open when its item unmounts', () => {
        const e = editor()
        e.edit()
        e.unmount()
        expect(hasOpenEdit.value).toBe(false)
    })

    it("doesn't count a draft for a new item", () => {
        editor({ newItem: true }).edit()
        expect(hasOpenEdit.value).toBe(false)
    })
})

describe('a change from outside (sc-454)', () => {
    type Row = { title: string; notes: string }

    function rowEditor() {
        const row = ref<Row>({ title: 'Saved title', notes: '' })
        const save = vi.fn((_draft: Row, _opened: Row) => Promise.resolve())
        const e = inScope(() => useDraftEditor<Row>({ draftOf: () => ({ ...row.value }), save }))
        return { row, onSave: save, ...e }
    }

    it('follows into an untouched draft', async () => {
        const e = rowEditor()
        e.edit()
        e.row.value = { ...e.row.value, title: 'From the CLI' }
        await nextTick()
        expect(e.draft.value?.title).toBe('From the CLI')
        expect(e.changedOutside.value).toBe(false)
    })

    it('raises changedOutside on an edited draft, and saves the edits on top of the change', async () => {
        const e = rowEditor()
        e.edit()
        e.draft.value!.notes = 'Mine'
        e.row.value = { ...e.row.value, title: 'From the CLI' }
        await nextTick()
        expect(e.changedOutside.value).toBe(true)

        await e.save()
        expect(e.onSave).toHaveBeenCalledWith(
            { title: 'From the CLI', notes: 'Mine' },
            { title: 'From the CLI', notes: '' },
        )
        expect(e.changedOutside.value).toBe(false)
    })

    it('drops the edits on reload', async () => {
        const e = rowEditor()
        e.edit()
        e.draft.value!.notes = 'Mine'
        e.row.value = { ...e.row.value, title: 'From the CLI' }
        await nextTick()
        e.reload()
        expect(e.draft.value).toEqual({ title: 'From the CLI', notes: '' })
        expect(e.changedOutside.value).toBe(false)
    })
})
