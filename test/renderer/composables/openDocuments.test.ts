// The resume page's open documents, on real Monaco models with a fake api.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { watchEffect } from 'vue'
import type * as Monaco from 'monaco-editor/editor/editor.api'
import type { useOpenDocuments as UseOpenDocuments } from '../../../src/composables/openDocuments'
import type { DocumentFile } from '../../../src/shared/documents'
import { withDocumentId } from '../../../src/shared/documents'
import type { RenderResult } from '../../../src/shared/render'
import { fakeApi, type FakeApi } from '../helpers/api'

// Monaco's theme service reads matchMedia when it starts.
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }))
const { monaco } = await import('../../../src/composables/monaco')
const { useOpenDocuments } = await import('../../../src/composables/openDocuments')

const CONTENT = '---\nkind: resume\n---\n\n# Jane\n'

const file = (path: string, content: string, id: string | null = null): DocumentFile => ({
    path,
    content,
    id,
    kind: 'resume',
    modified: new Date(),
})

const rendered = (pdfPath: string): RenderResult => ({
    ok: true,
    durationMs: 10,
    pdfPath,
    pages: 1,
    renderedAt: new Date(),
})

function deferred<T>() {
    let resolve!: (value: T) => void
    let reject!: (err: unknown) => void
    const promise = new Promise<T>((res, rej) => ((resolve = res), (reject = rej)))
    return { promise, resolve, reject }
}

const flush = () => new Promise((r) => setTimeout(r))

let api: FakeApi
let documents: ReturnType<typeof UseOpenDocuments>

beforeEach(() => {
    api = fakeApi()
    api.readDocument.mockImplementation((path) => Promise.resolve(file(path, CONTENT)))
    api.writeDocument.mockImplementation((path, content) =>
        Promise.resolve(file(path, content, 'abc')),
    )
    api.renderDocument.mockResolvedValue(null)
    api.documentClosed.mockResolvedValue(undefined)
    documents = useOpenDocuments(api)
})

afterEach(() => documents.dispose())

async function openDoc(path = 'master.md') {
    await documents.open(path)
    return documents.docs.find((d) => d.path === path)!
}

/** Appends text as its own undo step, like a pause in typing. */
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

describe('opening', () => {
    it('shows an already open document instead of reading it again', async () => {
        await openDoc('master.md')
        await openDoc('jobs/acme.md')

        await documents.open('master.md')

        expect(api.readDocument).toHaveBeenCalledTimes(2)
        expect(documents.docs).toHaveLength(2)
    })
})

describe('saving', () => {
    it('puts the new id in the buffer, saved, and one undo removes only it', async () => {
        api.writeDocument.mockImplementation((path, content) =>
            Promise.resolve(file(path, withDocumentId(content, 'abc'), 'abc')),
        )
        const doc = await openDoc()
        type(doc.model, 'typed')
        const typed = doc.model.getValue()

        await expect(documents.save('master.md')).resolves.toBe(true)

        expect(doc.model.getValue()).toBe(withDocumentId(typed, 'abc'))
        expect(doc.dirty).toBe(false)

        void doc.model.undo()
        expect(doc.model.getValue()).toBe(typed)
        expect(doc.dirty).toBe(true)
    })

    it('saveAll is false when any save fails', async () => {
        api.writeDocument.mockImplementation((path, content) => {
            if (path === 'b.md') return Promise.reject(new Error('nope'))
            return Promise.resolve(file(path, content, 'abc'))
        })
        const a = await openDoc('a.md')
        const b = await openDoc('b.md')
        type(a.model, 'x')
        type(b.model, 'y')

        await expect(documents.saveAll()).resolves.toBe(false)

        expect(a.dirty).toBe(false)
        expect(b.dirty).toBe(true)
    })
})

