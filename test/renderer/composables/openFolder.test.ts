// The resume page's cross-module rules (sc-402) over real Monaco models, the real
// stores and a fake api, with every dialog a fake port: folder changes, a look
// replaced, template default succession, renames and new files, save first,
// start-up, and the index rereading after every write.
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import type * as Monaco from 'monaco-editor/editor/editor.api'
import type {
    OpenFolderPorts,
    useOpenFolder as UseOpenFolder,
} from '../../../src/composables/openFolder'
import type {
    DocumentEntry,
    DocumentFile,
    DocumentStyle,
    TemplateRole,
} from '../../../src/shared/documents'
import type { DocumentKey } from '../../../src/shared/navigatorFolders'
import { fakeApi, type FakeApi } from '../helpers/api'
import { seedApplicationTrackers } from '../helpers/applications'
import {
    buildApplicationDocument,
    buildApplicationQuestion,
    buildApplicationTracker,
    buildCompany,
    buildJobListing,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

// Monaco's theme service reads matchMedia when it starts.
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }))
const { monaco } = await import('../../../src/composables/monaco')
const { useOpenFolder } = await import('../../../src/composables/openFolder')
const { useDocumentStore } = await import('../../../src/store/documents')
const { useCompanyStore } = await import('../../../src/store/companies')
const { useNavigatorFolderStore } = await import('../../../src/store/navigatorFolders')

usePiniaPerTest()

const CONTENT = '# Jane\n'
const STYLE = '#let resume(body) = body\n'
const md = (path: string) => `markdown:${path}`
const pdf = (path: string) => `pdf:${path}`
const styleTab = (path: string) => `style:${path}`

const file = (path: string, content = CONTENT): DocumentFile => ({
    path,
    content,
    id: `id-${path}`,
    kind: 'resume',
    modified: new Date(),
})
const styleFile = (
    path: string,
    content = STYLE,
    name: DocumentStyle['name'] = 'style.typ',
): DocumentStyle => ({ path, name, content })

function entry(path: string, overrides: Partial<DocumentEntry> = {}): DocumentEntry {
    return {
        path,
        name: path.split('/').pop()!,
        type: 'document',
        id: `id-${path}`,
        kind: 'resume',
        template: null,
        templateName: null,
        modified: new Date(2026, 0, 1),
        ...overrides,
    }
}

const DEFAULT = entry('Resume', { template: 'default' })
const BACKEND = entry('Backend', { template: 'template' })
const ACME = entry('jobs/Acme/Resume')
const OLD_PDF = entry('old.pdf', { type: 'pdf', id: null, kind: null })
const ENTRIES = [DEFAULT, BACKEND, ACME, OLD_PDF]

let api: FakeApi
let folder: ReturnType<typeof UseOpenFolder>
let autoRender: boolean
let ports: {
    [K in keyof Required<OpenFolderPorts>]: Mock<Required<OpenFolderPorts>[K]>
}
/** Writes in the order they reached the api. */
let writes: string[]

beforeEach(() => {
    api = fakeApi()
    writes = []
    autoRender = true
    api.indexDocuments.mockResolvedValue(ENTRIES)
    api.createStarterDocuments.mockResolvedValue([])
    api.readDocument.mockImplementation((path) => Promise.resolve(file(path)))
    api.writeDocument.mockImplementation((path, content) => Promise.resolve(file(path, content)))
    api.saveDocumentAs.mockImplementation((path, content) => Promise.resolve(file(path, content)))
    api.renderDocument.mockResolvedValue(null)
    api.documentClosed.mockResolvedValue(undefined)
    api.readDocumentStyle.mockImplementation((path) => Promise.resolve(styleFile(path)))
    api.writeDocumentStyle.mockImplementation((path, content) =>
        Promise.resolve(styleFile(path, content)),
    )
    api.setDocumentTemplate.mockImplementation((path, role) => {
        writes.push(`template ${path} ${role}`)
        return Promise.resolve()
    })
    api.deleteLinkedDocument.mockImplementation((path) => {
        writes.push(`delete ${path}`)
        return Promise.resolve()
    })
    ports = {
        autoRender: vi.fn(() => autoRender),
        ask: vi.fn(),
        askMany: vi.fn(),
        pickSuccessor: vi.fn(),
        confirmRemove: vi.fn(),
        confirmSave: vi.fn(),
    }
    folder = useOpenFolder(api, ports)
})

afterEach(() => folder.dispose())

const docModel = (path: string) => folder.documents.find(path)!.model
const styleModel = (path: string) => folder.styles.find(path)!.model

function type(m: Monaco.editor.ITextModel, text: string) {
    const line = m.getLineCount()
    const column = m.getLineMaxColumn(line)
    m.pushEditOperations(
        [],
        [{ range: new monaco.Range(line, column, line, column), text }],
        () => null,
    )
    m.pushStackElement()
}

