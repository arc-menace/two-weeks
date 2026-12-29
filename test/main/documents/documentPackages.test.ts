// Sharing templates (sc-302, sc-316): export of a document folder, and import's
// checks, preview and install. pandoc and typst are the fake from renderHarness.ts.
import { existsSync } from 'node:fs'
import { lstat, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { strToU8, unzipSync, zipSync, type Zippable } from 'fflate'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ReadDocument } from '../../../src/main/documents/documentFiles'
import { initDocumentStore } from '../../../src/main/documents/documentStoreState'
import type { PickSavePath } from '../../../src/main/handlers/shared'
import {
    DiscardDocumentImport,
    ExportDocument,
    ExportDocumentAs,
    ExportLicensedFonts,
    initDocumentPackages,
    InstallDocumentPackage,
    OpenDocumentPackage,
    readPackage,
    templateFonts,
} from '../../../src/main/documents/documentPackages'
import {
    initRenderService,
    RenderDocument,
    stopAllRenders,
} from '../../../src/main/render/renderDocument'
import { parseFrontMatter } from '../../../src/shared/documents'
import { setupTestDb, testDir } from '../helpers/db'
import { recordUsage } from '../helpers/usage'
import { makeUser } from '../helpers/factories'
import { EULA, fakeFont } from '../helpers/fonts'

const FAKE = fileURLToPath(new URL('../render/fixtures/fakeRender.mjs', import.meta.url))
const MINE_TYP = '#set text(font: ("Mine Serif", "Libertinus Serif"))\n$body$\n'

setupTestDb()

let templates: string
let folder: string
let staging: string
let zipFile: string
let recordFile: string
let scenarioFile: string

async function tree(root: string, files: Record<string, string | Buffer>) {
    for (const [relative, text] of Object.entries(files)) {
        await mkdir(path.dirname(path.join(root, relative)), { recursive: true })
        await writeFile(path.join(root, relative), text)
    }
}

/** Writes a package to `zipFile`; text values are encoded. */
async function pack(files: Record<string, string | Uint8Array>) {
    const zippable: Zippable = {}
    for (const [name, value] of Object.entries(files))
        zippable[name] = typeof value === 'string' ? strToU8(value) : value
    await writeFile(zipFile, zipSync(zippable))
}

const validPackage = {
    'document.md': '---\nkind: resume\ntemplate-name: Modern\nname: Your Name\n---\n\nhi\n',
    'pandoc-template.typ': '$body$\n',
}

async function pandocRuns() {
    const text = existsSync(recordFile) ? await readFile(recordFile, 'utf8') : ''
    return text
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as { tool: string; args: string[] })
}

beforeEach(async () => {
    templates = path.join(testDir(), 'templates')
    folder = path.join(testDir(), 'resumes')
    staging = path.join(testDir(), 'template-imports')
    zipFile = path.join(testDir(), 'Shared Look.zip')
    recordFile = path.join(testDir(), 'record.jsonl')
    scenarioFile = path.join(testDir(), 'scenario.json')
    for (const dir of [templates, folder, path.join(testDir(), 'render-cache')])
        await rm(dir, { recursive: true, force: true })
    await rm(recordFile, { force: true })
    await tree(templates, { 'fonts/SourceSans3-Regular.ttf': '' })
    await mkdir(folder, { recursive: true })
    await writeFile(scenarioFile, JSON.stringify({ record: recordFile }))
    process.env.FAKE_RENDER_SCENARIO = scenarioFile
    initDocumentStore({
        defaultFolder: folder,
        startersFolder: path.resolve('typst-templates/starters'),
        trash: () => Promise.resolve(),
    })
    initRenderService({
        cacheFolder: path.join(testDir(), 'render-cache'),
        templateFolder: templates,
        debounceMs: 0,
        tool: (tool) => ({ command: process.execPath, prefixArgs: [FAKE, tool] }),
    })
    await initDocumentPackages({ stagingFolder: staging })
    await makeUser({ firstName: 'Jane', lastName: 'Doe', phone: '555-0199' })
})

afterEach(() => stopAllRenders())

