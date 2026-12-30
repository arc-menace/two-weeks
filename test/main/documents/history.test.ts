// The resume folder's hidden history (sc-155): saves batch into one commit,
// outside edits, deletes and renames are recorded by document folder (sc-316),
// and a lost gitdir starts over without touching the folder.
import { existsSync } from 'node:fs'
import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('node:fs/promises', async (importOriginal) => {
    const real = await importOriginal<typeof import('node:fs/promises')>()
    return {
        ...real,
        stat: vi.fn(real.stat),
        rename: vi.fn(real.rename),
        readdir: vi.fn(real.readdir),
    }
})

import {
    DeleteDocument,
    MoveDocument,
    RenameDocument,
    WriteDocument,
} from '../../../src/main/documents/documentFiles'
import { IndexDocuments } from '../../../src/main/documents/documentListing'
import {
    initDocumentStore,
    own,
    stopWatching,
} from '../../../src/main/documents/documentStoreState'
import { NewFromTemplate } from '../../../src/main/documents/documentTemplates'
import { asOutsideWriter } from '../../../src/main/documents/folderWatchers'
import { WatchResumeFolder } from '../../../src/main/documents/resumeFolders'
import {
    CommitHistoryNow,
    DocumentWalk,
    hasPendingHistory,
    HISTORY_QUIET_MS,
    HISTORY_RESET_NOTICE,
    HistoryLog,
    historyGitdir,
    initHistory,
    noteHistory,
    ReadHistoryFile,
    stopHistory,
    TakeHistoryNotice,
} from '../../../src/main/documents/history'
import type { DocumentChange } from '../../../src/shared/documents'
import { setupTestDb, testDir } from '../helpers/db'
import { makeUser } from '../helpers/factories'

setupTestDb()

let root: string
let historyRoot: string
let resets: number
let outsideBatches: DocumentChange[][]

const file = (relative: string) => path.join(root, ...relative.split('/'))
const text = (bytes: Uint8Array) => Buffer.from(bytes).toString('utf8')
/** A document folder: its markdown and a template. */
async function doc(relative: string, content: string) {
    await mkdir(file(relative), { recursive: true })
    await writeFile(file(`${relative}/document.md`), content)
    await writeFile(file(`${relative}/pandoc-template.typ`), '$body$')
}

const messages = async () => (await HistoryLog(root)).map((e) => e.message.split('\n')[0])

async function listAll(folder: string, prefix = ''): Promise<string[]> {
    const out: string[] = []
    for (const entry of await readdir(folder, { withFileTypes: true })) {
        const relative = prefix + entry.name
        if (entry.isDirectory())
            out.push(...(await listAll(path.join(folder, entry.name), `${relative}/`)))
        else out.push(relative)
    }
    return out.sort()
}

beforeEach(async () => {
    root = path.join(testDir(), 'resumes')
    historyRoot = path.join(testDir(), 'history')
    await rm(root, { recursive: true, force: true })
    await rm(historyRoot, { recursive: true, force: true })
    await mkdir(path.join(root, 'jobs'), { recursive: true })
    await doc('Master', '---\nid: m1\n---\n# Master\n')
    await doc('jobs/Acme', '---\nid: a1\n---\n# Acme\n')
    resets = 0
    outsideBatches = []
    initHistory({ root: historyRoot, onReset: () => resets++ })
    initDocumentStore({
        defaultFolder: root,
        startersFolder: path.resolve('typst-templates/starters'),
        trash: (target) => rm(target, { recursive: true }),
        onChanges: (changes) => outsideBatches.push(changes),
    })
    await makeUser()
})

afterEach(async () => {
    stopWatching()
    vi.useRealTimers()
    // After the real timers are back, or a commit waiting on a faked one never ends
    await stopHistory()
})

