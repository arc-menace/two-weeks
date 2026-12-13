// The resume navigator's virtual folders (sc-375). Soft delete and payload columns
// are covered for every entity in lifecycle.test.ts.
import { describe, expect, it } from 'vitest'
import * as schema from '../../../src/db/schema'
import {
    GetApplicationTracker,
    UpdateApplicationTracker,
} from '../../../src/main/handlers/applicationTrackerHandler'
import { DeleteJobSearch, RestoreJobSearch } from '../../../src/main/handlers/jobSearchHandler'
import {
    CreateNavigatorFolder,
    DeleteNavigatorFolder,
    GetAllNavigatorFolders,
    MoveApplicationToFolder,
    MoveDocumentToFolder,
    MoveNavigatorFolder,
    RekeyNavigatorDocument,
    RestoreNavigatorFolder,
    UpdateNavigatorFolder,
} from '../../../src/main/handlers/navigatorFolderHandler'
import { AppError } from '../../../src/main/handlers/shared'
import type { NavigatorFolder } from '../../../src/models'
import { MAX_FOLDER_DEPTH } from '../../../src/shared/navigatorFolders'
import { setupTestDb } from '../helpers/db'
import { makeApplicationTracker, makeJobSearch, rawRow } from '../helpers/factories'

setupTestDb()

async function folder(id: string): Promise<NavigatorFolder | undefined> {
    return (await GetAllNavigatorFolders()).find((f) => f.id === id)
}

const other = (name = 'Drafts', parentId: string | null = null) =>
    CreateNavigatorFolder({ section: 'other', jobSearchId: null, parentId, name })

const applications = (jobSearchId: string, name = 'Active', parentId: string | null = null) =>
    CreateNavigatorFolder({ section: 'applications', jobSearchId, parentId, name })

/** f1 > f2 > … > fn under Other documents; resolves to their ids in order. */
async function chain(n: number) {
    const ids: string[] = []
    for (let i = 0; i < n; i++) ids.push(await other(`Level ${i + 1}`, ids.at(-1) ?? null))
    return ids
}

async function trackerFolder(id: string) {
    return (await rawRow(schema.applicationTrackerTable, id))?.folderId ?? null
}

describe('CreateNavigatorFolder', () => {
    it('trims the name and starts with no color and no documents', async () => {
        const id = await CreateNavigatorFolder({
            section: 'other',
            jobSearchId: null,
            parentId: null,
            name: '  Drafts ',
        })
        expect(await folder(id)).toMatchObject({
            section: 'other',
            name: 'Drafts',
            color: null,
            documents: [],
            parentId: null,
        })
    })

    it('needs a job search for an applications folder', async () => {
        await expect(
            CreateNavigatorFolder({
                section: 'applications',
                jobSearchId: null,
                parentId: null,
                name: 'x',
            }),
        ).rejects.toThrow(AppError)
    })

    it('drops a job search given to an other-documents folder', async () => {
        const search = await makeJobSearch()
        const id = await CreateNavigatorFolder({
            section: 'other',
            jobSearchId: search.id,
            parentId: null,
            name: 'x',
        })
        expect((await folder(id))?.jobSearchId).toBeNull()
    })

    it.each([
        ['a blank name', { name: '   ' }],
        ['a name over the limit', { name: 'x'.repeat(101) }],
        ['a color that is not #rrggbb', { color: 'red' }],
        ['an unknown section', { section: 'pdfs' }],
    ])('refuses %s', async (_label, overrides) => {
        await expect(
            CreateNavigatorFolder({
                section: 'other',
                jobSearchId: null,
                parentId: null,
                name: 'ok',
                ...overrides,
            } as never),
        ).rejects.toThrow(AppError)
    })

    it('refuses a parent in another section or job search', async () => {
        const search = await makeJobSearch()
        const elsewhere = await makeJobSearch()
        const appsFolder = await applications(search.id)
        await expect(other('x', appsFolder)).rejects.toThrow('That folder is in a different list.')
        await expect(applications(elsewhere.id, 'x', appsFolder)).rejects.toThrow(
            'That folder is in a different list.',
        )
    })

    it('stops at the deepest level', async () => {
        const ids = await chain(MAX_FOLDER_DEPTH)
        await expect(other('too deep', ids.at(-1))).rejects.toThrow(
            `Folders go at most ${MAX_FOLDER_DEPTH} levels deep.`,
        )
    })
})