describe('templateFonts', () => {
    it('reads the families a template sets, as keys', () => {
        expect([...templateFonts(MINE_TYP)]).toEqual(['mineserif', 'libertinusserif'])
        expect([...templateFonts('#set text(font: "Source Sans 3")')]).toEqual(['sourcesans3'])
        expect([...templateFonts('$body$')]).toEqual([])
    })
})

describe('import checks', () => {
    it.each([
        ['a path out of the template', { '../document.md': 'x' }, 'path outside the template'],
        ['an absolute path', { '/document.md': 'x' }, 'path outside the template'],
        ['a Lua filter', { 'filter.lua': 'x' }, "Templates can't include Lua filters: filter.lua"],
        ['an unknown file', { 'run.sh': 'x' }, "run.sh isn't a file a template can hold"],
        ['a font outside fonts/', { 'x.ttf': 'x' }, "x.ttf isn't a file a template can hold"],
        ['an image under fonts/', { 'fonts/x.png': 'x' }, "fonts/x.png isn't a file a template"],
        ['a hidden image', { 'img/.x.png': 'x' }, "img/.x.png isn't a file a template can hold"],
        [
            'an oversized image',
            { 'logo.png': 'x'.repeat(5 * 1024 * 1024 + 1) },
            'logo.png is too large',
        ],
        [
            'a pandoc partial',
            { 'pandoc-template.typ': '$../../secret()$\n$body$' },
            "pandoc-template.typ includes another file, which an advanced style can't do",
        ],
        [
            'an oversized file',
            { 'pandoc-template.typ': 'x'.repeat(300 * 1024) },
            'pandoc-template.typ is too large',
        ],
        ['no document', { 'document.md': undefined }, 'The package has no document.md'],
        [
            'no template',
            { 'pandoc-template.typ': undefined },
            'The package has no style.typ or pandoc-template.typ',
        ],
        [
            'both a style and a template',
            { 'style.typ': '#let resume(body) = body' },
            'The package has both style.typ and pandoc-template.typ',
        ],
        [
            'an oversized style',
            { 'pandoc-template.typ': undefined, 'style.typ': 'x'.repeat(300 * 1024) },
            'style.typ is too large',
        ],
        [
            'broken front matter',
            { 'document.md': '---\nname: [bad\n---\n' },
            'document.md has a broken settings block',
        ],
    ])('refuses %s', async (_, changes, message) => {
        const files: Record<string, string> = { ...validPackage }
        for (const [name, value] of Object.entries(changes as Record<string, string | undefined>))
            if (value === undefined) delete files[name]
            else files[name] = value
        await pack(files)
        await expect(OpenDocumentPackage(zipFile)).rejects.toThrow(message)
        expect(await readdir(folder)).toEqual([])
    })

    describe('an entry that inflates past what the zip claims (sc-522)', () => {
        /** Rewrites every entry's claimed size, in its local and central headers, to 1 byte. */
        function claimTiny(zip: Uint8Array) {
            const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength)
            for (let i = 0; i + 4 <= zip.length; i++) {
                const sig = view.getUint32(i, true)
                if (sig === 0x04034b50) view.setUint32(i + 22, 1, true)
                else if (sig === 0x02014b50) view.setUint32(i + 24, 1, true)
            }
            return zip
        }

        async function packLying(files: Record<string, Uint8Array>) {
            const zip = zipSync({
                'document.md': strToU8(validPackage['document.md']),
                'pandoc-template.typ': strToU8(validPackage['pandoc-template.typ']),
                ...files,
            })
            await writeFile(zipFile, claimTiny(zip))
        }

        it('refuses it as too large', async () => {
            // 64 MB of zeros deflates to ~64 KB, under the 20 MB zip limit.
            await packLying({ 'logo.png': new Uint8Array(64 * 1024 * 1024) })
            await expect(OpenDocumentPackage(zipFile)).rejects.toThrow('logo.png is too large')
            expect(await readdir(folder)).toEqual([])
        })

        it('refuses entries each under their limit but over the total together', async () => {
            const font = new Uint8Array(10 * 1024 * 1024 - 1)
            await packLying(
                Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`fonts/f${n}.ttf`, font])),
            )
            await expect(OpenDocumentPackage(zipFile)).rejects.toThrow('The package is too large')
        })

        it('still takes a package whose real sizes are within limits', async () => {
            await packLying({ 'logo.png': strToU8('png') })
            expect(await OpenDocumentPackage(zipFile)).toMatchObject({ kind: 'resume' })
        })
    })

    it('refuses a file that is not a zip', async () => {
        await writeFile(zipFile, 'not a zip')
        await expect(OpenDocumentPackage(zipFile)).rejects.toThrow("That file isn't a zip")
    })

    it('refuses a zip over 20 MB before reading it', async () => {
        await writeFile(zipFile, Buffer.alloc(21 * 1024 * 1024))
        await expect(OpenDocumentPackage(zipFile)).rejects.toThrow('The package is too large')
    })

    it('writes a symlink entry as a plain file', async () => {
        const link: Zippable = {
            ...Object.fromEntries(Object.entries(validPackage).map(([k, v]) => [k, strToU8(v)])),
            'fonts/link.ttf': [strToU8('/etc/passwd'), { os: 3, attrs: 0o120777 << 16 }],
        }
        await writeFile(zipFile, zipSync(link))
        const opened = await OpenDocumentPackage(zipFile)
        const info = await lstat(path.join(staging, opened.token, 'fonts', 'link.ttf'))
        expect(info.isFile()).toBe(true)
    })

    it('takes a zipped folder, ignoring macOS extras', async () => {
        await pack({
            'Modern/document.md': validPackage['document.md'],
            'Modern/pandoc-template.typ': '$body$',
            'Modern/.DS_Store': 'x',
            '__MACOSX/Modern/._document.md': 'x',
        })
        expect(await OpenDocumentPackage(zipFile)).toMatchObject({ name: 'Modern', kind: 'resume' })
    })
})

