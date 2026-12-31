// Resumes and cover letters linked to an application: what a link may point at,
// where it resolves to now, and that no delete ever reaches the user's file.
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, rename, rm, truncate, utimes, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { initDocumentStore } from '../../../src/main/documents/documentStoreState'
import {
    ApplicationFilePath,
    CreateApplicationDocument,
    DeleteApplicationDocument,
    DeleteLinkedDocument,
    LinkApplicationDocument,
    LinkApplicationFile,
    ReadApplicationPdf,
    ResolveApplicationDocuments,
    RestoreApplicationDocument,
    SetApplicationDocumentSent,
    SweepAttachments,
} from '../../../src/main/handlers/applicationDocumentHandler'
import {
    DeleteApplicationTracker,
    GetApplicationTracker,
    RestoreApplicationTracker,
} from '../../../src/main/handlers/applicationTrackerHandler'
import { AppError } from '../../../src/main/handlers/shared'
import { MAX_PDF_BYTES, parseFrontMatter } from '../../../src/shared/documents'
import { APPLICATION_DOCUMENT_NAMES } from '../../../src/shared/documentStarters'
import { setupTestDb, testDir, writableDb } from '../helpers/db'
import { recordUsage } from '../helpers/usage'
import {
    makeApplicationDocument,
    makeApplicationTracker,
    makeCompany,
    makeJobListing,
    makeUser,
    rawRow,
} from '../helpers/factories'
import * as schema from '../../../src/db/schema'

setupTestDb()

let root: string
let elsewhere: string

beforeEach(async () => {
    root = path.join(testDir(), 'resumes')
    elsewhere = path.join(testDir(), 'elsewhere')
    await rm(root, { recursive: true, force: true })
    await rm(elsewhere, { recursive: true, force: true })
    await mkdir(root, { recursive: true })
    await mkdir(elsewhere, { recursive: true })
    initDocumentStore({
        defaultFolder: root,
        startersFolder: path.resolve('typst-templates/starters'),
        trash: (target) => rm(target, { recursive: true }),
    })
    await makeUser()
})

const inFolder = (relative: string) => path.join(root, ...relative.split('/'))

async function put(absolute: string, content: string) {
    await mkdir(path.dirname(absolute), { recursive: true })
    await writeFile(absolute, content)
}

/** A document folder in the resume folder. */
async function putDoc(relative: string, content: string) {
    await put(inFolder(`${relative}/document.md`), content)
    await put(inFolder(`${relative}/pandoc-template.typ`), '$body$')
}

/** A file outside the resume folder, as the dialog would hand it over. Contents differ by name,
 *  since attaching the same contents twice is refused. */
async function outsideFile(name = 'resume.pdf', content = `pdf bytes of ${name}`) {
    const absolute = path.join(elsewhere, name)
    await put(absolute, content)
    return absolute
}

/** Removes a link's attached copy, as a user clearing out userData might. */
async function removeCopy(id: string) {
    await rm(path.dirname(await ApplicationFilePath(id)), { recursive: true })
}

const doc = (id: string) => `---\nid: ${id}\nkind: resume\n---\n\nBody\n`

async function targets(trackerId: string) {
    return new Map((await ResolveApplicationDocuments(trackerId)).map((t) => [t.id, t]))
}

