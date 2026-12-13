// The render service against a fake pandoc and typst (renderHarness.ts): debounce and
// cancel per document, the output, and each document folder's own template.
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, rm, symlink } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { RenderDocument, stopAllRenders, typstEnv } from '../../../src/main/render/renderDocument'
import { pdfPageCount } from '../../../src/main/render/pdfPages'
import { renderDraft } from '../../../src/main/ai/resumeChatChecks'
import { testDir } from '../helpers/db'
import type { RenderResult } from '../../../src/shared/render'
import {
    TEMPLATES,
    THREE_PAGES,
    folder,
    scenario,
    runs,
    doc,
    pdfFor,
    tree,
    documentFolder,
    setupRenderTests,
} from './renderHarness'

setupRenderTests()

describe('debounce and cancel', () => {
    it('collapses rapid calls for one document into one render of the last', async () => {
        const results = await Promise.all([
            RenderDocument('r', doc('a', 'one')),
            RenderDocument('r', doc('a', 'two')),
            RenderDocument('r', doc('a', 'three')),
        ])
        expect(results.slice(0, 2)).toEqual([null, null])
        expect(results[2]).toMatchObject({ ok: true })
        const pandocRuns = (await runs()).filter((r) => r.tool === 'pandoc')
        expect(pandocRuns).toHaveLength(1)
        expect(pandocRuns[0]!.stdin).toContain('three')
    })

    it('cancels a running render when a new one starts', async () => {
        await scenario({ typst: { pauseMs: 2000 } })
        const first = RenderDocument('r', doc('a', 'slow'))
        // Pandoc under load can take seconds; typst records its run before pausing.
        await vi.waitFor(
            async () => expect((await runs()).some((r) => r.tool === 'typst')).toBe(true),
            { timeout: 15_000 },
        )
        await scenario()
        const second = RenderDocument('r', doc('a', 'fast'))
        expect(await first).toBeNull()
        expect(await second).toMatchObject({ ok: true })
    })

    it('renders different documents independently', async () => {
        const [a, b] = await Promise.all([
            RenderDocument('a', doc('a')),
            RenderDocument('b', doc('b')),
        ])
        expect(a).toMatchObject({ ok: true, pdfPath: pdfFor('a') })
        expect(b).toMatchObject({ ok: true, pdfPath: pdfFor('b') })
    })

    it("keeps a copied document, with its original's id, apart from the original", async () => {
        const [a, b] = await Promise.all([
            RenderDocument('Resume', doc('same', 'original')),
            RenderDocument('Jobs/Acme', doc('same', 'tailored')),
        ])
        expect(a).toMatchObject({ ok: true, pdfPath: pdfFor('Resume') })
        expect(b).toMatchObject({ ok: true, pdfPath: pdfFor('Jobs/Acme') })
    })

    it('resolves pending renders to null when stopped', async () => {
        const pending = RenderDocument('r', doc('a'))
        stopAllRenders()
        expect(await pending).toBeNull()
    })
})

