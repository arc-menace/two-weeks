// The resume page's tabs over real Monaco models with a fake api: focusing what is
// open, prompting only for unsaved edits, and the stored layout.
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import type * as Monaco from 'monaco-editor/editor/editor.api'
import type {
    UnsavedAnswers,
    UnsavedChoice,
    UnsavedItem,
    useDocumentTabs as UseDocumentTabs,
} from '../../../src/composables/documentTabs'
import type { useOpenDocuments as UseOpenDocuments } from '../../../src/composables/openDocuments'
import type { useOpenStyles as UseOpenStyles } from '../../../src/composables/openStyles'
import type { DocumentFile, DocumentStyle } from '../../../src/shared/documents'
import { fakeApi, type FakeApi } from '../helpers/api'

// Monaco's theme service reads matchMedia when it starts.
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }))
const { monaco } = await import('../../../src/composables/monaco')
const { useOpenDocuments } = await import('../../../src/composables/openDocuments')
const { useOpenStyles } = await import('../../../src/composables/openStyles')
const {
    DOCUMENT_TAB_KINDS,
    useDocumentTabs,
    documentTabId,
    documentTabTitle,
    documentTabTooltip,
    moveDocumentTabs,
    parseDocumentTabId,
    readStoredDocumentTabs,
} = await import('../../../src/composables/documentTabs')

const CONTENT = '# Jane\n'
const md = (path: string) => documentTabId('markdown', path)
const pdf = (path: string) => documentTabId('pdf', path)
const listing = (trackerId: string) => documentTabId('listing', trackerId)

const file = (path: string, content: string): DocumentFile => ({
    path,
    content,
    id: 'abc',
    kind: 'resume',
    modified: new Date(),
})

const listed = {
    markdown: new Set(['master.md', 'jobs/acme.md']),
    pdf: new Set(['old.pdf']),
}

let api: FakeApi
let documents: ReturnType<typeof UseOpenDocuments>
let styles: ReturnType<typeof UseOpenStyles>
let tabs: ReturnType<typeof UseDocumentTabs>
let ask: Mock<(message: string) => Promise<UnsavedChoice>>
let onStyleSaved: Mock<(path: string) => void>

function setup() {
    documents = useOpenDocuments(api)
    styles = useOpenStyles(api, { onSaved: onStyleSaved })
    tabs = useDocumentTabs(documents, { ask, styles })
}

const STYLE = '#let resume(body) = body\n'
const styleFile = (path: string, content = STYLE): DocumentStyle => ({
    path,
    name: 'style.typ',
    content,
})

beforeEach(() => {
    localStorage.clear()
    api = fakeApi()
    api.readDocument.mockImplementation((path) => Promise.resolve(file(path, CONTENT)))
    api.writeDocument.mockImplementation((path, content) => Promise.resolve(file(path, content)))
    api.renderDocument.mockResolvedValue(null)
    api.documentClosed.mockResolvedValue(undefined)
    api.readDocumentStyle.mockImplementation((path) => Promise.resolve(styleFile(path)))
    api.writeDocumentStyle.mockImplementation((path, content) =>
        Promise.resolve(styleFile(path, content)),
    )
    ask = vi.fn()
    onStyleSaved = vi.fn()
    setup()
})

afterEach(() => {
    documents.dispose()
    styles.dispose()
})

const model = (path: string) => documents.find(path)!.model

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

describe('titles', () => {
    it("names a document and its render by the document's folder", () => {
        expect(documentTabTitle(md('jobs/Acme - Engineer/Resume'))).toBe('Resume')
        expect(documentTabTitle(pdf('jobs/Acme - Engineer/Resume'))).toBe('Resume.pdf')
    })

    it('names a job description tab without its tracker id', () => {
        expect(documentTabTitle(listing('t-1'))).toBe('Job description')
    })
})

describe('application document names (RES-6, RES-320)', () => {
    const ACME = 'jobs/Acme - Engineer/Resume'
    const style = (path: string) => documentTabId('style', path)
    const history = (path: string) => documentTabId('history', path)

    it("puts the linked application's company before every tab of its document", () => {
        tabs = useDocumentTabs(documents, { ask, styles, companyOf: () => ' Acme ' })

        expect(tabs.title(md(ACME))).toBe('Acme · Resume')
        expect(tabs.title(pdf(ACME))).toBe('Acme · Resume.pdf')
        expect(tabs.title(style(ACME))).toBe('Acme · Resume style')
        expect(tabs.title(history(ACME))).toBe('Acme · Resume history')
    })

    it('leaves out the company when the name already leads with it', () => {
        tabs = useDocumentTabs(documents, { ask, styles, companyOf: () => 'Acme' })
        const named = 'jobs/Acme - Engineer/Acme - Engineer - Resume'

        expect(tabs.title(md(named))).toBe('Acme - Engineer - Resume')
        expect(tabs.title(style(named))).toBe('Acme - Engineer - Resume style')
    })

    it('falls back to the folder under jobs/ when nothing links it, in a mount too', () => {
        expect(tabs.title(md(ACME))).toBe('Acme - Engineer · Resume')
        expect(tabs.title(md('.work/jobs/Beta/Cover Letter'))).toBe('Beta · Cover Letter')
        expect(tabs.title(documentTabId('file', 'jobs/Beta/sent.pdf'))).toBe('Beta · sent.pdf')
    })

    it('leaves templates, loose files and tabs that are not files alone', () => {
        expect(tabs.title(md('templates/Resume'))).toBe('Resume')
        expect(tabs.title(md('jobs/acme.md'))).toBe('acme.md')
        expect(tabs.title(md('jobs/a/b/Resume'))).toBe('Resume')
        expect(tabs.title(listing('t-1'))).toBe('Job description')
    })

    it('uses the same name in the close prompt and the leave dialog', async () => {
        const askMany = vi.fn<(items: UnsavedItem[]) => Promise<UnsavedAnswers | null>>()
        tabs = useDocumentTabs(documents, { ask, askMany, styles })
        await tabs.open('markdown', ACME)
        type(model(ACME), 'one')
        ask.mockResolvedValue('cancel')

        await tabs.close(md(ACME))
        await tabs.openStyle(ACME)
        type(styles.find(ACME)!.model, '// two')
        askMany.mockResolvedValue(null)
        await tabs.confirmAll()

        expect(ask).toHaveBeenCalledWith(
            '“Acme - Engineer · Resume” has edits that have not been saved.',
        )
        expect(askMany.mock.calls[0][0].map((item) => item.name)).toEqual([
            'Acme - Engineer · Resume',
            'Acme - Engineer · Resume style',
        ])
    })

    it("uses it in a Style tab's close prompt", async () => {
        await tabs.open('markdown', ACME)
        await tabs.openStyle(ACME)
        type(styles.find(ACME)!.model, '// mine')
        ask.mockResolvedValue('cancel')

        await tabs.close(style(ACME))

        expect(ask).toHaveBeenCalledWith(
            'The style of “Acme - Engineer · Resume” has edits that have not been saved.',
        )
    })
})