describe('linking a resume folder document', () => {
    it('stores the front matter id, not the path', async () => {
        const tracker = await makeApplicationTracker()
        await putDoc('jobs/Acme', doc('doc-1'))
        const id = await LinkApplicationDocument({
            applicationTrackerId: tracker.id,
            kind: 'resume',
            path: 'jobs/Acme',
        })
        const row = await rawRow(schema.applicationDocumentTable, id)
        expect(row).toMatchObject({ documentId: 'doc-1', fileName: null, kind: 'resume' })
    })

    it('writes an id into a file that has none', async () => {
        const tracker = await makeApplicationTracker()
        await putDoc('Plain', '# Resume\n')
        const id = await LinkApplicationDocument({
            applicationTrackerId: tracker.id,
            kind: 'resume',
            path: 'Plain',
        })
        const written = parseFrontMatter(await readFile(inFolder('Plain/document.md'), 'utf8')).id
        expect(written).toBeTruthy()
        expect((await rawRow(schema.applicationDocumentTable, id))?.documentId).toBe(written)
    })

    it('refuses a non-document file and a path outside the folder', async () => {
        const tracker = await makeApplicationTracker()
        await put(inFolder('scan.pdf'), 'pdf')
        await put(inFolder('loose.md'), doc('doc-loose'))
        await outsideFile('secret.md')
        for (const bad of ['scan.pdf', 'loose.md', '../elsewhere/secret.md']) {
            await expect(
                LinkApplicationDocument({
                    applicationTrackerId: tracker.id,
                    kind: 'resume',
                    path: bad,
                }),
            ).rejects.toThrow(AppError)
        }
    })

    it('refuses an unknown kind', async () => {
        const tracker = await makeApplicationTracker()
        await putDoc('A', doc('doc-1'))
        await expect(
            LinkApplicationDocument({
                applicationTrackerId: tracker.id,
                kind: 'portfolio' as never,
                path: 'A',
            }),
        ).rejects.toThrow(AppError)
    })
})

describe('creating a document for an application', () => {
    const templateResume =
        '---\nid: m-resume\nkind: resume\ntemplate: default\nname: Jane\n---\n\nBody\n'
    const templateLetter =
        '---\nid: m-letter\nkind: cover-letter\ntemplate: default\ncompany: Company Name\n---\n\nDear\n'

    async function trackerAt(company: string | null, jobTitle: string) {
        const companyId = company ? (await makeCompany({ name: company })).id : null
        const listing = await makeJobListing({ companyId, jobTitle })
        return makeApplicationTracker({ jobListingId: listing.id })
    }

    const create = (
        trackerId: string,
        kind: 'resume' | 'cover-letter',
        sourcePath = null as string | null,
    ) =>
        CreateApplicationDocument({ applicationTrackerId: trackerId, kind, name: kind, sourcePath })

    beforeEach(async () => {
        await putDoc('Resume Template', templateResume)
        await putDoc('Cover Letter Template', templateLetter)
    })

    it('copies the default template into the application folder and links it', async () => {
        const tracker = await trackerAt('Acme', 'Backend Engineer')
        const file = await create(tracker.id, 'resume')

        expect(file.path).toBe('jobs/Acme - Backend Engineer/resume')
        expect(await readFile(inFolder(`${file.path}/pandoc-template.typ`), 'utf8')).toBe('$body$')
        const front = parseFrontMatter(file.content)
        expect(file.id).not.toBe('m-resume')
        expect(front.template).toBe(null)
        expect(front.data).toMatchObject({ id: file.id, forkedFrom: 'm-resume', name: 'Jane' })
        const links = (await GetApplicationTracker(tracker.id))?.documents
        expect(links).toMatchObject([{ kind: 'resume', documentId: file.id }])
    })

    it('adds a number when the name is taken', async () => {
        const tracker = await trackerAt('Acme', 'Backend Engineer')
        await create(tracker.id, 'resume')
        const second = await create(tracker.id, 'resume')
        expect(second.path).toBe('jobs/Acme - Backend Engineer/resume 2')
        expect((await GetApplicationTracker(tracker.id))?.documents).toHaveLength(2)
    })

    it('keeps a folder named from awkward text as one folder inside the root', async () => {
        const tracker = await trackerAt('A/B: "C"', '../../Engineer.')
        const file = await create(tracker.id, 'resume')
        expect(file.path).toBe('jobs/A B C - .. .. Engineer/resume')
        expect(existsSync(inFolder(file.path))).toBe(true)
    })

    it('names the folder by job title alone with no company', async () => {
        const tracker = await trackerAt(null, 'Designer')
        expect((await create(tracker.id, 'resume')).path).toBe('jobs/Designer/resume')
    })

    it('copies another document with a fresh id and no forkedFrom of its own', async () => {
        const tracker = await trackerAt('Acme', 'Backend Engineer')
        await putDoc('jobs/old/Resume', doc('doc-old'))
        const file = await create(tracker.id, 'resume', 'jobs/old/Resume')
        const front = parseFrontMatter(file.content)
        expect(file.id).not.toBe('doc-old')
        expect(front.data).not.toHaveProperty('forkedFrom')
        expect(file.content).toContain('Body')
    })

    it('refuses a source of the other kind', async () => {
        const tracker = await trackerAt('Acme', 'Backend Engineer')
        await expect(create(tracker.id, 'resume', 'Cover Letter Template')).rejects.toThrow(
            'Cover Letter Template is a cover letter, not a resume',
        )
        expect((await GetApplicationTracker(tracker.id))?.documents).toEqual([])
    })

    it('fills a cover letter with the company, job title and date', async () => {
        const tracker = await trackerAt('Acme', 'Backend Engineer')
        const file = await create(tracker.id, 'cover-letter')
        expect(file.path).toBe('jobs/Acme - Backend Engineer/cover-letter')
        const today = new Date().toLocaleDateString('en-US', {
            month: 'long',
            day: 'numeric',
            year: 'numeric',
        })
        expect(parseFrontMatter(file.content).data).toMatchObject({
            kind: 'cover-letter',
            company: 'Acme',
            'job-title': 'Backend Engineer',
            date: today,
            forkedFrom: 'm-letter',
        })
    })

    it('copies a picked template rather than the default', async () => {
        const tracker = await trackerAt('Acme', 'Backend Engineer')
        await putDoc('Lead', '---\nid: lead\nkind: resume\ntemplate: true\n---\n\nLead\n')
        const file = await create(tracker.id, 'resume', 'Lead')
        expect(parseFrontMatter(file.content).data).toMatchObject({ forkedFrom: 'lead' })
        expect(file.content).toContain('Lead')
    })

    it('refuses with no template, writing nothing', async () => {
        const tracker = await trackerAt('Acme', 'Backend Engineer')
        await rm(inFolder('Resume Template'), { recursive: true })
        await expect(create(tracker.id, 'resume')).rejects.toThrow('There is no resume template')
        expect(existsSync(inFolder('jobs'))).toBe(false)
    })

    describe('default name', () => {
        const createNamed = (trackerId: string, kind: 'resume' | 'cover-letter', name: string) =>
            CreateApplicationDocument({
                applicationTrackerId: trackerId,
                kind,
                name,
                sourcePath: null,
            })

        it('creates the document folder under the default name in the application folder', async () => {
            const tracker = await trackerAt('Acme', 'Backend Engineer')
            const name = APPLICATION_DOCUMENT_NAMES['cover-letter']
            expect((await createNamed(tracker.id, 'cover-letter', name)).path).toBe(
                'jobs/Acme - Backend Engineer/Cover Letter',
            )
            const resume = await createNamed(
                tracker.id,
                'resume',
                APPLICATION_DOCUMENT_NAMES.resume,
            )
            expect(resume.path).toBe('jobs/Acme - Backend Engineer/Resume')
        })
    })
})

