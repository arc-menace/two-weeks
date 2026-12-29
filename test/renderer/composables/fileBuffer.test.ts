// One buffer over a file on disk (sc-385), on real Monaco models: the rules an
// open document and an open style share.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as Monaco from 'monaco-editor/editor/editor.api'
import { markRaw, reactive } from 'vue'
import type { Disk, FileBuffer } from '../../../src/composables/fileBuffer'

// Monaco's theme service reads matchMedia when it starts.
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }))
const { monaco } = await import('../../../src/composables/monaco')
const { createBuffer, replaceChanged, replaceLines } =
    await import('../../../src/composables/fileBuffer')

const CONTENT = 'first line\n'
const THEIRS = 'their line\n'

function deferred<T>() {
    let resolve!: (value: T) => void
    const promise = new Promise<T>((res) => (resolve = res))
    return { promise, resolve }
}

/** Writes what it's sent, as the disk would. */
const echo = (text: string) => Promise.resolve<Disk>({ content: text })

let model: Monaco.editor.ITextModel
let buffer: FileBuffer

beforeEach(() => {
    // Raw, as the composables keep it: a reactive Monaco model hangs the renderer.
    model = markRaw(monaco.editor.createModel(CONTENT, 'plaintext'))
    // Reactive, as the composables' lists hold it.
    buffer = reactive<FileBuffer>(createBuffer(model, CONTENT, {}))
})

afterEach(() => model.dispose())

/** Appends text as its own undo step, like a pause in typing. */
function type(text: string) {
    const line = model.getLineCount()
    const column = model.getLineMaxColumn(line)
    model.pushEditOperations(
        [],
        [{ range: new monaco.Range(line, column, line, column), text }],
        () => null,
    )
    model.pushStackElement()
}

describe('dirty', () => {
    it('is set by typing and cleared by undoing back to the saved text', () => {
        type('more')
        expect(buffer.dirty).toBe(true)
        void model.undo()
        expect(buffer.dirty).toBe(false)
    })

    it('keeps the fields and getters it was made with', () => {
        const withExtra = reactive(
            createBuffer(model, CONTENT, {
                path: 'a.md',
                count: 1,
                get double() {
                    return this.count * 2
                },
            }),
        )
        withExtra.count = 4
        expect(withExtra.path).toBe('a.md')
        expect(withExtra.double).toBe(8)
        expect(withExtra.dirty).toBe(false)
    })
})

describe('saving', () => {
    it('waits for a running save, then writes the newer text', async () => {
        const first = deferred<Disk>()
        const write = vi.fn(echo).mockReturnValueOnce(first.promise)
        type('one')
        const sent = model.getValue()

        const firstSave = buffer.save(write)
        type('two')
        const secondSave = buffer.save(write)
        await Promise.resolve()

        expect(write).toHaveBeenCalledTimes(1)
        first.resolve({ content: sent })
        await expect(firstSave).resolves.toBe(true)
        await expect(secondSave).resolves.toBe(true)
        expect(write).toHaveBeenCalledTimes(2)
        expect(write).toHaveBeenLastCalledWith(model.getValue(), ['hand'])
        expect(buffer.dirty).toBe(false)
    })

    it("doesn't write a clean buffer unless forced", async () => {
        const write = vi.fn(echo)
        await buffer.save(write)
        expect(write).not.toHaveBeenCalled()
        await buffer.save(write, { force: true })
        expect(write).toHaveBeenCalledWith(CONTENT, [])
    })

    it('leaves typing done during the save unsaved, and undoing it reads clean', async () => {
        const write = deferred<Disk>()
        type('sent')
        const sent = model.getValue()

        const saving = buffer.save(() => write.promise)
        expect(buffer.saving).toBe(true)
        type(' later')
        write.resolve({ content: sent })
        await saving

        expect(buffer.saving).toBe(false)
        expect(buffer.dirty).toBe(true)
        void model.undo()
        expect(buffer.dirty).toBe(false)
    })

    it('keeps it dirty with the error when the write fails', async () => {
        type('more')
        await expect(buffer.save(() => Promise.reject(new Error('disk full')))).resolves.toBe(false)
        expect(buffer.saveError).toBe('disk full')
        expect(buffer.dirty).toBe(true)
        expect(buffer.saving).toBe(false)
    })

    it('resolves true without touching the model when it was disposed mid-write', async () => {
        const write = deferred<Disk>()
        const adopt = vi.fn(() => 'stamped')
        type('mine')
        const saving = buffer.save(() => write.promise, { adopt })
        model.dispose()
        write.resolve({ content: 'stamped' })
        await expect(saving).resolves.toBe(true)
        expect(adopt).not.toHaveBeenCalled()
        expect(buffer.saveError).toBeNull()
    })

    it('lands an adopted edit as its own undo step, saved', async () => {
        type('typed')
        const typed = model.getValue()
        const stamp = (text: string) => `id: 1\n${text}`

        await buffer.save((text) => Promise.resolve({ content: stamp(text) }), {
            adopt: (file, sent) => (file.content !== sent ? stamp(model.getValue()) : null),
        })

        expect(model.getValue()).toBe(stamp(typed))
        expect(buffer.dirty).toBe(false)
        void model.undo()
        expect(model.getValue()).toBe(typed)
        expect(buffer.dirty).toBe(true)
    })
})