describe('preview and install', () => {
    it("shows the package's name, kind, fonts and a preview, installing nothing", async () => {
        await pack({ ...validPackage, 'fonts/Mine.ttf': 'font', 'fonts/OFL.txt': 'license' })
        const opened = await OpenDocumentPackage(zipFile)
        expect(opened).toMatchObject({
            name: 'Modern',
            kind: 'resume',
            fonts: ['Mine.ttf'],
            preview: { ok: true },
        })
        // Skips the font list import reads first, for fonts it can copy from this computer.
        const runs = (await pandocRuns()).filter((r) => r.tool !== 'fonts')
        expect(runs[0]!.args).toContain(
            `--template=${path.join(staging, opened.token, 'pandoc-template.typ')}`,
        )
        expect(runs[1]!.args).toContain(`--font-path=${path.join(staging, opened.token, 'fonts')}`)
        expect(await readdir(folder)).toEqual([])
    })

    describe('a font the package uses but leaves out (sc-417)', () => {
        const usesCalibri = {
            ...validPackage,
            'document.md': validPackage['document.md'].replace('\nname:', '\nfont: Calibri\nname:'),
        }
        let installed: string

        beforeEach(async () => {
            installed = path.join(testDir(), 'system-fonts', 'calibri.ttf')
            await tree(path.dirname(installed), { 'calibri.ttf': fakeFont('Calibri', EULA) })
            const listing = `Calibri\n  └ ${installed}\n      Style: Normal, Weight: 400, Stretch: 100%\n`
            await writeFile(
                scenarioFile,
                JSON.stringify({ record: recordFile, fonts: { stdout: listing } }),
            )
        })

        it("is copied from this computer's installed fonts for the preview", async () => {
            await pack(usesCalibri)
            const opened = await OpenDocumentPackage(zipFile)
            expect(opened).toMatchObject({ fonts: [], localFonts: ['Calibri'] })
            expect(await readdir(path.join(staging, opened.token, 'fonts'))).toEqual([
                'calibri.ttf',
            ])
        })

        it('goes into .fonts on install', async () => {
            await pack(usesCalibri)
            await InstallDocumentPackage((await OpenDocumentPackage(zipFile)).token)
            expect(await readFile(path.join(folder, '.fonts', 'calibri.ttf'))).toEqual(
                await readFile(installed),
            )
        })

        it("isn't copied when the package brings it", async () => {
            await pack({ ...usesCalibri, 'fonts/Calibri.ttf': 'theirs' })
            expect(await OpenDocumentPackage(zipFile)).toMatchObject({
                fonts: ['Calibri.ttf'],
                localFonts: [],
            })
        })

        it('is still copied when the package brings only a family whose name starts the same', async () => {
            await pack({ ...usesCalibri, 'fonts/CalibriLight.ttf': fakeFont('Calibri Light') })
            expect(await OpenDocumentPackage(zipFile)).toMatchObject({ localFonts: ['Calibri'] })
        })

        it("isn't copied when the package doesn't use it", async () => {
            await pack(validPackage)
            expect(await OpenDocumentPackage(zipFile)).toMatchObject({ localFonts: [] })
        })
    })

    it('previews and installs a style.typ through the glue for its kind', async () => {
        await tree(templates, { 'glue/resume.typ': '#import "/style.typ": resume\n$body$\n' })
        const style = '#let resume(body) = body // $5 is not template syntax here\n'
        await pack({ 'document.md': validPackage['document.md'], 'style.typ': style })
        const opened = await OpenDocumentPackage(zipFile)
        expect(opened.preview).toMatchObject({ ok: true })
        const pandoc = (await pandocRuns()).filter((r) => r.tool === 'pandoc')
        expect(pandoc[0]!.args).toContain(
            `--template=${path.join(templates, 'glue', 'resume.typ')}`,
        )
        const doc = await InstallDocumentPackage(opened.token)
        expect((await readdir(path.join(folder, doc.path))).sort()).toEqual([
            'document.md',
            'style.typ',
        ])
        expect(await readFile(path.join(folder, doc.path, 'style.typ'), 'utf8')).toBe(style)
    })

    it("names it by the zip's file when it has no template-name", async () => {
        await pack({ ...validPackage, 'document.md': '---\nkind: cover-letter\n---\n\nDear' })
        expect(await OpenDocumentPackage(zipFile)).toMatchObject({
            name: 'Shared Look',
            kind: 'cover-letter',
        })
    })

    it('leaves nothing behind when discarded', async () => {
        await pack(validPackage)
        const opened = await OpenDocumentPackage(zipFile)
        await DiscardDocumentImport(opened.token)
        expect(await readdir(staging)).toEqual([])
        if (opened.preview.ok) expect(existsSync(opened.preview.pdfPath)).toBe(false)
        await expect(InstallDocumentPackage(opened.token)).rejects.toThrow(
            'That import has expired',
        )
    })

    it("installs a template folder with a new id, the kind's default when it has none", async () => {
        await pack({
            ...validPackage,
            'document.md': '---\nid: theirs\nkind: resume\ntemplate-name: Modern\n---\n\nhi\n',
            'LICENSE.txt': 'license',
        })
        const doc = await InstallDocumentPackage((await OpenDocumentPackage(zipFile)).token)
        expect(doc.path).toBe('Modern')
        expect((await readdir(path.join(folder, 'Modern'))).sort()).toEqual([
            'LICENSE.txt',
            'document.md',
            'pandoc-template.typ',
        ])
        const front = parseFrontMatter(doc.content)
        expect(front.id).not.toBe('theirs')
        expect(front).toMatchObject({ template: 'default', templateName: 'Modern' })
        expect(await readdir(staging)).toEqual([])

        const again = await InstallDocumentPackage((await OpenDocumentPackage(zipFile)).token)
        expect(again.path).toBe('Modern 2')
        expect(parseFrontMatter(again.content).template).toBe('template')
    })

    it('puts its fonts in .fonts, skipping one already there with the same bytes', async () => {
        await tree(folder, { '.fonts/Same.ttf': 'same' })
        await pack({ ...validPackage, 'fonts/Same.ttf': 'same', 'fonts/New.otf': 'new' })
        const opened = await OpenDocumentPackage(zipFile)
        expect(opened.renamedFonts).toEqual([])
        await InstallDocumentPackage(opened.token)
        expect((await readdir(path.join(folder, '.fonts'))).sort()).toEqual(['New.otf', 'Same.ttf'])
        expect(await readFile(path.join(folder, '.fonts', 'New.otf'), 'utf8')).toBe('new')
        expect(existsSync(path.join(folder, 'Modern', 'fonts'))).toBe(false)
    })

    it('adds a font under a new name when a different one has its name (sc-524)', async () => {
        await tree(folder, {
            '.fonts/Inter.ttf': 'mine',
            '.fonts/Inter-2.ttf': 'older',
            '.fonts/OFL.txt': 'my license',
        })
        await pack({ ...validPackage, 'fonts/Inter.ttf': 'theirs', 'fonts/OFL.txt': 'license' })
        const opened = await OpenDocumentPackage(zipFile)
        // A license file is numbered too, but the dialog only names fonts.
        expect(opened.renamedFonts).toEqual([{ from: 'Inter.ttf', to: 'Inter-3.ttf' }])
        await InstallDocumentPackage(opened.token)
        const fonts = path.join(folder, '.fonts')
        expect(await readFile(path.join(fonts, 'OFL-2.txt'), 'utf8')).toBe('license')
        expect(await readFile(path.join(fonts, 'Inter.ttf'), 'utf8')).toBe('mine')
        expect(await readFile(path.join(fonts, 'Inter-2.ttf'), 'utf8')).toBe('older')
        expect(await readFile(path.join(fonts, 'Inter-3.ttf'), 'utf8')).toBe('theirs')
    })

    it('finds a numbered copy with the same bytes rather than adding another, and notes nothing', async () => {
        await tree(folder, { '.fonts/Inter.ttf': 'mine', '.fonts/Inter-2.ttf': 'theirs' })
        await pack({ ...validPackage, 'fonts/Inter.ttf': 'theirs' })
        const opened = await OpenDocumentPackage(zipFile)
        expect(opened.renamedFonts).toEqual([])
        await InstallDocumentPackage(opened.token)
        expect((await readdir(path.join(folder, '.fonts'))).sort()).toEqual([
            'Inter-2.ttf',
            'Inter.ttf',
        ])
    })

    it('stages and installs images, in subfolders too', async () => {
        await pack({ ...validPackage, 'logo.png': 'png', 'images/Café photo.jpg': 'jpg' })
        const opened = await OpenDocumentPackage(zipFile)
        expect(
            await readFile(path.join(staging, opened.token, 'images', 'Café photo.jpg'), 'utf8'),
        ).toBe('jpg')
        const doc = await InstallDocumentPackage(opened.token)
        expect(await readFile(path.join(folder, doc.path, 'logo.png'), 'utf8')).toBe('png')
        expect(
            await readFile(path.join(folder, doc.path, 'images', 'Café photo.jpg'), 'utf8'),
        ).toBe('jpg')
    })
})