/** Lets the reloads a folder change starts land. */
async function settle() {
    for (let i = 0; i < 3; i++) await new Promise((resolve) => setTimeout(resolve, 0))
}

/** The folder read, as the page has it once open, with nothing counted yet. */
async function listed() {
    await useDocumentStore().loadIndex()
    api.indexDocuments.mockClear()
}

describe('folder changes', () => {
    beforeEach(listed)

    it('reread the index once per change list (RES-58)', async () => {
        folder.folderChanged([
            { type: 'added', path: 'a' },
            { type: 'removed', path: 'b' },
            { type: 'renamed', from: 'c', to: 'd' },
        ])
        await settle()

        expect(api.indexDocuments).toHaveBeenCalledTimes(1)
    })

    it('a clean open document takes the new text and stays clean (RES-60)', async () => {
        await folder.tabs.open('markdown', 'Resume')
        api.readDocument.mockResolvedValue(file('Resume', '# Theirs\n'))

        folder.folderChanged([{ type: 'changed', path: 'Resume' }])
        await settle()

        expect(docModel('Resume').getValue()).toBe('# Theirs\n')
        expect(folder.documents.find('Resume')!.dirty).toBe(false)
    })

    it('a dirty one holds the change as a conflict, keeping the edits (RES-61)', async () => {
        await folder.tabs.open('markdown', 'Resume')
        type(docModel('Resume'), 'mine')
        api.readDocument.mockResolvedValue(file('Resume', '# Theirs\n'))

        folder.folderChanged([{ type: 'changed', path: 'Resume' }])
        await settle()

        expect(docModel('Resume').getValue()).toBe(`${CONTENT}mine`)
        expect(folder.documents.find('Resume')!.conflict).toBe('# Theirs\n')
    })

    it('a removed one goes missing with its text kept (RES-62)', async () => {
        await folder.tabs.open('markdown', 'Resume')
        type(docModel('Resume'), 'mine')

        folder.folderChanged([{ type: 'removed', path: 'Resume' }])

        expect(folder.documents.find('Resume')!.missing).toBe(true)
        expect(docModel('Resume').getValue()).toBe(`${CONTENT}mine`)
    })

    it('a rename within the folder moves the tabs and edits, markdown and PDF (RES-63)', async () => {
        await folder.tabs.open('markdown', 'Resume')
        await folder.tabs.openPdf('Resume')
        type(docModel('Resume'), 'mine')

        folder.folderChanged([{ type: 'renamed', from: 'Resume', to: 'jobs/Resume' }])

        expect(folder.tabs.layout.value.panes.flat(2)).toEqual([
            md('jobs/Resume'),
            pdf('jobs/Resume'),
        ])
        expect(docModel('jobs/Resume').getValue()).toBe(`${CONTENT}mine`)
    })

    it('a rename onto a path with a tab leaves the old one missing and rereads the new one', async () => {
        await folder.tabs.openStyle('Resume')
        await folder.tabs.openStyle('Backend')
        api.readDocument.mockClear()
        api.readDocumentStyle.mockClear()

        folder.folderChanged([{ type: 'renamed', from: 'Resume', to: 'Backend' }])
        await settle()

        expect(folder.documents.find('Resume')!.missing).toBe(true)
        expect(api.readDocument).toHaveBeenCalledWith('Backend')
        expect(api.readDocumentStyle).toHaveBeenCalledWith('Backend')
    })

    it("bumps a folder PDF's version when it changes or is removed (RES-63)", () => {
        folder.folderChanged([{ type: 'changed', path: 'old.pdf' }])
        expect(folder.fileVersions.get('old.pdf')).toBe(1)

        folder.folderChanged([{ type: 'removed', path: 'old.pdf' }])
        expect(folder.fileVersions.get('old.pdf')).toBe(2)
    })

    it("moves a renamed folder PDF's tab, or bumps the open one it was renamed onto (RES-63)", async () => {
        await folder.tabs.open('file', 'old.pdf')

        folder.folderChanged([{ type: 'renamed', from: 'old.pdf', to: 'new.pdf' }])
        expect(folder.tabs.layout.value.panes.flat(2)).toEqual(['file:new.pdf'])
        expect(folder.fileVersions.get('new.pdf')).toBeUndefined()

        await folder.tabs.open('file', 'other.pdf')
        folder.folderChanged([{ type: 'renamed', from: 'new.pdf', to: 'other.pdf' }])
        expect(folder.fileVersions.get('other.pdf')).toBe(1)
    })

    it('re-renders a change with the same text when auto-render is on (RES-97)', async () => {
        await folder.tabs.open('markdown', 'Resume')
        await settle()
        api.renderDocument.mockClear()

        folder.folderChanged([{ type: 'changed', path: 'Resume' }])
        await settle()

        expect(api.renderDocument).toHaveBeenCalledTimes(1)
    })

    it("doesn't re-render a change with the same text when auto-render is off (RES-97)", async () => {
        await folder.tabs.open('markdown', 'Resume')
        await settle()
        api.renderDocument.mockClear()
        autoRender = false

        folder.folderChanged([{ type: 'changed', path: 'Resume' }])
        await settle()

        expect(api.renderDocument).not.toHaveBeenCalled()
    })

    it('an open style takes a change when clean and holds it as a conflict when dirty (RES-116)', async () => {
        await folder.tabs.openStyle('Resume')
        await folder.tabs.openStyle('Backend')
        type(styleModel('Backend'), '// mine')
        api.readDocumentStyle.mockImplementation((path) =>
            Promise.resolve(styleFile(path, '// theirs\n')),
        )

        folder.folderChanged([
            { type: 'changed', path: 'Resume' },
            { type: 'changed', path: 'Backend' },
        ])
        await settle()

        expect(styleModel('Resume').getValue()).toBe('// theirs\n')
        expect(styleModel('Backend').getValue()).toBe(`${STYLE}// mine`)
        expect(folder.styles.find('Backend')!.conflict).toBe('// theirs\n')
    })

    describe("an open file that can't be read (sc-698)", () => {
        /** Reads of each path in `failing` fail with its message; the rest read as theirs. */
        function unreadable(failing: Record<string, string>) {
            api.readDocument.mockImplementation((p) =>
                p in failing
                    ? Promise.reject(new Error(failing[p]))
                    : Promise.resolve(file(p, '# Theirs\n')),
            )
        }

        const changed = async (...paths: string[]) => {
            folder.folderChanged(paths.map((path) => ({ type: 'changed', path })))
            await settle()
        }

        beforeEach(async () => {
            await folder.tabs.open('markdown', 'Resume')
            await folder.tabs.open('markdown', 'Backend')
        })

        it('keeps its text and shows its error, while the others still reread', async () => {
            unreadable({ Resume: 'EBUSY' })

            await changed('Resume', 'Backend')

            expect(docModel('Resume').getValue()).toBe(CONTENT)
            expect(docModel('Backend').getValue()).toBe('# Theirs\n')
            expect(folder.readErrors.value.document).toBe('EBUSY')
        })

        it('clears the error once a later change to it reads', async () => {
            unreadable({ Resume: 'EBUSY' })
            await changed('Resume')

            unreadable({})
            await changed('Resume')

            expect(docModel('Resume').getValue()).toBe('# Theirs\n')
            expect(folder.readErrors.value.document).toBeNull()
        })

        it('shows the one still unreadable when another that failed later reads', async () => {
            unreadable({ Resume: 'Resume is locked', Backend: 'Backend is locked' })
            await changed('Resume', 'Backend')
            expect(folder.readErrors.value.document).toBe('Backend is locked')

            unreadable({ Resume: 'Resume is locked' })
            await changed('Backend')

            expect(folder.readErrors.value.document).toBe('Resume is locked')
        })

        it('drops the error when the file is removed or its tab closes', async () => {
            unreadable({ Resume: 'Resume is locked', Backend: 'Backend is locked' })
            await changed('Resume', 'Backend')

            folder.folderChanged([{ type: 'removed', path: 'Backend' }])
            expect(folder.readErrors.value.document).toBe('Resume is locked')

            await folder.tabs.close(md('Resume'))
            expect(folder.readErrors.value.document).toBeNull()
        })

        it('keeps the error with a file renamed while unreadable', async () => {
            unreadable({ Resume: 'EBUSY' })
            await changed('Resume')

            folder.folderChanged([{ type: 'renamed', from: 'Resume', to: 'jobs/Resume' }])

            expect(folder.readErrors.value.document).toBe('EBUSY')
        })

        it("leaves a tab's failed open alone when the reread error clears", async () => {
            unreadable({ Resume: 'EBUSY', Gone: 'EBUSY' })
            await changed('Resume')
            await folder.tabs.open('markdown', 'Gone')

            unreadable({ Gone: 'EBUSY' })
            await changed('Resume')

            expect(folder.readErrors.value.document).toBeNull()
            expect(folder.documents.openError.value).toBe('EBUSY')
        })

        it('shows an unreadable style in the style errors, its buffer kept', async () => {
            await folder.tabs.openStyle('Resume')
            api.readDocumentStyle.mockRejectedValue(new Error('EBUSY'))

            await changed('Resume')

            expect(styleModel('Resume').getValue()).toBe(STYLE)
            expect(folder.readErrors.value.style).toBe('EBUSY')
            expect(folder.readErrors.value.document).toBeNull()
        })
    })
})

