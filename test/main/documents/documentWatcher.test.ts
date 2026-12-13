// The resume folder watcher: outside edits become one debounced batch, renames
// are paired, a document folder counts as one entry, and the app's own writes stay quiet.
import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import { mkdir, rename, rm, unlink, writeFile } from 'node:fs/promises'
import { syncBuiltinESMExports } from 'node:module'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { RenameDocument, WriteDocument } from '../../../src/main/documents/documentFiles'
import {
    initDocumentStore,
    stopWatching,
    watchersIdle,
    watchersSettled,
} from '../../../src/main/documents/documentStoreState'
import { WatchResumeFolder } from '../../../src/main/documents/resumeFolders'
import {
    diffSnapshots,
    watchFolder,
    type DocumentWatcher,
} from '../../../src/main/documents/documentWatcher'
import type { DocumentChange } from '../../../src/shared/documents'
import { setupTestDb, testDir } from '../helpers/db'
import { makeUser } from '../helpers/factories'

setupTestDb()

let root: string
let batches: DocumentChange[][]

const file = (relative: string) => path.join(root, ...relative.split('/'))
const DEBOUNCE_MS = 40
/** Waits for the batches to match, rather than a fixed time. */
const until = (check: () => void) => vi.waitFor(check, { timeout: 3000, interval: 20 })

const MARKER: DocumentChange = { type: 'added', path: 'marker.md' }
/**
 * Waits for an outside add made now to be reported. A watch raises its events in order,
 * so by then everything an earlier write raised has been scanned, with no guessed sleep.
 */
async function afterEarlierEvents() {
    await writeFile(file('.marker.tmp'), 'x')
    // A rename lands the marker in one event, so it can't be reported as added and then changed.
    await rename(file('.marker.tmp'), file('marker.md'))
    await until(() => expect(batches.flat()).toContainEqual(MARKER))
}

async function doc(relative: string, content: string) {
    await mkdir(file(relative), { recursive: true })
    await writeFile(file(`${relative}/document.md`), content)
    await writeFile(file(`${relative}/pandoc-template.typ`), '// look')
}

beforeEach(async () => {
    root = path.join(testDir(), 'watched')
    await rm(root, { recursive: true, force: true })
    await mkdir(path.join(root, 'jobs'), { recursive: true })
    await doc('Master', '# Master\n')
    await doc('jobs/Acme', '# Acme\n')
    await writeFile(file('loose.md'), '# Loose\n')
    batches = []
    initDocumentStore({
        defaultFolder: root,
        startersFolder: path.resolve('typst-templates/starters'),
        trash: (target) => rm(target, { recursive: true }),
        onChanges: (changes) => batches.push(changes),
        watchDebounceMs: DEBOUNCE_MS,
    })
    await makeUser()
    await WatchResumeFolder()
    // A startup walk still running would catch half of a test's change.
    await watchersSettled()
    // A scan an early event scheduled would land in the test's batches.
    await watchersIdle()
    batches = []
})

afterEach(() => stopWatching())