describe('export', () => {
    const doc = [
        '---',
        'id: mine',
        'kind: resume',
        'template: default',
        'forkedFrom: other',
        'name: Jane Doe',
        'email: jane@example.com',
        'phone: 555-0199',
        'accent: "#aa0000"',
        '---',
        '',
        '## Experience',
        '',
    ].join('\n')

    beforeEach(() =>
        tree(folder, {
            'jobs/Acme/document.md': doc,
            'jobs/Acme/pandoc-template.typ': MINE_TYP,
            'jobs/Acme/LICENSE.txt': 'license',
            'jobs/Acme/photo.png': 'png',
            '.fonts/MineSerif-Regular.ttf': fakeFont('Mine Serif'),
            '.fonts/MineSerif-OFL.txt': 'font license',
            '.fonts/Other.ttf': fakeFont('Other'),
        }),
    )

    it('zips the document with placeholders, its template, license, images and fonts', async () => {
        const files = unzipSync(await ExportDocument('jobs/Acme'))
        expect(Object.keys(files).sort()).toEqual([
            'LICENSE.txt',
            'document.md',
            'fonts/MineSerif-OFL.txt',
            'fonts/MineSerif-Regular.ttf',
            'pandoc-template.typ',
            'photo.png',
        ])
        const text = Buffer.from(files['document.md']!).toString('utf8')
        expect(parseFrontMatter(text).data).toEqual({
            kind: 'resume',
            'template-name': 'Acme',
            name: 'Your Name',
            email: 'you@example.com',
            phone: '(555) 555-0100',
            accent: '#aa0000',
        })
        expect(text).toContain('## Experience')
        // The document itself is unchanged.
        expect(await readFile(path.join(folder, 'jobs/Acme/document.md'), 'utf8')).toBe(doc)
    })

    it("leaves out the sender's signature and every image of it (sc-792)", async () => {
        await tree(folder, {
            'jobs/Acme/document.md': doc.replace(
                '---\n\n',
                'signature-image: ./img/me.png\nsignature-size: large\nsignature-font: Sacramento\n---\n\n',
            ),
            'jobs/Acme/img/me.png': 'png',
            'jobs/Acme/signature.png': 'an earlier one',
            'jobs/Acme/signature-2.jpg': 'another',
        })
        const files = unzipSync(await ExportDocument('jobs/Acme'))
        expect(Object.keys(files).filter((f) => /\.(png|jpg)$/.test(f))).toEqual(['photo.png'])
        expect(Buffer.from(files['document.md']!).toString()).not.toContain('signature')
    })

    it('keeps a picture the document shows, even one named like a signature (sc-792)', async () => {
        await tree(folder, {
            'jobs/Acme/document.md': `${doc}\n![](signature.png)\n![](my-signature-2.png)\n`,
            'jobs/Acme/signature.png': 'shown',
            'jobs/Acme/signature-2.png': 'not shown',
        })
        const files = unzipSync(await ExportDocument('jobs/Acme'))
        expect(Object.keys(files)).toContain('signature.png')
        expect(Object.keys(files)).not.toContain('signature-2.png')
    })

    it('refuses a document without its template', async () => {
        await rm(path.join(folder, 'jobs/Acme/pandoc-template.typ'))
        await expect(ExportDocument('jobs/Acme')).rejects.toThrow(
            'jobs/Acme: This document has no style.typ or pandoc-template.typ',
        )
    })

    it('shares a style.typ, with the fonts it sets', async () => {
        await rm(path.join(folder, 'jobs/Acme/pandoc-template.typ'))
        await tree(folder, { 'jobs/Acme/style.typ': MINE_TYP })
        const files = unzipSync(await ExportDocument('jobs/Acme'))
        expect(Object.keys(files).sort()).toEqual([
            'LICENSE.txt',
            'document.md',
            'fonts/MineSerif-OFL.txt',
            'fonts/MineSerif-Regular.ttf',
            'photo.png',
            'style.typ',
        ])
    })

    it("shares a full template's saved settings and the fonts they pick, not a style's (sc-324)", async () => {
        await tree(folder, {
            'jobs/Acme/template-settings.json': '{"face":{"type":"font"}}',
            'jobs/Acme/document.md': doc.replace('---\n\n', 'face: Other\n---\n\n'),
        })
        const files = unzipSync(await ExportDocument('jobs/Acme'))
        expect(Object.keys(files)).toEqual(
            expect.arrayContaining(['template-settings.json', 'fonts/Other.ttf']),
        )
        const pkg = readPackage(zipSync(files))
        expect(pkg.files.has('template-settings.json')).toBe(true)

        await rm(path.join(folder, 'jobs/Acme/pandoc-template.typ'))
        await tree(folder, { 'jobs/Acme/style.typ': MINE_TYP })
        expect(Object.keys(unzipSync(await ExportDocument('jobs/Acme')))).not.toContain(
            'template-settings.json',
        )
    })

    it('takes images in subfolders, leaving out other files, dot entries and a fonts folder', async () => {
        await tree(folder, {
            'jobs/Acme/images/logo.svg': 'svg',
            'jobs/Acme/images/notes.md': 'notes',
            'jobs/Acme/.cache/thumb.png': 'png',
            'jobs/Acme/fonts/stray.png': 'png',
            'jobs/Acme/run.sh': 'x',
        })
        const files = Object.keys(unzipSync(await ExportDocument('jobs/Acme')))
        expect(files).toContain('images/logo.svg')
        expect(files).toContain('photo.png')
        expect(files.filter((f) => /notes|thumb|stray|run/.test(f))).toEqual([])
    })

    it("takes the .fonts files for front matter's font", async () => {
        await tree(folder, {
            'jobs/Acme/document.md': doc.replace('accent:', 'font: Other\naccent:'),
            'jobs/Acme/pandoc-template.typ': '$body$\n',
        })
        const files = Object.keys(unzipSync(await ExportDocument('jobs/Acme')))
        expect(files.filter((f) => f.startsWith('fonts/'))).toEqual(['fonts/Other.ttf'])
    })

    it('takes the .fonts files for a font setting the style declares', async () => {
        await rm(path.join(folder, 'jobs/Acme/pandoc-template.typ'))
        await tree(folder, {
            'jobs/Acme/document.md': doc.replace('accent:', 'body-font: Other\naccent:'),
            'jobs/Acme/style.typ': '#let resume(body) = body\n',
        })
        const schema = { 'body-font': { type: 'font' } }
        await writeFile(
            scenarioFile,
            JSON.stringify({ record: recordFile, eval: { stdout: JSON.stringify(schema) } }),
        )
        const files = Object.keys(unzipSync(await ExportDocument('jobs/Acme')))
        expect(files.filter((f) => f.startsWith('fonts/'))).toEqual(['fonts/Other.ttf'])
    })

    describe('licensed fonts (sc-417)', () => {
        beforeEach(() =>
            tree(folder, {
                'jobs/Acme/document.md': doc.replace('accent:', 'font: Calibri\naccent:'),
                '.fonts/Calibri-Regular.ttf': fakeFont('Calibri', EULA),
                '.fonts/Calibri-Bold.ttf': fakeFont('Calibri', EULA),
            }),
        )
        const fonts = async (include?: boolean) =>
            Object.keys(unzipSync(await ExportDocument('jobs/Acme', include)))
                .filter((f) => f.startsWith('fonts/'))
                .sort()

        it('leaves a font whose license may not allow sharing out, keeping open ones', async () => {
            expect(await fonts()).toEqual([
                'fonts/MineSerif-OFL.txt',
                'fonts/MineSerif-Regular.ttf',
            ])
        })

        it('names its family once for the export dialog', async () => {
            expect(await ExportLicensedFonts('jobs/Acme')).toEqual(['Calibri'])
        })

        it('names none when every font may be shared', async () => {
            await rm(path.join(folder, '.fonts/Calibri-Regular.ttf'))
            await rm(path.join(folder, '.fonts/Calibri-Bold.ttf'))
            expect(await ExportLicensedFonts('jobs/Acme')).toEqual([])
        })

        it('includes it when asked', async () => {
            expect(await fonts(true)).toEqual([
                'fonts/Calibri-Bold.ttf',
                'fonts/Calibri-Regular.ttf',
                'fonts/MineSerif-OFL.txt',
                'fonts/MineSerif-Regular.ttf',
            ])
        })
    })

    it('refuses an image too large for import to take', async () => {
        await writeFile(path.join(folder, 'jobs/Acme/photo.png'), Buffer.alloc(5 * 1024 * 1024 + 1))
        await expect(ExportDocument('jobs/Acme')).rejects.toThrow('photo.png is too large to share')
    })

    describe('saving the export', () => {
        beforeEach(() => rm(zipFile, { force: true }))

        it("asks where, starting at the document's name, and writes the zip there", async () => {
            const pick = vi.fn<PickSavePath>(() => Promise.resolve(zipFile))
            await expect(ExportDocumentAs('jobs/Acme', undefined, pick)).resolves.toBe(true)
            expect(pick).toHaveBeenCalledWith('Acme.zip')
            expect(Object.keys(unzipSync(await readFile(zipFile)))).toContain('document.md')
        })

        it('passes the licensed-fonts choice on', async () => {
            await tree(folder, {
                'jobs/Acme/document.md': doc.replace('accent:', 'font: Calibri\naccent:'),
                '.fonts/Calibri-Regular.ttf': fakeFont('Calibri', EULA),
            })
            await ExportDocumentAs('jobs/Acme', true, () => Promise.resolve(zipFile))
            expect(Object.keys(unzipSync(await readFile(zipFile)))).toContain(
                'fonts/Calibri-Regular.ttf',
            )
        })

        it('writes nothing and returns false when cancelled', async () => {
            const cancel: PickSavePath = () => Promise.resolve(null)
            await expect(ExportDocumentAs('jobs/Acme', false, cancel)).resolves.toBe(false)
            expect(existsSync(zipFile)).toBe(false)
        })

        it("doesn't ask when the document can't be shared", async () => {
            await rm(path.join(folder, 'jobs/Acme/pandoc-template.typ'))
            const pick = vi.fn<PickSavePath>(() => Promise.resolve(zipFile))
            await expect(ExportDocumentAs('jobs/Acme', false, pick)).rejects.toThrow('no style.typ')
            expect(pick).not.toHaveBeenCalled()
        })
    })

    it('round-trips through import, rendering with the same template', async () => {
        await writeFile(zipFile, await ExportDocument('jobs/Acme'))
        // Another machine: no fonts yet.
        await rm(path.join(folder, '.fonts'), { recursive: true })
        const installed = await InstallDocumentPackage((await OpenDocumentPackage(zipFile)).token)
        expect(installed.path).toBe('Acme')
        // jobs/Acme is the resume default already.
        expect(parseFrontMatter((await ReadDocument('Acme')).content).template).toBe('template')
        await rm(recordFile, { force: true })
        expect(await RenderDocument('Acme', null)).toMatchObject({ ok: true })
        const template = path.join(folder, 'Acme', 'pandoc-template.typ')
        expect((await pandocRuns())[0]!.args).toContain(`--template=${template}`)
        expect(await readFile(template, 'utf8')).toBe(MINE_TYP)
        expect(await readFile(path.join(folder, 'Acme', 'photo.png'), 'utf8')).toBe('png')
        expect((await readdir(path.join(folder, '.fonts'))).sort()).toEqual([
            'MineSerif-OFL.txt',
            'MineSerif-Regular.ttf',
        ])
    })
})