describe('UpdateNavigatorFolder', () => {
    it('renames and recolors, leaving where it sits alone', async () => {
        const parent = await other('Parent')
        const id = await other('Child', parent)
        const updated = await UpdateNavigatorFolder({ id, name: ' Kept ', color: '#2563eb' })
        expect(updated).toMatchObject({ name: 'Kept', color: '#2563eb', parentId: parent })
    })

    it('clears the color with null', async () => {
        const id = await other()
        await UpdateNavigatorFolder({ id, name: 'x', color: '#2563eb' })
        expect((await UpdateNavigatorFolder({ id, name: 'x', color: null })).color).toBeNull()
    })
})

describe('MoveNavigatorFolder', () => {
    it('moves into another folder and back to the top', async () => {
        const a = await other('A')
        const b = await other('B')
        expect((await MoveNavigatorFolder(b, a)).parentId).toBe(a)
        expect((await MoveNavigatorFolder(b, null)).parentId).toBeNull()
    })

    it('refuses a folder into itself or one inside it', async () => {
        const [top, , low] = await chain(3)
        await expect(MoveNavigatorFolder(top!, top!)).rejects.toThrow(AppError)
        await expect(MoveNavigatorFolder(top!, low!)).rejects.toThrow(
            "A folder can't go inside itself.",
        )
    })

    it('refuses a move that would take its subfolders past the deepest level', async () => {
        const ids = await chain(MAX_FOLDER_DEPTH - 1)
        const branch = await other('Branch')
        await other('Leaf', branch)
        await expect(MoveNavigatorFolder(branch, ids.at(-1)!)).rejects.toThrow(
            `Folders go at most ${MAX_FOLDER_DEPTH} levels deep.`,
        )
        expect((await MoveNavigatorFolder(branch, ids.at(-2)!)).parentId).toBe(ids.at(-2))
    })

    it('refuses a folder from the other list', async () => {
        const search = await makeJobSearch()
        await expect(
            MoveNavigatorFolder(await other(), await applications(search.id)),
        ).rejects.toThrow('That folder is in a different list.')
    })
})

describe('MoveApplicationToFolder', () => {
    it("files an application into its own search's folder and back to the top", async () => {
        const tracker = await makeApplicationTracker()
        const id = await applications(tracker.jobSearchId)
        await MoveApplicationToFolder(tracker.id, id)
        expect((await GetApplicationTracker(tracker.id))?.folderId).toBe(id)
        await MoveApplicationToFolder(tracker.id, null)
        expect(await trackerFolder(tracker.id)).toBeNull()
    })

    it("refuses another search's folder and an other-documents folder", async () => {
        const tracker = await makeApplicationTracker()
        const elsewhere = await applications((await makeJobSearch()).id)
        await expect(MoveApplicationToFolder(tracker.id, elsewhere)).rejects.toThrow(AppError)
        await expect(MoveApplicationToFolder(tracker.id, await other())).rejects.toThrow(AppError)
    })

    it("doesn't count as a change to the application", async () => {
        const tracker = await makeApplicationTracker()
        await MoveApplicationToFolder(tracker.id, await applications(tracker.jobSearchId))
        expect((await rawRow(schema.applicationTrackerTable, tracker.id))?.objectUpdated).toBeNull()
    })
})

describe('MoveDocumentToFolder', () => {
    it('keeps a document in one folder at a time', async () => {
        const a = await other('A')
        const b = await other('B')
        await MoveDocumentToFolder('id:doc', a)
        await MoveDocumentToFolder('path:loose.md', a)
        await MoveDocumentToFolder('id:doc', b)
        expect((await folder(a))?.documents).toEqual(['path:loose.md'])
        expect((await folder(b))?.documents).toEqual(['id:doc'])
    })

    it('takes it out of every folder with null', async () => {
        const a = await other()
        await MoveDocumentToFolder('id:doc', a)
        await MoveDocumentToFolder('id:doc', null)
        expect((await folder(a))?.documents).toEqual([])
    })

    it('refuses a malformed key and an applications folder', async () => {
        const search = await makeJobSearch()
        // What a renderer bypassing the types could send.
        await expect(MoveDocumentToFolder('doc' as never, null)).rejects.toThrow(AppError)
        await expect(MoveDocumentToFolder('id:doc', await applications(search.id))).rejects.toThrow(
            AppError,
        )
    })
})

describe('RekeyNavigatorDocument', () => {
    it('replaces the key wherever it is filed', async () => {
        const a = await other()
        await MoveDocumentToFolder('path:old.md', a)
        await RekeyNavigatorDocument('path:old.md', 'id:new')
        expect((await folder(a))?.documents).toEqual(['id:new'])
    })
})