describe('Style form edits, for usage (sc-750)', () => {
    it('tells the next save it holds Style form edits, and the one after it not', async () => {
        const doc = await openDoc()
        doc.replace(CONTENT.replace('kind: resume', 'kind: resume\npaper: a4'), 'style-form')
        await documents.save('master.md')
        type(doc.model, 'typed')
        await documents.save('master.md')

        expect(api.writeDocument.mock.calls.map((call) => call[2])).toEqual([
            ['style-form'],
            ['hand'],
        ])
    })

    it('says nothing for a form edit that changed no text', async () => {
        const doc = await openDoc()
        doc.replace(CONTENT, 'style-form')
        type(doc.model, 'typed')
        await documents.save('master.md')

        expect(api.writeDocument.mock.calls.map((call) => call[2])).toEqual([['hand']])
    })

    it('names both the AI and the user for a save holding edits by each', async () => {
        const doc = await openDoc()
        doc.replace(`${CONTENT}from the AI\n`, 'ai')
        type(doc.model, 'typed')
        await documents.save('master.md')

        expect(api.writeDocument.mock.calls[0][2]).toEqual(['ai', 'hand'])
    })

    it("names nobody for the app's own edits: the id a save adds, another program's text", async () => {
        api.writeDocument.mockImplementation((path, content) =>
            Promise.resolve(file(path, withDocumentId(content, 'abc'), 'abc')),
        )
        const doc = await openDoc()
        type(doc.model, 'typed')
        await documents.save('master.md')
        expect(doc.edits.pending()).toEqual([])

        api.readDocument.mockResolvedValue(file('master.md', '# Theirs\n'))
        await documents.reload('master.md')
        expect(doc.edits.pending()).toEqual([])
    })
})

describe('onSaved (sc-401)', () => {
    const onSaved = vi.fn<(path: string) => void>()

    beforeEach(() => {
        onSaved.mockReset()
        documents.dispose()
        documents = useOpenDocuments(api, { onSaved })
    })

    it('runs after a write, but not for a clean buffer or a failed write', async () => {
        const doc = await openDoc()
        await documents.save('master.md')
        expect(onSaved).not.toHaveBeenCalled()

        api.writeDocument.mockRejectedValueOnce(new Error('disk full'))
        type(doc.model, 'x')
        await documents.save('master.md')
        expect(onSaved).not.toHaveBeenCalled()

        await documents.save('master.md')
        expect(onSaved).toHaveBeenCalledExactlyOnceWith('master.md')
    })

    it('runs with the new path after save as', async () => {
        api.saveDocumentAs.mockImplementation((to, content) =>
            Promise.resolve(file(`${to}/document.md`, content, 'abc')),
        )
        await openDoc()

        await documents.saveAs('master.md', 'Copy')

        expect(onSaved).toHaveBeenCalledExactlyOnceWith('Copy/document.md')
    })

    it('runs after a restored version, which the app wrote', async () => {
        await openDoc()

        await documents.restored('master.md')

        expect(onSaved).toHaveBeenCalledExactlyOnceWith('master.md')
    })
})

describe('rendering', () => {
    it('keeps the latest result and ignores a superseded one', async () => {
        const first = deferred<RenderResult | null>()
        const second = deferred<RenderResult | null>()
        api.renderDocument.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
        const doc = await openDoc()
        type(doc.model, 'more')

        expect(api.renderDocument).toHaveBeenLastCalledWith(
            'master.md',
            doc.model.getValue(),
            false,
        )
        second.resolve(rendered('/cache/new.pdf'))
        await flush()
        expect(doc.rendering).toBe(true)

        first.resolve(null)
        await flush()
        expect(doc.rendering).toBe(false)
        expect(doc.render).toMatchObject({ ok: true, pdfPath: '/cache/new.pdf' })
    })

    it('leaves what reads the render state alone while keystrokes replace a waiting render', async () => {
        const renders = [1, 2, 3].map(() => deferred<RenderResult | null>())
        for (const r of renders) api.renderDocument.mockReturnValueOnce(r.promise)
        const doc = await openDoc()
        const read = vi.fn()
        const stop = watchEffect(() => void read(doc.rendering), { flush: 'sync' })

        type(doc.model, 'a')
        renders[0].resolve(null)
        type(doc.model, 'b')
        renders[1].resolve(null)
        await flush()
        expect(read.mock.calls).toEqual([[true]])

        renders[2].resolve(rendered('/cache/new.pdf'))
        await flush()
        expect(read.mock.calls).toEqual([[true], [false]])
        stop()
    })

    it('keeps the last good PDF when a render call fails', async () => {
        api.renderDocument.mockResolvedValueOnce(rendered('/cache/good.pdf'))
        const doc = await openDoc()
        await flush()

        api.renderDocument.mockRejectedValueOnce(new Error('render crashed'))
        type(doc.model, 'more')
        await flush()

        expect(doc.render).toMatchObject({
            ok: false,
            message: 'render crashed',
            lastGood: { pdfPath: '/cache/good.pdf' },
        })
    })
})