describe('opening', () => {
    it('focuses an open document instead of opening a second tab', async () => {
        await tabs.open('markdown', 'master.md')
        await tabs.open('markdown', 'jobs/acme.md')

        await tabs.open('markdown', 'master.md')

        expect(tabs.layout.value.recent).toEqual([md('master.md'), md('jobs/acme.md')])
        expect(tabs.layout.value.panes.flat(2)).toHaveLength(2)
        expect(api.readDocument).toHaveBeenCalledTimes(2)
    })

    it('opens a document’s PDF in a new pane beside its markdown', async () => {
        await tabs.open('markdown', 'master.md')

        await tabs.openPdf('master.md')

        expect(tabs.layout.value.panes).toEqual([[[md('master.md')]], [[pdf('master.md')]]])
        expect(documents.docs).toHaveLength(1)
    })

    it('opens a job description in a new pane beside its document, reading no file', async () => {
        await tabs.open('markdown', 'jobs/acme.md')

        tabs.openListing('t-1', 'jobs/acme.md')

        expect(tabs.layout.value.panes).toEqual([[[md('jobs/acme.md')]], [[listing('t-1')]]])
        expect(api.readDocument).toHaveBeenCalledTimes(1)
    })

    it('focuses an open job description instead of opening a second tab', async () => {
        await tabs.open('markdown', 'master.md')
        tabs.openListing('t-1')
        await tabs.open('markdown', 'jobs/acme.md')

        tabs.openListing('t-1', 'jobs/acme.md')

        expect(tabs.focusedId.value).toBe(listing('t-1'))
        expect(tabs.layout.value.panes.flat(2)).toHaveLength(3)
    })

    it('opens no tab when the file can’t be read', async () => {
        api.readDocument.mockRejectedValueOnce(new Error('gone'))

        expect(await tabs.open('markdown', 'master.md')).toBe(false)
        expect(tabs.layout.value.recent).toEqual([])
    })
})

describe('switching', () => {
    it('keeps undo history across a tab switch', async () => {
        await tabs.open('markdown', 'master.md')
        type(model('master.md'), 'one')
        await tabs.open('markdown', 'jobs/acme.md')

        await tabs.open('markdown', 'master.md')
        void model('master.md').undo()

        expect(model('master.md').getValue()).toBe(CONTENT)
    })
})

describe('closing', () => {
    it('closes a clean tab without asking and frees its document', async () => {
        await tabs.open('markdown', 'master.md')

        await tabs.close(md('master.md'))

        expect(ask).not.toHaveBeenCalled()
        expect(tabs.layout.value.recent).toEqual([])
        expect(documents.docs).toHaveLength(0)
        // Its history is committed now rather than after the quiet spell (sc-155).
        expect(api.documentClosed).toHaveBeenCalledOnce()
    })

    it('asks about a dirty tab and keeps it open on cancel', async () => {
        await tabs.open('markdown', 'master.md')
        type(model('master.md'), 'edit')
        ask.mockResolvedValue('cancel')

        expect(await tabs.close(md('master.md'))).toBe(false)

        expect(ask).toHaveBeenCalledOnce()
        expect(tabs.layout.value.recent).toEqual([md('master.md')])
        expect(documents.find('master.md')!.dirty).toBe(true)
    })

    it('saves before closing when asked to', async () => {
        await tabs.open('markdown', 'master.md')
        type(model('master.md'), 'edit')
        ask.mockResolvedValue('save')

        expect(await tabs.close(md('master.md'))).toBe(true)

        expect(api.writeDocument).toHaveBeenCalledWith('master.md', `${CONTENT}edit`, ['hand'])
    })

    it('keeps the document while its history tab is open, and frees it with the last tab', async () => {
        await tabs.open('markdown', 'master.md')
        await tabs.openHistory('master.md')
        const history = documentTabId('history', 'master.md')
        expect(tabs.layout.value.panes).toEqual([[[md('master.md')]], [[history]]])
        expect(documentTabTitle(history)).toBe('master.md history')

        await tabs.close(md('master.md'))
        expect(documents.docs).toHaveLength(1)
        await tabs.close(history)
        expect(documents.docs).toHaveLength(0)
    })

    it('never asks about a PDF tab, and keeps the document while it is open', async () => {
        await tabs.open('markdown', 'master.md')
        await tabs.openPdf('master.md')
        type(model('master.md'), 'edit')

        await tabs.close(pdf('master.md'))

        expect(ask).not.toHaveBeenCalled()
        expect(documents.find('master.md')!.dirty).toBe(true)
    })

    it('marks every open tab of a dirty document', async () => {
        await tabs.open('markdown', 'master.md')
        await tabs.openPdf('master.md')
        await tabs.openHistory('master.md')
        await tabs.open('markdown', 'jobs/acme.md')
        type(model('master.md'), 'edit')

        expect(tabs.dirtyIds.value).toEqual(
            new Set([md('master.md'), pdf('master.md'), documentTabId('history', 'master.md')]),
        )
    })

    it('keeps the edits without asking when the markdown closes and its PDF stays', async () => {
        await tabs.open('markdown', 'master.md')
        await tabs.openPdf('master.md')
        type(model('master.md'), 'edit')

        expect(await tabs.close(md('master.md'))).toBe(true)

        expect(ask).not.toHaveBeenCalled()
        expect(model('master.md').getValue()).toBe(`${CONTENT}edit`)
        expect(tabs.dirtyIds.value).toEqual(new Set([pdf('master.md')]))
    })

    it("asks when the document's last tab closes, whatever its kind", async () => {
        await tabs.open('markdown', 'master.md')
        await tabs.openPdf('master.md')
        type(model('master.md'), 'edit')
        await tabs.close(md('master.md'))
        ask.mockResolvedValue('save')

        expect(await tabs.close(pdf('master.md'))).toBe(true)

        expect(ask).toHaveBeenCalledWith('“master.md” has edits that have not been saved.')
        expect(api.writeDocument).toHaveBeenCalledWith('master.md', `${CONTENT}edit`, ['hand'])
        expect(documents.docs).toHaveLength(0)
    })

    it('stops closing several at the first the user stays on', async () => {
        await tabs.open('markdown', 'master.md')
        await tabs.open('markdown', 'jobs/acme.md')
        type(model('master.md'), 'edit')
        ask.mockResolvedValue('cancel')

        await tabs.closeMany([md('master.md'), md('jobs/acme.md')])

        expect(tabs.layout.value.recent).toHaveLength(2)
    })
})