describe('a replaced look file (Copy style from, Update style)', () => {
    beforeEach(async () => {
        await listed()
        await folder.tabs.openStyle('Resume')
        type(styleModel('Resume'), '// edit')
        await settle()
        api.renderDocument.mockClear()
    })

    it('puts the new file in the buffer with a fresh undo, rerenders and rereads the index', async () => {
        api.replaceDocumentStyle.mockImplementation((path) => {
            api.readDocumentStyle.mockResolvedValue(
                styleFile('Resume', '// full template\n', 'pandoc-template.typ'),
            )
            return Promise.resolve(styleFile(path, '// full template\n', 'pandoc-template.typ'))
        })

        await folder.replaceStyle('Resume', 'Backend', false)

        expect(api.replaceDocumentStyle).toHaveBeenCalledTimes(1)
        expect(styleModel('Resume').getValue()).toBe('// full template\n')
        expect(styleModel('Resume').canUndo()).toBe(false)
        expect(folder.styles.find('Resume')!.name).toBe('pandoc-template.typ')
        expect(api.renderDocument).toHaveBeenCalledTimes(1)
        expect(api.indexDocuments).toHaveBeenCalledTimes(1)
    })

    it('leaves the buffer as it was and throws when the change fails', async () => {
        api.replaceDocumentStyle.mockRejectedValue(new Error('no such template'))

        await expect(folder.replaceStyle('Resume', 'Backend', false)).rejects.toThrow(
            'no such template',
        )

        expect(styleModel('Resume').getValue()).toBe(`${STYLE}// edit`)
        expect(api.renderDocument).not.toHaveBeenCalled()
        expect(api.indexDocuments).not.toHaveBeenCalled()
    })
})