describe('starting a history', () => {
    it('commits the starting files on first use and writes nothing into the folder', async () => {
        await writeFile(file('jobs/acme.pdf'), '%PDF')
        await writeFile(file('.DS_Store'), 'junk')
        await writeFile(file('desktop.ini'), 'junk')
        await writeFile(file('jobs/Acme/.document.md.1a2b3c4d.tmp'), 'half a save')
        await mkdir(file('.fonts'))
        await writeFile(file('.fonts/Mine.ttf'), 'font')
        const before = await listAll(root)

        const oid = await CommitHistoryNow(root)

        expect(await messages()).toEqual(['Started history with 5 files'])
        expect(text(await ReadHistoryFile(root, oid!, 'jobs/Acme/document.md'))).toContain('# Acme')
        expect(text(await ReadHistoryFile(root, oid!, 'jobs/Acme/pandoc-template.typ'))).toBe(
            '$body$',
        )
        expect(text(await ReadHistoryFile(root, oid!, '.fonts/Mine.ttf'))).toBe('font')
        await expect(
            ReadHistoryFile(root, oid!, 'jobs/Acme/.document.md.1a2b3c4d.tmp'),
        ).rejects.toThrow()
        await expect(ReadHistoryFile(root, oid!, 'jobs/acme.pdf')).rejects.toThrow()
        await expect(ReadHistoryFile(root, oid!, '.DS_Store')).rejects.toThrow()
        await expect(ReadHistoryFile(root, oid!, 'desktop.ini')).rejects.toThrow()
        expect(await listAll(root)).toEqual(before)
        expect(existsSync(historyGitdir(historyRoot, root))).toBe(true)
    })

    it('makes no commit when nothing changed', async () => {
        const first = await CommitHistoryNow(root)
        expect(await CommitHistoryNow(root)).toBe(first)
        expect(await HistoryLog(root)).toHaveLength(1)
    })
})

describe('stopping', () => {
    it('waits for a commit already running, so cleanup after it is safe (sc-449)', async () => {
        let committed = false
        const running = CommitHistoryNow(root).then(() => (committed = true))

        await stopHistory()

        expect(committed).toBe(true)
        await running
    })
})

describe('batching', () => {
    it('collapses many saves into one commit after the quiet period', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        await CommitHistoryNow(root)

        for (let i = 1; i <= 5; i++) {
            await WriteDocument('Master', `---\nid: m1\n---\n# Master ${i}\n`)
            await vi.advanceTimersByTimeAsync(HISTORY_QUIET_MS / 2)
        }
        expect(await HistoryLog(root)).toHaveLength(1)

        await vi.advanceTimersByTimeAsync(HISTORY_QUIET_MS)
        const log = await HistoryLog(root)
        expect(log.map((e) => e.message)).toEqual(['Edited Master', 'Started history with 4 files'])
        expect(text(await ReadHistoryFile(root, log[0]!.oid, 'Master/document.md'))).toContain(
            '# Master 5',
        )
    })

    it('lists every change when a batch holds several', async () => {
        await CommitHistoryNow(root)
        await WriteDocument('Master', '---\nid: m1\n---\n# Master 2\n')
        await WriteDocument('jobs/Acme', '---\nid: a1\n---\n# Acme 2\n')
        await CommitHistoryNow(root)
        const [latest] = await HistoryLog(root)
        expect(latest!.message).toBe('Edited Master and 1 more\n\nEdited Master\nEdited jobs/Acme')
    })
})