describe('following the file', () => {
    it('keeps a renamed document’s tabs in place with their edits', async () => {
        await tabs.open('markdown', 'jobs/acme.md')
        await tabs.open('pdf', 'jobs/acme.md')
        await tabs.open('markdown', 'master.md')
        type(model('jobs/acme.md'), 'edit')
        const before = model('jobs/acme.md')

        tabs.renamePath('jobs/acme.md', 'jobs/acme-v2.md')

        expect(tabs.layout.value.recent).toEqual([
            md('master.md'),
            pdf('jobs/acme-v2.md'),
            md('jobs/acme-v2.md'),
        ])
        expect(documents.find('jobs/acme.md')).toBeUndefined()
        expect(documents.find('jobs/acme-v2.md')).toMatchObject({ name: 'acme-v2.md', dirty: true })
        expect(model('jobs/acme-v2.md')).toBe(before)
        expect(documentTabTitle(md('jobs/acme-v2.md'))).toBe('acme-v2.md')
    })

    it('closes a deleted document’s tabs without asking, edits and all', async () => {
        await tabs.open('markdown', 'master.md')
        await tabs.open('pdf', 'master.md')
        type(model('master.md'), 'edit')

        tabs.forget('master.md')

        expect(ask).not.toHaveBeenCalled()
        expect(tabs.layout.value.recent).toEqual([])
        expect(documents.docs).toHaveLength(0)
    })
})

describe('tabs kept by an id, not a file', () => {
    const linked = (linkId: string) => documentTabId('linked', linkId)

    it('stay as they are when a file whose path matches their id is renamed or deleted', async () => {
        tabs.openListing('master.md')
        await tabs.open('linked', 'master.md')
        await tabs.open('markdown', 'master.md')

        expect(tabs.renamePath('master.md', 'cv.md')).toBe(true)
        expect(tabs.layout.value.recent).toEqual([
            md('cv.md'),
            linked('master.md'),
            listing('master.md'),
        ])

        tabs.forget('master.md')
        expect(tabs.layout.value.recent).toEqual([
            md('cv.md'),
            linked('master.md'),
            listing('master.md'),
        ])
    })

    it('do not block a rename onto a path that matches their id', async () => {
        await tabs.open('linked', 'cv.md')
        await tabs.open('markdown', 'master.md')

        expect(tabs.renamePath('master.md', 'cv.md')).toBe(true)
    })

    it('close with the link they show, leaving other links and kinds', async () => {
        await tabs.open('linked', 'link-1')
        await tabs.open('sent', 'link-1')
        await tabs.open('linked', 'link-2')
        tabs.openListing('link-1')

        tabs.forgetLink('link-1')

        expect(tabs.layout.value.recent).toEqual([listing('link-1'), linked('link-2')])
    })
})

describe('a change to the resume folders (sc-372)', () => {
    it('swaps two folders at once, closes a removed one, and leaves id tabs alone', () => {
        const layout = {
            panes: [[[md('Acme'), pdf('.Old/Beta'), md('.Gone/C'), listing('t1')]]],
            recent: [md('.Gone/C'), listing('t1'), md('Acme'), pdf('.Old/Beta')],
            preview: md('Acme'),
        }

        const moved = moveDocumentTabs(layout, [
            { from: '', to: '.two weeks' },
            { from: '.Old', to: '' },
            { from: '.Gone', to: null },
        ])

        expect(moved).toEqual({
            panes: [[[md('.two weeks/Acme'), pdf('Beta'), listing('t1')]]],
            recent: [listing('t1'), md('.two weeks/Acme'), pdf('Beta')],
            preview: md('.two weeks/Acme'),
        })
    })
})

describe('restoring', () => {
    it('round trips tabs, focus and the split through stored state', async () => {
        await tabs.restore(listed)
        await tabs.open('markdown', 'master.md')
        await tabs.open('markdown', 'jobs/acme.md')
        await tabs.openPdf('jobs/acme.md')
        await tabs.open('file', 'old.pdf')
        const before = tabs.layout.value
        documents.dispose()

        setup()
        await tabs.restore(listed)

        expect(tabs.layout.value).toEqual(before)
        expect(documents.docs.map((d) => d.path).sort()).toEqual(['jobs/acme.md', 'master.md'])
    })

    it('keeps a job description tab only while its application exists', async () => {
        await tabs.restore(listed)
        await tabs.open('markdown', 'master.md')
        tabs.openListing('t-1', 'master.md')
        tabs.openListing('t-2', 'master.md')
        documents.dispose()

        setup()
        await tabs.restore({ ...listed, listings: new Set(['t-1']) })

        expect(tabs.layout.value.recent).toEqual([listing('t-1'), md('master.md')])
        expect(documents.docs.map((d) => d.path)).toEqual(['master.md'])
    })

    it('keeps a linked PDF tab only while its link exists', async () => {
        await tabs.restore(listed)
        await tabs.open('linked', 'link-1')
        await tabs.open('linked', 'link-2')
        documents.dispose()

        setup()
        await tabs.restore({ ...listed, links: new Set(['link-1']) })

        expect(tabs.layout.value.recent).toEqual([documentTabId('linked', 'link-1')])
        expect(documents.docs).toEqual([])
    })

    it('keeps a sent version tab only while its link is still marked sent', async () => {
        await tabs.restore(listed)
        await tabs.open('sent', 'link-1')
        await tabs.open('sent', 'link-2')
        documents.dispose()

        setup()
        await tabs.restore({ ...listed, sent: new Set(['link-2']) })

        expect(tabs.layout.value.recent).toEqual([documentTabId('sent', 'link-2')])
    })

    it('drops tabs whose file is gone', async () => {
        await tabs.restore(listed)
        await tabs.open('markdown', 'master.md')
        await tabs.open('markdown', 'jobs/acme.md')
        documents.dispose()

        setup()
        await tabs.restore({ markdown: new Set(['master.md']), pdf: new Set() })

        expect(tabs.layout.value.recent).toEqual([md('master.md')])
    })

    it('drops a tab whose document can’t be read', async () => {
        await tabs.restore(listed)
        await tabs.open('markdown', 'master.md')
        documents.dispose()
        api.readDocument.mockRejectedValue(new Error('locked'))

        setup()
        await tabs.restore(listed)

        expect(tabs.layout.value.recent).toEqual([])
        expect(documents.openError.value).toBeNull()
    })
})