describe('"Copy style from…" (sc-413)', () => {
    const SET =
        '---\nkind: resume\n# mine\npaper: a4\ngap: 1in\ncols: 2\nmax-pages: 2\n---\n\n# Jane\n'
    const declared = (key: string) => ({
        kind: 'declared' as const,
        settings: [{ key, group: 'S', label: key, type: 'length' as const }],
        skipped: [],
    })

    beforeEach(async () => {
        await listed()
        api.readDocument.mockImplementation((path) => Promise.resolve(file(path, SET)))
        api.replaceDocumentStyle.mockImplementation((path) => {
            // The new style declares `cols`, the old one `gap`.
            api.styleSchema.mockResolvedValue(declared('cols'))
            return Promise.resolve(styleFile(path, '// theirs\n'))
        })
        api.styleSchema.mockResolvedValue(declared('gap'))
    })

    it('replaces the look and leaves the settings without clear', async () => {
        await folder.replaceStyle('jobs/Acme/Resume', 'Backend', false)
        expect(api.replaceDocumentStyle).toHaveBeenCalledWith('jobs/Acme/Resume', 'Backend')
        expect(folder.documents.find('jobs/Acme/Resume')).toBeUndefined()
    })

    it("with clear, takes the old style's, the new style's and the built-in settings out of the opened buffer", async () => {
        expect(await folder.replaceStyle('jobs/Acme/Resume', 'Backend', true)).toBe(true)
        expect(folder.tabs.layout.value.panes.flat(2)).toContain(md('jobs/Acme/Resume'))
        const doc = folder.documents.find('jobs/Acme/Resume')!
        expect(doc.model.getValue()).toBe(
            '---\nkind: resume\n# mine\nmax-pages: 2\n---\n\n# Jane\n',
        )
        expect(doc.dirty).toBe(true)
    })

    it('is false, changing nothing in the buffer, when the settings block does not parse', async () => {
        const broken = '---\nkind: [resume\n---\n'
        api.readDocument.mockImplementation((path) => Promise.resolve(file(path, broken)))
        expect(await folder.replaceStyle('jobs/Acme/Resume', 'Backend', true)).toBe(false)
        expect(docModel('jobs/Acme/Resume').getValue()).toBe(broken)
    })
})

