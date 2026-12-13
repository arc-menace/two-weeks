// The Style tabs' look files (sc-318), on real Monaco models with a fake api.
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import type * as Monaco from 'monaco-editor/editor/editor.api'
import type { useOpenStyles as UseOpenStyles } from '../../../src/composables/openStyles'
import type { DocumentStyle } from '../../../src/shared/documents'
import { fakeApi, type FakeApi } from '../helpers/api'

// Monaco's theme service reads matchMedia when it starts.
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }))
const { monaco } = await import('../../../src/composables/monaco')
const { useOpenStyles } = await import('../../../src/composables/openStyles')

const CONTENT = '#set text(size: 11pt)\n'

const style = (
    path: string,
    content: string,
    name: DocumentStyle['name'] = 'style.typ',
): DocumentStyle => ({ path, name, content })

function deferred<T>() {
    let resolve!: (value: T) => void
    const promise = new Promise<T>((res) => (resolve = res))
    return { promise, resolve }
}

let api: FakeApi
let styles: ReturnType<typeof UseOpenStyles>
let onSaved: Mock<(path: string) => void>

beforeEach(() => {
    api = fakeApi()
    api.readDocumentStyle.mockImplementation((path) => Promise.resolve(style(path, CONTENT)))
    api.writeDocumentStyle.mockImplementation((path, content) =>
        Promise.resolve(style(path, content)),
    )
    onSaved = vi.fn()
    styles = useOpenStyles(api, { onSaved })
})

afterEach(() => styles.dispose())