describe('the style tab (sc-318)', () => {
    const style = (path: string) => documentTabId('style', path)
    const styleModel = (path: string) => styles.find(path)!.model

    it('opens after its markdown tab in the same group, titled by the document, with both models', async () => {
        await tabs.open('markdown', 'master.md')

        expect(await tabs.openStyle('master.md')).toBe(true)

        expect(tabs.layout.value.panes).toEqual([[[md('master.md'), style('master.md')]]])
        expect(documentTabTitle(style('master.md'))).toBe('master.md style')
        expect(styleModel('master.md').getValue()).toBe(STYLE)
        expect(documents.docs).toHaveLength(1)
    })

    it('opens no tab when the style can’t be read', async () => {
        api.readDocumentStyle.mockRejectedValueOnce(new Error('no style.typ'))

        expect(await tabs.openStyle('master.md')).toBe(false)
        expect(tabs.layout.value.recent).toEqual([])
    })

    it('frees the document it read for a style that can’t be read', async () => {
        api.readDocumentStyle.mockRejectedValueOnce(new Error('no style.typ'))

        await tabs.openStyle('master.md')

        expect(documents.docs).toEqual([])
    })

    it('keeps the document for its markdown tab when the style can’t be read', async () => {
        await tabs.open('markdown', 'master.md')
        api.readDocumentStyle.mockRejectedValueOnce(new Error('no style.typ'))

        expect(await tabs.openStyle('master.md')).toBe(false)

        expect(documents.docs.map((d) => d.path)).toEqual(['master.md'])
        expect(tabs.layout.value.recent).toEqual([md('master.md')])
    })

    it('keeps the document while the style tab is open, and frees both with it', async () => {
        await tabs.open('markdown', 'master.md')
        await tabs.openStyle('master.md')

        await tabs.close(md('master.md'))
        expect(documents.docs).toHaveLength(1)
        await tabs.close(style('master.md'))

        expect(documents.docs).toHaveLength(0)
        expect(styles.styles).toHaveLength(0)
    })

    it('marks a dirty style tab and asks before closing it, staying on cancel', async () => {
        await tabs.openStyle('master.md')
        type(styleModel('master.md'), '// edit')
        ask.mockResolvedValue('cancel')

        expect(tabs.dirtyIds.value).toEqual(new Set([style('master.md')]))
        expect(await tabs.close(style('master.md'))).toBe(false)
        expect(ask).toHaveBeenCalledWith(
            'The style of “master.md” has edits that have not been saved.',
        )
        expect(tabs.layout.value.recent).toEqual([style('master.md')])
    })

    it('saves the style when asked to, which re-renders the document', async () => {
        await tabs.openStyle('master.md')
        type(styleModel('master.md'), '// edit')
        ask.mockResolvedValue('save')

        expect(await tabs.close(style('master.md'))).toBe(true)

        expect(api.writeDocumentStyle).toHaveBeenCalledWith('master.md', `${STYLE}// edit`)
        expect(onStyleSaved).toHaveBeenCalledWith('master.md')
    })

    it('discards style edits without writing', async () => {
        await tabs.openStyle('master.md')
        type(styleModel('master.md'), '// edit')
        ask.mockResolvedValue('discard')

        expect(await tabs.close(style('master.md'))).toBe(true)

        expect(api.writeDocumentStyle).not.toHaveBeenCalled()
        expect(styles.styles).toHaveLength(0)
    })

    it('holds an outside change under unsaved edits as a conflict', async () => {
        await tabs.openStyle('master.md')
        type(styleModel('master.md'), '// mine')
        api.readDocumentStyle.mockResolvedValue(styleFile('master.md', '// theirs\n'))

        await styles.reload('master.md')

        expect(styles.find('master.md')).toMatchObject({ dirty: true, conflict: '// theirs\n' })
        styles.takeTheirs('master.md')
        expect(styleModel('master.md').getValue()).toBe('// theirs\n')
        expect(styles.find('master.md')!.dirty).toBe(false)
    })

    it('takes an outside change, even to the other kind of file, into a clean buffer', async () => {
        await tabs.openStyle('master.md')
        api.readDocumentStyle.mockResolvedValue({
            path: 'master.md',
            name: 'pandoc-template.typ',
            content: '$body$\n',
        })

        await styles.reload('master.md')

        expect(styles.find('master.md')).toMatchObject({
            name: 'pandoc-template.typ',
            dirty: false,
            conflict: null,
        })
        expect(styleModel('master.md').getValue()).toBe('$body$\n')
    })

    it('follows a rename with its edits', async () => {
        await tabs.openStyle('jobs/acme.md')
        type(styleModel('jobs/acme.md'), '// edit')

        tabs.renamePath('jobs/acme.md', 'jobs/acme-v2.md')

        expect(tabs.layout.value.recent).toEqual([style('jobs/acme-v2.md')])
        expect(styles.find('jobs/acme-v2.md')!.dirty).toBe(true)
    })

    it('shows the form until switched to the file, following a rename (sc-319)', async () => {
        await tabs.openStyle('jobs/acme.md')
        expect(tabs.styleModeOf('jobs/acme.md')).toBe('form')

        tabs.setStyleMode('jobs/acme.md', 'file')
        tabs.renamePath('jobs/acme.md', 'jobs/acme-v2.md')

        expect(tabs.styleModeOf('jobs/acme-v2.md')).toBe('file')
        expect(tabs.styleModeOf('jobs/acme.md')).toBe('form')
    })

    describe("the form's markdown edits (sc-319)", () => {
        it('mark the style tab dirty, and the markdown tab with it once open', async () => {
            await tabs.openStyle('master.md')
            type(model('master.md'), 'paper: a4')

            expect(tabs.dirtyIds.value).toEqual(new Set([style('master.md')]))
            await tabs.open('markdown', 'master.md')
            expect(tabs.dirtyIds.value).toEqual(new Set([style('master.md'), md('master.md')]))
        })

        it('are asked about and saved when the style tab closes alone', async () => {
            await tabs.openStyle('master.md')
            type(model('master.md'), 'x')
            ask.mockResolvedValue('save')

            expect(await tabs.close(style('master.md'))).toBe(true)

            expect(ask).toHaveBeenCalledWith('“master.md” has edits that have not been saved.')
            expect(api.writeDocument).toHaveBeenCalledWith('master.md', `${CONTENT}x`, ['hand'])
            expect(api.writeDocumentStyle).not.toHaveBeenCalled()
        })

        it('are saved with the style when both are dirty', async () => {
            await tabs.openStyle('master.md')
            type(model('master.md'), 'x')
            type(styleModel('master.md'), '// edit')
            ask.mockResolvedValue('save')

            expect(await tabs.close(style('master.md'))).toBe(true)

            expect(ask).toHaveBeenCalledWith(
                '“master.md” and its style have edits that have not been saved.',
            )
            expect(api.writeDocument).toHaveBeenCalled()
            expect(api.writeDocumentStyle).toHaveBeenCalled()
        })

        it('are left to the markdown tab when it is open', async () => {
            await tabs.open('markdown', 'master.md')
            await tabs.openStyle('master.md')
            type(model('master.md'), 'x')

            expect(await tabs.close(style('master.md'))).toBe(true)

            expect(ask).not.toHaveBeenCalled()
            expect(model('master.md').getValue()).toBe(`${CONTENT}x`)
        })

        it('stay without asking when the style tab closes and a PDF tab stays', async () => {
            await tabs.openStyle('master.md')
            await tabs.open('pdf', 'master.md')
            type(model('master.md'), 'x')

            expect(await tabs.close(style('master.md'))).toBe(true)

            expect(ask).not.toHaveBeenCalled()
            expect(model('master.md').getValue()).toBe(`${CONTENT}x`)
            expect(tabs.dirtyIds.value).toEqual(new Set([pdf('master.md')]))
        })

        it('stay with the style tab when the markdown tab closes', async () => {
            await tabs.open('markdown', 'master.md')
            await tabs.openStyle('master.md')
            type(model('master.md'), 'x')

            expect(await tabs.close(md('master.md'))).toBe(true)

            expect(ask).not.toHaveBeenCalled()
            expect(tabs.dirtyIds.value).toEqual(new Set([style('master.md')]))
        })

        it("mark the document's other tabs when only the style is dirty", async () => {
            await tabs.open('markdown', 'master.md')
            await tabs.openStyle('master.md')
            type(styleModel('master.md'), '// edit')

            expect(tabs.dirtyIds.value).toEqual(new Set([md('master.md'), style('master.md')]))
            expect(await tabs.close(md('master.md'))).toBe(true)
            expect(ask).not.toHaveBeenCalled()
        })
    })

    it('comes back on restore, and is dropped when its style can’t be read', async () => {
        await tabs.restore(listed)
        await tabs.openStyle('master.md')
        await tabs.openStyle('jobs/acme.md')
        documents.dispose()
        styles.dispose()
        api.readDocumentStyle.mockImplementation((path) =>
            path === 'master.md'
                ? Promise.resolve(styleFile(path))
                : Promise.reject(new Error('gone')),
        )

        setup()
        await tabs.restore(listed)

        expect(tabs.layout.value.recent).toEqual([style('master.md')])
        expect(styles.styles.map((s) => s.path)).toEqual(['master.md'])
        expect(styles.openError.value).toBeNull()
        // The dropped tab's document goes with it, having no other tab.
        expect(documents.docs.map((d) => d.path)).toEqual(['master.md'])
    })
})