describe("a template default's successor (RES-57)", () => {
    beforeEach(listed)

    it('removing the default with others asks, makes the pick default first, and reloads open documents', async () => {
        await folder.tabs.open('markdown', 'jobs/Acme/Resume')
        api.readDocument.mockClear()
        ports.pickSuccessor.mockResolvedValue('Backend')

        await folder.setTemplate(DEFAULT, null)

        expect(ports.pickSuccessor).toHaveBeenCalledWith({
            entry: DEFAULT,
            others: [BACKEND],
            action: 'untemplate',
            linked: 0,
            unsaved: false,
        })
        expect(writes).toEqual(['template Backend default', 'template Resume null'])
        expect(api.readDocument).toHaveBeenCalledWith('jobs/Acme/Resume')
    })

    it('writes nothing when the pick is cancelled', async () => {
        ports.pickSuccessor.mockResolvedValue(null)

        await folder.setTemplate(DEFAULT, null)

        expect(writes).toEqual([])
    })

    it("doesn't ask for a template that isn't the default", async () => {
        await folder.setTemplate(BACKEND, null)

        expect(ports.pickSuccessor).not.toHaveBeenCalled()
        expect(writes).toEqual(['template Backend null'])
    })

    it("doesn't ask for a default with no other templates", async () => {
        api.indexDocuments.mockResolvedValue([DEFAULT, ACME])
        await useDocumentStore().loadIndex()

        await folder.setTemplate(DEFAULT, null)

        expect(ports.pickSuccessor).not.toHaveBeenCalled()
        expect(writes).toEqual(['template Resume null'])
    })

    it("doesn't ask when making a document a template", async () => {
        await folder.setTemplate(ACME, 'template')

        expect(ports.pickSuccessor).not.toHaveBeenCalled()
        expect(writes).toEqual(['template jobs/Acme/Resume template'])
    })

    it('deleting the default makes the pick default first, then deletes and closes its tabs', async () => {
        await folder.tabs.open('markdown', 'Resume')
        ports.pickSuccessor.mockResolvedValue('Backend')

        await folder.remove(DEFAULT)

        expect(ports.pickSuccessor).toHaveBeenCalledWith({
            entry: DEFAULT,
            others: [BACKEND],
            action: 'delete',
            linked: 0,
            unsaved: false,
        })
        expect(ports.confirmRemove).not.toHaveBeenCalled()
        expect(writes).toEqual(['template Backend default', 'delete Resume'])
        expect(folder.tabs.layout.value.panes.flat(2)).toEqual([])
        expect(folder.documents.find('Resume')).toBeUndefined()
    })

    describe('a failure after the successor is made default (sc-697)', () => {
        /** A template write that fails; the rest change the folder as main does. */
        let failing: (path: string, role: TemplateRole) => boolean
        const roleOf = (path: string) =>
            useDocumentStore().entries?.find((e) => e.path === path)?.template

        beforeEach(() => {
            failing = () => false
            const roles = new Map(ENTRIES.map((e) => [e.path, e.template]))
            api.indexDocuments.mockImplementation(() =>
                Promise.resolve(ENTRIES.map((e) => ({ ...e, template: roles.get(e.path)! }))),
            )
            api.setDocumentTemplate.mockImplementation((path, role) => {
                writes.push(`template ${path} ${role}`)
                if (failing(path, role)) return Promise.reject(new Error('locked'))
                if (role === 'default')
                    for (const [other, was] of roles)
                        if (was === 'default') roles.set(other, 'template')
                roles.set(path, role)
                return Promise.resolve()
            })
            ports.pickSuccessor.mockResolvedValue('Backend')
        })

        it('a failed delete leaves the default where it was, the error surfacing', async () => {
            await folder.tabs.open('markdown', 'Resume')
            api.deleteLinkedDocument.mockRejectedValue(new Error('trash full'))

            await expect(folder.remove(DEFAULT)).rejects.toThrow('trash full')

            expect(writes).toEqual(['template Backend default', 'template Resume default'])
            expect(roleOf('Resume')).toBe('default')
            expect(roleOf('Backend')).toBe('template')
            expect(folder.tabs.layout.value.panes.flat(2)).toEqual([md('Resume')])
        })

        it('a failed "Remove from templates" leaves the default where it was', async () => {
            failing = (_, role) => role === null

            await expect(folder.setTemplate(DEFAULT, null)).rejects.toThrow('locked')

            expect(roleOf('Resume')).toBe('default')
            expect(roleOf('Backend')).toBe('template')
        })

        it('says the default moved when putting it back fails too', async () => {
            api.deleteLinkedDocument.mockRejectedValue(new Error('Trash full.'))
            failing = (path) => path === 'Resume'

            await expect(folder.remove(DEFAULT)).rejects.toThrow(
                'Trash full. “Resume” is no longer the default template',
            )

            expect(roleOf('Backend')).toBe('default')
        })
    })

    it('deleting the default deletes nothing when the pick is cancelled', async () => {
        ports.pickSuccessor.mockResolvedValue(null)

        await folder.remove(DEFAULT)

        expect(writes).toEqual([])
    })

    it('deleting another document confirms with its link count and unsaved edits', async () => {
        seedApplicationTrackers([
            buildApplicationTracker({
                documents: [buildApplicationDocument({ documentId: ACME.id, fileName: null })],
            }),
            buildApplicationTracker({
                documents: [buildApplicationDocument({ documentId: ACME.id, fileName: null })],
            }),
        ])
        await folder.tabs.open('markdown', ACME.path)
        type(docModel(ACME.path), 'mine')
        ports.confirmRemove.mockResolvedValue(true)

        await folder.remove(ACME)

        expect(ports.pickSuccessor).not.toHaveBeenCalled()
        expect(ports.confirmRemove).toHaveBeenCalledWith({ entry: ACME, linked: 2, unsaved: true })
        expect(writes).toEqual([`delete ${ACME.path}`])
        expect(folder.tabs.layout.value.panes.flat(2)).toEqual([])
    })

    it('deleting another document writes nothing on no', async () => {
        await folder.tabs.open('markdown', ACME.path)
        ports.confirmRemove.mockResolvedValue(false)

        await folder.remove(ACME)

        expect(ports.confirmRemove).toHaveBeenCalledWith({ entry: ACME, linked: 0, unsaved: false })
        expect(writes).toEqual([])
        expect(folder.tabs.layout.value.panes.flat(2)).toEqual([md(ACME.path)])
    })
})

