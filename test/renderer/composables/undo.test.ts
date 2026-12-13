// The histories are module state: each test resets them and names its own scope.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    UNDO_LIMIT,
    recordUndo,
    redo,
    resetUndo,
    setUndoScope,
    undo,
    undoBatch,
    undoSignal,
    type UndoEntry,
} from '../../../src/composables/undo'

let scope = 'page-a'
let release: () => void

beforeEach(() => {
    resetUndo()
    scope = 'page-a'
    release = setUndoScope(() => scope)
})
afterEach(() => release())

/** A batch spans awaits, like the store actions it wraps. */
const tick = () => Promise.resolve()

/** An entry that logs each call and answers `ok`. */
function entry(name: string, log: string[], ok = true): UndoEntry {
    return {
        undo: () => (log.push(`undo ${name}`), ok),
        redo: () => (log.push(`redo ${name}`), ok),
    }
}

describe('undo and redo', () => {
    it('undoes newest first, and redo replays what was undone', async () => {
        const log: string[] = []
        recordUndo(entry('1', log))
        recordUndo(entry('2', log))

        expect(await undo()).toBe(true)
        expect(await undo()).toBe(true)
        expect(await redo()).toBe(true)

        expect(log).toEqual(['undo 2', 'undo 1', 'redo 1'])
    })

    it('resolves false when there is nothing to undo or redo', async () => {
        expect(await undo()).toBe(false)
        expect(await redo()).toBe(false)
    })

    it('clears redo when a new change is recorded', async () => {
        const log: string[] = []
        recordUndo(entry('1', log))
        await undo()

        recordUndo(entry('2', log))

        expect(await redo()).toBe(false)
    })

    it(`keeps the last ${UNDO_LIMIT} changes`, async () => {
        const log: string[] = []
        for (let i = 0; i <= UNDO_LIMIT; i++) recordUndo(entry(String(i), log))

        for (let i = 0; i < UNDO_LIMIT; i++) await undo()

        expect(await undo()).toBe(false)
        expect(log.at(-1)).toBe('undo 1')
    })
})

describe('scopes', () => {
    it('keeps a history per page', async () => {
        const log: string[] = []
        recordUndo(entry('a', log))
        scope = 'page-b'
        recordUndo(entry('b', log))

        await undo()
        await undo()

        expect(log).toEqual(['undo b'])
    })

    it('records nothing with no page in scope', async () => {
        release()
        const log: string[] = []
        recordUndo(entry('1', log))
        release = setUndoScope(() => scope)

        expect(await undo()).toBe(false)
    })
})

describe('an entry that can no longer be reversed', () => {
    it.each([
        ['resolves false', (): UndoEntry => entry('x', [], false)],
        [
            'throws',
            (): UndoEntry => ({
                undo: () => Promise.reject(new Error('gone')),
                redo: () => true,
            }),
        ],
    ])('is dropped when it %s, and the signal says so', async (_, make) => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        recordUndo(make())

        expect(await undo()).toBe(false)

        expect(undoSignal.value).toMatchObject({ direction: 'undo', ok: false })
        expect(await redo()).toBe(false)
    })

    it('leaves the entries below it', async () => {
        const log: string[] = []
        recordUndo(entry('kept', log))
        recordUndo(entry('stale', log, false))

        await undo()
        await undo()

        expect(log).toEqual(['undo stale', 'undo kept'])
    })
})

describe('while an undo runs', () => {
    it('ignores a second press', async () => {
        let finish!: (ok: boolean) => void
        const log: string[] = []
        recordUndo(entry('older', log))
        recordUndo({ undo: () => new Promise((r) => (finish = r)), redo: () => true })

        const first = undo()
        expect(await undo()).toBe(false)
        finish(true)

        expect(await first).toBe(true)
        expect(log).toEqual([])
    })
})

describe('undoBatch', () => {
    it('records one entry that undoes in reverse and redoes in order', async () => {
        const log: string[] = []
        await undoBatch(async (record) => {
            record(entry('1', log))
            await tick()
            record(entry('2', log))
        })

        await undo()
        await redo()

        expect(log).toEqual(['undo 2', 'undo 1', 'redo 1', 'redo 2'])
    })

    it('puts back the steps it reversed when a later one cannot be', async () => {
        const log: string[] = []
        await undoBatch(async (record) => {
            record(entry('1', log, false))
            await tick()
            record(entry('2', log))
        })

        expect(await undo()).toBe(false)
        expect(log).toEqual(['undo 2', 'undo 1', 'redo 2'])
    })

    it('treats a step that throws as one that cannot be reversed', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const log: string[] = []
        await undoBatch(async (record) => {
            record({ undo: () => Promise.reject(new Error('gone')), redo: () => true })
            await tick()
            record(entry('2', log))
        })

        expect(await undo()).toBe(false)
        expect(log).toEqual(['undo 2', 'redo 2'])
    })

    it('keeps a change recorded elsewhere while it runs out of the batch', async () => {
        const log: string[] = []
        await undoBatch(async (record) => {
            record(entry('batched', log))
            recordUndo(entry('elsewhere', log))
            await tick()
        })

        await undo()
        await undo()

        expect(log).toEqual(['undo batched', 'undo elsewhere'])
    })

    it('records nothing when the batch throws', async () => {
        const failed = undoBatch(async (record) => {
            record(entry('1', []))
            await tick()
            throw new Error('rolled back')
        })
        await expect(failed).rejects.toThrow('rolled back')

        expect(await undo()).toBe(false)
    })

    it('joins an outer batch when given its recorder', async () => {
        const log: string[] = []
        await undoBatch(async (record) => {
            record(entry('1', log))
            await undoBatch(async (inner) => {
                await tick()
                inner(entry('2', log))
            }, record)
        })

        await undo()

        expect(log).toEqual(['undo 2', 'undo 1'])
        expect(await undo()).toBe(false)
    })
})
