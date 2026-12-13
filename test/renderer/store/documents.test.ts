// The resume folder's store: reads land as given, and every write rereads what a
// view has already read, nothing more.
import { beforeEach, describe, expect, it } from 'vitest'
import type { ApplicationDocument } from '../../../src/models'
import type { DocumentEntry, DocumentFile } from '../../../src/shared/documents'
import { useDocumentStore } from '../../../src/store/documents'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildApplicationTracker } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { seedApplicationTrackers } from '../helpers/applications'

usePiniaPerTest()

let api: FakeApi
beforeEach(() => {
    api = fakeApi()
    api.indexDocuments.mockResolvedValue([entry({ path: 'fresh.md' })])
})

const MODIFIED = new Date(2026, 5, 15)

function entry(overrides: Partial<DocumentEntry> = {}): DocumentEntry {
    return {
        path: 'resume.md',
        name: 'resume.md',
        type: 'markdown',
        id: null,
        kind: 'resume',
        template: null,
        templateName: null,
        modified: MODIFIED,
        ...overrides,
    }
}

function file(path: string): DocumentFile {
    return { path, content: '', id: null, kind: 'resume', modified: MODIFIED }
}

function link(overrides: Partial<ApplicationDocument> = {}): ApplicationDocument {
    return {
        id: crypto.randomUUID(),
        objectCreated: MODIFIED,
        objectUpdated: null,
        objectDeleted: null,
        kind: 'resume',
        fileName: null,
        documentId: null,
        sentAt: null,
        sentCommit: null,
        ...overrides,
    }
}

describe('reads', () => {
    it('loadIndex fills the store', async () => {
        const store = useDocumentStore()
        await store.loadIndex()
        expect(store.entries?.map((e) => e.path)).toEqual(['fresh.md'])
    })

    it('a failed read rejects and keeps what was there', async () => {
        const store = useDocumentStore()
        const before = [entry({ path: 'old.md' })]
        store.entries = before
        api.indexDocuments.mockRejectedValue(new Error('folder gone'))

        await expect(store.loadIndex()).rejects.toThrow('folder gone')

        expect(store.entries).toEqual(before)
    })

    describe('that overlap (sc-655)', () => {
        /** An index read the test answers when it chooses. */
        function pendingRead() {
            let answer!: (entries: DocumentEntry[]) => void
            let fail!: (err: Error) => void
            const read = new Promise<DocumentEntry[]>((resolve, reject) => {
                answer = resolve
                fail = reject
            })
            api.indexDocuments.mockReturnValueOnce(read)
            return { answer, fail }
        }

        it('keeps the latest read when an older one lands after it', async () => {
            const store = useDocumentStore()
            const older = pendingRead()
            const newer = pendingRead()
            const first = store.loadIndex()
            const second = store.loadIndex()

            newer.answer([entry({ path: 'new.md' })])
            await second
            older.answer([entry({ path: 'old.md' })])
            await first

            expect(store.entries?.map((e) => e.path)).toEqual(['new.md'])
        })

        it('an older call resolves only once the latest read has landed', async () => {
            const store = useDocumentStore()
            const older = pendingRead()
            const newer = pendingRead()
            let firstDone = false
            const first = store.loadIndex().then(() => (firstDone = true))
            void store.loadIndex()

            older.answer([entry({ path: 'old.md' })])
            await Promise.resolve()
            await Promise.resolve()
            expect(firstDone).toBe(false)

            newer.answer([entry({ path: 'new.md' })])
            await first
            expect(store.entries?.map((e) => e.path)).toEqual(['new.md'])
        })

        it("an older read's failure doesn't reject when a newer read succeeds", async () => {
            const store = useDocumentStore()
            const older = pendingRead()
            const newer = pendingRead()
            const first = store.loadIndex()
            void store.loadIndex()

            older.fail(new Error('locked'))
            newer.answer([entry({ path: 'new.md' })])

            await expect(first).resolves.toBeUndefined()
            expect(store.entries?.map((e) => e.path)).toEqual(['new.md'])
        })

        it("the latest read's failure rejects every waiting call", async () => {
            const store = useDocumentStore()
            const older = pendingRead()
            const newer = pendingRead()
            const first = store.loadIndex()
            const second = store.loadIndex()

            older.answer([entry({ path: 'old.md' })])
            newer.fail(new Error('folder gone'))

            await expect(first).rejects.toThrow('folder gone')
            await expect(second).rejects.toThrow('folder gone')
            expect(store.entries).toBeNull()
        })
    })

    it('documentPaths flattens the folder tree to its documents', async () => {
        api.listDocuments.mockResolvedValue([
            { type: 'document', name: 'A', path: 'A', modified: MODIFIED },
            { type: 'markdown', name: 'loose.md', path: 'loose.md', modified: MODIFIED, size: 1 },
            { type: 'other', name: 'b.pdf', path: 'b.pdf', modified: MODIFIED, size: 1 },
            {
                type: 'folder',
                name: 'jobs',
                path: 'jobs',
                modified: MODIFIED,
                children: [{ type: 'document', name: 'C', path: 'jobs/C', modified: MODIFIED }],
            },
        ])
        expect(await useDocumentStore().documentPaths()).toEqual(['A', 'jobs/C'])
    })

    it('makeDocument wraps a loose file and rereads the index', async () => {
        const store = useDocumentStore()
        store.entries = []
        api.makeDocument.mockResolvedValue({
            path: 'drafts/old',
            content: '',
            id: 'o',
            kind: 'resume',
            modified: MODIFIED,
        })
        expect((await store.makeDocument('drafts/old.md')).path).toBe('drafts/old')
        expect(api.makeDocument).toHaveBeenCalledWith('drafts/old.md')
        expect(api.indexDocuments).toHaveBeenCalled()
    })
})

