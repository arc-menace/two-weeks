// Old versions of a document from the folder's history (sc-156): a document's
// timeline, restoring a version, and bringing back a deleted document.
import { existsSync } from 'node:fs'
import { readFile, mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The real commit unless a test makes one fail.
vi.mock('isomorphic-git', async (importOriginal) => {
    const real = await importOriginal<typeof import('isomorphic-git')>()
    return { ...real, commit: vi.fn(real.commit) }
})

import * as git from 'isomorphic-git'
import {
    DeleteDocument,
    RenameDocument,
    WriteDocument,
} from '../../../src/main/documents/documentFiles'
import { initDocumentStore } from '../../../src/main/documents/documentStoreState'
import { saveResumeFolders } from '../../../src/main/documents/resumeFolders'
import {
    DocumentVersions,
    ListDeletedDocuments,
    ReadDocumentVersion,
    RestoreDeletedDocument,
    RestoreDocumentVersion,
    SnapshotVersion,
    VersionsSince,
} from '../../../src/main/documents/documentVersions'
import { initHistory, stopHistory } from '../../../src/main/documents/history'
import { setupTestDb, testDir } from '../helpers/db'
import { recordUsage } from '../helpers/usage'
import { makeUser } from '../helpers/factories'

setupTestDb()

let root: string

const file = (relative: string) => path.join(root, ...relative.split('/'))
async function doc(relative: string, content: string) {
    await mkdir(file(relative), { recursive: true })
    await writeFile(file(`${relative}/document.md`), content)
    await writeFile(file(`${relative}/pandoc-template.typ`), '$body$')
}

beforeEach(async () => {
    root = path.join(testDir(), 'resumes')
    const historyRoot = path.join(testDir(), 'history')
    await rm(root, { recursive: true, force: true })
    await rm(historyRoot, { recursive: true, force: true })
    await doc('Master', '---\nid: m1\n---\n# Master\n')
    await doc('jobs/Acme', '---\nid: a1\n---\n# Acme\n')
    initHistory({ root: historyRoot })
    initDocumentStore({
        defaultFolder: root,
        startersFolder: path.resolve('typst-templates/starters'),
        trash: (target) => rm(target, { recursive: true }),
    })
    await makeUser()
    await SnapshotVersion('Master')
})

afterEach(async () => {
    vi.useRealTimers()
    vi.mocked(git.commit).mockReset()
    vi.mocked(git.commit).mockImplementation(realCommit)
    await stopHistory()
})

const realCommit = (await vi.importActual<typeof import('isomorphic-git')>('isomorphic-git')).commit
/** The next git commit fails, as a locked file would make it. */
const failNextCommit = () => vi.mocked(git.commit).mockRejectedValueOnce(new Error('locked'))

// Pins the clock git dates its commits by, so ties and order don't hang on timing.
const pinClock = (ms: number) => vi.useFakeTimers({ toFake: ['Date'], now: ms })

describe("a document's versions", () => {
    it('lists only the commits that touched it, newest first', async () => {
        await WriteDocument('jobs/Acme', '---\nid: a1\n---\n# Acme 2\n')
        await SnapshotVersion('Master')
        await WriteDocument('Master', '---\nid: m1\n---\n# Master 2\n')
        await SnapshotVersion('Master')
        await writeFile(file('jobs/Acme/pandoc-template.typ'), '// new look\n$body$')
        await SnapshotVersion('Master')

        const versions = await DocumentVersions('jobs/Acme')
        expect(versions.map((v) => [v.message, v.edited])).toEqual([
            ['Edited jobs/Acme/pandoc-template.typ', false],
            ['Edited jobs/Acme', true],
            ['Started history with 4 files', true],
        ])
        expect(await ReadDocumentVersion(versions[2]!.oid, 'jobs/Acme')).toContain('# Acme\n')
    })

    it('follows a rename, with the path the document had then', async () => {
        await WriteDocument('jobs/Acme', '---\nid: a1\n---\n# Acme 2\n')
        await SnapshotVersion('Master')
        await RenameDocument('jobs/Acme', 'Acme SRE')

        const versions = await DocumentVersions('jobs/Acme SRE')
        expect(versions.map((v) => [v.message, v.path])).toEqual([
            ['Renamed jobs/Acme to jobs/Acme SRE', 'jobs/Acme SRE'],
            ['Edited jobs/Acme', 'jobs/Acme'],
            ['Started history with 4 files', 'jobs/Acme'],
        ])
    })

    it('follows a folder renamed while the app was closed', async () => {
        await WriteDocument('jobs/Acme', '---\nid: a1\n---\n# Acme 2\n')
        await SnapshotVersion('Master')
        await rm(file('jobs/Acme'), { recursive: true })
        await doc('jobs/Acme SRE', '---\nid: a1\n---\n# Acme 2\n')

        const versions = await DocumentVersions('jobs/Acme SRE')
        expect(versions.map((v) => v.path)).toEqual(['jobs/Acme SRE', 'jobs/Acme', 'jobs/Acme'])
    })

    it('follows a folder renamed and edited while the app was closed, by its id (sc-525)', async () => {
        await rm(file('jobs/Acme'), { recursive: true })
        await doc('jobs/Acme SRE', '---\nid: a1\n---\n# Acme, edited in the same window\n')

        const versions = await DocumentVersions('jobs/Acme SRE')
        expect(versions.map((v) => [v.path, v.edited])).toEqual([
            ['jobs/Acme SRE', true],
            ['jobs/Acme', true],
        ])
        expect(await ReadDocumentVersion(versions[1]!.oid, versions[1]!.path)).toContain('# Acme\n')
    })

    it('follows an app rename to a name holding " to "', async () => {
        await RenameDocument('jobs/Acme', 'Path to Acme')

        const versions = await DocumentVersions('jobs/Path to Acme')
        expect(versions.map((v) => [v.message, v.path])).toEqual([
            ['Renamed jobs/Acme to jobs/Path to Acme', 'jobs/Path to Acme'],
            ['Started history with 4 files', 'jobs/Acme'],
        ])
    })
})

describe('taking a snapshot (sc-409)', () => {
    it('commits now and returns the commit', async () => {
        await WriteDocument('jobs/Acme', '---\nid: a1\n---\n# Acme 2\n')

        const oid = await SnapshotVersion('jobs/Acme')

        expect((await DocumentVersions('jobs/Acme'))[0]).toMatchObject({
            oid,
            message: 'Edited jobs/Acme',
        })
    })

    it('refuses when the commit fails', async () => {
        await WriteDocument('jobs/Acme', '---\nid: a1\n---\n# Acme 2\n')
        failNextCommit()

        await expect(SnapshotVersion('jobs/Acme')).rejects.toThrow(
            "Couldn't save this version to the history",
        )
    })
})

describe('restoring', () => {
    it('writes the old bytes and records the restore as a new commit', async () => {
        const [first] = await DocumentVersions('jobs/Acme')
        await WriteDocument('jobs/Acme', '---\nid: a1\n---\n# Acme 2\n')
        await writeFile(file('jobs/Acme/pandoc-template.typ'), '// new look\n$body$')

        const restored = await RestoreDocumentVersion('jobs/Acme', first!.oid, first!.path)

        expect(restored.content).toBe('---\nid: a1\n---\n# Acme\n')
        expect(await readFile(file('jobs/Acme/pandoc-template.typ'), 'utf8')).toBe('$body$')
        const versions = await DocumentVersions('jobs/Acme')
        expect(versions[0]!.message).toMatch(/^Restored jobs\/Acme to /)
        // The replaced text was committed first, so it is still there.
        expect(versions[1]!.message).toBe('Edited jobs/Acme')
    })

    it("refuses and leaves the document as it is when the text it would replace can't be committed", async () => {
        const [first] = await DocumentVersions('jobs/Acme')
        await WriteDocument('jobs/Acme', '---\nid: a1\n---\n# Acme 2\n')
        failNextCommit()

        await expect(RestoreDocumentVersion('jobs/Acme', first!.oid, first!.path)).rejects.toThrow(
            "Couldn't save this version to the history",
        )

        expect(await readFile(file('jobs/Acme/document.md'), 'utf8')).toBe(
            '---\nid: a1\n---\n# Acme 2\n',
        )
    })

    it('restores even when the commit after it fails, and commits it on the next try', async () => {
        const [first] = await DocumentVersions('jobs/Acme')
        await WriteDocument('jobs/Acme', '---\nid: a1\n---\n# Acme 2\n')
        // The commit before goes through; the one after fails.
        vi.mocked(git.commit).mockImplementationOnce(realCommit)
        failNextCommit()

        const restored = await RestoreDocumentVersion('jobs/Acme', first!.oid, first!.path)

        expect(restored.content).toBe('---\nid: a1\n---\n# Acme\n')
        expect((await DocumentVersions('jobs/Acme'))[0]!.message).toMatch(
            /^Restored jobs\/Acme to /,
        )
    })

    it("removes today's template-settings.json when the version's full template had none (sc-655)", async () => {
        const [first] = await DocumentVersions('jobs/Acme')
        await writeFile(file('jobs/Acme/template-settings.json'), '{"accent":{"type":"color"}}')

        await RestoreDocumentVersion('jobs/Acme', first!.oid, first!.path)

        expect(existsSync(file('jobs/Acme/template-settings.json'))).toBe(false)
        expect(await readFile(file('jobs/Acme/pandoc-template.typ'), 'utf8')).toBe('$body$')
    })

    it("removes today's full template when the version had a style.typ, so the folder has one look (sc-655)", async () => {
        await rm(file('jobs/Acme/pandoc-template.typ'))
        await writeFile(file('jobs/Acme/style.typ'), '// style')
        await SnapshotVersion('jobs/Acme')
        const [styled] = await DocumentVersions('jobs/Acme')
        await rm(file('jobs/Acme/style.typ'))
        await writeFile(file('jobs/Acme/pandoc-template.typ'), '$body$')

        await RestoreDocumentVersion('jobs/Acme', styled!.oid, styled!.path)

        expect(existsSync(file('jobs/Acme/pandoc-template.typ'))).toBe(false)
        expect(await readFile(file('jobs/Acme/style.typ'), 'utf8')).toBe('// style')
    })

    it("keeps today's id when the version holds another, as a copy's from before it got its own (sc-521)", async () => {
        const [first] = await DocumentVersions('jobs/Acme')
        await WriteDocument('jobs/Acme', '---\nid: own-1\n---\n# Acme 2\n')

        const restored = await RestoreDocumentVersion('jobs/Acme', first!.oid, first!.path)

        expect(restored.content).toBe('---\nid: own-1\n---\n# Acme\n')
    })

    it('brings back a deleted document at its old path', async () => {
        await writeFile(file('jobs/Acme/logo.png'), 'png')
        await SnapshotVersion('Master')
        await DeleteDocument('jobs/Acme')

        const deleted = await ListDeletedDocuments()
        expect(deleted.map((d) => d.path)).toEqual(['jobs/Acme'])

        const restored = await RestoreDeletedDocument('jobs/Acme', deleted[0]!.oid)
        expect(restored).toMatchObject({ path: 'jobs/Acme', id: 'a1' })
        expect(await readFile(file('jobs/Acme/logo.png'), 'utf8')).toBe('png')
        expect(await ListDeletedDocuments()).toEqual([])
        expect((await DocumentVersions('jobs/Acme'))[0]!.message).toBe('Restored jobs/Acme')
    })

    async function deleteAndRestore(relative: string) {
        await DeleteDocument(relative)
        const [gone] = await ListDeletedDocuments()
        await RestoreDeletedDocument(gone!.path, gone!.oid)
    }

    it('keeps the versions from before a delete, through a rename and a second delete (sc-803)', async () => {
        const first = (await DocumentVersions('jobs/Acme'))[0]!
        await RenameDocument('jobs/Acme', 'Acme SRE')
        await deleteAndRestore('jobs/Acme SRE')
        await WriteDocument('jobs/Acme SRE', '---\nid: a1\n---\n# Edited\n')
        await deleteAndRestore('jobs/Acme SRE')

        const versions = await DocumentVersions('jobs/Acme SRE')
        expect(versions.map((v) => [v.message, v.edited])).toEqual([
            ['Restored jobs/Acme SRE', false],
            ['Edited jobs/Acme SRE', true],
            ['Restored jobs/Acme SRE', false],
            ['Renamed jobs/Acme to jobs/Acme SRE', false],
            [first.message, true],
        ])
        expect(versions.at(-1)).toMatchObject({ oid: first.oid, path: 'jobs/Acme' })
        expect((await VersionsSince('jobs/Acme SRE', first.oid))?.path).toBe('jobs/Acme')
    })

    it("doesn't give a new document the versions of a deleted one with its name (sc-803)", async () => {
        const first = (await DocumentVersions('jobs/Acme'))[0]!
        await DeleteDocument('jobs/Acme')
        const deletion = await SnapshotVersion('Master')
        await doc('jobs/Acme', '---\nid: other\n---\n# Another\n')

        expect(await DocumentVersions('jobs/Acme')).toHaveLength(1)
        expect(await VersionsSince('jobs/Acme', first.oid)).toBeNull()
        expect(await VersionsSince('jobs/Acme', deletion)).toBeNull()
    })

    it('lists a deleted document whose name was reused right away (sc-803)', async () => {
        await DeleteDocument('jobs/Acme')
        await doc('jobs/Acme', '---\nid: other\n---\n# Another\n')
        expect(await DocumentVersions('jobs/Acme')).toHaveLength(1)

        await DeleteDocument('jobs/Acme')
        await doc('Unrelated', '# Unrelated\n')
        const [gone] = await ListDeletedDocuments()
        expect(gone!.path).toBe('jobs/Acme')
        await RestoreDeletedDocument(gone!.path, gone!.oid)
        expect(await readFile(file('jobs/Acme/document.md'), 'utf8')).toContain('# Another')
    })

    it('brings back what was written just before the delete (sc-803)', async () => {
        await WriteDocument('jobs/Acme', '---\nid: a1\n---\n# Last words\n')
        await DeleteDocument('jobs/Acme')

        const [gone] = await ListDeletedDocuments()
        await RestoreDeletedDocument(gone!.path, gone!.oid)
        expect(await readFile(file('jobs/Acme/document.md'), 'utf8')).toContain('# Last words')
    })

    it('lists a document renamed just before the delete under its new name (sc-803)', async () => {
        await RenameDocument('jobs/Acme', 'Acme SRE')
        await DeleteDocument('jobs/Acme SRE')

        expect((await ListDeletedDocuments()).map((d) => d.path)).toEqual(['jobs/Acme SRE'])
    })

    it("still deletes when what is pending can't be committed", async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        await WriteDocument('jobs/Acme', '# New')
        failNextCommit()
        await DeleteDocument('jobs/Acme')
        expect(existsSync(file('jobs/Acme'))).toBe(false)
        expect(warn).toHaveBeenCalled()
        warn.mockRestore()
    })

    it('lists two deletes in the same second newest first, by log order (sc-552)', async () => {
        pinClock(Date.UTC(2026, 0, 1, 12, 0, 0, 100))
        await DeleteDocument('jobs/Acme')
        await SnapshotVersion('Master')
        vi.setSystemTime(Date.UTC(2026, 0, 1, 12, 0, 0, 900))
        await DeleteDocument('Master')
        await SnapshotVersion('Master')

        const deleted = await ListDeletedDocuments()
        expect(deleted.map((d) => d.deleted.getTime())).toEqual([
            Date.UTC(2026, 0, 1, 12),
            Date.UTC(2026, 0, 1, 12),
        ])
        expect(deleted.map((d) => d.path)).toEqual(['Master', 'jobs/Acme'])
    })

    it("doesn't list a renamed document as deleted", async () => {
        await RenameDocument('jobs/Acme', 'Acme SRE')
        expect(await ListDeletedDocuments()).toEqual([])
    })

    it("doesn't list a document renamed and edited while the app was closed as deleted (sc-525)", async () => {
        await rm(file('jobs/Acme'), { recursive: true })
        await doc('jobs/Acme SRE', '---\nid: a1\n---\n# Acme 2\n')
        expect(await ListDeletedDocuments()).toEqual([])
    })

    it('lists a deleted X when "X to Y" is renamed in the same commit (sc-409)', async () => {
        await doc('jobs/X', '---\nid: x1\n---\n# X\n')
        await doc('jobs/X to Y', '---\nid: xy\n---\n# X to Y\n')
        await SnapshotVersion('jobs/X')
        await DeleteDocument('jobs/X')
        await RenameDocument('jobs/X to Y', 'Z')

        expect((await ListDeletedDocuments()).map((d) => d.path)).toEqual(['jobs/X'])
    })
})