describe('output', () => {
    it('writes the PDF to the cache keyed by folder path, with its page count', async () => {
        await scenario({ typst: { pages: 2 } })
        const result = (await RenderDocument('Jobs/Acme', doc('abc-123'))) as RenderResult
        expect(result).toMatchObject({
            ok: true,
            pdfPath: pdfFor('Jobs/Acme'),
            pages: 2,
        })
        expect(existsSync(path.join(folder, 'Jobs', 'Acme.pdf'))).toBe(false)
        expect((await readdir(path.join(folder, 'Jobs', 'Acme'))).sort()).toEqual([
            'document.md',
            'pandoc-template.typ',
        ])
    })

    it('renders a document with no front matter', async () => {
        expect(await RenderDocument('Plain', '# Plain')).toMatchObject({
            ok: true,
            pdfPath: pdfFor('Plain'),
        })
    })

    it('renders the saved document when no content is given', async () => {
        await documentFolder('Saved', doc('s', 'from disk'))
        expect(await RenderDocument('Saved', null)).toMatchObject({ ok: true })
        expect((await runs())[0]!.stdin).toContain('from disk')
    })

    it("gives pandoc the document folder's own template, whatever its kind, and the filter", async () => {
        await RenderDocument('r', doc('a'))
        await RenderDocument('c', '---\nid: c\nkind: cover-letter\n---\n\nDear Sam,')
        const pandoc = (await runs()).filter((r) => r.tool === 'pandoc')
        const template = (relative: string) =>
            `--template=${path.join(folder, relative, 'pandoc-template.typ')}`
        expect(pandoc[0]!.args).toContain(template('r'))
        expect(pandoc[1]!.args).toContain(template('c'))
        expect(pandoc[0]!.args).toContain(`--lua-filter=${path.join(TEMPLATES, 'two-weeks.lua')}`)
        expect(pandoc[0]!.args).toContain(`--from=${path.join(TEMPLATES, 'markdown-lines.lua')}`)
    })

    it("passes typst no system fonts, no packages, the app's fonts and the document folder as root", async () => {
        await RenderDocument('Jobs/Acme', doc('a'))
        const typst = (await runs()).find((r) => r.tool === 'typst')!
        const noPackages = path.join(TEMPLATES, 'no-packages')
        expect(typst.args).toContain('--ignore-system-fonts')
        expect(typst.args).toContain(`--package-path=${noPackages}`)
        expect(typst.args).toContain(`--package-cache-path=${noPackages}`)
        expect(typst.args).toContain(`--root=${path.join(folder, 'Jobs', 'Acme')}`)
        expect(typst.args.filter((a) => a.startsWith('--font-path'))).toEqual([
            `--font-path=${path.join(TEMPLATES, 'fonts')}`,
        ])
    })

    it("adds the resume folder's .fonts to typst's font path when it is a real folder", async () => {
        await mkdir(path.join(folder, '.fonts'))
        await RenderDocument('r', doc('a'))
        const typst = (await runs()).find((r) => r.tool === 'typst')!
        expect(typst.args.filter((a) => a.startsWith('--font-path'))).toEqual([
            `--font-path=${path.join(TEMPLATES, 'fonts')}`,
            `--font-path=${path.join(folder, '.fonts')}`,
        ])
    })

    it("gives typst a dead proxy and none of the shell's typst settings", () => {
        process.env.TYPST_FONT_PATHS = '/fonts'
        process.env.no_proxy = '*'
        try {
            const env = typstEnv()
            expect(env.TYPST_FONT_PATHS).toBeUndefined()
            expect(env.no_proxy).toBeUndefined()
            expect(env).toMatchObject({
                HTTPS_PROXY: 'http://127.0.0.1:9',
                https_proxy: 'http://127.0.0.1:9',
            })
        } finally {
            delete process.env.TYPST_FONT_PATHS
            delete process.env.no_proxy
        }
    })
})