describe('outside changes', () => {
    it('a clean buffer takes the new text and stays clean', () => {
        buffer.changedOutside({ content: THEIRS })
        expect(model.getValue()).toBe(THEIRS)
        expect(buffer.dirty).toBe(false)
        expect(buffer.conflict).toBeNull()
    })

    it('a dirty buffer holds the new text as a conflict', () => {
        type('mine')
        const mine = model.getValue()
        buffer.changedOutside({ content: THEIRS })
        expect(model.getValue()).toBe(mine)
        expect(buffer.conflict).toBe(THEIRS)
        expect(buffer.dirty).toBe(true)
    })

    it('ignores a touch that left the file as it was', () => {
        type('mine')
        buffer.changedOutside({ content: CONTENT })
        expect(buffer.conflict).toBeNull()
        expect(buffer.dirty).toBe(true)
    })

    it("reads clean when the file now holds the buffer's text", () => {
        type('mine')
        buffer.changedOutside({ content: model.getValue() })
        expect(buffer.dirty).toBe(false)
        expect(buffer.conflict).toBeNull()
    })

    it('another file is taken by a clean buffer with a fresh undo', () => {
        type('mine')
        void model.undo()
        buffer.changedOutside({ content: THEIRS, otherFile: true })
        expect(model.getValue()).toBe(THEIRS)
        expect(buffer.dirty).toBe(false)
        expect(model.canUndo()).toBe(false)
    })

    it('another file is a conflict for a dirty buffer, even with the same text', () => {
        type('mine')
        buffer.changedOutside({ content: model.getValue(), otherFile: true })
        expect(buffer.conflict).toBe(model.getValue())
        expect(buffer.dirty).toBe(true)
    })

    it('keep mine leaves it dirty, and undoing every edit still reads dirty, since the file is theirs', () => {
        type('mine')
        buffer.changedOutside({ content: THEIRS })
        buffer.keepMine()
        expect(buffer.conflict).toBeNull()
        expect(buffer.dirty).toBe(true)

        void model.undo()
        expect(model.getValue()).toBe(CONTENT)
        expect(buffer.dirty).toBe(true)
    })

    it('stays dirty when undoing back while a conflict is open', () => {
        type('mine')
        buffer.changedOutside({ content: THEIRS })
        void model.undo()
        expect(buffer.conflict).toBe(THEIRS)
        expect(buffer.dirty).toBe(true)
    })

    it('take theirs swaps the buffer as one undo step and reads clean', () => {
        type('mine')
        const mine = model.getValue()
        buffer.changedOutside({ content: THEIRS })
        buffer.takeTheirs()
        expect(model.getValue()).toBe(THEIRS)
        expect(buffer.dirty).toBe(false)
        expect(buffer.conflict).toBeNull()

        void model.undo()
        expect(model.getValue()).toBe(mine)
    })
})

describe('revert', () => {
    it('takes the disk text and keeps the undo stack', async () => {
        type('mine')
        const mine = model.getValue()
        await expect(buffer.revert(() => Promise.resolve({ content: THEIRS }))).resolves.toBe(true)
        expect(model.getValue()).toBe(THEIRS)
        expect(buffer.dirty).toBe(false)
        void model.undo()
        expect(model.getValue()).toBe(mine)
    })

    it('starts a fresh undo stack for another file', async () => {
        type('mine')
        await buffer.revert(() => Promise.resolve({ content: THEIRS, otherFile: true }))
        expect(model.getValue()).toBe(THEIRS)
        expect(model.canUndo()).toBe(false)
    })

    it('keeps the buffer and sets the error when the read fails', async () => {
        type('mine')
        const mine = model.getValue()
        await expect(buffer.revert(() => Promise.reject(new Error('EBUSY')))).resolves.toBe(false)
        expect(model.getValue()).toBe(mine)
        expect(buffer.saveError).toBe('EBUSY')
        expect(buffer.dirty).toBe(true)
    })
})