describe('the resume guide (sc-299)', () => {
    const guide = documentTabId('guide', 'resume')

    it('opens once, titled "Resume guide", reading no file', () => {
        tabs.openGuide()
        tabs.openGuide()

        expect(tabs.layout.value.recent).toEqual([guide])
        expect(documentTabTitle(guide)).toBe('Resume guide')
        expect(api.readDocument).not.toHaveBeenCalled()
    })

    it("opens beside a document's style tab", async () => {
        await tabs.openStyle('master.md')

        tabs.openGuide('master.md')

        expect(tabs.layout.value.panes).toEqual([
            [[documentTabId('style', 'master.md')]],
            [[guide]],
        ])
    })

    it('comes back on restore', async () => {
        await tabs.restore(listed)
        tabs.openGuide()

        setup()
        await tabs.restore(listed)

        expect(tabs.layout.value.recent).toEqual([guide])
    })

    it('stays when a document at the same path is renamed or deleted', async () => {
        await tabs.open('markdown', 'resume')
        tabs.openGuide()

        expect(tabs.renamePath('resume', 'cv')).toBe(true)
        tabs.forget('cv')

        expect(tabs.layout.value.recent).toEqual([guide])
    })
})

describe('the work journal tab', () => {
    const journal = documentTabId('journal', 'work')

    // covers RES-369
    it('opens once, titled "Work journal", reading no file', () => {
        tabs.openJournal()
        tabs.openJournal()

        expect(tabs.layout.value.recent).toEqual([journal])
        expect(documentTabTitle(journal)).toBe('Work journal')
        expect(api.readDocument).not.toHaveBeenCalled()
    })

    // covers RES-369
    it('opened again, comes to the front in the pane it is in', async () => {
        await tabs.open('markdown', 'master.md')
        tabs.openJournal()
        tabs.splitRight(journal)
        // Behind the PDF in the right pane, with the markdown on the left focused.
        await tabs.open('pdf', 'master.md', 1)
        await tabs.open('markdown', 'master.md')
        expect(tabs.layout.value.panes[1]).toEqual([[journal, documentTabId('pdf', 'master.md')]])

        tabs.openJournal()

        expect(tabs.focusedId.value).toBe(journal)
        expect(tabs.layout.value.panes[1].flat()).toContain(journal)
        expect(tabs.layout.value.panes.flat(2).filter((id) => id === journal)).toHaveLength(1)
    })

    // covers RES-369
    it('comes back on restore', async () => {
        await tabs.restore(listed)
        tabs.openJournal()

        setup()
        await tabs.restore(listed)

        expect(tabs.layout.value.recent).toEqual([journal])
    })
})