describe('attaching a file', () => {
    it('copies it under attachments/<link id>/ and stores its name and hash, not the path', async () => {
        const tracker = await makeApplicationTracker()
        const file = await outsideFile('Acme resume.pdf')
        const id = await LinkApplicationFile(tracker.id, 'resume', file)

        const copy = await ApplicationFilePath(id)
        expect(copy).toBe(path.join(testDir(), 'attachments', id, 'Acme resume.pdf'))
        expect(await readFile(copy, 'utf8')).toBe('pdf bytes of Acme resume.pdf')
        const row = await rawRow(schema.applicationDocumentTable, id)
        expect(row).toMatchObject({ fileName: 'Acme resume.pdf', documentId: null })
        expect(row?.fileHash).toMatch(/^[0-9a-f]{64}$/)
        expect(JSON.stringify(row)).not.toContain(elsewhere)
    })

    it('keeps working after the original is deleted', async () => {
        const tracker = await makeApplicationTracker()
        const file = await outsideFile()
        const id = await LinkApplicationFile(tracker.id, 'resume', file)
        await rm(file)
        expect(existsSync(await ApplicationFilePath(id))).toBe(true)
        expect((await targets(tracker.id)).get(id)).toMatchObject({ name: 'resume.pdf' })
    })

    it('refuses a file over the size cap, copying nothing', async () => {
        const tracker = await makeApplicationTracker()
        const file = await outsideFile('huge.pdf', '')
        // Sparse, so the test doesn't write 50 MB.
        await truncate(file, MAX_PDF_BYTES + 1)
        await expect(LinkApplicationFile(tracker.id, 'resume', file)).rejects.toThrow(
            'That file is 50.0 MB. Attached files are limited to 50.0 MB.',
        )
        expect(existsSync(path.join(testDir(), 'attachments'))).toBe(false)
        expect((await GetApplicationTracker(tracker.id))?.documents).toEqual([])
    })

    it('refuses a relative path and a file that is gone', async () => {
        const tracker = await makeApplicationTracker()
        await expect(LinkApplicationFile(tracker.id, 'resume', 'resume.pdf')).rejects.toThrow(
            AppError,
        )
        await expect(
            LinkApplicationFile(tracker.id, 'resume', path.join(elsewhere, 'gone.pdf')),
        ).rejects.toThrow('File not found')
    })

    it('refuses a deleted application and takes its copy back', async () => {
        const tracker = await makeApplicationTracker()
        await DeleteApplicationTracker(tracker.id)
        await expect(
            LinkApplicationFile(tracker.id, 'resume', await outsideFile()),
        ).rejects.toThrow(AppError)
        expect(await readdir(path.join(testDir(), 'attachments'))).toEqual([])
    })
})

