// Exports use the saved file (sc-259): unsaved edits are saved first or the
// export waits, and a drag starts once main has the named copy ready.
import { describe, expect, it, vi } from 'vitest'
import { pdfDrag, withSavedDocument } from '../../../src/composables/pdfExport'

function documents(dirty: boolean, saves = true) {
    return {
        find: vi.fn(() => ({ name: 'Resume', dirty })),
        save: vi.fn(() => Promise.resolve(saves)),
    }
}

describe('exporting a document with unsaved edits', () => {
    it('asks to save first, saves, then exports', async () => {
        const docs = documents(true)
        const confirm = vi.fn(() => Promise.resolve(true))
        const action = vi.fn(() => Promise.resolve('Jane Doe - Resume.pdf'))

        expect(await withSavedDocument('Resume', docs, confirm, action)).toBe(
            'Jane Doe - Resume.pdf',
        )
        expect(confirm).toHaveBeenCalledWith('Resume')
        expect(docs.save.mock.invocationCallOrder[0]).toBeLessThan(
            action.mock.invocationCallOrder[0],
        )
    })

    it('exports nothing when the user declines or the save fails', async () => {
        const action = vi.fn(() => Promise.resolve('x'))
        const declined = await withSavedDocument(
            'Resume',
            documents(true),
            () => Promise.resolve(false),
            action,
        )
        const failed = await withSavedDocument(
            'Resume',
            documents(true, false),
            () => Promise.resolve(true),
            action,
        )
        expect([declined, failed]).toEqual([null, null])
        expect(action).not.toHaveBeenCalled()
    })

    it("doesn't ask about a saved document", async () => {
        const confirm = vi.fn(() => Promise.resolve(true))
        const action = vi.fn(() => Promise.resolve('x'))
        await withSavedDocument('Resume', documents(false), confirm, action)
        expect(confirm).not.toHaveBeenCalled()
        expect(action).toHaveBeenCalled()
    })
})

describe('dragging the PDF out', () => {
    it("replaces the page's drag with Electron's once the copy is ready", async () => {
        let ready!: (name: string) => void
        const api = {
            preparePdfDrag: vi.fn(() => new Promise<string>((resolve) => (ready = resolve))),
            startPdfDrag: vi.fn(() => Promise.resolve()),
        }
        const drag = pdfDrag(
            api,
            () => 'Resume',
            () => 't-1',
        )
        const preventDefault = vi.fn()
        const event = { preventDefault } as unknown as DragEvent

        void drag.prepare()
        const started = drag.start(event)
        expect(preventDefault).toHaveBeenCalled()
        expect(api.startPdfDrag).not.toHaveBeenCalled()
        ready('Jane Doe - Resume.pdf')
        await started

        expect(api.preparePdfDrag).toHaveBeenCalledWith('Resume', 't-1')
        expect(api.startPdfDrag).toHaveBeenCalledWith('Resume', 't-1')
    })
})
