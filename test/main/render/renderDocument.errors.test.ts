// The render service against a fake pandoc and typst (renderHarness.ts): reading a
// rendered PDF, readable errors with a markdown line, previews and the cache sweep.
import { mkdir, readdir, readFile, utimes, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { saveResumeFolders } from '../../../src/main/documents/resumeFolders'
import {
    initRenderService,
    markdownLine,
    missingFonts,
    ReadRenderedPdf,
    RenderDocument,
    SweepRenderCache,
    TemplatePreview,
} from '../../../src/main/render/renderDocument'
import { testDir } from '../helpers/db'
import type { RenderResult } from '../../../src/shared/render'
import {
    FAKE,
    TEMPLATES,
    folder,
    cache,
    scenario,
    runs,
    doc,
    pdfName,
    pdfFor,
    stampName,
    documentFolder,
    setupRenderTests,
} from './renderHarness'

setupRenderTests()

describe('reading a rendered PDF', () => {
    it('reads back the PDF a render returned', async () => {
        const result = (await RenderDocument('a', doc('abc-123'))) as RenderResult & { ok: true }
        const bytes = await ReadRenderedPdf(result.pdfPath)
        expect(Buffer.from(bytes)).toEqual(await readFile(result.pdfPath))
    })

    it.each([
        ['outside the cache', () => path.join(folder, 'a.pdf')],
        ['through ..', () => path.join(cache, '..', 'resumes', 'a.pdf')],
        ['not a PDF', () => path.join(cache, 'abc-123.txt')],
        ['a temp file', () => path.join(cache, '.abc-123.1234.pdf')],
        ['relative', () => 'abc-123.pdf'],
    ])('refuses a path %s', async (_, pdfPath) => {
        await expect(ReadRenderedPdf(pdfPath())).rejects.toThrow('not a rendered PDF')
    })

    it('says when the PDF is gone', async () => {
        await expect(ReadRenderedPdf(path.join(cache, 'gone.pdf'))).rejects.toThrow(
            'The rendered PDF is missing; render again',
        )
    })
})

describe('errors', () => {
    it('reports a typst error with the markdown line it came from', async () => {
        await scenario({
            pandoc: {
                stdout: '#set page()\n\n// tw-line:6-6\nline two\n\n// tw-line:8-10\n#foo(\n\n// tw-end\n',
            },
            typst: { exit: 1, stderr: '/tmp/x/<stdin>:7:4: error: unclosed delimiter\n' },
        })
        const source = doc('a', 'line two\n\n```{=typst}\n#foo(\n```')
        expect(await RenderDocument('r', source)).toMatchObject({
            ok: false,
            message: 'unclosed delimiter',
            line: 9,
            styleLine: null,
        })
    })

    it('traces a typst error to the full template line with the same text (sc-318)', async () => {
        await documentFolder('r', doc('a'), '#set page()\n#set text(size: oops)\n$body$\n')
        await scenario({
            pandoc: { stdout: '#set page()\n#set text(size: oops)\nhi\n' },
            typst: { exit: 1, stderr: '<stdin>:2:16: error: unknown variable: oops\n' },
        })
        expect(await RenderDocument('r', doc('a'))).toMatchObject({
            ok: false,
            message: 'unknown variable: oops',
            line: null,
            styleLine: 2,
        })
    })

    it('reports a pandoc error as written', async () => {
        await scenario({ pandoc: { exit: 64, stderr: 'Unknown extension\n' } })
        expect(await RenderDocument('r', doc('a'))).toMatchObject({
            ok: false,
            message: 'pandoc: Unknown extension',
            line: null,
        })
    })

    it('reports a template setting error with its front matter line', async () => {
        await scenario({
            pandoc: {
                exit: 83,
                stderr: 'Error running filter two-weeks.lua:\ntwo-weeks[paper]: paper must be letter or a4, not "legal"\nstack traceback:\n',
            },
        })
        expect(
            await RenderDocument('r', '---\nid: a\nname: Jane\npaper: legal\n---\n\nhi'),
        ).toMatchObject({ ok: false, message: 'paper must be letter or a4, not "legal"', line: 4 })
    })

    it('reports broken front matter with its line, without running pandoc', async () => {
        const result = await RenderDocument('r', '---\nid: a\ntitle: [bad\n---\n')
        expect(result).toMatchObject({ ok: false, line: 3 })
        if (result && !result.ok) expect(result.message).toMatch(/^Settings block at the top: /)
        expect(await runs()).toEqual([])
    })

    it('keeps the last good PDF when a render fails', async () => {
        await scenario({ typst: { pages: 2 } })
        const good = await RenderDocument('r', doc('a'))
        const before = await readFile(pdfFor('r'))
        await scenario({ typst: { exit: 1, stderr: 'error: boom' } })
        const failed = await RenderDocument('r', doc('a', 'broken'))
        expect(failed).toMatchObject({
            ok: false,
            lastGood: { pdfPath: pdfFor('r'), pages: 2 },
        })
        if (good?.ok && failed && !failed.ok)
            expect(failed.lastGood?.renderedAt).toEqual(good.renderedAt)
        expect(await readFile(pdfFor('r'))).toEqual(before)
    })

    it('keeps the last good PDF when the front matter breaks', async () => {
        await RenderDocument('r', doc('a'))
        const failed = await RenderDocument('r', '---\nid: a\ntitle: [bad\n---\n')
        expect(failed).toMatchObject({
            ok: false,
            lastGood: { pdfPath: pdfFor('r') },
        })
    })

    it('finds a PDF an earlier session left in the cache', async () => {
        await RenderDocument('r', doc('a'))
        // A fresh service has no memory of it.
        initRenderService({
            cacheFolder: cache,
            templateFolder: TEMPLATES,
            debounceMs: 20,
            tool: (tool) => ({ command: process.execPath, prefixArgs: [FAKE, tool] }),
        })
        await scenario({ typst: { exit: 1, stderr: 'error: boom' } })
        const failed = await RenderDocument('r', doc('a', 'edited'))
        expect(failed).toMatchObject({
            ok: false,
            lastGood: { pdfPath: pdfFor('r') },
        })
    })

    it('leaves no temp files in the cache', async () => {
        await RenderDocument('r', doc('a'))
        await scenario({ typst: { exit: 1, stderr: 'error: boom' } })
        await RenderDocument('r', doc('a', 'edited'))
        expect((await readdir(cache)).sort()).toEqual([pdfName('r'), stampName('r')].sort())
    })
})

describe('a tool that fails or misbehaves', () => {
    /** The harness's service with other limits or tools. */
    const restart = (opts: Partial<Parameters<typeof initRenderService>[0]>) =>
        initRenderService({
            cacheFolder: cache,
            templateFolder: TEMPLATES,
            debounceMs: 20,
            tool: (tool) => ({ command: process.execPath, prefixArgs: [FAKE, tool] }),
            ...opts,
        })

    it.each([
        [
            'pandoc with nothing on stderr',
            { pandoc: { exit: 1 } },
            'pandoc failed without a message',
        ],
        [
            'pandoc with only blank stderr',
            { pandoc: { exit: 1, stderr: ' \n\n' } },
            'pandoc failed without a message',
        ],
        ['typst with nothing on stderr', { typst: { exit: 1 } }, 'typst failed without a message'],
        [
            'typst with an error line among others',
            { typst: { exit: 1, stderr: 'compiling\n  Fatal ERROR: out of memory  \nbye\n' } },
            'Fatal ERROR: out of memory',
        ],
        [
            'typst with no error line',
            { typst: { exit: 1, stderr: '\n  killed by the OS\n' } },
            'killed by the OS',
        ],
    ])('says why for %s', async (_, steps, message) => {
        await scenario(steps)
        expect(await RenderDocument('r', doc('a'))).toMatchObject({
            ok: false,
            message,
            line: null,
        })
    })

    it('cuts a long message to 2000 characters', async () => {
        await scenario({ pandoc: { exit: 1, stderr: 'x'.repeat(3000) } })
        const result = await RenderDocument('r', doc('a'))
        expect(result).toMatchObject({ ok: false, message: `pandoc: ${'x'.repeat(1992)}` })
    })

    it('stops pandoc when it runs too long, keeping the last good PDF', async () => {
        await RenderDocument('r', doc('a'))
        restart({ timeoutMs: 500 })
        await scenario({ pandoc: { pauseMs: 30_000 } })
        const before = (await runs()).length
        expect(await RenderDocument('r', doc('a', 'edited'))).toMatchObject({
            ok: false,
            message: "pandoc didn't finish within 0.5 seconds",
            lastGood: { pdfPath: pdfFor('r') },
        })
        expect((await runs()).slice(before).map((r) => r.tool)).toEqual(['pandoc'])
    })

    it('stops typst when it runs too long', async () => {
        // Long enough for the fake pandoc to start and finish under load.
        restart({ timeoutMs: 3000 })
        await scenario({ typst: { pauseMs: 30_000 } })
        expect(await RenderDocument('r', doc('a'))).toMatchObject({
            ok: false,
            message: "typst didn't finish within 3 seconds",
            lastGood: null,
        })
    })

    it('stops a tool that prints more than the limit, and takes exactly the limit', async () => {
        restart({ maxOutputBytes: 1024 * 1024 })
        await scenario({ pandoc: { stdout: 'x'.repeat(1024 * 1024) } })
        expect(await RenderDocument('r', doc('a'))).toMatchObject({ ok: true })
        expect((await runs()).find((r) => r.tool === 'typst')!.stdin).toHaveLength(1024 * 1024)

        await scenario({ pandoc: { stdout: 'x'.repeat(1024 * 1024 + 1) } })
        expect(await RenderDocument('r', doc('a', 'edited'))).toMatchObject({
            ok: false,
            message: 'pandoc printed more than 1 MB, so it was stopped',
            lastGood: { pdfPath: pdfFor('r') },
        })
    })

    it('says which tool is missing', async () => {
        const missing = path.join(testDir(), 'no-such-pandoc')
        restart({ tool: () => ({ command: missing, prefixArgs: [] }) })
        await expect(RenderDocument('r', doc('a'))).rejects.toThrow(`${missing} was not found`)
    })
})

describe('template previews', () => {
    it('renders the saved document, then reuses it', async () => {
        await documentFolder('T', doc('t', 'saved'))
        const first = await TemplatePreview('T')
        expect(first).toMatchObject({ pdfPath: pdfFor('T') })
        expect(await TemplatePreview('T')).toEqual(first)
        const pandoc = (await runs()).filter((r) => r.tool === 'pandoc')
        expect(pandoc).toHaveLength(1)
        expect(pandoc[0]!.stdin).toContain('saved')
    })

    it('shares one render between overlapping calls', async () => {
        await documentFolder('T', doc('t'))
        const [a, b] = await Promise.all([TemplatePreview('T'), TemplatePreview('T')])
        expect(a).toEqual(b)
        expect((await runs()).filter((r) => r.tool === 'pandoc')).toHaveLength(1)
    })

    it('is null when the render fails', async () => {
        await scenario({ typst: { exit: 1, stderr: 'error: boom' } })
        expect(await TemplatePreview('r')).toBeNull()
    })

    it("gives what the cache holds rather than cancel the editor's render", async () => {
        await RenderDocument('r', doc('a'))
        const editing = RenderDocument('r', doc('a', 'typing'))
        expect(await TemplatePreview('r')).toMatchObject({ pdfPath: pdfFor('r') })
        expect(await editing).toMatchObject({ ok: true })
    })
})

describe('markdownLine', () => {
    const markdown = 'front\n\nSome prose\nwrapped\n\n```{=typst}\n#x\n#bad(\n#x\n```\n'
    const typst = [
        '#set page()',
        '// tw-line:3-4',
        'Some prose wrapped',
        '',
        '// tw-line:6-10',
        '#x',
        '#bad(',
        '#x',
        '',
        '// tw-end',
        '#footer()',
    ]

    it("finds a raw typst line by its text within its block's lines", () => {
        expect(markdownLine(markdown, typst, 7)).toBe(8)
    })

    it("gives a block's first line for converted prose and for text repeated in the block", () => {
        expect(markdownLine(markdown, typst, 3)).toBe(3)
        expect(markdownLine(markdown, typst, 6)).toBe(6)
    })

    it('gives null for template lines before or after the body, and no line', () => {
        expect(markdownLine(markdown, typst, 1)).toBeNull()
        expect(markdownLine(markdown, typst, 11)).toBeNull()
        expect(markdownLine(markdown, typst, null)).toBeNull()
    })
})

describe('missingFonts', () => {
    const STDERR = 'warning: unknown font family: garamond premier\n'

    it('names a family a font setting the style declares picked, with its line (sc-426)', () => {
        const markdown = '---\nid: a\nbody-font: Garamond Premier\n---\n\nhi\n'
        expect(
            missingFonts(STDERR, markdown, { 'body-font': 'Garamond Premier' }, [
                'font',
                'body-font',
            ]),
        ).toEqual([
            {
                message:
                    "Font “Garamond Premier” isn't available, so the style's fallback was used",
                line: 3,
                font: 'Garamond Premier',
            },
        ])
    })

    it("gives typst's lowercase name and no line for a family no front matter key set", () => {
        expect(missingFonts(STDERR, 'hi', {}, ['font'])).toMatchObject([
            { line: null, font: 'garamond premier' },
        ])
    })
})

describe('cache sweep', () => {
    async function cached(...names: string[]) {
        await mkdir(cache, { recursive: true })
        for (const name of names) await writeFile(path.join(cache, name), 'pdf')
    }

    it('removes PDFs no document folder keys to and keeps the rest', async () => {
        await documentFolder('Kept', doc('kept'))
        await documentFolder('Jobs/Plain', '# No id')
        await writeFile(path.join(folder, 'loose.md'), doc('loose'))
        await RenderDocument('Jobs/Plain', null)
        await cached(pdfName('Kept'), pdfName('Deleted'), pdfName('loose.md'))

        expect(await SweepRenderCache()).toBe(2)
        expect((await readdir(cache)).sort()).toEqual(
            [pdfName('Kept'), pdfName('Jobs/Plain'), stampName('Jobs/Plain')].sort(),
        )
    })

    it('removes a stamp with its PDF', async () => {
        await cached(pdfName('Deleted'), stampName('Deleted'), stampName('Kept'))
        await documentFolder('Kept', doc('kept'))

        expect(await SweepRenderCache()).toBe(1)
        expect(await readdir(cache)).toEqual([stampName('Kept')])
    })

    it('removes temp files a crash left, but not fresh ones', async () => {
        await cached('.old.1234.pdf', '.new.5678.pdf')
        const hourAgo = new Date(Date.now() - 60 * 60_000)
        await utimes(path.join(cache, '.old.1234.pdf'), hourAgo, hourAgo)

        expect(await SweepRenderCache()).toBe(1)
        expect(await readdir(cache)).toEqual(['.new.5678.pdf'])
    })

    it("keeps everything when the resume folder can't be listed", async () => {
        await cached('a.pdf')
        // A file where the folder should be, like a drive that went away.
        const blocked = path.join(testDir(), 'not-a-folder')
        await writeFile(blocked, '')
        await saveResumeFolders(path.join(blocked, 'resumes'), [])

        await expect(SweepRenderCache()).rejects.toThrow()
        expect(await readdir(cache)).toEqual(['a.pdf'])
    })

    it('does nothing before anything was rendered', async () => {
        expect(await SweepRenderCache()).toBe(0)
    })
})
