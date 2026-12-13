// The navigator folder store (sc-375): what each action records for undo and
// re-reads after. The handler's rules are in test/main/handlers/navigatorFolder.test.ts.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { redo, resetUndo, setUndoScope, undo } from '../../../src/composables/undo'
import type { DeletedFolderContents, NavigatorFolder } from '../../../src/models'
import { useApplicationStore } from '../../../src/store/applications'
import { useNavigatorFolderStore } from '../../../src/store/navigatorFolders'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildApplicationTracker } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { seedApplicationTrackers } from '../helpers/applications'

usePiniaPerTest()

function folder(id: string, overrides: Partial<NavigatorFolder> = {}): NavigatorFolder {
    return {
        id,
        objectCreated: new Date(2026, 0, 1),
        objectUpdated: null,
        objectDeleted: null,
        section: 'other',
        jobSearchId: null,
        parentId: null,
        name: id,
        color: null,
        documents: [],
        ...overrides,
    }
}

let api: FakeApi
let release: () => void
/** What main holds; every read returns a copy, like IPC. */
let stored: NavigatorFolder[]

beforeEach(() => {
    api = fakeApi()
    resetUndo()
    release = setUndoScope(() => 'page')
    stored = [folder('a'), folder('b')]
    api.getAllNavigatorFolders.mockImplementation(() =>
        Promise.resolve(stored.map((f) => ({ ...f, documents: [...f.documents] }))),
    )
})
afterEach(() => release())

async function loaded() {
    const store = useNavigatorFolderStore()
    await store.loadFolders()
    return store
}

describe('moving a folder', () => {
    it('undoes to where it was and redoes to where it went', async () => {
        const store = await loaded()
        api.moveNavigatorFolder.mockImplementation((id, parentId) => {
            stored.find((f) => f.id === id)!.parentId = parentId
            return Promise.resolve(stored.find((f) => f.id === id)!)
        })
        await store.moveItem({ type: 'folder', id: 'b' }, 'a')
        expect(store.folders.find((f) => f.id === 'b')?.parentId).toBe('a')

        await undo()
        expect(api.moveNavigatorFolder).toHaveBeenLastCalledWith('b', null)
        expect(store.folders.find((f) => f.id === 'b')?.parentId).toBeNull()
        await redo()
        expect(api.moveNavigatorFolder).toHaveBeenLastCalledWith('b', 'a')
    })

    it('does nothing when it is already there', async () => {
        const store = await loaded()
        await store.moveItem({ type: 'folder', id: 'b' }, null)
        expect(api.moveNavigatorFolder).not.toHaveBeenCalled()
    })
})

describe('moving an application', () => {
    it('undoes to its old folder and re-reads the application each way', async () => {
        const tracker = buildApplicationTracker({ id: 't', folderId: 'a' })
        seedApplicationTrackers([tracker])
        api.moveApplicationToFolder.mockResolvedValue(true)
        api.getApplicationTracker.mockResolvedValue({ ...tracker, folderId: 'b' })
        const store = await loaded()

        await store.moveItem({ type: 'application', id: 't' }, 'b')
        expect(api.moveApplicationToFolder).toHaveBeenLastCalledWith('t', 'b')
        expect(useApplicationStore().applicationTrackers[0]?.folderId).toBe('b')

        api.getApplicationTracker.mockResolvedValue({ ...tracker, folderId: 'a' })
        await undo()
        expect(api.moveApplicationToFolder).toHaveBeenLastCalledWith('t', 'a')
        expect(useApplicationStore().applicationTrackers[0]?.folderId).toBe('a')
    })
})

describe('moving a document', () => {
    it('undoes to the folder it was filed in', async () => {
        stored[0].documents = ['id:doc']
        const store = await loaded()
        api.moveDocumentToFolder.mockImplementation((key, folderId) => {
            for (const f of stored) f.documents = f.documents.filter((d) => d !== key)
            if (folderId) stored.find((f) => f.id === folderId)!.documents.push(key)
            return Promise.resolve(true)
        })
        await store.moveItem({ type: 'document', key: 'id:doc' }, 'b')
        expect(store.folderOfDocument('id:doc')).toBe('b')
        await undo()
        expect(api.moveDocumentToFolder).toHaveBeenLastCalledWith('id:doc', 'a')
    })
})

describe("a file's filed key (sc-432)", () => {
    it('is its id key, unless only its path key is filed', async () => {
        stored[0].documents = ['path:old.md']
        stored[1].documents = ['id:both', 'path:both.md']
        const store = await loaded()
        expect(store.filedKey({ id: 'doc', path: 'old.md' })).toBe('path:old.md')
        expect(store.filedKey({ id: 'both', path: 'both.md' })).toBe('id:both')
        expect(store.filedKey({ id: 'new', path: 'new.md' })).toBe('id:new')
        expect(store.filedKey({ id: null, path: 'loose.md' })).toBe('path:loose.md')
    })
})