describe('reload rereads only what has been read', () => {
    it.each([
        ['nothing', false],
        ['the index', true],
    ])('%s', async (_name, index) => {
        const store = useDocumentStore()
        if (index) store.entries = []

        await store.reload()

        expect(api.indexDocuments).toHaveBeenCalledTimes(index ? 1 : 0)
    })
})

describe('writes', () => {
    beforeEach(() => {
        api.createStarterDocument.mockResolvedValue(file('resume-template.md'))
        api.newDocumentFromTemplate.mockResolvedValue(file('Copies/resume.md'))
        api.renameDocument.mockResolvedValue('renamed.md')
        api.createStarterDocuments.mockResolvedValue(['resume-template.md'])
    })

    const writes = {
        createStarter: () => useDocumentStore().createStarter('resume'),
        setTemplate: () => useDocumentStore().setTemplate('resume.md', 'default'),
        newFromTemplate: () =>
            useDocumentStore().newFromTemplate('resume-template.md', 'Copies', 'resume'),
        rename: () => useDocumentStore().rename('resume.md', 'renamed'),
        delete: () => useDocumentStore().delete(entry()),
        createStarters: () => useDocumentStore().createStarters(),
    }
    const channels = {
        createStarter: 'createStarterDocument',
        setTemplate: 'setDocumentTemplate',
        newFromTemplate: 'newDocumentFromTemplate',
        rename: 'renameDocument',
        delete: 'deleteLinkedDocument',
        createStarters: 'createStarterDocuments',
    } as const
    const names = Object.keys(writes) as (keyof typeof writes)[]

    it.each(names)('%s rereads the index once read', async (name) => {
        const store = useDocumentStore()
        store.entries = []

        await writes[name]()

        expect(api[channels[name]]).toHaveBeenCalledOnce()
        expect(store.entries?.map((e) => e.path)).toEqual(['fresh.md'])
    })

    it.each(names)('%s rereads nothing that was never read', async (name) => {
        await writes[name]()
        expect(api.indexDocuments).not.toHaveBeenCalled()
    })

    it.each(names)('%s rereads nothing when the write fails', async (name) => {
        const store = useDocumentStore()
        store.entries = []
        api[channels[name]].mockRejectedValue(new Error('disk full'))

        await expect(writes[name]()).rejects.toThrow('disk full')

        expect(api.indexDocuments).not.toHaveBeenCalled()
    })

    it('createStarters rereads nothing when the folder was not empty', async () => {
        const store = useDocumentStore()
        store.entries = []
        api.createStarterDocuments.mockResolvedValue([])

        expect(await store.createStarters()).toEqual([])

        expect(api.indexDocuments).not.toHaveBeenCalled()
    })

    it('rename returns the path the handler settled on', async () => {
        api.renameDocument.mockResolvedValue('renamed 2.md')
        expect(await useDocumentStore().rename('resume.md', 'renamed')).toBe('renamed 2.md')
    })

    it('createStarter and newFromTemplate return the written file', async () => {
        const store = useDocumentStore()
        expect((await store.createStarter('resume')).path).toBe('resume-template.md')
        expect((await store.newFromTemplate('lead.md', 'Copies', 'resume')).path).toBe(
            'Copies/resume.md',
        )
        expect(api.newDocumentFromTemplate).toHaveBeenCalledWith('lead.md', 'Copies', 'resume')
    })
})

describe('deleting a linked document', () => {
    function trackers() {
        const linked = buildApplicationTracker({ documents: [link({ documentId: 'doc-1' })] })
        const other = buildApplicationTracker({ documents: [link({ documentId: 'doc-2' })] })
        const fileOnly = buildApplicationTracker({
            documents: [link({ fileName: 'resume.pdf' })],
        })
        seedApplicationTrackers([linked, other, fileOnly])
        return { linked, other, fileOnly }
    }

    // Their link rows are written with it, so the push re-reads them.
    it('leaves the linked applications to the push', async () => {
        trackers()

        await useDocumentStore().delete(entry({ id: 'doc-1' }))

        expect(api.deleteLinkedDocument).toHaveBeenCalledWith('resume.md')
        expect(api.getApplicationTracker).not.toHaveBeenCalled()
    })

    it("links resolves the index against every search's applications", () => {
        const { linked } = trackers()
        const store = useDocumentStore()
        store.entries = [
            entry({ path: 'Resume', type: 'document', id: 'doc-1' }),
            entry({ path: 'Resume copy', type: 'document', id: 'doc-1' }),
        ]
        expect(store.links.trackersOf('Resume')).toEqual([linked])
        expect(store.links.trackersOf('Resume copy')).toEqual([])
    })
})