describe('outside edits', () => {
    it('commits a change another program made, saying so', async () => {
        await CommitHistoryNow(root)
        await WatchResumeFolder()
        await HistoryLog(root)

        await writeFile(file('jobs/Acme/pandoc-template.typ'), '// edited elsewhere\n$body$')
        await vi.waitFor(() => expect(outsideBatches.flat()).not.toHaveLength(0), {
            timeout: 5000,
        })
        await CommitHistoryNow(root)

        expect((await messages())[0]).toBe('Edited jobs/Acme (outside edit)')
    })

    it("reports a CLI write to the window but doesn't call it an outside edit (sc-803)", async () => {
        await CommitHistoryNow(root)
        await WatchResumeFolder()
        await HistoryLog(root)

        await asOutsideWriter(() => WriteDocument('Master', '# From the CLI'))
        await asOutsideWriter(() => RenameDocument('jobs/Acme', 'Acme SRE'))
        await vi.waitFor(
            () =>
                expect(outsideBatches.flat()).toEqual(
                    expect.arrayContaining([
                        { type: 'changed', path: 'Master' },
                        { type: 'renamed', from: 'jobs/Acme', to: 'jobs/Acme SRE' },
                    ]),
                ),
            { timeout: 5000 },
        )
        await CommitHistoryNow(root)

        const [latest] = await HistoryLog(root)
        expect(latest!.message).toContain('Renamed jobs/Acme to jobs/Acme SRE')
        expect(latest!.message).toContain('Edited Master')
        expect(latest!.message).not.toContain('outside edit')
    })

    it('knows a CLI write whose path was typed in another case than the disk has (sc-803)', async () => {
        await CommitHistoryNow(root)
        await WatchResumeFolder()
        await HistoryLog(root)

        await asOutsideWriter(() =>
            own(root, [['jobs', 'acme']], () => writeFile(file('jobs/Acme/document.md'), '# CLI')),
        )
        await vi.waitFor(() => expect(outsideBatches.flat()).not.toHaveLength(0), {
            timeout: 5000,
        })
        await CommitHistoryNow(root)

        expect((await messages())[0]).not.toContain('outside edit')
    })

    it("doesn't take an app save made while the watcher starts for an outside edit (sc-442)", async () => {
        await CommitHistoryNow(root)
        const real = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises')
        let release!: () => void
        const held = new Promise<void>((r) => (release = r))
        let walking = false
        let walked = false
        const order: string[] = []
        // Whichever comes first ends the walk: the save held at the gate, or (unguarded) the save itself.
        const endWalk = (what: string) => {
            if (walked) return
            walked = true
            order.push(what)
            release()
        }
        initDocumentStore({
            defaultFolder: root,
            startersFolder: path.resolve('typst-templates/starters'),
            trash: (target) => rm(target, { recursive: true }),
            onChanges: (changes) => outsideBatches.push(changes),
            onWriteHeld: () => endWalk('held'),
        })
        // Holds the watcher's first walk of the folder open, so the save is made while it starts.
        vi.mocked(readdir).mockImplementation((async (dir: string, opts: never) => {
            if (String(dir) === root && !walked) {
                walking = true
                await held
            }
            return real.readdir(dir, opts)
        }) as typeof readdir)
        vi.mocked(rename).mockImplementation(async (from, to) => {
            if (String(to) === file('Master/document.md')) {
                endWalk('saved during walk')
                order.push('saved')
            }
            return real.rename(from, to)
        })
        try {
            const watching = WatchResumeFolder()
            await vi.waitFor(() => expect(walking).toBe(true))
            await Promise.all([watching, WriteDocument('Master', '---\nid: m1\n---\n# Master 2\n')])
        } finally {
            vi.mocked(readdir).mockImplementation(real.readdir)
            vi.mocked(rename).mockImplementation(real.rename)
        }
        expect(order).toEqual(['held', 'saved'])

        // An outside edit as a marker: the scan that reports it would report a stale Master too.
        await writeFile(file('jobs/Acme/pandoc-template.typ'), '// edited elsewhere\n$body$')
        await vi.waitFor(() => expect(outsideBatches.flat()).not.toHaveLength(0), {
            timeout: 5000,
        })
        expect(outsideBatches.flat()).toEqual([{ type: 'changed', path: 'jobs/Acme' }])
        await CommitHistoryNow(root)
        // Another commit may have taken the save already, so check every line, not the head's.
        const lines = (await HistoryLog(root)).flatMap((e) => e.message.split('\n'))
        expect(lines.filter((l) => l.includes('Master') && l.includes('outside edit'))).toEqual([])
    })

    it('saves anyway when the watcher is slow to start, rather than hold the write forever (sc-655)', async () => {
        const real = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises')
        initDocumentStore({
            defaultFolder: root,
            startersFolder: path.resolve('typst-templates/starters'),
            trash: (target) => rm(target, { recursive: true }),
            onChanges: (changes) => outsideBatches.push(changes),
            writeHoldMs: 50,
        })
        let release!: () => void
        const held = new Promise<void>((r) => (release = r))
        let walking = false
        // Holds the watcher's first walk open until the save is done.
        vi.mocked(readdir).mockImplementation((async (dir: string, opts: never) => {
            if (String(dir) === root) {
                walking = true
                await held
            }
            return real.readdir(dir, opts)
        }) as typeof readdir)
        try {
            const watching = WatchResumeFolder()
            await vi.waitFor(() => expect(walking).toBe(true))

            const saved = await WriteDocument('Master', '---\nid: m1\n---\n# Master 2\n')

            expect(saved.content).toContain('# Master 2')
            release()
            await watching
        } finally {
            release()
            vi.mocked(readdir).mockImplementation(real.readdir)
        }
    })

    it("notes a dot entry's change, which the list never shows (sc-525)", async () => {
        await CommitHistoryNow(root)
        await WatchResumeFolder()
        await vi.waitFor(() => expect(hasPendingHistory()).toBe(false))

        await mkdir(file('.fonts'))
        await writeFile(file('.fonts/Other.ttf'), 'font from another program')

        await vi.waitFor(() => expect(hasPendingHistory()).toBe(true), { timeout: 5000 })
        expect(outsideBatches.flat()).toEqual([])
    })
})