describe('linking the same thing twice', () => {
    it('refuses a file already attached to the application, also under another name', async () => {
        const tracker = await makeApplicationTracker()
        await LinkApplicationFile(tracker.id, 'resume', await outsideFile('a.pdf', 'same'))
        for (const again of [
            await outsideFile('a.pdf', 'same'),
            await outsideFile('b.pdf', 'same'),
        ])
            await expect(LinkApplicationFile(tracker.id, 'cover-letter', again)).rejects.toThrow(
                'That file is already attached to this application',
            )
    })

    it('refuses a document already linked to the application', async () => {
        const tracker = await makeApplicationTracker()
        await putDoc('A', doc('doc-1'))
        const link = { applicationTrackerId: tracker.id, kind: 'resume', path: 'A' } as const
        await LinkApplicationDocument(link)
        await expect(LinkApplicationDocument(link)).rejects.toThrow(AppError)
    })

    it('lets two applications attach the same file, each with its own copy', async () => {
        const file = await outsideFile()
        const a = await LinkApplicationFile((await makeApplicationTracker()).id, 'resume', file)
        const b = await LinkApplicationFile((await makeApplicationTracker()).id, 'resume', file)
        expect(await ApplicationFilePath(a)).not.toBe(await ApplicationFilePath(b))
    })

    it('allows attaching again after an unlink', async () => {
        const tracker = await makeApplicationTracker()
        const file = await outsideFile()
        await DeleteApplicationDocument(await LinkApplicationFile(tracker.id, 'resume', file))
        await expect(LinkApplicationFile(tracker.id, 'resume', file)).resolves.toBeTypeOf('string')
    })
})

