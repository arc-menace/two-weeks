// `docs` and `apps docs attach` over a real socket, database and resume folder, with a fake
// pandoc and typst (sc-448): each command goes through the window's handler, and the three
// that take a path on this machine go through the socket-only channels.
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { attachFile } from '../../../src/cli/commands/apps'
import {
    addFolder,
    checkDocument,
    copyStyle,
    deleteDocument,
    listDeleted,
    listDocuments,
    listFolders,
    listVersions,
    makePrimaryFolder,
    markUpToDate,
    moveDocument,
    newDocument,
    newStarter,
    removeFolder,
    renameDocument,
    renderDocument,
    restoreDocument,
    restoreVersion,
    saveDocumentAs,
    setTemplate,
    showDocument,
    showStyle,
    showVersion,
    templateChanges,
    useDefaultFolder,
    writeDocument,
    writeStyle,
} from '../../../src/cli/commands/docs'
import { CliError, connect, type Connection } from '../../../src/cli/connection'
import { initDocumentStore } from '../../../src/main/documents/documentStoreState'
import { SnapshotVersion } from '../../../src/main/documents/documentVersions'
import { initHistory, stopHistory } from '../../../src/main/documents/history'
import { initPdfExport } from '../../../src/main/documents/pdfExport'
import { initRenderService, stopAllRenders } from '../../../src/main/render/renderDocument'
import { startRpcServer, type RpcServer } from '../../../src/rpc/server'
import { DEFAULT_VALIDATION_SETTINGS } from '../../../src/shared/resumeValidation'
import * as schema from '../../../src/db/schema'
import { saveResumeFolders } from '../../../src/main/documents/resumeFolders'
import { setupTestDb, testDir, writableDb } from '../helpers/db'
import { makeApplicationTracker, makeCompany, makeJobListing, makeUser } from '../helpers/factories'

const FAKE = fileURLToPath(new URL('../render/fixtures/fakeRender.mjs', import.meta.url))

setupTestDb()

let server: RpcServer
let app: Connection
let root: string
let scenario: string

const doc = (id: string, body: string) => `---\nid: ${id}\nkind: resume\n---\n\n${body}\n`

async function makeDocument(relative: string, content: string) {
    const folder = path.join(root, ...relative.split('/'))
    await mkdir(folder, { recursive: true })
    await writeFile(path.join(folder, 'document.md'), content)
    await writeFile(path.join(folder, 'pandoc-template.typ'), '$body$')
}

async function failure(run: () => Promise<unknown>): Promise<CliError> {
    try {
        await run()
    } catch (err) {
        if (err instanceof CliError) return err
        throw err
    }
    throw new Error('expected a CliError')
}

beforeEach(async () => {
    const base = await mkdtemp(path.join(testDir(), 'docs-'))
    root = path.join(base, 'resumes')
    const templates = path.join(base, 'templates')
    await mkdir(root, { recursive: true })
    for (const file of [
        'two-weeks.lua',
        'markdown-lines.lua',
        'glue/resume.typ',
        'glue/cover-letter.typ',
    ]) {
        await mkdir(path.dirname(path.join(templates, file)), { recursive: true })
        await writeFile(path.join(templates, file), '')
    }
    scenario = path.join(base, 'scenario.json')
    await writeFile(scenario, JSON.stringify({ record: path.join(base, 'record.jsonl') }))
    vi.stubEnv('FAKE_RENDER_SCENARIO', scenario)
    initHistory({ root: path.join(base, 'history') })
    initDocumentStore({
        defaultFolder: root,
        startersFolder: path.resolve('typst-templates/starters'),
        trash: (target) => rm(target, { recursive: true }),
    })
    initRenderService({
        cacheFolder: path.join(base, 'render-cache'),
        templateFolder: templates,
        debounceMs: 0,
        tool: (tool) => ({ command: process.execPath, prefixArgs: [FAKE, tool] }),
    })
    initPdfExport({
        copiesFolder: path.join(base, 'pdf-exports'),
        settingsFile: path.join(base, 'pdf-export.json'),
        documentsFolder: base,
    })
    await makeUser({ firstName: 'Jane', lastName: 'Doe' })
    await makeDocument('Resume', doc('doc-1', 'First draft'))

    const userData = await mkdtemp(path.join(testDir(), 'userData-'))
    server = await startRpcServer(userData, {
        status: vi.fn(),
        showWindow: vi.fn(),
        quit: vi.fn(),
        onActivity: vi.fn(),
    })
    vi.stubEnv('TWOWEEKS_USER_DATA', userData)
    app = (await connect('dev', true)).connection
})