describe('missing', () => {
    it('keeps the buffer of a deleted file as unsaved until it is saved again', async () => {
        buffer.markMissing()
        expect(buffer.missing).toBe(true)
        expect(buffer.dirty).toBe(true)
        expect(model.getValue()).toBe(CONTENT)

        await expect(buffer.save(echo)).resolves.toBe(true)
        expect(buffer.missing).toBe(false)
        expect(buffer.dirty).toBe(false)
    })

    it('takes new text for an unedited file that was deleted and came back', () => {
        buffer.markMissing()
        buffer.markMissing()
        buffer.changedOutside({ content: THEIRS })
        expect(model.getValue()).toBe(THEIRS)
        expect(buffer.conflict).toBeNull()
        expect(buffer.missing).toBe(false)
        expect(buffer.dirty).toBe(false)
    })

    it('keeps the edits, dirty and with no conflict, when a deleted file comes back as it was', () => {
        buffer.markMissing()
        type('mine')
        const mine = model.getValue()
        buffer.changedOutside({ content: CONTENT })
        expect(model.getValue()).toBe(mine)
        expect(buffer.missing).toBe(false)
        expect(buffer.conflict).toBeNull()
        expect(buffer.dirty).toBe(true)

        void model.undo()
        expect(buffer.dirty).toBe(false)
    })

    it('holds a conflict for an edited file that was deleted and came back changed', () => {
        buffer.markMissing()
        type('mine')
        buffer.changedOutside({ content: THEIRS })
        expect(buffer.conflict).toBe(THEIRS)
        expect(buffer.dirty).toBe(true)
    })
})

describe('replacing the text (the minimal edit)', () => {
    /** The edits `replaceChanged` made, each as a range and its new text. */
    function edits(from: string, to: string) {
        model.setValue(from)
        const seen: { range: string; text: string }[] = []
        const sub = model.onDidChangeContent((e) => {
            for (const { range: r, text } of e.changes)
                seen.push({
                    range: `${r.startLineNumber}:${r.startColumn}-${r.endLineNumber}:${r.endColumn}`,
                    text,
                })
        })
        const changed = replaceChanged(model, to)
        sub.dispose()
        expect(model.getValue()).toBe(to)
        return { changed, seen }
    }

    it.each([
        ['only the start changes', 'hello world', 'jello world', '1:1-1:2', 'j'],
        ['only the end changes', 'hello world', 'hello there', '1:7-1:12', 'there'],
        ['the middle changes', 'hello big world', 'hello small world', '1:7-1:10', 'small'],
        ['text is added inside a repeat', 'aaa', 'aaaa', '1:4-1:4', 'a'],
        ['text is removed inside a repeat', 'aaaa', 'aaa', '1:4-1:5', ''],
        ['a later line changes', 'one\ntwo\nthree\n', 'one\nTWO\nthree\n', '2:1-2:4', 'TWO'],
        ['everything changes', 'abc', 'xyz', '1:1-1:4', 'xyz'],
    ])('edits only the span that differs when %s', (_, from, to, range, text) => {
        expect(edits(from, to)).toEqual({ changed: true, seen: [{ range, text }] })
    })

    it('is false and edits nothing when the text is the same', () => {
        expect(edits('same\n', 'same\n')).toEqual({ changed: false, seen: [] })
    })

    it('lands as its own undo step after typing', () => {
        type('typed')
        const typed = model.getValue()
        expect(replaceChanged(model, `id: 1\n${typed}`)).toBe(true)
        void model.undo()
        expect(model.getValue()).toBe(typed)
    })
})