describe('resolving where links point', () => {
    it('names a file whose copy exists and nulls one whose copy is gone', async () => {
        const tracker = await makeApplicationTracker()
        const kept = await LinkApplicationFile(tracker.id, 'resume', await outsideFile('kept.pdf'))
        const gone = await LinkApplicationFile(tracker.id, 'resume', await outsideFile('gone.pdf'))
        await removeCopy(gone)

        const found = await targets(tracker.id)
        expect(found.get(kept)).toMatchObject({ name: 'kept.pdf' })
        expect(found.get(gone)).toEqual({ id: gone, name: null, path: null })
    })

    it('follows a document through a rename and a move', async () => {
        const tracker = await makeApplicationTracker()
        await putDoc('A', doc('doc-1'))
        const id = await LinkApplicationDocument({
            applicationTrackerId: tracker.id,
            kind: 'resume',
            path: 'A',
        })
        await mkdir(inFolder('jobs'))
        await rename(inFolder('A'), inFolder('jobs/Acme'))

        expect((await targets(tracker.id)).get(id)).toEqual({
            id,
            name: 'Acme',
            path: 'jobs/Acme',
        })
    })

    it('nulls a document no file in the folder has the id of', async () => {
        const tracker = await makeApplicationTracker()
        await putDoc('A', doc('doc-1'))
        const id = await LinkApplicationDocument({
            applicationTrackerId: tracker.id,
            kind: 'resume',
            path: 'A',
        })
        await rm(inFolder('A'), { recursive: true })
        expect((await targets(tracker.id)).get(id)?.path).toBeNull()
    })

    it('keeps the original when a copy made later shares the id, though the copy lists first (sc-521)', async () => {
        const tracker = await makeApplicationTracker()
        await putDoc('B', doc('doc-1'))
        const id = await LinkApplicationDocument({
            applicationTrackerId: tracker.id,
            kind: 'resume',
            path: 'B',
        })
        // Later, so its folder is the newer one.
        await new Promise((r) => setTimeout(r, 30))
        await putDoc('A', doc('doc-1'))
        expect((await targets(tracker.id)).get(id)?.path).toBe('B')
    })

    it('ignores a loose markdown file with the id, even one listed first', async () => {
        const tracker = await makeApplicationTracker()
        await putDoc('B', doc('doc-1'))
        const id = await LinkApplicationDocument({
            applicationTrackerId: tracker.id,
            kind: 'resume',
            path: 'B',
        })
        await put(inFolder('A.md'), doc('doc-1'))
        expect((await targets(tracker.id)).get(id)?.path).toBe('B')
    })

    it('leaves out unlinked rows', async () => {
        const tracker = await makeApplicationTracker()
        const id = await LinkApplicationFile(tracker.id, 'resume', await outsideFile())
        await DeleteApplicationDocument(id)
        expect(await ResolveApplicationDocuments(tracker.id)).toEqual([])
    })
})

describe('opening a file link', () => {
    it('hands back the copy, never the original', async () => {
        const tracker = await makeApplicationTracker()
        const file = await outsideFile()
        const id = await LinkApplicationFile(tracker.id, 'resume', file)
        expect(await ApplicationFilePath(id)).not.toBe(file)
    })

    it('says "File not found" once the copy is gone', async () => {
        const tracker = await makeApplicationTracker()
        const id = await LinkApplicationFile(tracker.id, 'resume', await outsideFile())
        await removeCopy(id)
        await expect(ApplicationFilePath(id)).rejects.toThrow('File not found')
    })

    it('refuses a stored name that would leave its folder', async () => {
        const tracker = await makeApplicationTracker()
        const id = await LinkApplicationFile(tracker.id, 'resume', await outsideFile())
        await writableDb()
            .update(schema.applicationDocumentTable)
            .set({ fileName: '../../test.db' })
            .where(eq(schema.applicationDocumentTable.id, id))
        await expect(ApplicationFilePath(id)).rejects.toThrow('File not found')
    })

    it('refuses a document link and an unlinked one', async () => {
        const tracker = await makeApplicationTracker()
        await putDoc('A', doc('doc-1'))
        const docLink = await LinkApplicationDocument({
            applicationTrackerId: tracker.id,
            kind: 'resume',
            path: 'A',
        })
        const unlinked = await LinkApplicationFile(tracker.id, 'resume', await outsideFile())
        await DeleteApplicationDocument(unlinked)
        await expect(ApplicationFilePath(docLink)).rejects.toThrow(AppError)
        await expect(ApplicationFilePath(unlinked)).rejects.toThrow(AppError)
    })
})

describe('reading a linked PDF for its tab', () => {
    it("reads the link's own file", async () => {
        const tracker = await makeApplicationTracker()
        const id = await LinkApplicationFile(tracker.id, 'resume', await outsideFile('Mine.PDF'))
        expect(Buffer.from(await ReadApplicationPdf(id)).toString()).toBe('pdf bytes of Mine.PDF')
    })

    it('refuses a file that is not a PDF, and a document link', async () => {
        const tracker = await makeApplicationTracker()
        const docx = await LinkApplicationFile(tracker.id, 'resume', await outsideFile('a.docx'))
        await putDoc('A', doc('doc-1'))
        const docLink = await LinkApplicationDocument({
            applicationTrackerId: tracker.id,
            kind: 'resume',
            path: 'A',
        })
        await expect(ReadApplicationPdf(docx)).rejects.toThrow('only PDF files can be previewed')
        await expect(ReadApplicationPdf(docLink)).rejects.toThrow(AppError)
    })
})