describe('navigator actions that move or add files (sc-699)', () => {
    const NOTES = entry('notes.md', { type: 'markdown', id: null, kind: null })

    /** A navigator folder holding `keys`, as main has it. */
    function filed(...keys: DocumentKey[]) {
        useNavigatorFolderStore().folders = [
            {
                id: 'f-1',
                objectCreated: new Date(2026, 0, 1),
                objectUpdated: null,
                objectDeleted: null,
                section: 'other',
                jobSearchId: null,
                parentId: null,
                name: 'Drafts',
                color: null,
                documents: keys,
            },
        ]
    }

    beforeEach(async () => {
        await listed()
        api.getAllNavigatorFolders.mockResolvedValue([])
    })

    it('a rename moves the tabs and edits, and rereads the index', async () => {
        await folder.tabs.open('markdown', 'Resume')
        type(docModel('Resume'), 'mine')
        api.renameDocument.mockResolvedValue('Resume 2')

        await folder.rename(DEFAULT, 'Resume 2')

        expect(api.renameDocument).toHaveBeenCalledWith('Resume', 'Resume 2')
        expect(folder.tabs.layout.value.panes.flat(2)).toEqual([md('Resume 2')])
        expect(docModel('Resume 2').getValue()).toBe(`${CONTENT}mine`)
        expect(api.indexDocuments).toHaveBeenCalledTimes(1)
        expect(api.rekeyNavigatorDocument).not.toHaveBeenCalled()
    })

    it('a rename of a file filed by path moves its navigator folder key', async () => {
        filed('path:notes.md')
        api.renameDocument.mockResolvedValue('ideas.md')

        await folder.rename(NOTES, 'ideas')

        expect(api.rekeyNavigatorDocument).toHaveBeenCalledWith('path:notes.md', 'path:ideas.md')
    })

    it('"Make document" rekeys its navigator folder and opens the new document', async () => {
        filed('path:notes.md')
        api.makeDocument.mockResolvedValue(file('notes'))

        await folder.makeDocument(NOTES)

        expect(api.makeDocument).toHaveBeenCalledWith('notes.md')
        expect(api.rekeyNavigatorDocument).toHaveBeenCalledWith('path:notes.md', 'id:id-notes')
        expect(api.indexDocuments).toHaveBeenCalledTimes(1)
        expect(folder.tabs.layout.value.panes.flat(2)).toEqual([md('notes')])
    })

    it("a new template is the kind's starter, opened", async () => {
        api.createStarterDocument.mockResolvedValue(file('Cover letter'))

        await folder.addTemplate('cover-letter')

        expect(api.createStarterDocument).toHaveBeenCalledWith('cover-letter')
        expect(folder.tabs.layout.value.panes.flat(2)).toEqual([md('Cover letter')])
    })

    it('a file a dialog created rereads the index, then opens', async () => {
        await folder.openCreated(file('jobs/Acme/Cover letter'))

        expect(api.indexDocuments).toHaveBeenCalledTimes(1)
        expect(folder.tabs.layout.value.panes.flat(2)).toEqual([md('jobs/Acme/Cover letter')])
    })

    it("a file a dialog created still opens when the folder can't be read, the error shown", async () => {
        api.indexDocuments.mockRejectedValue(new Error('folder gone'))

        await folder.openCreated(file('Copy'))

        expect(folder.indexError.value).toBe('folder gone')
        expect(folder.tabs.layout.value.panes.flat(2)).toEqual([md('Copy')])
    })
})