describe('previewing edits waiting for review (sc-291)', () => {
    const PROPOSED = '---\nkind: resume\n---\n\n# Jane Doe\n'

    it('renders the proposed text in place of the buffer, and the buffer once it goes', async () => {
        const doc = await openDoc()
        documents.preview('master.md', PROPOSED)
        expect(api.renderDocument).toHaveBeenLastCalledWith('master.md', PROPOSED, false)

        type(doc.model, 'more')
        expect(api.renderDocument).toHaveBeenLastCalledWith('master.md', PROPOSED, false)

        documents.preview('master.md', null)
        expect(api.renderDocument).toHaveBeenLastCalledWith(
            'master.md',
            doc.model.getValue(),
            false,
        )
    })

    it('renders nothing new for the same text', async () => {
        await openDoc()
        documents.preview('master.md', PROPOSED)
        api.renderDocument.mockClear()
        documents.preview('master.md', PROPOSED)
        expect(api.renderDocument).not.toHaveBeenCalled()
    })

    it('is out of date when the proposal changes with auto-render off', async () => {
        documents.dispose()
        documents = useOpenDocuments(api, { autoRender: () => false })
        api.renderDocument.mockResolvedValue(rendered('/cache/a.pdf'))
        const doc = await openDoc()
        await flush()
        documents.preview('master.md', PROPOSED)
        expect(api.renderDocument).toHaveBeenCalledTimes(1)
        expect(doc.outOfDate).toBe(true)

        documents.rerender('master.md')
        expect(api.renderDocument).toHaveBeenLastCalledWith('master.md', PROPOSED, false)
        await flush()
        expect(doc.outOfDate).toBe(false)
    })
})

describe('auto-render off', () => {
    let auto: boolean

    beforeEach(() => {
        documents.dispose()
        auto = false
        documents = useOpenDocuments(api, { autoRender: () => auto })
    })

    it('still renders on open', async () => {
        api.renderDocument.mockResolvedValueOnce(rendered('/cache/a.pdf'))
        const doc = await openDoc()
        await flush()
        expect(api.renderDocument).toHaveBeenCalledTimes(1)
        expect(doc.outOfDate).toBe(false)
    })

    it('marks edits out of date instead of rendering them, until rerender', async () => {
        api.renderDocument.mockResolvedValue(rendered('/cache/a.pdf'))
        const doc = await openDoc()
        await flush()
        type(doc.model, 'more')
        expect(api.renderDocument).toHaveBeenCalledTimes(1)
        expect(doc.outOfDate).toBe(true)

        documents.rerender('master.md', true)
        expect(api.renderDocument).toHaveBeenLastCalledWith('master.md', doc.model.getValue(), true)
        await flush()
        expect(doc.outOfDate).toBe(false)
    })

    it('renders an out-of-date document when it is saved', async () => {
        api.renderDocument.mockResolvedValue(rendered('/cache/a.pdf'))
        const doc = await openDoc()
        await flush()
        type(doc.model, 'more')
        await documents.save('master.md')
        expect(api.renderDocument).toHaveBeenCalledTimes(2)
        expect(api.renderDocument).toHaveBeenLastCalledWith(
            'master.md',
            doc.model.getValue(),
            false,
        )
    })

    it("doesn't render a save of a document that is up to date", async () => {
        api.renderDocument.mockResolvedValue(rendered('/cache/a.pdf'))
        const doc = await openDoc()
        await flush()
        type(doc.model, 'more')
        documents.rerender('master.md')
        await flush()
        await documents.save('master.md')
        expect(api.renderDocument).toHaveBeenCalledTimes(2)
    })

    it('stays out of date when typing lands during the render', async () => {
        const pending = deferred<RenderResult | null>()
        api.renderDocument.mockReturnValueOnce(pending.promise)
        const doc = await openDoc()
        type(doc.model, 'more')
        pending.resolve(rendered('/cache/a.pdf'))
        await flush()
        expect(doc.outOfDate).toBe(true)
    })

    it('renders only out-of-date documents when turned back on', async () => {
        api.renderDocument.mockResolvedValue(rendered('/cache/a.pdf'))
        const a = await openDoc('a.md')
        await openDoc('b.md')
        await flush()
        type(a.model, 'more')
        api.renderDocument.mockClear()

        auto = true
        documents.renderOutOfDate()
        expect(api.renderDocument).toHaveBeenCalledTimes(1)
        expect(api.renderDocument).toHaveBeenCalledWith('a.md', a.model.getValue(), false)
    })
})