describe("deleting never touches the user's file", () => {
    it('unlinking leaves the file, its copy and the document in place', async () => {
        const tracker = await makeApplicationTracker()
        const file = await outsideFile()
        await putDoc('A', doc('doc-1'))
        const fileLink = await LinkApplicationFile(tracker.id, 'resume', file)
        const copy = await ApplicationFilePath(fileLink)
        const docLink = await LinkApplicationDocument({
            applicationTrackerId: tracker.id,
            kind: 'resume',
            path: 'A',
        })
        await DeleteApplicationDocument(fileLink)
        await DeleteApplicationDocument(docLink)
        expect(existsSync(file)).toBe(true)
        expect(existsSync(copy)).toBe(true)
        expect(existsSync(inFolder('A'))).toBe(true)
    })

    it('deleting the application unlinks its documents and keeps the files', async () => {
        const tracker = await makeApplicationTracker()
        const file = await outsideFile()
        const id = await LinkApplicationFile(tracker.id, 'resume', file)
        await DeleteApplicationTracker(tracker.id)

        expect((await rawRow(schema.applicationDocumentTable, id))?.objectDeleted).not.toBeNull()
        expect(existsSync(file)).toBe(true)
    })

    it('restoring the application brings its links back', async () => {
        const tracker = await makeApplicationTracker()
        const id = await LinkApplicationFile(tracker.id, 'resume', await outsideFile())
        await DeleteApplicationTracker(tracker.id)
        await RestoreApplicationTracker(tracker.id)
        expect((await GetApplicationTracker(tracker.id))?.documents.map((d) => d.id)).toEqual([id])
    })
})

describe('deleting a document', () => {
    it('sends it to the trash and drops every link to it, and only those', async () => {
        const first = await makeApplicationTracker()
        const second = await makeApplicationTracker()
        await putDoc('jobs/Acme', doc('doc-1'))
        await putDoc('Other', doc('doc-2'))
        const link = (trackerId: string, path: string) =>
            LinkApplicationDocument({ applicationTrackerId: trackerId, kind: 'resume', path })
        const a = await link(first.id, 'jobs/Acme')
        const b = await link(second.id, 'jobs/Acme')
        const kept = await link(first.id, 'Other')
        const fileLink = await LinkApplicationFile(first.id, 'resume', await outsideFile())

        await DeleteLinkedDocument('jobs/Acme')

        expect(existsSync(inFolder('jobs/Acme'))).toBe(false)
        for (const id of [a, b])
            expect((await rawRow(schema.applicationDocumentTable, id))?.objectDeleted).toBeTruthy()
        for (const id of [kept, fileLink])
            expect((await rawRow(schema.applicationDocumentTable, id))?.objectDeleted).toBeNull()
    })

    // A folded id is more than one plain line, so the app can't give the copy its own (sc-521).
    const unrepairable = (id: string) => `---\nid: >-\n  ${id}\nkind: resume\n---\n\nBody\n`

    it('keeps the links when the deleted copy only shares the id (sc-406)', async () => {
        const tracker = await makeApplicationTracker()
        await putDoc('Acme', doc('doc-1'))
        const id = await LinkApplicationDocument({
            applicationTrackerId: tracker.id,
            kind: 'resume',
            path: 'Acme',
        })
        await putDoc('Z copy', unrepairable('doc-1'))

        await DeleteLinkedDocument('Z copy')

        expect(existsSync(inFolder('Z copy'))).toBe(false)
        expect((await rawRow(schema.applicationDocumentTable, id))?.objectDeleted).toBeNull()
        expect((await targets(tracker.id)).get(id)?.path).toBe('Acme')
    })

    it('drops the links when the deleted document is the one they point at', async () => {
        const tracker = await makeApplicationTracker()
        await putDoc('Acme', doc('doc-1'))
        const id = await LinkApplicationDocument({
            applicationTrackerId: tracker.id,
            kind: 'resume',
            path: 'Acme',
        })
        await putDoc('Z copy', unrepairable('doc-1'))

        await DeleteLinkedDocument('Acme')

        expect((await rawRow(schema.applicationDocumentTable, id))?.objectDeleted).toBeTruthy()
    })

    it("removes an application's folder once its last document is deleted", async () => {
        await putDoc('jobs/Acme - Engineer/Resume', doc('doc-1'))
        await putDoc('jobs/Acme - Engineer/Cover Letter', doc('doc-2'))
        await put(inFolder('jobs/Acme - Engineer/.DS_Store'), '')

        await DeleteLinkedDocument('jobs/Acme - Engineer/Resume')
        expect(existsSync(inFolder('jobs/Acme - Engineer'))).toBe(true)
        await DeleteLinkedDocument('jobs/Acme - Engineer/Cover Letter')
        expect(existsSync(inFolder('jobs/Acme - Engineer'))).toBe(false)
        expect(existsSync(inFolder('jobs'))).toBe(true)
    })

    it('leaves a folder outside the application folders', async () => {
        await putDoc('letters/Only', doc('doc-1'))
        await DeleteLinkedDocument('letters/Only')
        expect(existsSync(inFolder('letters'))).toBe(true)
    })

    it('deletes a loose markdown file nothing links', async () => {
        await put(inFolder('loose.md'), doc('doc-1'))
        await DeleteLinkedDocument('loose.md')
        expect(existsSync(inFolder('loose.md'))).toBe(false)
    })

    it('refuses a non-markdown file and one outside the folder, keeping the links', async () => {
        const tracker = await makeApplicationTracker()
        await put(inFolder('scan.pdf'), 'pdf')
        await outsideFile('secret.md')
        for (const bad of ['scan.pdf', '../elsewhere/secret.md'])
            await expect(DeleteLinkedDocument(bad)).rejects.toThrow(AppError)
        expect(existsSync(inFolder('scan.pdf'))).toBe(true)
        expect((await GetApplicationTracker(tracker.id))?.documents).toEqual([])
    })
})