describe('outside changes', () => {
    it('reports an outside write to a document once, after the burst, by its folder', async () => {
        // Events from the stub and a fake debounce clock: real ones split a burst on a loaded machine (sc-477).
        stopWatching()
        const stub = silentWatch()
        const reports: DocumentChange[][] = []
        let watcher: DocumentWatcher | undefined
        try {
            watcher = await watchFolder(root, (changes) => reports.push(changes), DEBOUNCE_MS)
            await watcher.settled
            vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
            // Each gap is under the debounce, though the burst as a whole outlasts it.
            for (let i = 0; i < 5; i++) {
                await writeFile(file('Master/document.md'), `# Master ${i}\n`)
                stub.fire('Master/document.md')
                await vi.advanceTimersByTimeAsync(DEBOUNCE_MS - 1)
            }
            expect(reports).toEqual([])
            await vi.advanceTimersByTimeAsync(1)
            await watcher.idle()
            expect(reports).toEqual([[{ type: 'changed', path: 'Master' }]])
        } finally {
            vi.useRealTimers()
            watcher?.close()
            stub.restore()
        }
    })

    it("reports a change to a document's template as a change to the document", async () => {
        await writeFile(file('Master/pandoc-template.typ'), '// another look')
        await until(() => expect(batches.flat()).toEqual([{ type: 'changed', path: 'Master' }]))
    })

    it('reports added and removed documents and files', async () => {
        await doc('jobs/New', '# New\n')
        await rm(file('jobs/Acme'), { recursive: true })
        await unlink(file('loose.md'))
        await until(() =>
            expect(batches.flat()).toEqual(
                expect.arrayContaining([
                    { type: 'added', path: 'jobs/New' },
                    { type: 'removed', path: 'jobs/Acme' },
                    { type: 'removed', path: 'loose.md' },
                ]),
            ),
        )
    })

    it('pairs a folder rename into one rename of the document', async () => {
        await rename(file('jobs/Acme'), file('Acme'))
        await until(() =>
            expect(batches.flat()).toEqual([{ type: 'renamed', from: 'jobs/Acme', to: 'Acme' }]),
        )
    })

    it('pairs a move of a loose file into a rename', async () => {
        await rename(file('loose.md'), file('jobs/loose.md'))
        await until(() =>
            expect(batches.flat()).toEqual([
                { type: 'renamed', from: 'loose.md', to: 'jobs/loose.md' },
            ]),
        )
    })

    it('skips dot files, like the list', async () => {
        await writeFile(file('.acme.md.tmp'), 'x')
        await writeFile(file('Master/.document.md.tmp'), 'x')
        await afterEarlierEvents()
        expect(batches).toEqual([[MARKER]])
    })
})

describe("the app's own changes", () => {
    it('raise no event for a save', async () => {
        await WriteDocument('Master', '# Saved in the app\n')
        await afterEarlierEvents()
        expect(batches).toEqual([[MARKER]])
    })

    it('raise no event for a rename', async () => {
        await RenameDocument('jobs/Acme', 'Acme 2')
        await afterEarlierEvents()
        expect(batches).toEqual([[MARKER]])
    })

    it('still let an outside write to another document through', async () => {
        await Promise.all([
            WriteDocument('Master', '# Saved in the app\n'),
            writeFile(file('jobs/Acme/document.md'), '# Acme, edited elsewhere\n'),
        ])
        await until(() => expect(batches.flat()).toEqual([{ type: 'changed', path: 'jobs/Acme' }]))
    })
})

/**
 * Watches that fire only when told, standing in for one still coming up (Linux, FSEvents under load).
 * `onFirst` runs as the first one comes up, the last await before a start keeps its watcher.
 */
function silentWatch(onFirst?: () => void) {
    type Listener = (event: string, filename?: string) => void
    const watches: { close: Mock; listener: Listener; emitter: EventEmitter }[] = []
    const spy = vi.spyOn(fs, 'watch').mockImplementation(((
        _folder: string,
        _options: unknown,
        listener: Listener,
    ) => {
        const close = vi.fn()
        const emitter = Object.assign(new EventEmitter(), { close })
        watches.push({ close, listener, emitter })
        if (watches.length === 1) onFirst?.()
        return emitter
    }) as never)
    // The watcher's `import { watch }` only sees the spy once the ESM exports are resynced.
    syncBuiltinESMExports()
    const open = () => watches.filter((w) => w.close.mock.calls.length === 0)
    return {
        spy,
        watches,
        open,
        /** The latest watch, for raising its errors. */
        get emitter() {
            return watches.at(-1)!.emitter
        },
        /** An fs event on every open watch, as the OS would raise it; with no name, as for a coalesced event. */
        fire: (filename?: string) => {
            for (const w of open()) w.listener('change', filename?.split('/').join(path.sep))
        },
        restore() {
            spy.mockRestore()
            syncBuiltinESMExports()
        },
    }
}