describe('question tabs (sc-429)', () => {
    const question = (id: string) => documentTabId('question', id)

    it('open once, read no file and are never dirty', async () => {
        await tabs.open('question', 'q-1')
        await tabs.open('question', 'q-1')

        expect(tabs.layout.value.recent).toEqual([question('q-1')])
        expect(documentTabTitle(question('q-1'))).toBe('Question')
        expect(api.readDocument).not.toHaveBeenCalled()
        expect(tabs.dirtyIds.value.size).toBe(0)
    })

    it('close without asking', async () => {
        await tabs.open('question', 'q-1')

        expect(await tabs.close(question('q-1'))).toBe(true)
        expect(ask).not.toHaveBeenCalled()
    })

    it('come back on restore only while their question exists', async () => {
        await tabs.restore(listed)
        await tabs.open('question', 'q-1')
        await tabs.open('question', 'q-2')

        setup()
        await tabs.restore({ ...listed, questions: new Set(['q-1']) })

        expect(tabs.layout.value.recent).toEqual([question('q-1')])
    })

    it('stay when a document is renamed or deleted', async () => {
        await tabs.open('markdown', 'master.md')
        await tabs.open('question', 'q-1')

        tabs.forget('master.md')

        expect(tabs.layout.value.recent).toEqual([question('q-1')])
    })
})

describe('leaving the page (RES-12, RES-152)', () => {
    const style = (path: string) => documentTabId('style', path)
    let askMany: Mock<(items: UnsavedItem[]) => Promise<UnsavedAnswers | null>>

    beforeEach(() => {
        askMany = vi.fn()
        tabs = useDocumentTabs(documents, { ask, askMany, styles })
    })

    /** Two documents with edits, and the first one's style with edits too. */
    async function editThree() {
        await tabs.open('markdown', 'master.md')
        await tabs.open('markdown', 'jobs/acme.md')
        await tabs.openStyle('master.md')
        type(model('master.md'), 'one')
        type(model('jobs/acme.md'), 'two')
        type(styles.find('master.md')!.model, '// three')
    }

    const KEYS = {
        master: 'markdown:master.md',
        acme: 'markdown:jobs/acme.md',
        style: 'style:master.md',
    }

    it('leaves without asking when nothing is unsaved', async () => {
        await tabs.open('markdown', 'master.md')

        expect(await tabs.confirmAll()).toBe(true)
        expect(ask).not.toHaveBeenCalled()
        expect(askMany).not.toHaveBeenCalled()
    })

    it('asks about a single unsaved document with the one-document prompt', async () => {
        await tabs.open('markdown', 'master.md')
        await tabs.open('markdown', 'jobs/acme.md')
        type(model('master.md'), 'one')
        ask.mockResolvedValue('save')

        expect(await tabs.confirmAll()).toBe(true)
        expect(ask).toHaveBeenCalledExactlyOnceWith(
            '“master.md” has edits that have not been saved.',
        )
        expect(askMany).not.toHaveBeenCalled()
        expect(api.writeDocument).toHaveBeenCalledTimes(1)
    })

    it('asks about several together, documents then styles, each with its folder', async () => {
        await editThree()
        askMany.mockResolvedValue(null)

        await tabs.confirmAll()

        expect(ask).not.toHaveBeenCalled()
        expect(askMany).toHaveBeenCalledExactlyOnceWith([
            { key: KEYS.master, name: 'master.md', detail: '' },
            { key: KEYS.acme, name: 'acme.md', detail: 'jobs' },
            { key: KEYS.style, name: 'master.md style', detail: '' },
        ])
    })

    it('counts a document and its style as two', async () => {
        await tabs.open('markdown', 'master.md')
        await tabs.openStyle('master.md')
        type(model('master.md'), 'one')
        type(styles.find('master.md')!.model, '// two')
        askMany.mockResolvedValue(null)

        await tabs.confirmAll()

        expect(askMany.mock.calls[0][0].map((item) => item.key)).toEqual([KEYS.master, KEYS.style])
    })

    it('stays, saving nothing, on cancel', async () => {
        await editThree()
        askMany.mockResolvedValue(null)

        expect(await tabs.confirmAll()).toBe(false)
        expect(api.writeDocument).not.toHaveBeenCalled()
        expect(api.writeDocumentStyle).not.toHaveBeenCalled()
        expect(documents.dirty.value).toHaveLength(2)
    })

    it('saves every one marked Save', async () => {
        await editThree()
        askMany.mockResolvedValue({
            [KEYS.master]: 'save',
            [KEYS.acme]: 'save',
            [KEYS.style]: 'save',
        })

        expect(await tabs.confirmAll()).toBe(true)
        expect(api.writeDocument.mock.calls.map(([path]) => path)).toEqual([
            'master.md',
            'jobs/acme.md',
        ])
        expect(api.writeDocumentStyle).toHaveBeenCalledExactlyOnceWith(
            'master.md',
            STYLE + '// three',
        )
    })

    it('saves only the ones marked Save and leaves', async () => {
        await editThree()
        askMany.mockResolvedValue({
            [KEYS.master]: 'discard',
            [KEYS.acme]: 'save',
            [KEYS.style]: 'discard',
        })

        expect(await tabs.confirmAll()).toBe(true)
        expect(api.writeDocument).toHaveBeenCalledExactlyOnceWith('jobs/acme.md', CONTENT + 'two', [
            'hand',
        ])
        expect(api.writeDocumentStyle).not.toHaveBeenCalled()
    })

    it('leaves, saving nothing, when every one is discarded', async () => {
        await editThree()
        askMany.mockResolvedValue({
            [KEYS.master]: 'discard',
            [KEYS.acme]: 'discard',
            [KEYS.style]: 'discard',
        })

        expect(await tabs.confirmAll()).toBe(true)
        expect(api.writeDocument).not.toHaveBeenCalled()
    })

    it('stays on a failed save, on that tab, with the discarded edits kept', async () => {
        await editThree()
        api.writeDocument.mockRejectedValue(new Error('disk full'))
        askMany.mockResolvedValue({
            [KEYS.master]: 'discard',
            [KEYS.acme]: 'save',
            [KEYS.style]: 'save',
        })

        expect(await tabs.confirmAll()).toBe(false)
        expect(tabs.focusedId.value).toBe(md('jobs/acme.md'))
        expect(documents.find('jobs/acme.md')!.saveError).toContain('disk full')
        expect(model('master.md').getValue()).toBe(CONTENT + 'one')
        expect(documents.find('master.md')!.dirty).toBe(true)
        // Nothing after the failure is written.
        expect(api.writeDocumentStyle).not.toHaveBeenCalled()
    })

    it("focuses a style's tab when its save fails", async () => {
        await editThree()
        tabs.focus(md('jobs/acme.md'))
        api.writeDocumentStyle.mockRejectedValue(new Error('locked'))
        askMany.mockResolvedValue({
            [KEYS.master]: 'save',
            [KEYS.acme]: 'save',
            [KEYS.style]: 'save',
        })

        expect(await tabs.confirmAll()).toBe(false)
        expect(tabs.focusedId.value).toBe(style('master.md'))
    })

    it('asks about each in turn without a combined prompt', async () => {
        tabs = useDocumentTabs(documents, { ask, styles })
        await tabs.open('markdown', 'master.md')
        await tabs.open('markdown', 'jobs/acme.md')
        type(model('master.md'), 'one')
        type(model('jobs/acme.md'), 'two')
        ask.mockResolvedValueOnce('discard').mockResolvedValueOnce('cancel')

        expect(await tabs.confirmAll()).toBe(false)
        expect(ask).toHaveBeenCalledTimes(2)
    })

    it('asks in turn in tab order and saves the one marked Save', async () => {
        tabs = useDocumentTabs(documents, { ask, styles })
        await tabs.open('markdown', 'master.md')
        await tabs.open('markdown', 'jobs/acme.md')
        type(model('master.md'), 'one')
        type(model('jobs/acme.md'), 'two')
        ask.mockResolvedValueOnce('discard').mockResolvedValueOnce('save')

        expect(await tabs.confirmAll()).toBe(true)
        expect(ask.mock.calls.map(([message]) => message)).toEqual([
            '“master.md” has edits that have not been saved.',
            '“acme.md” has edits that have not been saved.',
        ])
        expect(api.writeDocument).toHaveBeenCalledExactlyOnceWith('jobs/acme.md', CONTENT + 'two', [
            'hand',
        ])
    })

    it('asks once about a document open in two tabs', async () => {
        await tabs.open('markdown', 'master.md')
        await tabs.openPdf('master.md')
        type(model('master.md'), 'one')
        ask.mockResolvedValue('discard')

        expect(await tabs.confirmAll()).toBe(true)
        expect(ask).toHaveBeenCalledExactlyOnceWith(
            '“master.md” has edits that have not been saved.',
        )
    })

    it('stays when the one save fails', async () => {
        await tabs.open('markdown', 'master.md')
        type(model('master.md'), 'one')
        api.writeDocument.mockRejectedValue(new Error('disk full'))
        ask.mockResolvedValue('save')

        expect(await tabs.confirmAll()).toBe(false)
        expect(askMany).not.toHaveBeenCalled()
    })
})

