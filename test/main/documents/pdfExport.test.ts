// Getting a resume out of the app (sc-259), against a fake pandoc and typst: the
// drag hands out a named copy of the saved file's PDF, and "Mark as sent" keeps
// the history commit so that version still opens after later edits.
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, rm, utimes, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WriteDocument } from '../../../src/main/documents/documentFiles'
import { initDocumentStore } from '../../../src/main/documents/documentStoreState'
import { saveResumeFolders } from '../../../src/main/documents/resumeFolders'
import { DocumentVersions, SnapshotVersion } from '../../../src/main/documents/documentVersions'
import { initHistory, stopHistory } from '../../../src/main/documents/history'
import {
    ExportPdfName,
    initPdfExport,
    PrepareDragPdf,
    SavedPdf,
    SavePdfAs,
    StartPdfDrag,
    SweepPdfExports,
    WritePdf,
} from '../../../src/main/documents/pdfExport'
import type { PickSavePath } from '../../../src/main/handlers/shared'
import { DeleteApplicationTracker } from '../../../src/main/handlers/applicationTrackerHandler'
import {
    LinkApplicationDocument,
    RenderSentDocument,
    SetApplicationDocumentSent,
} from '../../../src/main/handlers/applicationDocumentHandler'
import { initRenderService, stopAllRenders } from '../../../src/main/render/renderDocument'
import { setupTestDb, testDir } from '../helpers/db'
import { recordUsage } from '../helpers/usage'
import {
    isoDaysFromNow,
    makeApplicationTracker,
    makeCompany,
    makeJobListing,
    makeUser,
} from '../helpers/factories'

const FAKE = fileURLToPath(new URL('../render/fixtures/fakeRender.mjs', import.meta.url))

setupTestDb()

let root: string
let copies: string
let documentsFolder: string
let recordFile: string

const doc = (body: string) => `---\nid: doc-1\nkind: resume\n---\n\n${body}\n`

/** The markdown each pandoc run was given. */
async function renderedSources() {
    const text = existsSync(recordFile) ? await readFile(recordFile, 'utf8') : ''
    return text
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as { tool: string; stdin: string })
        .filter((run) => run.tool === 'pandoc')
        .map((run) => run.stdin)
}

async function acmeTracker() {
    const company = await makeCompany({ name: 'Acme' })
    const listing = await makeJobListing({ companyId: company.id })
    return makeApplicationTracker({ jobListingId: listing.id })
}

beforeEach(async () => {
    root = path.join(testDir(), 'resumes')
    const history = path.join(testDir(), 'history')
    const templates = path.join(testDir(), 'templates')
    copies = path.join(testDir(), 'pdf-exports')
    documentsFolder = path.join(testDir(), 'My Documents')
    recordFile = path.join(testDir(), 'record.jsonl')
    for (const dir of [root, history, templates, copies, documentsFolder])
        await rm(dir, { recursive: true, force: true })
    await rm(recordFile, { force: true })
    await mkdir(path.join(root, 'Resume'), { recursive: true })
    await writeFile(path.join(root, 'Resume', 'document.md'), doc('As sent'))
    await writeFile(path.join(root, 'Resume', 'pandoc-template.typ'), '$body$')
    for (const file of [
        'two-weeks.lua',
        'markdown-lines.lua',
        'glue/resume.typ',
        'glue/cover-letter.typ',
    ]) {
        await mkdir(path.dirname(path.join(templates, file)), { recursive: true })
        await writeFile(path.join(templates, file), '')
    }
    const scenario = path.join(testDir(), 'scenario.json')
    await writeFile(scenario, JSON.stringify({ record: recordFile }))
    process.env.FAKE_RENDER_SCENARIO = scenario
    initHistory({ root: history })
    initDocumentStore({
        defaultFolder: root,
        startersFolder: path.resolve('typst-templates/starters'),
        trash: (target) => rm(target, { recursive: true }),
    })
    initRenderService({
        cacheFolder: path.join(testDir(), 'render-cache'),
        templateFolder: templates,
        debounceMs: 0,
        tool: (tool) => ({ command: process.execPath, prefixArgs: [FAKE, tool] }),
    })
    const settingsFile = path.join(testDir(), 'pdf-export.json')
    await rm(settingsFile, { force: true })
    initPdfExport({ copiesFolder: copies, settingsFile, documentsFolder })
    await makeUser({ firstName: 'Jane', lastName: 'Doe' })
    await SnapshotVersion('Resume')
})

afterEach(async () => {
    stopAllRenders()
    await stopHistory()
})