describe('starting (sc-425)', () => {
    it('reports a write made before the OS watch is live', async () => {
        stopWatching()
        const stub = silentWatch()
        const seen: DocumentChange[] = []
        let watcher: DocumentWatcher | undefined
        // Starting inside the try, so a failed start can't leave the stub in place for later tests.
        try {
            watcher = await watchFolder(root, (changes) => seen.push(...changes), DEBOUNCE_MS)
            // Without this the real watch could report the write and the rescan would go untested.
            expect(stub.spy).toHaveBeenCalled()
            await writeFile(file('Master/document.md'), '# Missed by the watch\n')
            await until(() => expect(seen).toEqual([{ type: 'changed', path: 'Master' }]))
        } finally {
            watcher?.close()
            stub.restore()
        }
    })

    it('reports nothing removed when the watch fails and the folder goes away before the rescan', async () => {
        stopWatching()
        const stub = silentWatch()
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
        const reads = vi.spyOn(fsp, 'readdir')
        const seen: DocumentChange[] = []
        let watcher: DocumentWatcher | undefined
        try {
            watcher = await watchFolder(root, (changes) => seen.push(...changes), DEBOUNCE_MS)
            // An event just before the failure leaves a debounced scan pending, the startup walk's among it.
            stub.fire()
            stub.emitter.emit('error', new Error('drive unplugged'))
            // The held removals would keep `seen` empty even if the scan ran, so it is checked by its reads.
            syncBuiltinESMExports()
            reads.mockClear()
            await rm(root, { recursive: true, force: true })
            // Waits out that scan if the failure left it pending.
            await watcher.idle()
            expect(reads).not.toHaveBeenCalled()
            expect(seen).toEqual([])
        } finally {
            watcher?.close()
            reads.mockRestore()
            warn.mockRestore()
            stub.restore()
        }
    })
})

describe('rescanning what events name (sc-523)', () => {
    let stub: ReturnType<typeof silentWatch>
    let watcher: DocumentWatcher | undefined
    let seen: DocumentChange[]

    /** Events come only from `stub.fire`, so each test controls which paths are named. */
    beforeEach(async () => {
        stopWatching()
        stub = silentWatch()
        seen = []
        watcher = await watchFolder(root, (changes) => seen.push(...changes), DEBOUNCE_MS)
        // Past the startup walks, which would see every change whatever the events name.
        await watcher.settled
        await watcher.idle()
    })

    afterEach(() => {
        watcher?.close()
        stub.restore()
    })

    it('rereads only the named path, and everything for an event naming none', async () => {
        await writeFile(file('Master/document.md'), '# Master, edited\n')
        await writeFile(file('loose.md'), '# Loose, edited\n')
        stub.fire('loose.md')
        await until(() => expect(seen).toEqual([{ type: 'changed', path: 'loose.md' }]))
        await watcher!.idle()
        expect(seen).toEqual([{ type: 'changed', path: 'loose.md' }])

        stub.fire()
        await until(() => expect(seen).toContainEqual({ type: 'changed', path: 'Master' }))
    })

    it('rereads the whole document for a file named inside it', async () => {
        await writeFile(file('jobs/Acme/pandoc-template.typ'), '// another look')
        stub.fire('jobs/Acme/pandoc-template.typ')
        await until(() => expect(seen).toEqual([{ type: 'changed', path: 'jobs/Acme' }]))
    })

    it('pairs a rename whose two names come in separate events', async () => {
        await rename(file('jobs/Acme'), file('Acme'))
        stub.fire('jobs/Acme')
        stub.fire('Acme')
        await until(() =>
            expect(seen).toEqual([{ type: 'renamed', from: 'jobs/Acme', to: 'Acme' }]),
        )
    })

    it('pairs a rename whose old name comes a burst before the new one', async () => {
        await rename(file('loose.md'), file('jobs/loose.md'))
        // A fake debounce clock, so the new name comes after the first scan and before the held one.
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        try {
            stub.fire('loose.md')
            await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)
            // The first scan ends by holding the unpaired removal for another debounce. Polled by hand,
            // since vi.waitFor advances fake timers and would run the held scan too. Bounded by the
            // clock, not a count of turns: a loaded CI disk outlasts any fixed number of them (sc-753).
            const deadline = Date.now() + 5000
            while (vi.getTimerCount() === 0 && Date.now() < deadline)
                await new Promise((r) => setImmediate(r))
            expect(vi.getTimerCount()).toBe(1)
            stub.fire('jobs/loose.md')
            await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)
            await watcher!.idle()
        } finally {
            vi.useRealTimers()
        }
        expect(seen).toEqual([{ type: 'renamed', from: 'loose.md', to: 'jobs/loose.md' }])
    })

    it('pairs a rename whose new name comes a burst before the old one', async () => {
        await rename(file('jobs/Acme'), file('Acme'))
        stub.fire('Acme')
        await until(() =>
            expect(seen).toEqual([{ type: 'renamed', from: 'jobs/Acme', to: 'Acme' }]),
        )
        stub.fire('jobs/Acme')
        await watcher!.idle()
        expect(seen).toEqual([{ type: 'renamed', from: 'jobs/Acme', to: 'Acme' }])
    })

    it('reports a folder that became a document as one, its loose files gone', async () => {
        await mkdir(file('Notes'))
        await writeFile(file('Notes/a.md'), 'a')
        stub.fire('Notes/a.md')
        await until(() => expect(seen).toEqual([{ type: 'added', path: 'Notes/a.md' }]))
        await writeFile(file('Notes/document.md'), '# Notes\n')
        stub.fire('Notes/document.md')
        await until(() =>
            // Unordered: the remove is held a burst in case it was half of a rename.
            expect(new Set(seen.slice(1))).toEqual(
                new Set([
                    { type: 'removed', path: 'Notes/a.md' },
                    { type: 'added', path: 'Notes' },
                ]),
            ),
        )
    })

    it('reports a whole folder removed when only the folder is named', async () => {
        await rm(file('jobs'), { recursive: true })
        stub.fire('jobs')
        await until(() => expect(seen).toEqual([{ type: 'removed', path: 'jobs/Acme' }]))
    })
})