describe('every kind of tab', () => {
    const KINDS = [
        ['markdown', 'jobs/Acme/Resume', 'Resume', 'jobs/Acme/Resume'],
        ['pdf', 'jobs/Acme/Resume', 'Resume.pdf', 'Preview of jobs/Acme/Resume'],
        ['file', 'scans/old.pdf', 'old.pdf', 'scans/old.pdf'],
        ['listing', 't-1', 'Job description', 'Job description'],
        ['history', 'jobs/Acme/Resume', 'Resume history', 'Version history of jobs/Acme/Resume'],
        ['style', 'jobs/Acme/Resume', 'Resume style', 'Style of jobs/Acme/Resume'],
        ['linked', 'link-1', 'Linked PDF', 'Linked PDF'],
        ['sent', 'link-1', 'Sent version', 'The version sent with an application'],
        ['guide', 'resume', 'Resume guide', 'What resume markdown, styles and templates can do'],
        ['question', 'q-1', 'Question', 'Application question'],
        ['journal', 'work', 'Work journal', 'Your work journal, to read while writing'],
    ] as const

    it('covers every kind', () => {
        expect(KINDS.map(([kind]) => kind)).toEqual([...DOCUMENT_TAB_KINDS])
    })

    it.each(KINDS)('%s tabs read back, with their title and tooltip', (kind, path, title, tip) => {
        const id = documentTabId(kind, path)
        expect(parseDocumentTabId(id)).toEqual({ kind, path })
        expect(documentTabTitle(id)).toBe(title)
        expect(documentTabTooltip(id)).toBe(tip)
    })

    it.each(['markdown', 'unknown:a.md', 'markdown:', ':a.md'])(
        'reads %j as no tab, titled by itself',
        (id) => {
            expect(parseDocumentTabId(id)).toBeNull()
            expect(documentTabTitle(id)).toBe(id)
            expect(documentTabTooltip(id)).toBe(id)
        },
    )

    it('keeps a colon in the path', () => {
        expect(parseDocumentTabId('linked:a:b')).toEqual({ kind: 'linked', path: 'a:b' })
    })
})