describe('DeleteNavigatorFolder', () => {
    it('moves its subfolders and documents into its parent and reports them', async () => {
        const parent = await other('Parent')
        const gone = await other('Gone', parent)
        const child = await other('Child', gone)
        await MoveDocumentToFolder('id:in-parent', parent)
        await MoveDocumentToFolder('id:in-gone', gone)

        expect(await DeleteNavigatorFolder(gone)).toEqual({
            folderIds: [child],
            trackerIds: [],
            documents: ['id:in-gone'],
        })
        expect(await folder(gone)).toBeUndefined()
        expect((await folder(child))?.parentId).toBe(parent)
        expect((await folder(parent))?.documents).toEqual(['id:in-parent', 'id:in-gone'])
    })

    it('moves its applications up without deleting them', async () => {
        const tracker = await makeApplicationTracker()
        const top = await applications(tracker.jobSearchId)
        await MoveApplicationToFolder(tracker.id, top)
        expect((await DeleteNavigatorFolder(top))?.trackerIds).toEqual([tracker.id])
        expect(await trackerFolder(tracker.id)).toBeNull()
        expect(await GetApplicationTracker(tracker.id)).not.toBeNull()
    })

    it('leaves a top-level folder’s documents in Other documents itself', async () => {
        const top = await other()
        await MoveDocumentToFolder('id:doc', top)
        await DeleteNavigatorFolder(top)
        expect((await GetAllNavigatorFolders()).flatMap((f) => f.documents)).toEqual([])
    })

    it('is null for a folder already gone', async () => {
        const id = await other()
        await DeleteNavigatorFolder(id)
        expect(await DeleteNavigatorFolder(id)).toBeNull()
    })
})

describe('RestoreNavigatorFolder', () => {
    it('brings the folder back with what it held', async () => {
        const tracker = await makeApplicationTracker()
        const parent = await applications(tracker.jobSearchId, 'Parent')
        const gone = await applications(tracker.jobSearchId, 'Gone', parent)
        const child = await applications(tracker.jobSearchId, 'Child', gone)
        await MoveApplicationToFolder(tracker.id, gone)

        const contents = (await DeleteNavigatorFolder(gone))!
        expect(await RestoreNavigatorFolder(gone, contents)).toBe(true)
        expect((await folder(gone))?.parentId).toBe(parent)
        expect((await folder(child))?.parentId).toBe(gone)
        expect(await trackerFolder(tracker.id)).toBe(gone)
    })

    it('puts its documents back in it alone', async () => {
        const parent = await other('Parent')
        const gone = await other('Gone', parent)
        await MoveDocumentToFolder('id:doc', gone)
        const contents = (await DeleteNavigatorFolder(gone))!
        await RestoreNavigatorFolder(gone, contents)
        expect((await folder(gone))?.documents).toEqual(['id:doc'])
        expect((await folder(parent))?.documents).toEqual([])
    })

    it('goes to the top when its parent was deleted since', async () => {
        const parent = await other('Parent')
        const gone = await other('Gone', parent)
        const contents = (await DeleteNavigatorFolder(gone))!
        await DeleteNavigatorFolder(parent)
        await RestoreNavigatorFolder(gone, contents)
        expect((await folder(gone))?.parentId).toBeNull()
    })

    it('is false for a live folder', async () => {
        const id = await other()
        expect(
            await RestoreNavigatorFolder(id, { folderIds: [], trackerIds: [], documents: [] }),
        ).toBe(false)
    })
})

describe('with job searches', () => {
    it("deletes a search's folders with it and brings them back with it", async () => {
        await makeJobSearch() // spare, since the last search can't be deleted
        const search = await makeJobSearch()
        const id = await applications(search.id)
        await DeleteJobSearch(search.id)
        expect(await folder(id)).toBeUndefined()
        await RestoreJobSearch(search.id)
        expect(await folder(id)).toBeDefined()
    })

    it('puts an application moved to another search at the top', async () => {
        const tracker = await makeApplicationTracker()
        await MoveApplicationToFolder(tracker.id, await applications(tracker.jobSearchId))
        const live = (await GetApplicationTracker(tracker.id))!
        const elsewhere = await makeJobSearch()
        await UpdateApplicationTracker({ ...live, jobSearchId: elsewhere.id })
        expect(await trackerFolder(tracker.id)).toBeNull()
    })

    it('keeps the folder when an update leaves the search alone', async () => {
        const tracker = await makeApplicationTracker()
        const id = await applications(tracker.jobSearchId)
        await MoveApplicationToFolder(tracker.id, id)
        await UpdateApplicationTracker({
            ...(await GetApplicationTracker(tracker.id))!,
            notes: 'x',
        })
        expect(await trackerFolder(tracker.id)).toBe(id)
    })
})