afterEach(async () => {
    app.close()
    await server.close()
    stopAllRenders()
    await stopHistory()
    vi.unstubAllEnvs()
})

describe('a resume folder given by path gets the dialog pick’s rules', () => {
    it('adds a folder, makes it the primary and removes it, listing the folders after each', async () => {
        const other = await mkdtemp(path.join(testDir(), 'other-'))
        expect((await addFolder(app, other, {})).text).toContain(`Added ${other}.`)
        const made = await makePrimaryFolder(app, other)
        expect(made.text).toContain(`${other} is now the primary folder.`)
        // Compared as text: a Windows path's backslashes would break a RegExp built from it.
        const [, row] = (await listFolders(app)).text.split('\n')
        expect(row?.split(/\s{2,}/)).toEqual([other, 'Primary'])
        await makePrimaryFolder(app, root)
        const removed = await removeFolder(app, other)
        expect(removed.text).toContain(`Removed ${other}. Its files stay where they are.`)
        expect((await listFolders(app)).text).not.toContain(other)
    })

    it('refuses what the dialog would never give, and what it refuses: a missing folder, a listed one', async () => {
        const missing = path.join(testDir(), 'no-such-folder')
        expect((await failure(() => addFolder(app, missing, {}))).message).toBe(
            `${missing} isn't a folder`,
        )
        expect((await failure(() => addFolder(app, root, {}))).message).toBe(
            `${root} is already a resume folder`,
        )
    })

    it('needs --yes for a folder holding a listed one, then uses it in its place', async () => {
        const parent = await mkdtemp(path.join(testDir(), 'parent-'))
        const child = path.join(parent, 'child')
        await mkdir(child)
        await saveResumeFolders(null, [child])
        const asked = await failure(() => addFolder(app, parent, {}))
        expect(asked.message).toBe(
            `${parent} includes all its subfolders, so it will be used instead of ${child}. Run again with --yes to use it.`,
        )
        await addFolder(app, parent, { yes: true })
        const listed = (await listFolders(app)).text
        expect(listed).toContain(parent)
        expect(listed).not.toContain(child)
    })

    it('goes back to the default folder as the primary', async () => {
        const other = await mkdtemp(path.join(testDir(), 'other-'))
        await saveResumeFolders(other, [])
        expect((await useDefaultFolder(app, {})).text).toMatch(
            /^The default folder is now the primary folder\.\n/,
        )
        expect((await listFolders(app)).text.split('\n')[1]).toMatch(/Primary, Default$/)
    })
})