async function openStyle(path = 'Resume') {
    await styles.open(path)
    return styles.find(path)!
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

describe('saving', () => {
    it('calls onSaved after each save, the second waiting for the first', async () => {
        const first = deferred<DocumentStyle>()
        api.writeDocumentStyle.mockReturnValueOnce(first.promise)
        const s = await openStyle()
        type(s.model, 'one')
        const sent = s.model.getValue()

        const firstSave = styles.save('Resume')
        type(s.model, 'two')
        const secondSave = styles.save('Resume')
        await Promise.resolve()

        expect(api.writeDocumentStyle).toHaveBeenCalledTimes(1)
        first.resolve(style('Resume', sent))
        await expect(firstSave).resolves.toBe(true)
        await expect(secondSave).resolves.toBe(true)

        expect(api.writeDocumentStyle).toHaveBeenCalledTimes(2)
        expect(api.writeDocumentStyle).toHaveBeenLastCalledWith('Resume', s.model.getValue())
        expect(s.dirty).toBe(false)
        expect(onSaved).toHaveBeenCalledTimes(2)
    })

    it("doesn't call onSaved when a clean buffer writes nothing", async () => {
        await openStyle()

        await expect(styles.save('Resume')).resolves.toBe(true)

        expect(api.writeDocumentStyle).not.toHaveBeenCalled()
        expect(onSaved).not.toHaveBeenCalled()
    })

    it("doesn't call onSaved when the write fails", async () => {
        api.writeDocumentStyle.mockRejectedValue(new Error('disk full'))
        const s = await openStyle()
        type(s.model, 'mine')

        await expect(styles.save('Resume')).resolves.toBe(false)

        expect(s.saveError).toBe('disk full')
        expect(onSaved).not.toHaveBeenCalled()
    })
})

describe('revert', () => {
    it('starts a fresh undo stack when the file name changed', async () => {
        const s = await openStyle()
        type(s.model, 'mine')
        api.readDocumentStyle.mockResolvedValue(style('Resume', '$body$\n', 'pandoc-template.typ'))

        await styles.revert('Resume')

        expect(s.name).toBe('pandoc-template.typ')
        expect(s.model.getValue()).toBe('$body$\n')
        expect(s.dirty).toBe(false)
        expect(s.model.canUndo()).toBe(false)
    })
})

describe('reload', () => {
    it('a clean tab takes a switch of file with a fresh undo', async () => {
        const s = await openStyle()
        api.readDocumentStyle.mockResolvedValue(style('Resume', '$body$\n', 'pandoc-template.typ'))

        await styles.reload('Resume')

        expect(s.name).toBe('pandoc-template.typ')
        expect(s.model.getValue()).toBe('$body$\n')
        expect(s.dirty).toBe(false)
        expect(s.model.canUndo()).toBe(false)
    })

    it('a tab with edits keeps its name and holds a switch of file as a kind-switch conflict (sc-388)', async () => {
        const s = await openStyle()
        type(s.model, 'mine')
        const mine = s.model.getValue()
        api.readDocumentStyle.mockResolvedValue(style('Resume', '$body$\n', 'pandoc-template.typ'))

        await styles.reload('Resume')

        expect(s.name).toBe('style.typ')
        expect(s.diskName).toBe('pandoc-template.typ')
        expect(s.model.getValue()).toBe(mine)
        expect(s.conflict).toBe('$body$\n')
        expect(s.otherFileConflict).toBe(true)
        expect(s.dirty).toBe(true)
    })

    it('a save over a kind switch writes nothing, keeps the edits and shows why (sc-388)', async () => {
        const s = await openStyle()
        type(s.model, 'mine')
        const mine = s.model.getValue()
        api.readDocumentStyle.mockResolvedValue(style('Resume', '$body$\n', 'pandoc-template.typ'))
        await styles.reload('Resume')

        await expect(styles.save('Resume')).resolves.toBe(false)

        expect(api.writeDocumentStyle).not.toHaveBeenCalled()
        expect(onSaved).not.toHaveBeenCalled()
        expect(s.saveError).toBe(
            'its style.typ was replaced by a pandoc-template.typ. Take theirs to edit the new file.',
        )
        expect(s.model.getValue()).toBe(mine)
        expect(s.dirty).toBe(true)
    })

    it('keep mine does nothing over a kind switch (sc-388)', async () => {
        const s = await openStyle()
        type(s.model, 'mine')
        api.readDocumentStyle.mockResolvedValue(style('Resume', '$body$\n', 'pandoc-template.typ'))
        await styles.reload('Resume')

        styles.keepMine('Resume')

        expect(s.otherFileConflict).toBe(true)
        expect(s.conflict).toBe('$body$\n')
    })

    it('take theirs takes the new kind with a fresh undo (sc-388)', async () => {
        const s = await openStyle()
        type(s.model, 'mine')
        api.readDocumentStyle.mockResolvedValue(style('Resume', '$body$\n', 'pandoc-template.typ'))
        await styles.reload('Resume')
        await styles.save('Resume')

        styles.takeTheirs('Resume')

        expect(s.name).toBe('pandoc-template.typ')
        expect(s.model.getValue()).toBe('$body$\n')
        expect(s.dirty).toBe(false)
        expect(s.otherFileConflict).toBe(false)
        expect(s.saveError).toBeNull()
        expect(s.model.canUndo()).toBe(false)
    })

    it('a switch back to the old kind is an ordinary conflict again', async () => {
        const s = await openStyle()
        type(s.model, 'mine')
        api.readDocumentStyle.mockResolvedValue(style('Resume', '$body$\n', 'pandoc-template.typ'))
        await styles.reload('Resume')
        api.readDocumentStyle.mockResolvedValue(style('Resume', '// theirs\n'))

        await styles.reload('Resume')

        expect(s.name).toBe('style.typ')
        expect(s.otherFileConflict).toBe(false)
        expect(s.conflict).toBe('// theirs\n')
    })

    it('keep mine leaves the tab dirty through undo, as for markdown (sc-384)', async () => {
        const s = await openStyle()
        type(s.model, 'mine')
        api.readDocumentStyle.mockResolvedValue(style('Resume', '#set page(margin: 1in)\n'))
        await styles.reload('Resume')

        styles.keepMine('Resume')
        void s.model.undo()

        expect(s.model.getValue()).toBe(CONTENT)
        expect(s.dirty).toBe(true)
    })

    it('leaves the buffer alone and rejects when the read fails', async () => {
        const s = await openStyle()
        type(s.model, 'mine')
        const mine = s.model.getValue()
        api.readDocumentStyle.mockRejectedValue(new Error('EBUSY'))

        await expect(styles.reload('Resume')).rejects.toThrow('EBUSY')

        expect(s.model.getValue()).toBe(mine)
        expect(s.dirty).toBe(true)
        expect(s.conflict).toBeNull()
        expect(s.saveError).toBeNull()
    })

    it('reloadAll takes the new text into every open style', async () => {
        const a = await openStyle('Resume')
        const b = await openStyle('jobs/Acme/Resume')
        api.readDocumentStyle.mockImplementation((path) =>
            Promise.resolve(style(path, `// ${path}\n`)),
        )

        await styles.reloadAll()

        expect(a.model.getValue()).toBe('// Resume\n')
        expect(b.model.getValue()).toBe('// jobs/Acme/Resume\n')
        expect(a.dirty).toBe(false)
        expect(b.dirty).toBe(false)
    })
})