describe('save first (sc-259)', () => {
    beforeEach(async () => {
        await listed()
        await folder.tabs.open('markdown', 'Resume')
    })

    it('runs the action on a clean document without asking', async () => {
        const action = vi.fn(() => Promise.resolve('Resume.pdf'))

        expect(await folder.withSaved('Resume', action)).toBe('Resume.pdf')

        expect(ports.confirmSave).not.toHaveBeenCalled()
        expect(api.writeDocument).not.toHaveBeenCalled()
    })

    it('asks about a dirty one, and on yes saves before the action runs', async () => {
        type(docModel('Resume'), 'mine')
        ports.confirmSave.mockResolvedValue(true)
        const action = vi.fn(() => {
            expect(api.writeDocument).toHaveBeenCalledTimes(1)
            return Promise.resolve('done')
        })

        expect(await folder.withSaved('Resume', action)).toBe('done')

        expect(ports.confirmSave).toHaveBeenCalledWith('Resume')
        expect(action).toHaveBeenCalledTimes(1)
    })

    it('skips the action on no', async () => {
        type(docModel('Resume'), 'mine')
        ports.confirmSave.mockResolvedValue(false)
        const action = vi.fn(() => Promise.resolve('done'))

        expect(await folder.withSaved('Resume', action)).toBeNull()

        expect(api.writeDocument).not.toHaveBeenCalled()
        expect(action).not.toHaveBeenCalled()
    })

    it('skips the action when the save fails', async () => {
        type(docModel('Resume'), 'mine')
        ports.confirmSave.mockResolvedValue(true)
        api.writeDocument.mockRejectedValue(new Error('disk full'))
        const action = vi.fn(() => Promise.resolve('done'))

        expect(await folder.withSaved('Resume', action)).toBeNull()

        expect(action).not.toHaveBeenCalled()
    })
})

describe('start up', () => {
    beforeEach(() => localStorage.clear())

    /** A layout as the tabs store it, every tab in one group. */
    const storeTabs = (ids: string[]) =>
        localStorage.setItem(
            'documentTabs',
            JSON.stringify({ panes: [[ids]], recent: ids, preview: null }),
        )

    it("opens an empty folder's starters with the resume in front, its PDF beside it (RES-327)", async () => {
        api.createStarterDocuments.mockResolvedValue(['Resume', 'Cover letter'])

        await folder.startUp({})

        expect(folder.tabs.layout.value.panes).toEqual([
            [[md('Cover letter'), md('Resume')]],
            [[pdf('Resume')]],
        ])
        expect(folder.tabs.focusedId.value).toBe(md('Resume'))
        expect(folder.indexError.value).toBeNull()
    })

    it('restores only tabs whose file, application, linked PDF, sent link or question is still there', async () => {
        const question = buildApplicationQuestion()
        const pdfLink = buildApplicationDocument({ fileName: 'resume.pdf' })
        const sentLink = buildApplicationDocument({
            documentId: ACME.id,
            fileName: null,
            sentCommit: 'abc123',
        })
        const docLink = buildApplicationDocument({ documentId: ACME.id, fileName: null })
        const tracker = buildApplicationTracker({
            documents: [pdfLink, sentLink, docLink],
            questions: [question],
        })
        seedApplicationTrackers([tracker])
        const kept = [
            md('Resume'),
            'file:old.pdf',
            `listing:${tracker.id}`,
            `linked:${pdfLink.id}`,
            `sent:${sentLink.id}`,
            `question:${question.id}`,
        ]
        const dropped = [
            md('Gone'),
            'file:gone.pdf',
            'listing:t-gone',
            `linked:${docLink.id}`,
            `sent:${docLink.id}`,
            'question:q-gone',
        ]
        storeTabs([...kept, ...dropped])
        expect(folder.tabs.restored.value).toBe(false)

        await folder.startUp({})

        expect(folder.tabs.layout.value.panes.flat(2)).toEqual(kept)
        expect(folder.tabs.restored.value).toBe(true)
    })

    it("opens the query's document, linked PDF, sent version and question", async () => {
        await folder.startUp({
            open: 'Resume',
            openLinked: 'l-1',
            openSent: 'l-2',
            openQuestion: 'q-1',
        })

        expect(folder.tabs.layout.value.panes.flat(2)).toEqual([
            md('Resume'),
            'linked:l-1',
            'sent:l-2',
            'question:q-1',
        ])
    })

    it('an unreadable folder sets the index error, restores nothing and still opens the starters', async () => {
        storeTabs([md('Backend')])
        api.indexDocuments.mockRejectedValue(new Error('folder gone'))
        api.createStarterDocuments.mockResolvedValue(['Resume'])

        await folder.startUp({})

        expect(folder.indexError.value).toBe('folder gone')
        expect(folder.tabs.layout.value.panes.flat(2)).toEqual([md('Resume'), pdf('Resume')])
        // Done waiting, so the page shows what is open rather than a skeleton.
        expect(folder.tabs.restored.value).toBe(true)
    })
})