describe('front matter errors', () => {
    it('marks the bad line and clears once fixed', async () => {
        api.readDocument.mockResolvedValue(file('bad.md', '---\ntitle: [open\n---\n'))
        const doc = await openDoc('bad.md')
        const markers = () => monaco.editor.getModelMarkers({ resource: doc.model.uri })

        expect(markers()).toHaveLength(1)
        expect(markers()[0]).toMatchObject({ startLineNumber: 2 })
        expect(markers()[0].message).toMatch(/^Settings block at the top: /)

        doc.model.pushEditOperations(
            [],
            [{ range: new monaco.Range(2, 13, 2, 13), text: ']' }],
            () => null,
        )
        expect(markers()).toHaveLength(0)
    })
})

describe('outside changes', () => {
    const THEIRS = '---\nkind: resume\n---\n\n# Jane Doe\n'

    it('reloads a clean document, keeping it clean', async () => {
        const doc = await openDoc()
        api.readDocument.mockResolvedValue(file('master.md', THEIRS))
        await documents.reload('master.md')
        expect(doc.model.getValue()).toBe(THEIRS)
        expect(doc.dirty).toBe(false)
        expect(doc.conflict).toBeNull()
    })

    it('leaves the buffer alone and rejects when the read fails', async () => {
        const doc = await openDoc()
        type(doc.model, 'mine')
        const mine = doc.model.getValue()
        api.readDocument.mockRejectedValue(new Error('EBUSY'))
        await expect(documents.reload('master.md')).rejects.toThrow('EBUSY')
        expect(doc.model.getValue()).toBe(mine)
        expect(doc.dirty).toBe(true)
        expect(doc.saveError).toBeNull()
    })

    it('take theirs swaps the buffer and reads clean; keep mine leaves it dirty', async () => {
        const doc = await openDoc()
        type(doc.model, 'mine')
        api.readDocument.mockResolvedValue(file('master.md', THEIRS))
        await documents.reload('master.md')
        documents.keepMine('master.md')
        expect(doc.conflict).toBeNull()
        expect(doc.dirty).toBe(true)

        api.readDocument.mockResolvedValue(file('master.md', THEIRS + 'again\n'))
        await documents.reload('master.md')
        documents.takeTheirs('master.md')
        expect(doc.model.getValue()).toBe(THEIRS + 'again\n')
        expect(doc.dirty).toBe(false)
    })

    it('keeps the buffer of a deleted file as unsaved until it is saved again', async () => {
        const doc = await openDoc()
        documents.markMissing('master.md')
        expect(doc.missing).toBe(true)
        expect(doc.dirty).toBe(true)

        expect(await documents.save('master.md')).toBe(true)
        expect(doc.missing).toBe(false)
        expect(doc.dirty).toBe(false)
    })

    it('save as writes the buffer to the new path and reads clean', async () => {
        const doc = await openDoc()
        documents.markMissing('master.md')
        api.saveDocumentAs.mockImplementation((path, content) =>
            Promise.resolve(file(`${path}.md`, content)),
        )
        expect(await documents.saveAs('master.md', 'jobs/copy')).toBe('jobs/copy.md')
        expect(api.saveDocumentAs).toHaveBeenCalledWith('jobs/copy', doc.model.getValue())
        expect(doc.missing).toBe(false)
        expect(doc.dirty).toBe(false)
    })

    it('save as writes even a clean buffer, and waits for a running save', async () => {
        const write = deferred<DocumentFile>()
        api.writeDocument.mockReturnValue(write.promise)
        api.saveDocumentAs.mockImplementation((path, content) =>
            Promise.resolve(file(`${path}.md`, content)),
        )
        const doc = await openDoc()
        type(doc.model, 'mine')
        const sent = doc.model.getValue()

        const saving = documents.save('master.md')
        const copying = documents.saveAs('master.md', 'jobs/copy')
        await Promise.resolve()
        expect(api.saveDocumentAs).not.toHaveBeenCalled()

        write.resolve(file('master.md', sent, 'abc'))
        await saving
        expect(await copying).toBe('jobs/copy.md')
        expect(api.saveDocumentAs).toHaveBeenCalledWith('jobs/copy', sent)
    })

    it('save as resolves null with the error when the write fails', async () => {
        const doc = await openDoc()
        api.saveDocumentAs.mockRejectedValue(new Error('exists'))
        expect(await documents.saveAs('master.md', 'jobs/copy')).toBeNull()
        expect(doc.saveError).toBe('exists')
    })

    it('holds their text under my edits, and keep mine saves mine over it', async () => {
        const doc = await openDoc()
        type(doc.model, 'mine')
        const mine = doc.model.getValue()
        api.readDocument.mockResolvedValue(file('master.md', THEIRS))

        await documents.reload('master.md')
        expect(doc.conflict).toBe(THEIRS)
        expect(doc.model.getValue()).toBe(mine)

        documents.keepMine('master.md')
        await documents.save('master.md')
        expect(api.writeDocument).toHaveBeenLastCalledWith('master.md', mine, ['hand'])
        expect(doc.dirty).toBe(false)
    })

    it('reloads every open document but a missing one', async () => {
        await openDoc('a.md')
        await openDoc('b.md')
        documents.markMissing('b.md')
        api.readDocument.mockClear()

        await documents.reloadAll()

        expect(api.readDocument.mock.calls).toEqual([['a.md']])
    })

    it('reloads the rest when one open document can not be read', async () => {
        await openDoc('a.md')
        const b = await openDoc('b.md')
        api.readDocument.mockImplementation((path) =>
            path === 'a.md'
                ? Promise.reject(new Error('EBUSY'))
                : Promise.resolve(file(path, THEIRS)),
        )

        await documents.reloadAll()

        expect(b.model.getValue()).toBe(THEIRS)
    })

    it('reverts to the saved text', async () => {
        const doc = await openDoc()
        type(doc.model, 'mine')
        await expect(documents.revert('master.md')).resolves.toBe(true)
        expect(doc.model.getValue()).toBe(CONTENT)
        expect(doc.dirty).toBe(false)
    })
})