describe('replacing the text line by line (an accepted AI edit, sc-291)', () => {
    /** The lines each edit replaced, as `first-last` (1-based), with what `replaceLines` left. */
    function edits(from: string, to: string, eol = '\n') {
        model.setValue(from.replace(/\n/g, eol))
        const seen: string[] = []
        const sub = model.onDidChangeContent((e) => {
            for (const { range: r } of e.changes)
                seen.push(`${r.startLineNumber}-${r.endLineNumber}`)
        })
        const changed = replaceLines(model, to)
        sub.dispose()
        return { changed, seen, text: model.getValue() }
    }

    it.each([
        ['a line in the middle changes', 'a\nb\nc\nd\ne', 'a\nB\nc\nd\ne'],
        ['two regions apart change', 'a\nb\nc\nd\ne', 'A\nb\nc\nd\nE'],
        ['a line goes in', 'a\nb\nc', 'a\nnew\nb\nc'],
        ['a line goes out', 'a\nb\nc', 'a\nc'],
        ['lines go after the last', 'a\nb', 'a\nb\nc\nd'],
        ['the last lines go', 'a\nb\nc\nd', 'a\nb'],
        ['the first line goes', 'a\nb\nc', 'b\nc'],
        ['a trailing line break comes and goes', 'a\nb\n', 'a\nb'],
        ['everything changes', 'a\nb', 'x\ny\nz'],
    ])('leaves exactly the new text when %s', (_, from, to) => {
        expect(edits(from, to).text).toBe(to)
    })

    it('edits each changed region on its own, leaving the lines between untouched', () => {
        // A whole line is replaced up to the start of the next, so line 2 is reached but not changed.
        expect(edits('a\nb\nc\nd\ne', 'A\nb\nc\nd\nE').seen.sort()).toEqual(['1-2', '5-5'])
    })

    it("keeps the buffer's own line ends", () => {
        expect(edits('a\nb\nc', 'a\nB\nc\nd', '\r\n').text).toBe('a\r\nB\r\nc\r\nd')
    })

    it('is one undo step however many regions change', () => {
        model.setValue('one\ntwo\nthree\nfour\nfive')
        expect(replaceLines(model, 'ONE\ntwo\nthree\nfour\nFIVE')).toBe(true)
        void model.undo()
        expect(model.getValue()).toBe('one\ntwo\nthree\nfour\nfive')
    })

    it('is false and edits nothing when the text is the same', () => {
        expect(edits('same\n', 'same\n')).toEqual({ changed: false, seen: [], text: 'same\n' })
    })
})

describe('whose edits a save holds', () => {
    const save = async () => {
        let edits: string[] = []
        await buffer.save((text, from) => {
            edits = from
            return echo(text)
        })
        return edits
    }

    it('starts over after a save, and keeps the edits of one that failed', async () => {
        type('typed')
        await buffer.save(() => Promise.reject(new Error('disk full')))
        expect(await save()).toEqual(['hand'])
        buffer.replace('ai text\n', 'ai')
        expect(await save()).toEqual(['ai'])
    })

    it('keeps an edit made while the save ran for the next one', async () => {
        const slow = deferred<Disk>()
        buffer.replace('ai text\n', 'ai')
        const saving = buffer.save(() => slow.promise)
        type('typed')
        slow.resolve({ content: 'ai text\n' })
        await saving
        expect(await save()).toEqual(['hand'])
    })

    it('leaves out an edit undone before the save, and counts it again once redone', async () => {
        buffer.replace('ai text\n', 'ai')
        void model.undo()
        expect(buffer.edits.pending()).toEqual([])
        void model.redo()
        expect(buffer.edits.pending()).toEqual(['ai'])
        void model.undo()
        type('typed')
        expect(await save()).toEqual(['hand'])
    })

    it("leaves out every edit of the reply the chat's Undo took back, but not an earlier reply's", () => {
        const takeBack = (text: string) => {
            buffer.edits.tookBack(text)
            buffer.replace(text)
        }
        buffer.replace('reply one\n', 'ai')
        buffer.replace('reply two\n', 'ai')
        buffer.replace('reply two, more\n', 'ai')
        takeBack('reply one\n')
        expect(buffer.edits.pending()).toEqual(['ai'])
        takeBack(CONTENT)
        expect(buffer.edits.pending()).toEqual([])
    })

    it('counts a change to several lines run as the AI once, as its own', () => {
        buffer.edits.as('ai', () => replaceLines(model, 'one\ntwo\nthree\n'))
        expect(buffer.edits.pending()).toEqual(['ai'])
        type('typed')
        expect(buffer.edits.pending()).toEqual(['ai', 'hand'])
    })

    it('forgets edits dropped for the saved file or for their text', async () => {
        type('typed')
        await buffer.revert(() => echo(CONTENT))
        expect(buffer.edits.pending()).toEqual([])

        type('typed')
        buffer.changedOutside({ content: THEIRS })
        buffer.takeTheirs()
        expect(buffer.edits.pending()).toEqual([])
    })
})