describe('another resume folder (sc-372)', () => {
    let archive: string

    beforeEach(async () => {
        archive = path.join(testDir(), 'Archive')
        await rm(archive, { recursive: true, force: true })
        await mkdir(path.join(archive, 'Old'), { recursive: true })
        await writeFile(path.join(archive, 'Old/document.md'), '---\nid: o1\n---\n# Old\n')
        await writeFile(path.join(archive, 'Old/pandoc-template.typ'), '$body$')
        await saveResumeFolders(null, [archive])
        await SnapshotVersion('.Archive/Old')
    })

    it('keeps its own history, with paths inside it', async () => {
        await WriteDocument('.Archive/Old', '---\nid: o1\n---\n# Old 2\n')
        await SnapshotVersion('.Archive/Old')
        await RenameDocument('.Archive/Old', 'Older')
        await SnapshotVersion('Master')
        await SnapshotVersion('.Archive/Old')

        const messages = (await DocumentVersions('.Archive/Older')).map((v) => v.message)
        expect(messages).toEqual([
            'Renamed Old to Older',
            'Edited Old',
            'Started history with 2 files',
        ])
    })

    it("lists a document's versions by the renderer's path, through a rename", async () => {
        await WriteDocument('.Archive/Old', '---\nid: o1\n---\n# Old 2\n')
        await SnapshotVersion('.Archive/Old')
        await RenameDocument('.Archive/Old', 'Older')
        await SnapshotVersion('.Archive/Old')

        const versions = await DocumentVersions('.Archive/Older')
        expect(versions.map((v) => v.path)).toEqual([
            '.Archive/Older',
            '.Archive/Old',
            '.Archive/Old',
        ])
        expect(await ReadDocumentVersion(versions.at(-1)!.oid, versions.at(-1)!.path)).toBe(
            '---\nid: o1\n---\n# Old\n',
        )
    })

    it('restores a version from its own history', async () => {
        const [first] = await DocumentVersions('.Archive/Old')
        await WriteDocument('.Archive/Old', '---\nid: o1\n---\n# Changed\n')

        await RestoreDocumentVersion('.Archive/Old', first!.oid, first!.path)

        expect(await readFile(path.join(archive, 'Old/document.md'), 'utf8')).toBe(
            '---\nid: o1\n---\n# Old\n',
        )
    })

    it('lists and restores deleted documents from every folder', async () => {
        pinClock(Date.UTC(2026, 0, 1, 12, 0, 0))
        await DeleteDocument('Master')
        await SnapshotVersion('Master')
        vi.setSystemTime(Date.UTC(2026, 0, 1, 12, 0, 5))
        await DeleteDocument('.Archive/Old')

        const deleted = await ListDeletedDocuments()
        expect(deleted.map((d) => d.path)).toEqual(['.Archive/Old', 'Master'])

        const old = deleted.find((d) => d.path === '.Archive/Old')!
        await RestoreDeletedDocument(old.path, old.oid)
        expect(await readFile(path.join(archive, 'Old/document.md'), 'utf8')).toBe(
            '---\nid: o1\n---\n# Old\n',
        )
    })
})

describe('usage events', () => {
    it('counts a restore by where it came from: an old version or a deleted document', async () => {
        const [first] = await DocumentVersions('jobs/Acme')
        await WriteDocument('jobs/Acme', '---\nid: a1\n---\n# Acme 2\n')
        await DeleteDocument('Master')
        const [deleted] = await ListDeletedDocuments()
        const usage = recordUsage()
        await RestoreDocumentVersion('jobs/Acme', first!.oid, first!.path)
        await RestoreDeletedDocument('Master', deleted!.oid)
        expect(usage.named('document restored')).toEqual([
            { from: 'version', origin: 'app' },
            { from: 'deleted', origin: 'app' },
        ])
    })

    it('counts nothing for a restore that is refused', async () => {
        const [first] = await DocumentVersions('jobs/Acme')
        await WriteDocument('jobs/Acme', '---\nid: a1\n---\n# Acme 2\n')
        failNextCommit()
        const usage = recordUsage()
        await expect(RestoreDocumentVersion('jobs/Acme', first!.oid, first!.path)).rejects.toThrow()
        expect(usage.named('document restored')).toEqual([])
    })
})
