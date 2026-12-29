// The gate the app's own writes pass while the folder watchers start (sc-442, sc-655),
// tested on its own: each test builds its own watchers, with no store or database.
import { mkdtemp } from 'node:fs/promises'
import path from 'node:path'
import { beforeAll, describe, expect, inject, it, vi } from 'vitest'
import { asOutsideWriter, createFolderWatchers } from '../../../src/main/documents/folderWatchers'

type Listed = { folder: string; mount: string | null }[]

let folder: string

beforeAll(async () => {
    folder = await mkdtemp(path.join(inject('testRunDir'), 'watchers-'))
})

const hooks = { onChanges: () => {}, onWatching: () => {} }

/** A folder list that comes when the test says. */
function heldList() {
    let give!: (listed: Listed) => void
    const listed = new Promise<Listed>((resolve) => (give = resolve))
    return { list: () => listed, give }
}

describe('app writes while the watchers start', () => {
    it('waits while the folder list is read, then writes', async () => {
        const order: string[] = []
        const { list, give } = heldList()
        const watchers = createFolderWatchers({
            onWriteHeld: () => {
                order.push('held')
                give([])
            },
        })
        const watching = watchers.watch(list, hooks)

        await watchers.own(folder, ['Master'], () => {
            order.push('wrote')
            return Promise.resolve()
        })

        expect(order).toEqual(['held', 'wrote'])
        await watching
    })

    it('writes anyway once the hold runs out, and warns (sc-655)', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        vi.useFakeTimers()
        try {
            const watchers = createFolderWatchers({ writeHoldMs: 20 })
            void watchers.watch(heldList().list, hooks)

            const saving = watchers.own(folder, ['Master'], () => Promise.resolve('saved'))
            await vi.advanceTimersByTimeAsync(20)

            await expect(saving).resolves.toBe('saved')
            expect(warn).toHaveBeenCalledWith(
                expect.stringContaining('slow to start'),
                expect.any(String),
            )
        } finally {
            vi.useRealTimers()
            warn.mockRestore()
        }
    })

    it("lets a write held for a folder's watcher go ahead when the watchers stop", async () => {
        const { list, give } = heldList()
        let held = 0
        const watchers = createFolderWatchers({
            onWriteHeld: () => {
                // First the list gate, then the folder's own once the list is in.
                if (++held === 1) give([{ folder, mount: null }])
                else watchers.stop()
            },
        })
        const watching = watchers.watch(list, hooks)

        const result = await watchers.own(folder, ['Master'], () => Promise.resolve('saved'))

        expect(result).toBe('saved')
        expect(held).toBe(2)
        await watching
    })

    it("doesn't hold another program's write", async () => {
        const onWriteHeld = vi.fn()
        const watchers = createFolderWatchers({ onWriteHeld })
        void watchers.watch(heldList().list, hooks)

        const result = await asOutsideWriter(() =>
            watchers.own(folder, ['Master'], () => Promise.resolve('saved')),
        )

        expect(result).toBe('saved')
        expect(onWriteHeld).not.toHaveBeenCalled()
    })
})