describe('diffSnapshots', () => {
    const stamp = (ino: number, mtimeMs = 1, inner = '') => ({
        mtimeMs,
        size: 1,
        ino,
        dev: 1,
        inner,
    })

    it('reports a remove and an add when the inode differs', () => {
        const changes = diffSnapshots(new Map([['a.md', stamp(1)]]), new Map([['b.md', stamp(2)]]))
        expect(changes).toEqual([
            { type: 'removed', path: 'a.md' },
            { type: 'added', path: 'b.md' },
        ])
    })

    it('never pairs files without an inode', () => {
        const changes = diffSnapshots(new Map([['a.md', stamp(0)]]), new Map([['b.md', stamp(0)]]))
        expect(changes.map((c) => c.type)).toEqual(['removed', 'added'])
    })

    it("reports a change when only a document's other files differ", () => {
        const changes = diffSnapshots(
            new Map([['Resume', stamp(1, 1, 'pandoc-template.typ:1:5')]]),
            new Map([['Resume', stamp(1, 1, 'pandoc-template.typ:2:5')]]),
        )
        expect(changes).toEqual([{ type: 'changed', path: 'Resume' }])
    })
})

describe('overlapping starts and stops', () => {
    it('closes the slower start’s watcher when a later start overtakes it, reporting a change once', async () => {
        stopWatching()
        let later: Promise<void> | undefined
        const watch = silentWatch(() => {
            later = WatchResumeFolder()
        })
        try {
            await WatchResumeFolder()
            expect(watch.watches[0]!.close).toHaveBeenCalled()
            await later
            // A watch the slower start left open would report the change a second time.
            expect(watch.open()).toHaveLength(1)
            await watchersIdle()
            await writeFile(file('Master/document.md'), '# Outside\n')
            watch.fire('Master/document.md')
            await watchersIdle()
            expect(batches).toEqual([[{ type: 'changed', path: 'Master' }]])
        } finally {
            watch.restore()
        }
    })

    it('closes the watcher of a start that a stop overtook, reporting nothing', async () => {
        stopWatching()
        const watch = silentWatch(() => stopWatching())
        try {
            await WatchResumeFolder()
            expect(watch.watches[0]!.close).toHaveBeenCalled()
            // With no watch open, no outside change can be reported.
            expect(watch.open()).toEqual([])
        } finally {
            watch.restore()
        }
    })
})