describe('dragging the PDF out', () => {
    it('starts a drag with the named copy of the saved version', async () => {
        const tracker = await acmeTracker()
        const { name } = await PrepareDragPdf('Resume', tracker.id)
        const start = vi.fn()
        await StartPdfDrag('Resume', tracker.id, start)

        expect(name).toBe('Jane Doe - Acme - Resume.pdf')
        const file = start.mock.calls[0]![0] as string
        expect(path.basename(file)).toBe(name)
        expect(file.startsWith(copies)).toBe(true)
        expect((await readFile(file, 'utf8')).startsWith('%PDF')).toBe(true)
        // Main read the file on disk; the renderer never sent the buffer.
        expect(await renderedSources()).toEqual([doc('As sent')])
    })

    // sc-195: a deleted company or application never names an exported file.
    it("leaves a deleted company's name out of the file name", async () => {
        const company = await makeCompany({ name: 'Vanished', objectDeleted: isoDaysFromNow(-1) })
        const listing = await makeJobListing({ companyId: company.id })
        const atGone = await makeApplicationTracker({ jobListingId: listing.id })
        const gone = await acmeTracker()
        await DeleteApplicationTracker(gone.id)

        expect(await ExportPdfName('Resume', atGone.id)).toBe('Jane Doe - Resume.pdf')
        expect(await ExportPdfName('Resume', gone.id)).toBe('Jane Doe - Resume.pdf')
    })

    // sc-323: the drag writes the copy itself rather than refuse.
    it('writes the copy when the drag starts before any prepare', async () => {
        const tracker = await acmeTracker()
        const start = vi.fn()
        await StartPdfDrag('Resume', tracker.id, start)

        const file = start.mock.calls[0]![0] as string
        expect(path.basename(file)).toBe('Jane Doe - Acme - Resume.pdf')
        expect(existsSync(file)).toBe(true)
    })

    it('writes the copy again when it was swept after the prepare', async () => {
        const tracker = await acmeTracker()
        await PrepareDragPdf('Resume', tracker.id)
        await rm(copies, { recursive: true })
        const start = vi.fn()
        await StartPdfDrag('Resume', tracker.id, start)

        const file = start.mock.calls[0]![0] as string
        expect(path.basename(file)).toBe('Jane Doe - Acme - Resume.pdf')
        expect((await readFile(file, 'utf8')).startsWith('%PDF')).toBe(true)
    })

    it('freshens a reused copy so the startup sweep keeps it', async () => {
        const tracker = await acmeTracker()
        const { file } = await PrepareDragPdf('Resume', tracker.id)
        const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60_000)
        const { pdfPath } = await SavedPdf('Resume', tracker.id)
        // The rendered PDF older still, so the copy counts as current and isn't rewritten.
        await utimes(pdfPath, daysAgo(4), daysAgo(4))
        const old = daysAgo(3)
        await utimes(file, old, old)
        await utimes(path.dirname(file), old, old)
        await PrepareDragPdf('Resume', tracker.id)

        expect(await SweepPdfExports()).toBe(0)
        expect(existsSync(file)).toBe(true)
    })

    it('writes the copy again after a save, dropping the old name', async () => {
        const tracker = await acmeTracker()
        await PrepareDragPdf('Resume', tracker.id)
        await WriteDocument('Resume', doc('Edited'))
        const { file } = await PrepareDragPdf('Resume', null)

        expect(path.basename(file)).toBe('Jane Doe - Resume.pdf')
        expect(existsSync(path.join(path.dirname(file), 'Jane Doe - Acme - Resume.pdf'))).toBe(
            false,
        )
        expect((await renderedSources()).at(-1)).toBe(doc('Edited'))
    })
})

describe('Save PDF as', () => {
    const cancel: PickSavePath = () => Promise.resolve(null)

    async function saveTo(folder: string, trackerId: string | null = null) {
        await mkdir(folder, { recursive: true })
        const pick = vi.fn<PickSavePath>((start) =>
            Promise.resolve(path.join(folder, path.basename(start))),
        )
        return { name: await SavePdfAs('Resume', trackerId, pick), pick }
    }

    it("starts in Documents with the export name, then copies the saved file's PDF", async () => {
        const tracker = await acmeTracker()
        const picked = path.join(testDir(), 'Out')
        const { name, pick } = await saveTo(picked, tracker.id)

        expect(pick).toHaveBeenCalledWith(
            path.join(documentsFolder, 'Jane Doe - Acme - Resume.pdf'),
        )
        expect(name).toBe('Jane Doe - Acme - Resume.pdf')
        expect((await readFile(path.join(picked, name!), 'utf8')).startsWith('%PDF')).toBe(true)
    })

    it('starts the next save in the folder the last one wrote to', async () => {
        const picked = path.join(testDir(), 'Applications')
        await saveTo(picked)
        const { pick } = await saveTo(path.join(testDir(), 'Elsewhere'))
        expect(pick).toHaveBeenCalledWith(path.join(picked, 'Jane Doe - Resume.pdf'))
    })

    it('falls back to Documents when the remembered folder is gone', async () => {
        const picked = path.join(testDir(), 'Removed')
        await saveTo(picked)
        await rm(picked, { recursive: true })
        const { pick } = await saveTo(path.join(testDir(), 'Elsewhere'))
        expect(pick).toHaveBeenCalledWith(path.join(documentsFolder, 'Jane Doe - Resume.pdf'))
    })

    it('returns null when cancelled and remembers nothing', async () => {
        await expect(SavePdfAs('Resume', null, cancel)).resolves.toBeNull()
        const { pick } = await saveTo(path.join(testDir(), 'Elsewhere'))
        expect(pick).toHaveBeenCalledWith(path.join(documentsFolder, 'Jane Doe - Resume.pdf'))
    })
})

