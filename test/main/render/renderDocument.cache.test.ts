// The render service against a fake pandoc and typst (renderHarness.ts): reusing the
// cached PDF of an unchanged document.
import { rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { initRenderService, RenderDocument } from '../../../src/main/render/renderDocument'
import {
    FAKE,
    TEMPLATES,
    folder,
    cache,
    scenario,
    runs,
    doc,
    pdfFor,
    stampName,
    tree,
    setupRenderTests,
} from './renderHarness'

// Every disk call passes through here, so a test can say a step made none.
const disk = vi.hoisted(() => ({
    calls: 0,
    onCall: null as ((name: string, args: unknown[]) => void) | null,
}))
vi.mock('node:fs/promises', async (importOriginal) => {
    const real = await importOriginal<Record<string, unknown>>()
    const counted = Object.fromEntries(
        Object.entries(real).map(([name, value]) => [
            name,
            typeof value === 'function'
                ? (...args: unknown[]) => {
                      disk.calls++
                      disk.onCall?.(name, args)
                      return (value as (...args: unknown[]) => unknown)(...args)
                  }
                : value,
        ]),
    )
    return { ...counted, default: counted }
})

setupRenderTests()

describe('reusing the cached PDF', () => {
    const pandocRuns = async () => (await runs()).filter((r) => r.tool === 'pandoc').length

    it('reuses the PDF of an unchanged document without running the tools', async () => {
        await scenario({ typst: { pages: 2 } })
        const first = await RenderDocument('r', doc('a'))
        const again = await RenderDocument('r', doc('a'))
        expect(again).toMatchObject({ ok: true, cached: true, pdfPath: pdfFor('r'), pages: 2 })
        if (first?.ok && again?.ok) expect(again.renderedAt).toEqual(first.renderedAt)
        expect(await pandocRuns()).toBe(1)
    })

    it("keeps a reused PDF's missing-font notice (sc-417)", async () => {
        await scenario({ typst: { stderr: '<stdin>:3:16: warning: unknown font family: inter\n' } })
        await RenderDocument('r', doc('a'))
        expect(await RenderDocument('r', doc('a'))).toMatchObject({
            cached: true,
            notices: [
                { message: "Font “inter” isn't available, so the style's fallback was used" },
            ],
        })
    })

    it('reuses it in a later session, as when a tab is restored', async () => {
        await RenderDocument('r', null)
        initRenderService({
            cacheFolder: cache,
            templateFolder: TEMPLATES,
            debounceMs: 20,
            tool: (tool) => ({ command: process.execPath, prefixArgs: [FAKE, tool] }),
        })
        // No warnings in the sidecar is none to report, not unknown (sc-426).
        expect(await RenderDocument('r', null)).toMatchObject({
            ok: true,
            cached: true,
            notices: [],
        })
        expect(await pandocRuns()).toBe(1)
    })

    it('renders again when forced', async () => {
        await RenderDocument('r', doc('a'))
        const forced = await RenderDocument('r', doc('a'), true)
        expect(forced).toMatchObject({ ok: true })
        expect(forced).not.toHaveProperty('cached')
        expect(await pandocRuns()).toBe(2)
    })

    it.each([
        ['the markdown', () => Promise.resolve(doc('x', 'edited'))],
        [
            'the template',
            async () => {
                await writeFile(path.join(folder, 'r', 'pandoc-template.typ'), '$body$ ')
                return doc('x')
            },
        ],
        [
            'another file in the folder',
            async () => {
                await writeFile(path.join(folder, 'r', 'photo.png'), 'png')
                return doc('x')
            },
        ],
        [
            "the resume folder's fonts",
            async () => {
                await tree(folder, { '.fonts/Mine.ttf': 'font' })
                return doc('x')
            },
        ],
        [
            "the app's glue template",
            async () => {
                await writeFile(path.join(TEMPLATES, 'glue', 'resume.typ'), '// changed')
                return doc('x')
            },
        ],
        [
            'the Lua filter',
            async () => {
                await writeFile(path.join(TEMPLATES, 'two-weeks.lua'), '-- changed')
                return doc('x')
            },
        ],
    ])('renders again after %s changes', async (_, change) => {
        await RenderDocument('r', doc('x'))
        const next = await change()
        expect(await RenderDocument('r', next)).not.toHaveProperty('cached')
        expect(await pandocRuns()).toBe(2)
    })

    it('never reuses a PDF whose stamp is missing', async () => {
        await RenderDocument('r', doc('a'))
        await rm(path.join(cache, stampName('r')))
        expect(await RenderDocument('r', doc('a'))).not.toHaveProperty('cached')
    })

    it("doesn't stamp a failed render, so the last good PDF still matches its own inputs", async () => {
        await RenderDocument('r', doc('a'))
        await scenario({ typst: { exit: 1, stderr: 'error: boom' } })
        await RenderDocument('r', doc('a', 'broken'))
        expect(await RenderDocument('r', doc('a'))).toMatchObject({ ok: true, cached: true })
    })
})

describe('a call that replaces a waiting one, as each keystroke does', () => {
    afterEach(() => {
        vi.useRealTimers()
        disk.onCall = null
    })

    /** Until a call's debounce timer is set. */
    const waiting = async () => {
        while (!vi.getTimerCount()) await new Promise(setImmediate)
    }

    it('reads no files until the debounce ends, then reuses an unchanged render', async () => {
        await RenderDocument('r', doc('a'))
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        const edited = RenderDocument('r', doc('a', 'edited'))
        await waiting()
        disk.calls = 0
        // Back to the rendered text, as an undo does.
        const undone = RenderDocument('r', doc('a'))
        expect(await edited).toBeNull()
        await new Promise(setImmediate)
        expect(disk.calls).toBe(0)

        await vi.advanceTimersByTimeAsync(20)
        expect(await undone).toMatchObject({ ok: true, cached: true, pdfPath: pdfFor('r') })
        expect((await runs()).filter((r) => r.tool === 'pandoc')).toHaveLength(1)
    })

    it('renders after the debounce when the text is new', async () => {
        await RenderDocument('r', doc('a'))
        const results = await Promise.all([
            RenderDocument('r', doc('a', 'one')),
            RenderDocument('r', doc('a', 'two')),
        ])
        expect(results[0]).toBeNull()
        expect(results[1]).toMatchObject({ ok: true })
        expect(results[1]).not.toHaveProperty('cached')
    })

    it('stops reading for its stamp once it is replaced', async () => {
        await tree(path.join(folder, 'r'), { 'a.png': '', 'b.png': '', 'c.png': '' })
        await RenderDocument('r', doc('a'))
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        const edited = RenderDocument('r', doc('a', 'edited'))
        await waiting()
        const undone = RenderDocument('r', doc('a'))
        // The next call lands while the one before it is partway through the folder.
        const stamped: string[] = []
        const replacing: { call?: ReturnType<typeof RenderDocument> } = {}
        disk.onCall = (name, args) => {
            const file = path.basename(String(args[0]))
            if (name !== 'lstat' || !file.endsWith('.png')) return
            stamped.push(file)
            replacing.call ??= RenderDocument('r', doc('a'))
        }
        await vi.advanceTimersByTimeAsync(20)
        while (!replacing.call) await new Promise(setImmediate)
        expect([await edited, await undone]).toEqual([null, null])

        await vi.advanceTimersByTimeAsync(20)
        expect(await replacing.call).toMatchObject({ ok: true, cached: true })
        // The replaced check's one file, then the whole folder for the call that replaced it.
        expect(stamped).toEqual(['a.png', 'a.png', 'b.png', 'c.png'])
    })
})