describe('each document command goes through the window’s channel', () => {
    it('makes, reads, writes, renames and moves a document through the window’s channels', async () => {
        expect((await newDocument(app, 'Drafts/Letter', { kind: 'cover-letter' })).text).toBe(
            'Created cover-letter Drafts/Letter',
        )
        const markdown = path.join(testDir(), 'letter.md')
        await writeFile(markdown, '---\nkind: cover-letter\n---\n\nDear Initech\n')
        expect((await writeDocument(app, 'Drafts\\Letter', markdown)).text).toBe(
            'Saved cover-letter Drafts/Letter',
        )
        expect((await showDocument(app, 'Drafts/Letter/')).text).toMatch(/Dear Initech/)
        expect((await renameDocument(app, 'Drafts/Letter', 'Initech')).text).toBe(
            'Renamed to Drafts/Initech',
        )
        expect((await moveDocument(app, 'Drafts/Initech', '.')).text).toBe('Moved to Initech')
        const listed = (await listDocuments(app, { kind: 'cover-letter' })).text
        expect(listed).toMatch(/^Initech\s+cover-letter/m)
        expect(listed).not.toContain('Resume')
    })

    it('writes only a document that is there (sc-803)', async () => {
        const markdown = path.join(testDir(), 'typo.md')
        await writeFile(markdown, 'Text\n')
        expect((await failure(() => writeDocument(app, 'Resmue', markdown))).message).toBe(
            "Couldn't open Resmue: it no longer exists",
        )
        expect(existsSync(path.join(root, 'Resmue'))).toBe(false)
    })

    it("keeps a document's id, kind and settings when the new text leaves them out (sc-803)", async () => {
        const made = await newDocument(app, 'Letter', { kind: 'cover-letter' })
        const { id } = made.data as { id: string }
        const markdown = path.join(testDir(), 'bare.md')
        for (const text of ['# Bare\n', '---\nkind: cover-letter\n---\n\n# No id\n']) {
            await writeFile(markdown, text)
            const saved = await writeDocument(app, 'Letter', markdown)
            expect(saved.data).toMatchObject({ id, kind: 'cover-letter' })
        }
        await writeFile(markdown, '# Bare again\n')
        await writeDocument(app, 'Letter', markdown)
        expect((await showDocument(app, 'Letter')).text).toMatch(/\n---\n\n# Bare again\n$/)
    })

    it("keeps a settings block that doesn't parse, id line and all (sc-803)", async () => {
        const block = '---\nid: keep-me\nkind: cover-letter\nbad: [\n---\n'
        await newDocument(app, 'Broken', {})
        await writeFile(path.join(root, 'Broken', 'document.md'), `${block}\nOld\n`)
        const markdown = path.join(testDir(), 'bare.md')
        await writeFile(markdown, 'New\n')
        await writeDocument(app, 'Broken', markdown)
        expect((await showDocument(app, 'Broken')).text).toBe(`${block}\nNew\n`)
    })

    it('copies a template under a new name, refusing --kind beside --from', async () => {
        await setTemplate(app, 'Resume', 'default')
        expect((await listDocuments(app, { templates: true })).text).toMatch(
            /^Resume\s+resume\s+default template/m,
        )
        expect((await newDocument(app, 'Jobs/Acme', { from: 'Resume' })).text).toBe(
            'Created resume Jobs/Acme',
        )
        const both = await failure(() =>
            newDocument(app, 'Jobs/Other', { from: 'Resume', kind: 'resume' }),
        )
        expect(both.exitCode).toBe(2)
    })

    it('writes a starter, and makes a document from markdown keeping its id', async () => {
        expect((await newStarter(app, { kind: 'cover-letter' })).text).toMatch(
            /^Created cover-letter \S/,
        )
        const markdown = path.join(testDir(), 'kept.md')
        await writeFile(markdown, doc('kept-id', 'Kept'))
        const made = await saveDocumentAs(app, 'Kept', markdown)
        expect(made.text).toBe('Created resume Kept')
        expect((made.data as { id: string }).id).toBe('kept-id')
    })

    it('deletes a document to the trash and restores its last saved version from history', async () => {
        await SnapshotVersion('Resume')
        const deleted = await deleteDocument(app, 'Resume')
        expect(deleted.text).toBe(
            'Moved Resume to the trash and unlinked it from its applications.\nRestore its last saved version with: two-weeks docs restore Resume',
        )
        expect(existsSync(path.join(root, 'Resume'))).toBe(false)
        expect((await listDeleted(app)).text).toMatch(/^Resume\s/m)
        expect((await restoreDocument(app, 'Resume')).text).toBe('Restored resume Resume')
        expect(await readFile(path.join(root, 'Resume', 'document.md'), 'utf8')).toContain(
            'First draft',
        )
        expect((await failure(() => restoreDocument(app, 'Resume'))).message).toBe(
            'No deleted document at Resume. `docs deleted` lists them.',
        )
    })
})

describe('a version is named by a prefix of its commit', () => {
    it('lists versions, shows one by a prefix of its commit and restores it', async () => {
        await SnapshotVersion('Resume')
        await writeFile(path.join(root, 'Resume', 'document.md'), doc('doc-1', 'Second draft'))
        const versions = (await listVersions(app, 'Resume')).data as { oid: string }[]
        const first = versions.at(-1)!.oid
        expect((await showVersion(app, 'Resume', first.slice(0, 6))).text).toContain('First draft')
        await restoreVersion(app, 'Resume', first.slice(0, 6))
        expect(await readFile(path.join(root, 'Resume', 'document.md'), 'utf8')).toContain(
            'First draft',
        )
    })
})

describe('template and look change as the window changes them', () => {
    it('marks a copy up to date by writing the forkedFrom the window would', async () => {
        await setTemplate(app, 'Resume', 'default')
        await SnapshotVersion('Resume')
        await newDocument(app, 'Acme', { from: 'Resume' })
        expect((await markUpToDate(app, 'Acme')).text).toBe('Acme is up to date with its template.')
        expect((await showDocument(app, 'Acme')).text).toMatch(/^forkedFrom: doc-1@[0-9a-f]{40}$/m)
    })

    it("replaces a document's look file and prints it back", async () => {
        const look = path.join(testDir(), 'look.typ')
        await writeFile(look, '#set text(size: 11pt)\n$body$')
        expect((await writeStyle(app, 'Resume', look)).text).toBe(
            'Saved Resume/pandoc-template.typ',
        )
        expect((await showStyle(app, 'Resume')).text).toBe('#set text(size: 11pt)\n$body$')
        await makeDocument('Other', doc('doc-2', 'Other'))
        await copyStyle(app, 'Other', 'Resume')
        expect((await showStyle(app, 'Other')).text).toBe('#set text(size: 11pt)\n$body$')
    })

    it('says when a document has no template changes', async () => {
        expect((await templateChanges(app, 'Resume')).text).toBe(
            'No changes in its template since it was copied.',
        )
    })
})

describe('the PDF and the checks come from the saved file', () => {
    it('writes the saved PDF under the export name into a folder, or to the file named', async () => {
        const company = await makeCompany({ name: 'Acme' })
        const tracker = await makeApplicationTracker({
            jobListingId: (await makeJobListing({ companyId: company.id })).id,
        })
        const out = await mkdtemp(path.join(testDir(), 'out-'))
        const named = await renderDocument(app, 'Resume', { out, app: tracker.id })
        const file = path.join(out, 'Jane Doe - Acme - Resume.pdf')
        expect(named.text).toBe(`Wrote ${file}`)
        expect((await readFile(file, 'utf8')).startsWith('%PDF')).toBe(true)
        const exact = path.join(out, 'mine.pdf')
        expect((await renderDocument(app, 'Resume', { out: exact })).text).toBe(`Wrote ${exact}`)
        expect(existsSync(exact)).toBe(true)
    })

    it('replaces a file only with --yes, and names a folder that isn’t there', async () => {
        const out = await mkdtemp(path.join(testDir(), 'out-'))
        const file = path.join(out, 'mine.pdf')
        await writeFile(file, 'keep me')
        expect((await failure(() => renderDocument(app, 'Resume', { out: file }))).message).toBe(
            `${file} already exists`,
        )
        expect(await readFile(file, 'utf8')).toBe('keep me')
        await renderDocument(app, 'Resume', { out: file, yes: true })
        expect((await readFile(file, 'utf8')).startsWith('%PDF')).toBe(true)
        const missing = path.join(out, 'nowhere')
        const err = await failure(() =>
            renderDocument(app, 'Resume', { out: path.join(missing, 'x.pdf') }),
        )
        expect(err.message).toBe(`${missing} can’t be found`)
    })

    it('refuses a relative destination at the socket, since the app’s folder isn’t the caller’s', async () => {
        const err = await failure(() =>
            app.call('documents:writePdf', 'Resume', null, 'relative.pdf'),
        )
        expect(err.message).toBe('The PDF’s destination must be an absolute path')
    })

    it("runs the enabled checks with the user's limits", async () => {
        const record = path.join(testDir(), 'record-pages.jsonl')
        await writeFile(scenario, JSON.stringify({ record, typst: { pages: 3 } }))
        await writableDb()
            .update(schema.userTable)
            .set({
                resumeValidation: JSON.stringify({
                    ...DEFAULT_VALIDATION_SETTINGS,
                    maxPages: 2,
                    disabled: ['fileSize'],
                }),
            })
        const output = await checkDocument(app, 'Resume', {})
        const results = output.data as { id: string; status: string }[]
        expect(results.find((r) => r.id === 'pages')?.status).toBe('warn')
        expect(results.map((r) => r.id)).not.toContain('fileSize')
        expect(output.text).toMatch(/^WARN {2}Page count: /m)
    })
})

describe('a file attached by path gets the dialog pick’s rules', () => {
    it('attaches a copy of the file as the dialog’s pick would be', async () => {
        const company = await makeCompany({ name: 'Initech' })
        const tracker = await makeApplicationTracker({
            jobListingId: (await makeJobListing({ companyId: company.id })).id,
        })
        const file = path.join(testDir(), 'Offer letter.pdf')
        await writeFile(file, '%PDF-1.7\n')
        const output = await attachFile(app, tracker.id, file, { kind: 'cover-letter' })
        const { id } = output.data as { id: string }
        expect(output.text).toBe(
            `Attached ${id.slice(0, 8)}  cover-letter ${file} to ${tracker.id.slice(0, 8)}  Software Engineer — Initech`,
        )
        const links = await app.call('applicationDocument:resolve', tracker.id)
        expect(links.map((l) => l.id)).toEqual([id])
    })
})