describe('marking a document sent', () => {
    async function linked() {
        const tracker = await acmeTracker()
        return LinkApplicationDocument({
            applicationTrackerId: tracker.id,
            kind: 'resume',
            path: 'Resume',
        })
    }

    it('commits the history and stores that commit', async () => {
        const id = await linked()
        await WriteDocument('Resume', doc('Saved, not committed yet'))

        const sent = await SetApplicationDocumentSent(id, true)

        expect(sent.sentAt).toBeInstanceOf(Date)
        expect(sent.sentCommit).toBe((await DocumentVersions('Resume'))[0]!.oid)
    })

    it('opens the sent version after later edits', async () => {
        const id = await linked()
        await SetApplicationDocumentSent(id, true)
        await WriteDocument('Resume', doc('Edited after sending'))

        const result = await RenderSentDocument(id)

        expect(result.ok).toBe(true)
        expect((await renderedSources()).at(-1)).toBe(doc('As sent'))
    })

    it('clears the date and the version', async () => {
        const id = await linked()
        await SetApplicationDocumentSent(id, true)
        const cleared = await SetApplicationDocumentSent(id, false)

        expect(cleared).toMatchObject({ sentAt: null, sentCommit: null })
        await expect(RenderSentDocument(id)).rejects.toThrow('No sent version is recorded')
    })

    it("commits the document's own folder and still opens after that folder leaves the list (sc-372)", async () => {
        const archive = path.join(testDir(), 'Archive')
        await rm(archive, { recursive: true, force: true })
        await mkdir(archive, { recursive: true })
        await rename(path.join(root, 'Resume'), path.join(archive, 'Resume'))
        await saveResumeFolders(null, [archive])
        const tracker = await acmeTracker()
        const id = await LinkApplicationDocument({
            applicationTrackerId: tracker.id,
            kind: 'resume',
            path: '.Archive/Resume',
        })

        const sent = await SetApplicationDocumentSent(id, true)
        expect(sent.sentCommit).toBe((await DocumentVersions('.Archive/Resume'))[0]!.oid)

        await WriteDocument('.Archive/Resume', doc('Edited after sending'))
        await saveResumeFolders(null, [])
        const result = await RenderSentDocument(id)

        expect(result.ok).toBe(true)
        expect((await renderedSources()).at(-1)).toBe(doc('As sent'))
    })
})

describe('usage events', () => {
    const exported = (usage: ReturnType<typeof recordUsage>) =>
        usage.named('document exported').map(({ format, route }) => `${format} ${route}`)

    it('counts a PDF saved from the dialog, and nothing for a cancel', async () => {
        const folder = path.join(testDir(), 'Out')
        await mkdir(folder, { recursive: true })
        const usage = recordUsage()
        await SavePdfAs('Resume', null, () => Promise.resolve(null))
        await SavePdfAs('Resume', null, (start) =>
            Promise.resolve(path.join(folder, path.basename(start))),
        )
        expect(exported(usage)).toEqual(['pdf save-dialog'])
    })

    it('counts the first drag of the launch only', async () => {
        const usage = recordUsage()
        await StartPdfDrag('Resume', null, vi.fn())
        await StartPdfDrag('Resume', null, vi.fn())
        expect(exported(usage)).toEqual(['pdf drag'])
    })

    it('counts nothing for a drag that fails to start', async () => {
        const usage = recordUsage()
        const refuse = () => {
            throw new Error('no window')
        }
        await expect(StartPdfDrag('Resume', null, refuse)).rejects.toThrow()
        expect(exported(usage)).toEqual([])
    })

    it("counts the CLI's write as the cli route", async () => {
        const folder = path.join(testDir(), 'Cli out')
        await mkdir(folder, { recursive: true })
        const usage = recordUsage()
        await WritePdf('Resume', null, folder)
        expect(exported(usage)).toEqual(['pdf cli'])
    })
})