describe('undoing an unlink', () => {
    it('brings the link back with its copy and attached date', async () => {
        const tracker = await makeApplicationTracker()
        const id = await LinkApplicationFile(tracker.id, 'resume', await outsideFile())
        const before = (await GetApplicationTracker(tracker.id))!.documents[0]!
        await DeleteApplicationDocument(id)
        expect(await SweepAttachments()).toBe(0)
        expect(await RestoreApplicationDocument(id)).toBe(true)
        expect((await GetApplicationTracker(tracker.id))?.documents).toMatchObject([
            { id, objectCreated: before.objectCreated },
        ])
        expect(await readFile(await ApplicationFilePath(id), 'utf8')).toBe(
            'pdf bytes of resume.pdf',
        )
    })

    it('is refused once the same file was linked again', async () => {
        const tracker = await makeApplicationTracker()
        const file = await outsideFile()
        const id = await LinkApplicationFile(tracker.id, 'resume', file)
        await DeleteApplicationDocument(id)
        await LinkApplicationFile(tracker.id, 'resume', file)
        await expect(RestoreApplicationDocument(id)).rejects.toThrow(AppError)
    })

    it('returns false for a live or missing link', async () => {
        const tracker = await makeApplicationTracker()
        const id = await LinkApplicationFile(tracker.id, 'resume', await outsideFile())
        expect(await RestoreApplicationDocument(id)).toBe(false)
        expect(await RestoreApplicationDocument(crypto.randomUUID())).toBe(false)
    })
})

describe('sweeping attached copies', () => {
    it('removes a copy whose row is gone and keeps live, deleted and fresh ones', async () => {
        const tracker = await makeApplicationTracker()
        const live = await LinkApplicationFile(tracker.id, 'resume', await outsideFile('live.pdf'))
        const deleted = await LinkApplicationFile(tracker.id, 'resume', await outsideFile('d.pdf'))
        const purged = await LinkApplicationFile(tracker.id, 'resume', await outsideFile('p.pdf'))
        const purgedCopy = await ApplicationFilePath(purged)
        await DeleteApplicationDocument(deleted)
        await writableDb()
            .delete(schema.applicationDocumentTable)
            .where(eq(schema.applicationDocumentTable.id, purged))

        // Just written, so it could be an attach whose row hasn't landed yet.
        expect(await SweepAttachments()).toBe(0)
        const hourAgo = new Date(Date.now() - 60 * 60 * 1000)
        await utimes(path.dirname(purgedCopy), hourAgo, hourAgo)
        expect(await SweepAttachments()).toBe(1)
        expect(existsSync(path.dirname(purgedCopy))).toBe(false)
        expect(existsSync(await ApplicationFilePath(live))).toBe(true)
        await RestoreApplicationDocument(deleted)
        expect(existsSync(await ApplicationFilePath(deleted))).toBe(true)
    })
})