describe("the document's template", () => {
    const missing = {
        ok: false,
        message:
            'This document has no style.typ or pandoc-template.typ. Put one in its folder to render it.',
        line: null,
    }

    /** `r` with a style.typ in place of its full template. */
    async function useStyle(style = '#let resume(body) = body') {
        await rm(path.join(folder, 'r', 'pandoc-template.typ'))
        await tree(folder, { 'r/style.typ': style })
    }

    it("renders a style.typ through the app's glue for the document's kind", async () => {
        await useStyle()
        await RenderDocument('r', doc('a'))
        await RenderDocument('r', '---\nid: c\nkind: cover-letter\n---\n\nDear Sam,')
        const pandoc = (await runs()).filter((r) => r.tool === 'pandoc')
        expect(pandoc[0]!.args).toContain(
            `--template=${path.join(TEMPLATES, 'glue', 'resume.typ')}`,
        )
        expect(pandoc[1]!.args).toContain(
            `--template=${path.join(TEMPLATES, 'glue', 'cover-letter.typ')}`,
        )
    })

    it('fails a folder with both a style and a full template', async () => {
        await tree(folder, { 'r/style.typ': '' })
        expect(await RenderDocument('r', doc('a'))).toMatchObject({
            ok: false,
            message:
                'This document has both style.typ and pandoc-template.typ. Remove one to render it.',
        })
        expect(await runs()).toEqual([])
    })

    it("doesn't read a style as a pandoc template", async () => {
        await useStyle('// $../../secret()$')
        expect(await RenderDocument('r', doc('a'))).toMatchObject({ ok: true })
    })

    it('refuses a style that is too large', async () => {
        await useStyle('x'.repeat(256 * 1024 + 1))
        expect(await RenderDocument('r', doc('a'))).toMatchObject({
            ok: false,
            message: 'style.typ is too large',
        })
    })

    it('reports a typst error in style.typ by its file and line', async () => {
        await useStyle()
        await scenario({
            typst: { exit: 1, stderr: 'style.typ:3:2: error: unknown variable: foo\n' },
        })
        expect(await RenderDocument('r', doc('a'))).toMatchObject({
            ok: false,
            message: 'style.typ, line 3: unknown variable: foo',
            line: null,
            styleLine: 3,
        })
    })

    it('gives no style line for an error in another file of the folder', async () => {
        await useStyle()
        await scenario({
            typst: { exit: 1, stderr: 'parts/extra.typ:2:1: error: unknown variable: foo\n' },
        })
        expect(await RenderDocument('r', doc('a'))).toMatchObject({
            ok: false,
            message: 'parts/extra.typ, line 2: unknown variable: foo',
            styleLine: null,
        })
    })

    it.each([
        ['unresolved import', 1, 30, "style.typ doesn't define entry"],
        ['unexpected argument: margin', 3, 3, 'style.typ: unexpected argument: margin'],
    ])(
        'reports %s on the glue as the style breaking its contract',
        async (error, l, c, message) => {
            await useStyle()
            await scenario({
                pandoc: {
                    stdout: '#import "/style.typ": resume, entry\n#show: resume.with(\n  margin: 1in,\n)\n\nhi\n',
                },
                typst: { exit: 1, stderr: `<stdin>:${l}:${c}: error: ${error}\n` },
            })
            expect(await RenderDocument('r', doc('a'))).toMatchObject({
                ok: false,
                message,
                line: null,
            })
        },
    )

    describe('settings the style declares (sc-320)', () => {
        const SCHEMA = JSON.stringify({
            gap: { type: 'length', unit: 'in', max: { length: 72 } },
            face: { type: 'font' },
        })
        const typstRuns = async () => (await runs()).filter((r) => r.tool === 'typst')
        const evalRuns = async () => (await runs()).filter((r) => r.tool === 'eval')

        it('hands set values to typst as JSON data, never in the source', async () => {
            await useStyle()
            await scenario({ eval: { stdout: SCHEMA } })
            const face = 'Inter") #panic("x'
            expect(
                await RenderDocument('r', `---\nid: a\ngap: 0.5in\nface: '${face}'\n---\n\nhi\n`),
            ).toMatchObject({ ok: true })
            const [typst] = await typstRuns()
            const at = typst!.args.indexOf('--input')
            expect(JSON.parse(typst!.args[at + 1]!.replace(/^tw-settings=/, ''))).toEqual({
                gap: { length: 36 },
                face,
            })
            expect(typst!.args.indexOf('-')).toBeGreaterThan(at)
        })

        it('reads the settings under the render sandbox, in the folder', async () => {
            await useStyle()
            await RenderDocument('r', doc('a'))
            const [read] = await evalRuns()
            expect(read!.args).toEqual(
                expect.arrayContaining([
                    '--ignore-system-fonts',
                    `--root=${path.join(folder, 'r')}`,
                    `--package-path=${path.join(TEMPLATES, 'no-packages')}`,
                    '--in',
                    '-',
                ]),
            )
            expect(read!.stdin).toContain('#import "/style.typ" as tw-style')
        })

        it('passes no input when nothing declared is set', async () => {
            await useStyle()
            await scenario({ eval: { stdout: SCHEMA } })
            await RenderDocument('r', doc('a'))
            expect((await typstRuns())[0]!.args).not.toContain('--input')
        })

        it('fails a bad value on its front matter line without running pandoc', async () => {
            await useStyle()
            await scenario({ eval: { stdout: SCHEMA } })
            expect(await RenderDocument('r', '---\nid: a\ngap: 3in\n---\n\nhi\n')).toMatchObject({
                ok: false,
                message: 'gap must be a length up to 1in, like 1in, not "3in"',
                line: 3,
            })
            expect((await runs()).filter((r) => r.tool === 'pandoc')).toEqual([])
        })

        it('reads the settings once per style file stamp', async () => {
            await useStyle()
            await RenderDocument('r', doc('a', 'one'))
            await RenderDocument('r', doc('a', 'two'))
            expect(await evalRuns()).toHaveLength(1)
            await tree(folder, { 'r/style.typ': '#let resume(body) = body // edited' })
            await RenderDocument('r', doc('a', 'three'))
            expect(await evalRuns()).toHaveLength(2)
        })

        it('still renders when the settings read fails, so typst reports the error', async () => {
            await useStyle()
            await scenario({ eval: { exit: 1, stderr: 'style.typ:1:2: error: oops\n' } })
            expect(await RenderDocument('r', doc('a'))).toMatchObject({ ok: true })
            expect(await typstRuns()).toHaveLength(1)
        })

        it("doesn't read settings for a full template", async () => {
            await RenderDocument('r', doc('a'))
            expect(await evalRuns()).toEqual([])
        })

        it('reads the settings again when another file in the folder changes', async () => {
            await useStyle()
            await RenderDocument('r', doc('a', 'one'))
            await tree(folder, { 'r/parts.typ': '#let gap = 1pt' })
            await RenderDocument('r', doc('a', 'two'))
            expect(await evalRuns()).toHaveLength(2)
        })

        describe("a full template's saved settings (sc-324)", () => {
            it('hands set values to typst as JSON data, checked like a style', async () => {
                await tree(folder, { 'r/template-settings.json': SCHEMA })
                expect(
                    await RenderDocument('r', '---\nid: a\ngap: 0.5in\n---\n\nhi\n'),
                ).toMatchObject({ ok: true })
                const [typst] = await typstRuns()
                expect(typst!.args).toContain('tw-settings={"gap":{"length":36}}')
                expect(await evalRuns()).toEqual([])
                expect(
                    await RenderDocument('r', '---\nid: a\ngap: 3in\n---\n\nhi\n'),
                ).toMatchObject({ ok: false, line: 3 })
            })

            it('fails a render when the file is broken', async () => {
                await tree(folder, { 'r/template-settings.json': '{ nope' })
                expect(await RenderDocument('r', doc('a'))).toMatchObject({
                    ok: false,
                    message: "template-settings.json isn't valid JSON",
                })
                expect(await typstRuns()).toEqual([])
            })
        })
    })

    it('fails a folder without its template, without running pandoc', async () => {
        await rm(path.join(folder, 'r', 'pandoc-template.typ'))
        expect(await RenderDocument('r', doc('a'))).toMatchObject(missing)
        expect(await runs()).toEqual([])
    })

    it("fails a document whose folder is gone, as when it's deleted while open", async () => {
        await rm(path.join(folder, 'r'), { recursive: true })
        expect(await RenderDocument('r', doc('a'))).toMatchObject({
            ok: false,
            message: "This document's folder is gone; save it to render it",
        })
        expect(await runs()).toEqual([])
    })

    it('refuses a template that includes another file', async () => {
        await documentFolder('r', doc('a'), '$../../secret()$\n$body$')
        expect(await RenderDocument('r', doc('a'))).toMatchObject({
            ok: false,
            message: "pandoc-template.typ includes another file, which an advanced style can't do",
        })
        expect(await runs()).toEqual([])
    })

    it('refuses a template that is too large', async () => {
        await documentFolder('r', doc('a'), 'x'.repeat(256 * 1024 + 1))
        expect(await RenderDocument('r', doc('a'))).toMatchObject({
            ok: false,
            message: 'pandoc-template.typ is too large',
        })
    })

    // Windows makes file symlinks only in developer mode.
    it.skipIf(process.platform === 'win32')('treats a symlinked template as missing', async () => {
        const dir = path.join(testDir(), 'outside')
        await rm(dir, { recursive: true, force: true })
        await tree(dir, { 'pandoc-template.typ': '$body$' })
        await rm(path.join(folder, 'r', 'pandoc-template.typ'))
        await symlink(
            path.join(dir, 'pandoc-template.typ'),
            path.join(folder, 'r', 'pandoc-template.typ'),
        )
        expect(await RenderDocument('r', doc('a'))).toMatchObject(missing)
        expect(await runs()).toEqual([])
    })

    it('ignores a leftover `layout` key', async () => {
        const withLayout = '---\nid: a\nlayout: sans\n---\n\nhi\n'
        expect(await RenderDocument('r', withLayout)).toMatchObject({ ok: true })
    })

    it('reads the page count of a real typst PDF', async () => {
        expect(pdfPageCount(await readFile(THREE_PAGES))).toBe(3)
        expect(pdfPageCount(Buffer.from('not a pdf'))).toBeNull()
    })
})