describe('the index after a save (sc-401)', () => {
    beforeEach(async () => {
        // A finished render, not the default superseded one, so the open document is up to date
        // and a style save's markdown save has nothing left to render.
        api.renderDocument.mockResolvedValue({
            ok: true,
            durationMs: 10,
            pdfPath: '/cache/Resume.pdf',
            pages: 1,
            renderedAt: new Date(),
        })
        await listed()
        await folder.tabs.open('markdown', 'Resume')
        await settle()
        api.renderDocument.mockClear()
    })

    it('rereads once after the save shortcut', async () => {
        type(docModel('Resume'), 'mine')

        await folder.tabs.save(md('Resume'))
        await settle()

        expect(api.indexDocuments).toHaveBeenCalledTimes(1)
    })

    it('rereads once after Save in the close prompt', async () => {
        type(docModel('Resume'), 'mine')
        ports.ask.mockResolvedValue('save')

        await folder.tabs.close(md('Resume'))
        await settle()

        expect(api.indexDocuments).toHaveBeenCalledTimes(1)
    })

    it('rereads once after a save before an export', async () => {
        type(docModel('Resume'), 'mine')
        ports.confirmSave.mockResolvedValue(true)

        await folder.withSaved('Resume', () => Promise.resolve())
        await settle()

        expect(api.indexDocuments).toHaveBeenCalledTimes(1)
    })

    it('rereads once after Save as, the tabs following the new path', async () => {
        type(docModel('Resume'), 'mine')

        expect(await folder.saveAs('Resume', 'Copy')).toBe(true)
        await settle()

        expect(api.indexDocuments).toHaveBeenCalledTimes(1)
        expect(folder.tabs.layout.value.panes.flat(2)).toEqual([md('Copy')])
    })

    it('rereads once after a version is restored', async () => {
        api.readDocument.mockResolvedValue(file('Resume', '# Older\n'))

        await folder.restored('Resume')
        await settle()

        expect(docModel('Resume').getValue()).toBe('# Older\n')
        expect(api.indexDocuments).toHaveBeenCalledTimes(1)
    })

    it('rereads once after a style save, which rerenders its document', async () => {
        await folder.tabs.openStyle('Resume')
        type(styleModel('Resume'), '// mine')

        await folder.tabs.save(styleTab('Resume'))
        await settle()

        expect(api.indexDocuments).toHaveBeenCalledTimes(1)
        expect(api.renderDocument).toHaveBeenCalledTimes(1)
    })

    it("doesn't reread after a failed save", async () => {
        api.writeDocument.mockRejectedValue(new Error('disk full'))
        type(docModel('Resume'), 'mine')

        expect(await folder.tabs.save(md('Resume'))).toBe(false)
        await settle()

        expect(api.indexDocuments).not.toHaveBeenCalled()
    })
})

describe('front matter keys that do nothing (sc-416)', () => {
    const warnings = (path: string) =>
        monaco.editor
            .getModelMarkers({ resource: docModel(path).uri, owner: 'front-matter-settings' })
            .map((m) => m.message)

    beforeEach(() => {
        api.readDocument.mockResolvedValue(file('Resume', '---\nkind: resume\ntagline: Hi\n---\n'))
        api.styleSchema.mockResolvedValue({ kind: 'fixed' })
    })

    it('warns on a key the saved style.typ does not read', async () => {
        await folder.tabs.open('markdown', 'Resume')
        await settle()
        expect(warnings('Resume')).toEqual(["tagline isn't a setting this style uses"])
    })

    it('says nothing of an advanced style, which may read any key as a pandoc variable', async () => {
        api.readDocumentStyle.mockResolvedValue(
            styleFile('Resume', '$tagline$', 'pandoc-template.typ'),
        )
        await folder.tabs.open('markdown', 'Resume')
        await settle()
        expect(warnings('Resume')).toEqual([])
    })
})

describe('document names (RES-320)', () => {
    it("names a linked document's tabs by its application's company, the store's copy", async () => {
        const company = buildCompany({ name: 'Old name' })
        useCompanyStore().companies = [{ ...company, name: 'Acme' }]
        const link = buildApplicationDocument({ documentId: ACME.id, fileName: null })
        seedApplicationTrackers([
            buildApplicationTracker({
                documents: [link],
                jobListing: buildJobListing({ company }),
            }),
        ])
        await listed()

        expect(folder.tabs.title(md(ACME.path))).toBe('Acme · Resume')
        expect(folder.tabs.title(md('jobs/Beta/Resume'))).toBe('Beta · Resume')
    })
})