describe('the open read', () => {
    it('shows which path is opening while the read runs', async () => {
        const read = deferred<DocumentFile>()
        api.readDocument.mockReturnValueOnce(read.promise)
        const opening = documents.open('master.md')
        await flush()
        expect(documents.opening.value).toBe('master.md')
        read.resolve(file('master.md', CONTENT))
        await opening
        expect(documents.opening.value).toBeNull()
    })

    it('is false with the error when the read fails, and the next open clears it', async () => {
        api.readDocument.mockRejectedValueOnce(new Error('locked'))
        await expect(documents.open('master.md')).resolves.toBe(false)
        expect(documents.openError.value).toBe('locked')
        expect(documents.opening.value).toBeNull()
        expect(documents.docs).toHaveLength(0)

        await expect(documents.open('master.md')).resolves.toBe(true)
        expect(documents.openError.value).toBeNull()
    })
})

describe('out of date', () => {
    it('is true from the open until its render lands', async () => {
        const pending = deferred<RenderResult | null>()
        api.renderDocument.mockReturnValueOnce(pending.promise)
        const doc = await openDoc()
        expect(doc.outOfDate).toBe(true)
        expect(doc.rendering).toBe(true)
        pending.resolve(rendered('/cache/a.pdf'))
        await flush()
        expect(doc.outOfDate).toBe(false)
        expect(doc.rendering).toBe(false)
    })

    it('stays true when the render was superseded', async () => {
        const doc = await openDoc()
        await flush()
        expect(doc.render).toBeNull()
        expect(doc.outOfDate).toBe(true)
    })

    it('is false after a failed render call of the current text', async () => {
        api.renderDocument.mockRejectedValueOnce(new Error('render crashed'))
        const doc = await openDoc()
        await flush()
        expect(doc.outOfDate).toBe(false)
        expect(doc.render).toMatchObject({ ok: false, lastGood: null })
    })

    it('keeps the last good PDF across two failed render calls', async () => {
        api.renderDocument.mockResolvedValueOnce(rendered('/cache/good.pdf'))
        const doc = await openDoc()
        await flush()
        api.renderDocument.mockRejectedValue(new Error('render crashed'))
        type(doc.model, 'one')
        await flush()
        type(doc.model, 'two')
        await flush()
        expect(doc.render).toMatchObject({ ok: false, lastGood: { pdfPath: '/cache/good.pdf' } })
    })
})