// The resume chat's check renders its unsaved draft from a copy of the folder.
describe('renderDraft', () => {
    const style = { name: 'pandoc-template.typ' as const, text: '$body$ draft' }

    it('renders the draft text and reports its pages and size, leaving the folder as it was', async () => {
        await scenario({ typst: { pages: 2 } })
        const result = await renderDraft('Resume', { text: doc('x', 'Draft body'), style })
        expect(result).toMatchObject({ ok: true, pages: 2 })
        expect((result as { bytes: number }).bytes).toBeGreaterThan(0)
        expect((await runs()).find((r) => r.tool === 'pandoc')!.stdin).toContain('Draft body')
        expect(await readFile(path.join(folder, 'Resume', 'document.md'), 'utf8')).toBe(doc('x'))
        expect(await readFile(path.join(folder, 'Resume', 'pandoc-template.typ'), 'utf8')).toBe(
            '$body$',
        )
    })

    it("gives a failed render's message", async () => {
        await scenario({ typst: { exit: 1, stderr: 'error: unknown variable: columns' } })
        const result = await renderDraft('Resume', { text: doc('x'), style })
        expect(result).toMatchObject({ ok: false })
        expect((result as { message: string }).message).toContain('unknown variable: columns')
    })

    it('is null for a path that is not a document', async () => {
        expect(await renderDraft('Nowhere', { text: doc('x'), style: null })).toBeNull()
    })
})