describe("a document's PDF tab", () => {
    it('opens in the focused group when its markdown has no tab', async () => {
        await tabs.open('markdown', 'master.md')

        await tabs.openPdf('jobs/acme.md')

        expect(tabs.layout.value.panes).toEqual([[[md('master.md'), pdf('jobs/acme.md')]]])
        expect(documents.find('jobs/acme.md')).toBeDefined()
    })

    it('is focused, not opened again, when it is already open', async () => {
        await tabs.open('markdown', 'master.md')
        await tabs.openPdf('master.md')
        tabs.focus(md('master.md'))

        await tabs.openPdf('master.md')

        expect(tabs.layout.value.panes).toEqual([[[md('master.md')]], [[pdf('master.md')]]])
        expect(tabs.focusedId.value).toBe(pdf('master.md'))
    })

    it('joins the pane already right of its markdown', async () => {
        await tabs.open('markdown', 'master.md')
        tabs.openListing('t-1', 'master.md')
        tabs.focus(md('master.md'))

        await tabs.openPdf('master.md')

        expect(tabs.layout.value.panes).toEqual([
            [[md('master.md')]],
            [[listing('t-1'), pdf('master.md')]],
        ])
    })

    it('opens beside its markdown in the same group when no pane is left', async () => {
        await tabs.open('markdown', 'master.md')
        tabs.openListing('t-1')
        tabs.openListing('t-2')
        tabs.move(listing('t-1'), { pane: 1, group: 0, index: 0 })
        tabs.move(md('master.md'), { pane: 2, group: 0, index: 0 })

        await tabs.openPdf('master.md')

        expect(tabs.layout.value.panes).toEqual([
            [[listing('t-2')]],
            [[listing('t-1')]],
            [[md('master.md'), pdf('master.md')]],
        ])
        expect(tabs.focusedId.value).toBe(pdf('master.md'))
    })

    it('opens no tab when the document can’t be read', async () => {
        await tabs.open('markdown', 'master.md')
        documents.close('master.md')
        api.readDocument.mockRejectedValueOnce(new Error('gone'))

        expect(await tabs.openPdf('master.md')).toBe(false)
        expect(tabs.layout.value.panes.flat(2)).toEqual([md('master.md')])
    })
})

describe('the save shortcut (save)', () => {
    const style = (path: string) => documentTabId('style', path)
    const styleModel = (path: string) => styles.find(path)!.model

    it('saves the document from its markdown tab', async () => {
        await tabs.open('markdown', 'master.md')
        type(model('master.md'), 'edit')

        expect(await tabs.save(md('master.md'))).toBe(true)

        expect(api.writeDocument).toHaveBeenCalledWith('master.md', `${CONTENT}edit`, ['hand'])
    })

    it('saves the document from its PDF tab', async () => {
        await tabs.open('pdf', 'master.md')
        type(model('master.md'), 'edit')

        expect(await tabs.save(pdf('master.md'))).toBe(true)

        expect(api.writeDocument).toHaveBeenCalledTimes(1)
    })

    it("saves a Style tab's dirty markdown, then the style (RES-128)", async () => {
        await tabs.openStyle('master.md')
        type(model('master.md'), 'edit')
        type(styleModel('master.md'), '// edit')
        const order: string[] = []
        api.writeDocument.mockImplementation((path, content) => {
            order.push('markdown')
            return Promise.resolve(file(path, content))
        })
        api.writeDocumentStyle.mockImplementation((path, content) => {
            order.push('style')
            return Promise.resolve(styleFile(path, content))
        })

        expect(await tabs.save(style('master.md'))).toBe(true)

        expect(order).toEqual(['markdown', 'style'])
    })

    it('saves only the style from a Style tab when the markdown is clean', async () => {
        await tabs.openStyle('master.md')
        type(styleModel('master.md'), '// edit')

        expect(await tabs.save(style('master.md'))).toBe(true)

        expect(api.writeDocument).not.toHaveBeenCalled()
        expect(api.writeDocumentStyle).toHaveBeenCalledWith('master.md', `${STYLE}// edit`)
    })

    it('saves the document and its style from any of its tabs', async () => {
        await tabs.open('markdown', 'master.md')
        await tabs.openStyle('master.md')
        await tabs.openHistory('master.md')
        type(model('master.md'), 'edit')
        type(styleModel('master.md'), '// edit')

        expect(await tabs.save(documentTabId('history', 'master.md'))).toBe(true)

        expect(api.writeDocument).toHaveBeenCalledWith('master.md', `${CONTENT}edit`, ['hand'])
        expect(api.writeDocumentStyle).toHaveBeenCalledWith('master.md', `${STYLE}// edit`)
        expect(tabs.dirtyIds.value).toEqual(new Set())
    })

    it('saves nothing from other kinds of tab', async () => {
        await tabs.open('markdown', 'master.md')
        type(model('master.md'), 'edit')
        tabs.openListing('t-1')

        expect(await tabs.save(listing('t-1'))).toBe(true)
        expect(await tabs.save('file:old.pdf')).toBe(true)

        expect(api.writeDocument).not.toHaveBeenCalled()
    })
})

describe('renaming onto an open tab', () => {
    it('is refused, changing nothing', async () => {
        await tabs.open('markdown', 'master.md')
        await tabs.open('pdf', 'jobs/acme.md')
        type(model('master.md'), 'edit')
        const before = tabs.layout.value

        expect(tabs.renamePath('master.md', 'jobs/acme.md')).toBe(false)

        expect(tabs.layout.value).toBe(before)
        expect(documents.find('master.md')!.dirty).toBe(true)
        expect(documents.find('jobs/acme.md')).toBeDefined()
    })
})

describe('restoring with tabs opened meanwhile', () => {
    it('puts what opened during the restore on top of the stored tabs', async () => {
        await tabs.restore(listed)
        await tabs.open('markdown', 'master.md')
        documents.dispose()
        setup()
        const read = deferred<DocumentFile>()
        api.readDocument.mockImplementationOnce(() => read.promise)

        const restoring = tabs.restore(listed)
        await tabs.open('markdown', 'jobs/acme.md')
        read.resolve(file('master.md', CONTENT))
        await restoring

        expect(tabs.layout.value.recent).toEqual([md('jobs/acme.md'), md('master.md')])
        expect(readStoredDocumentTabs()).toEqual(tabs.layout.value)
    })

    it('stores nothing until restored, so an early tab never replaces the stored ones', async () => {
        await tabs.restore(listed)
        await tabs.open('markdown', 'master.md')
        const stored = readStoredDocumentTabs()
        documents.dispose()
        setup()

        await tabs.open('markdown', 'jobs/acme.md')

        expect(readStoredDocumentTabs()).toEqual(stored)
    })
})

function deferred<T>() {
    let resolve!: (value: T) => void
    const promise = new Promise<T>((res) => (resolve = res))
    return { promise, resolve }
}
