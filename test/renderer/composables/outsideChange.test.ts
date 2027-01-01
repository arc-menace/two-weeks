// A draft whose row changes outside the window (sc-454): untouched it follows, edited it keeps the edits and
// raises the Reload bar, and a save keeps the outside change to fields the user left alone.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref, type EffectScope, type Ref } from 'vue'
import {
    rebaseDraft,
    sameDraftFields,
    useOutsideChange,
    useWrittenFields,
} from '../../../src/composables/outsideChange'

type Draft = { title: string; notes: string; tags: string[] }

const scopes: EffectScope[] = []
afterEach(() => scopes.splice(0).forEach((scope) => scope.stop()))

function inScope<T>(fn: () => T): T {
    const scope = effectScope()
    scopes.push(scope)
    return scope.run(fn)!
}

describe('sameDraftFields', () => {
    it('reads a number and its typed text as the same', () => {
        expect(sameDraftFields({ years: 3 }, { years: '3' })).toBe(true)
    })

    it('compares lists by content, and a missing field as a difference', () => {
        expect(sameDraftFields({ tags: ['a'] }, { tags: ['a'] })).toBe(true)
        expect(sameDraftFields({ tags: ['a'] }, { tags: ['b'] })).toBe(false)
        expect(sameDraftFields({ a: '' }, {})).toBe(false)
    })
})

describe('rebaseDraft', () => {
    const start: Draft = { title: 'Old', notes: 'n', tags: ['a'] }

    it('takes the fields the user changed and the rest from the row as it is now', () => {
        const edited = { ...start, title: 'Mine' }
        const current = { ...start, notes: 'Theirs', tags: ['a', 'b'] }
        expect(rebaseDraft(edited, start, current)).toEqual({
            title: 'Mine',
            notes: 'Theirs',
            tags: ['a', 'b'],
        })
    })

    it('treats a plain value as one field', () => {
        expect(rebaseDraft('mine', 'old', 'theirs')).toBe('mine')
        expect(rebaseDraft('old', 'old', 'theirs')).toBe('theirs')
    })
})

describe('useOutsideChange', () => {
    function setup(initial: Draft = { title: 'Old', notes: '', tags: [] }) {
        const row = ref<Draft | null>({ ...initial })
        const draft = ref<Draft | null>(null) as Ref<Draft | null>
        const saving = ref(false)
        const outside = inScope(() =>
            useOutsideChange({
                draft,
                current: () => (row.value ? { ...row.value } : null),
                saving: () => saving.value,
            }),
        )
        const open = () => {
            draft.value = { ...row.value! }
            outside.opened(draft.value)
        }
        return { row, draft, saving, outside, open }
    }

    it('lets an untouched draft follow the row', async () => {
        const { row, draft, outside, open } = setup()
        open()
        row.value = { ...row.value!, title: 'New' }
        await nextTick()
        expect(draft.value?.title).toBe('New')
        expect(outside.changedOutside.value).toBe(false)
    })

    it('keeps an edited draft and raises changedOutside', async () => {
        const { row, draft, outside, open } = setup()
        open()
        draft.value!.notes = 'Mine'
        row.value = { ...row.value!, title: 'New' }
        await nextTick()
        expect(draft.value).toMatchObject({ title: 'Old', notes: 'Mine' })
        expect(outside.changedOutside.value).toBe(true)
    })

    it('drops the edits for the row as it is now on reload', async () => {
        const { row, draft, outside, open } = setup()
        open()
        draft.value!.notes = 'Mine'
        row.value = { ...row.value!, title: 'New' }
        await nextTick()
        outside.reload()
        expect(draft.value).toMatchObject({ title: 'New', notes: '' })
        expect(outside.changedOutside.value).toBe(false)
        expect(outside.edited.value).toBe(false)
    })

    it('saves the edits on top of the outside change, with that row as the base', async () => {
        const { row, draft, outside, open } = setup()
        open()
        draft.value!.notes = 'Mine'
        row.value = { ...row.value!, title: 'New' }
        await nextTick()
        const { draft: saved, base } = outside.rebased(draft.value!)
        expect(saved).toMatchObject({ title: 'New', notes: 'Mine' })
        expect(base).toMatchObject({ title: 'New', notes: '' })
    })

    it("ignores the window's own save landing", async () => {
        const { row, draft, saving, outside, open } = setup()
        open()
        draft.value!.title = 'Saved here'
        saving.value = true
        row.value = { ...row.value!, title: 'Saved here' }
        await nextTick()
        expect(outside.changedOutside.value).toBe(false)
    })

    it('drops the bar when the row goes back to what the draft opened on', async () => {
        const { row, draft, outside, open } = setup()
        open()
        draft.value!.notes = 'Mine'
        row.value = { ...row.value!, title: 'New' }
        await nextTick()
        row.value = { ...row.value, title: 'Old' }
        await nextTick()
        expect(outside.changedOutside.value).toBe(false)
    })

    it('does nothing while no draft is open', async () => {
        const { row, draft, outside } = setup()
        row.value = { ...row.value!, title: 'New' }
        await nextTick()
        expect(draft.value).toBeNull()
        expect(outside.changedOutside.value).toBe(false)
    })
})

describe('useWrittenFields', () => {
    function setup() {
        const stored = ref<number | null>(5)
        const field = ref<string>('5')
        const write = vi.fn((value: number | null) => Promise.resolve((stored.value = value)))
        const fields = inScope(() =>
            useWrittenFields({
                row: () => stored.value,
                local: () => {
                    if (field.value === '') return null
                    const n = Number(field.value)
                    return Number.isInteger(n) ? n : undefined
                },
                apply: (value) => (field.value = value === null ? '' : String(value)),
                write,
            }),
        )
        return { stored, field, write, ...fields }
    }

    it('writes a valid value as it is typed', async () => {
        const { stored, field, write } = setup()
        field.value = '7'
        await nextTick()
        expect(write).toHaveBeenCalledWith(7)
        expect(stored.value).toBe(7)
    })

    it('follows a change from outside without writing it back', async () => {
        const { stored, field, write, changedOutside } = setup()
        stored.value = 9
        await nextTick()
        await nextTick()
        expect(field.value).toBe('9')
        expect(write).not.toHaveBeenCalled()
        expect(changedOutside.value).toBe(false)
    })

    it('keeps a held invalid value over a change from outside, until Reload', async () => {
        const { stored, field, changedOutside, reload } = setup()
        field.value = '2.5'
        await nextTick()
        stored.value = 9
        await nextTick()
        expect(field.value).toBe('2.5')
        expect(changedOutside.value).toBe(true)

        reload()
        expect(field.value).toBe('9')
        expect(changedOutside.value).toBe(false)
    })

    it('writes the fixed value over the change from outside', async () => {
        const { stored, field, write, changedOutside } = setup()
        field.value = '2.5'
        await nextTick()
        stored.value = 9
        await nextTick()
        field.value = '3'
        await nextTick()
        expect(write).toHaveBeenLastCalledWith(3)
        expect(changedOutside.value).toBe(false)
    })
})