describe('usage events', () => {
    it('counts a picked folder document as linked by pick, with its kind', async () => {
        const tracker = await makeApplicationTracker()
        await putDoc('Letter', '---\nid: doc-1\nkind: cover-letter\n---\n')
        const usage = recordUsage()
        await LinkApplicationDocument({
            applicationTrackerId: tracker.id,
            kind: 'cover-letter',
            path: 'Letter',
        })
        expect(usage.sent()).toEqual([
            {
                name: 'document linked',
                props: { kind: 'cover-letter', how: 'pick', origin: 'app' },
            },
        ])
    })

    it('counts a document made for an application as created there and linked as new', async () => {
        await putDoc('Template', '---\nid: t-1\nkind: resume\ntemplate: default\n---\n')
        const tracker = await makeApplicationTracker()
        const usage = recordUsage()
        await CreateApplicationDocument({
            applicationTrackerId: tracker.id,
            kind: 'resume',
            name: 'Resume',
            sourcePath: null,
        })
        expect(usage.sent()).toEqual([
            {
                name: 'document created',
                props: { kind: 'resume', source: 'application', origin: 'app' },
            },
            { name: 'document linked', props: { kind: 'resume', how: 'new', origin: 'app' } },
        ])
    })

    it('counts a document "Tailor with AI" made for an application as linked by tailoring', async () => {
        await putDoc('Template', '---\nid: t-1\nkind: resume\ntemplate: default\n---\n')
        const tracker = await makeApplicationTracker()
        const usage = recordUsage()
        await CreateApplicationDocument({
            applicationTrackerId: tracker.id,
            kind: 'resume',
            name: 'Resume',
            sourcePath: null,
            via: 'tailor',
        })
        expect(usage.named('document linked')).toEqual([
            { kind: 'resume', how: 'tailor_ai', origin: 'app' },
        ])
    })

    it('counts an attached file as created by attaching and linked by attach', async () => {
        const tracker = await makeApplicationTracker()
        const file = await outsideFile('Jane Doe resume.pdf')
        const usage = recordUsage()
        await LinkApplicationFile(tracker.id, 'resume', file)
        expect(usage.sent()).toEqual([
            {
                name: 'document created',
                props: { kind: 'resume', source: 'attached', origin: 'app' },
            },
            { name: 'document linked', props: { kind: 'resume', how: 'attach', origin: 'app' } },
        ])
    })

    it('counts nothing for a link that is refused', async () => {
        const file = await outsideFile()
        const usage = recordUsage()
        const gone = '9b2e6d10-4c3a-4f7e-9a8b-1c2d3e4f5a6b'
        await expect(LinkApplicationFile(gone, 'resume', file)).rejects.toThrow(AppError)
        expect(usage.sent()).toEqual([])
    })

    it('counts marking sent, not clearing it', async () => {
        const link = await makeApplicationDocument({ kind: 'cover-letter' })
        const usage = recordUsage()
        await SetApplicationDocumentSent(link.id, true)
        await SetApplicationDocumentSent(link.id, false)
        expect(usage.named('document marked sent')).toEqual([
            { kind: 'cover-letter', source: 'link', origin: 'app' },
        ])
    })

    it("counts the Applied step's mark by its source", async () => {
        const link = await makeApplicationDocument({ kind: 'resume' })
        const usage = recordUsage()
        await SetApplicationDocumentSent(link.id, true, 'applied_step')
        expect(usage.named('document marked sent')).toEqual([
            { kind: 'resume', source: 'applied_step', origin: 'app' },
        ])
    })
})