describe('creating a folder', () => {
    it('undoes by deleting it and redoes by restoring it empty', async () => {
        const store = await loaded()
        api.createNavigatorFolder.mockImplementation((input) => {
            stored.push(folder('new', { name: input.name }))
            return Promise.resolve('new')
        })
        api.deleteNavigatorFolder.mockResolvedValue({
            folderIds: [],
            trackerIds: [],
            documents: [],
        })
        api.restoreNavigatorFolder.mockResolvedValue(true)

        const id = await store.createFolder({
            section: 'other',
            jobSearchId: null,
            parentId: null,
            name: 'New folder',
        })
        expect(id).toBe('new')
        expect(store.folders.map((f) => f.id)).toContain('new')

        await undo()
        expect(api.deleteNavigatorFolder).toHaveBeenCalledWith('new')
        await redo()
        expect(api.restoreNavigatorFolder).toHaveBeenCalledWith('new', {
            folderIds: [],
            trackerIds: [],
            documents: [],
        })
    })
})

describe('deleting a folder', () => {
    const contents: DeletedFolderContents = {
        folderIds: ['b'],
        trackerIds: ['t'],
        documents: ['id:doc'],
    }

    it('undoes by restoring what it held and redoes by deleting again', async () => {
        seedApplicationTrackers([buildApplicationTracker({ id: 't' })])
        api.getApplicationTracker.mockResolvedValue(buildApplicationTracker({ id: 't' }))
        api.deleteNavigatorFolder.mockImplementation(() => {
            stored = stored.filter((f) => f.id !== 'a')
            return Promise.resolve(contents)
        })
        api.restoreNavigatorFolder.mockResolvedValue(true)
        const store = await loaded()

        expect(await store.deleteFolder('a')).toBe(true)
        expect(store.folders.map((f) => f.id)).toEqual(['b'])

        await undo()
        expect(api.restoreNavigatorFolder).toHaveBeenCalledWith('a', contents)
        expect(api.getApplicationTracker).toHaveBeenCalledWith('t')
        await redo()
        expect(api.deleteNavigatorFolder).toHaveBeenCalledTimes(2)
    })

    it('records nothing when the folder was already gone', async () => {
        api.deleteNavigatorFolder.mockResolvedValue(null)
        const store = await loaded()
        expect(await store.deleteFolder('gone')).toBe(false)
        await undo()
        expect(api.restoreNavigatorFolder).not.toHaveBeenCalled()
    })
})

describe('applyChanges', () => {
    it('re-reads the folders only when they changed', async () => {
        const store = await loaded()
        api.getAllNavigatorFolders.mockClear()
        await store.applyChanges({ applicationTracker: ['t'] })
        expect(api.getAllNavigatorFolders).not.toHaveBeenCalled()
        await store.applyChanges({ navigatorFolder: ['a'] })
        expect(api.getAllNavigatorFolders).toHaveBeenCalledOnce()
    })
})

describe('rekeyDocument', () => {
    it('skips a file that is in no folder', async () => {
        const store = await loaded()
        await store.rekeyDocument('path:old.md', 'path:new.md')
        expect(api.rekeyNavigatorDocument).not.toHaveBeenCalled()
    })

    it('rekeys a filed one', async () => {
        stored[0].documents = ['path:old.md']
        const store = await loaded()
        api.rekeyNavigatorDocument.mockResolvedValue(true)
        await store.rekeyDocument('path:old.md', 'path:new.md')
        expect(api.rekeyNavigatorDocument).toHaveBeenCalledWith('path:old.md', 'path:new.md')
    })
})

describe('forgetDocument', () => {
    it('takes a deleted file out of its folder by id and by path', async () => {
        stored[0].documents = ['id:doc', 'path:drafts/Doc']
        const store = await loaded()
        api.moveDocumentToFolder.mockResolvedValue(true)
        await store.forgetDocument({ id: 'doc', path: 'drafts/Doc' })
        expect(api.moveDocumentToFolder.mock.calls).toEqual([
            ['id:doc', null],
            ['path:drafts/Doc', null],
        ])
    })

    it('writes nothing for a file in no folder', async () => {
        const store = await loaded()
        await store.forgetDocument({ id: null, path: 'loose.md' })
        expect(api.moveDocumentToFolder).not.toHaveBeenCalled()
    })
})