describe('deletes and renames', () => {
    it('records a rename, a move and a delete with what happened', async () => {
        await CommitHistoryNow(root)

        await RenameDocument('jobs/Acme', 'Acme SRE')
        const renamed = await CommitHistoryNow(root)
        await MoveDocument('jobs/Acme SRE', '')
        await CommitHistoryNow(root)
        await DeleteDocument('Master')
        const deleted = await CommitHistoryNow(root)

        expect(await messages()).toEqual([
            'Deleted Master',
            'Moved jobs/Acme SRE to Acme SRE',
            'Renamed jobs/Acme to jobs/Acme SRE',
            'Started history with 4 files',
        ])
        expect(text(await ReadHistoryFile(root, renamed!, 'jobs/Acme SRE/document.md'))).toContain(
            '# Acme',
        )
        await expect(ReadHistoryFile(root, renamed!, 'jobs/Acme/document.md')).rejects.toThrow()
        await expect(ReadHistoryFile(root, deleted!, 'Master/document.md')).rejects.toThrow()
    })

    it('names the source of a copy', async () => {
        await CommitHistoryNow(root)
        await NewFromTemplate('Master', 'jobs', 'Globex')
        await CommitHistoryNow(root)
        expect((await messages())[0]).toBe('Created jobs/Globex from Master')
    })

    it('names the document a copy outside the app shared its id with (sc-521)', async () => {
        await CommitHistoryNow(root)
        // Made later than Master, so it is the one that gets a new id.
        await new Promise((r) => setTimeout(r, 30))
        await doc('jobs/Master copy', '---\nid: m1\n---\n# Master\n')

        await IndexDocuments()
        await CommitHistoryNow(root)

        expect((await messages())[0]).toBe("Gave jobs/Master copy its own id: it shared Master's")
    })

    it('keeps the id with the document history held first, for a duplicate made while the app was closed', async () => {
        await CommitHistoryNow(root)
        await doc('A copy', '---\nid: m1\n---\n# Master\n')
        // Saved since the copy and committed at the next launch, so its ctime is newer and both are in the head.
        await writeFile(file('Master/document.md'), '---\nid: m1\n---\n# Master 2\n')
        await CommitHistoryNow(root)
        const real = (await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises'))
            .stat
        // A Finder or Explorer duplicate keeps its source's birthtime, and the save moved the original's ctime past the copy's.
        vi.mocked(stat).mockImplementation((async (target: string) => {
            const info = await real(target)
            const name = path.basename(target)
            if (name === 'Master' || name === 'A copy') {
                info.birthtimeMs = 1_000
                info.ctimeMs = name === 'Master' ? 3_000 : 2_000
            }
            return info
        }) as typeof stat)
        try {
            const ids = Object.fromEntries((await IndexDocuments()).map((e) => [e.path, e.id]))

            expect(ids['Master']).toBe('m1')
            expect(ids['A copy']).not.toBe('m1')
        } finally {
            vi.mocked(stat).mockImplementation(real)
        }
    })

    it('reads back the rename and move lines it writes, through names holding " to " (sc-409)', async () => {
        await CommitHistoryNow(root)
        await rename(file('jobs/Acme'), file('jobs/Acme to Go'))
        noteHistory(root, ['jobs/Acme', 'jobs/Acme to Go'], {
            moved: { from: 'jobs/Acme', to: 'jobs/Acme to Go' },
        })
        await CommitHistoryNow(root)
        await rename(file('jobs/Acme to Go'), file('Acme to Go'))
        noteHistory(root, ['jobs/Acme to Go', 'Acme to Go'], {
            moved: { from: 'jobs/Acme to Go', to: 'Acme to Go' },
        })
        await CommitHistoryNow(root)

        const walk = await DocumentWalk(root, 'Acme to Go')
        expect(walk!.versions.map((v) => [v.message, v.path])).toEqual([
            ['Moved jobs/Acme to Go to Acme to Go', 'Acme to Go'],
            ['Renamed jobs/Acme to jobs/Acme to Go', 'jobs/Acme to Go'],
            ['Started history with 4 files', 'jobs/Acme'],
        ])
    })
})

describe('a lost history', () => {
    it('recreates a missing gitdir without touching the folder, and tells the user once', async () => {
        await CommitHistoryNow(root)
        await rm(historyGitdir(historyRoot, root), { recursive: true })
        const before = await listAll(root)

        await WriteDocument('Master', '---\nid: m1\n---\n# Master 2\n')
        await CommitHistoryNow(root)
        await rm(historyGitdir(historyRoot, root), { recursive: true })
        await CommitHistoryNow(root)

        expect(await messages()).toEqual(['Started history with 4 files'])
        expect((await listAll(root)).sort()).toEqual(before)
        expect(resets).toBe(1)
        expect(TakeHistoryNotice()).toBe(HISTORY_RESET_NOTICE)
        expect(TakeHistoryNotice()).toBeNull()
    })

    it('starts over from a corrupt gitdir and keeps the broken one aside', async () => {
        await CommitHistoryNow(root)
        const gitdir = historyGitdir(historyRoot, root)
        await writeFile(path.join(gitdir, 'HEAD'), 'garbage')

        await WriteDocument('Master', '---\nid: m1\n---\n# Master 2\n')
        await CommitHistoryNow(root)

        expect(await messages()).toEqual(['Started history with 4 files'])
        expect(existsSync(gitdir.replace(/\.git$/, '.broken.git'))).toBe(true)
        expect(resets).toBe(1)
    })
})

describe('switching folders', () => {
    it("keeps each folder's history apart and finds the old one again", async () => {
        await CommitHistoryNow(root)
        const other = path.join(testDir(), 'other')
        await rm(other, { recursive: true, force: true })
        await mkdir(other)
        await writeFile(path.join(other, 'cv.md'), '# CV\n')

        await CommitHistoryNow(other)
        await WriteDocument('Master', '---\nid: m1\n---\n# Master 2\n')
        await CommitHistoryNow(root)

        expect(await HistoryLog(other)).toHaveLength(1)
        expect(await HistoryLog(root)).toHaveLength(2)
        expect(historyGitdir(historyRoot, other)).not.toBe(historyGitdir(historyRoot, root))
    })
})