describe('renaming', () => {
    it('follows the file, keeping its model and edits', async () => {
        const doc = await openDoc('jobs/acme.md')
        type(doc.model, 'mine')
        const model = doc.model

        documents.rename('jobs/acme.md', 'jobs/acme-v2.md')

        expect(documents.find('jobs/acme.md')).toBeUndefined()
        expect(documents.find('jobs/acme-v2.md')).toMatchObject({
            name: 'acme-v2.md',
            dirty: true,
        })
        expect(documents.find('jobs/acme-v2.md')!.model).toBe(model)
    })

    it('changes nothing when the new path is already open', async () => {
        const a = (await openDoc('a.md')).model
        const b = (await openDoc('b.md')).model

        documents.rename('a.md', 'b.md')

        expect(documents.docs.map((d) => [d.path, d.name])).toEqual([
            ['a.md', 'a.md'],
            ['b.md', 'b.md'],
        ])
        expect(documents.find('a.md')!.model).toBe(a)
        expect(documents.find('b.md')!.model).toBe(b)
        expect(a.isDisposed() || b.isDisposed()).toBe(false)
    })
})

describe('closing', () => {
    it('disposes the model and commits its history', async () => {
        const doc = await openDoc()
        const model = doc.model

        documents.close('master.md')

        expect(model.isDisposed()).toBe(true)
        expect(documents.docs).toHaveLength(0)
        expect(api.documentClosed).toHaveBeenCalledOnce()
    })

    it('ignores a path that is not open, and a failed history commit', async () => {
        await openDoc('a.md')
        documents.close('b.md')
        expect(api.documentClosed).not.toHaveBeenCalled()

        api.documentClosed.mockRejectedValue(new Error('git'))
        documents.close('a.md')
        await flush()
        expect(documents.docs).toHaveLength(0)
    })
})

describe('front matter keys that do nothing (sc-416)', () => {
    const warnings = (model: Monaco.editor.ITextModel) =>
        monaco.editor
            .getModelMarkers({ resource: model.uri, owner: 'front-matter-settings' })
            .map((m) => [m.startLineNumber, m.message])

    it("warns on a key the saved style doesn't read, once its schema is read", async () => {
        const schema = deferred<{ kind: 'fixed' }>()
        api.styleSchema.mockReturnValue(schema.promise)
        documents = useOpenDocuments(api, { readSchema: (p) => api.styleSchema(p) })
        api.readDocument.mockResolvedValue(file('a.md', '---\nkind: resume\nacccent: x\n---\n'))
        const doc = await openDoc('a.md')
        expect(warnings(doc.model)).toEqual([])
        schema.resolve({ kind: 'fixed' })
        await flush()
        expect(warnings(doc.model)).toEqual([[3, "acccent isn't a setting this style uses"]])
    })

    it('reads the schema again on refresh, and follows edits', async () => {
        api.styleSchema.mockResolvedValue({ kind: 'fixed' })
        documents = useOpenDocuments(api, { readSchema: (p) => api.styleSchema(p) })
        api.readDocument.mockResolvedValue(file('a.md', '---\nkind: resume\ngap: 1in\n---\n'))
        const doc = await openDoc('a.md')
        await flush()
        expect(warnings(doc.model)).toHaveLength(1)
        api.styleSchema.mockResolvedValue({
            kind: 'declared',
            settings: [{ key: 'gap', group: 'S', label: 'Gap', type: 'length' }],
            skipped: [],
        })
        await documents.refreshSchema('a.md')
        expect(warnings(doc.model)).toEqual([])
        doc.model.setValue('---\nkind: resume\naccent: #1f4e79\n---\n')
        expect(warnings(doc.model)).toMatchObject([
            [3, expect.stringMatching(/^accent has no value/)],
        ])
    })
})