describe('usage events', () => {
    const imported = (usage: ReturnType<typeof recordUsage>) =>
        usage.named('template imported').map((props) => props.result)

    it('counts an install, and the template it makes as a new document of its kind', async () => {
        await pack(validPackage)
        const usage = recordUsage()
        await InstallDocumentPackage((await OpenDocumentPackage(zipFile)).token)
        expect(imported(usage)).toEqual(['installed'])
        expect(usage.named('document created')).toEqual([
            { kind: 'resume', source: 'template', origin: 'app' },
        ])
    })

    it('counts a package refused at open or at install as refused, still throwing', async () => {
        await writeFile(zipFile, 'not a zip')
        const usage = recordUsage()
        await expect(OpenDocumentPackage(zipFile)).rejects.toThrow("That file isn't a zip")
        await expect(InstallDocumentPackage('gone')).rejects.toThrow('That import has expired')
        expect(imported(usage)).toEqual(['refused', 'refused'])
    })

    it('counts nothing for an import the user discards', async () => {
        await pack(validPackage)
        const usage = recordUsage()
        await DiscardDocumentImport((await OpenDocumentPackage(zipFile)).token)
        expect(imported(usage)).toEqual([])
    })

    it('counts a package saved from the dialog, and nothing for a cancel', async () => {
        await tree(folder, {
            'Look/document.md': '---\nid: l-1\nkind: resume\n---\n',
            'Look/pandoc-template.typ': '$body$\n',
        })
        const usage = recordUsage()
        await ExportDocumentAs('Look', false, () => Promise.resolve(null))
        await ExportDocumentAs('Look', false, () => Promise.resolve(zipFile))
        expect(usage.named('document exported')).toEqual([
            { format: 'package', route: 'save-dialog', origin: 'app' },
        ])
    })
})
