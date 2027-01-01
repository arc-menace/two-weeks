// The resume folder: the path guard that keeps every operation inside it, the
// document folders and their round trips, the atomic save and the folder setting.
import { existsSync } from 'node:fs'
import {
    lstat,
    mkdir,
    readdir,
    readFile,
    rename,
    rm,
    stat,
    symlink,
    truncate,
    utimes,
    writeFile,
} from 'node:fs/promises'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('node:fs/promises', async (importOriginal) => {
    const real = await importOriginal<typeof import('node:fs/promises')>()
    return {
        ...real,
        lstat: vi.fn(real.lstat),
        readdir: vi.fn(real.readdir),
        readFile: vi.fn(real.readFile),
        rename: vi.fn(real.rename),
        stat: vi.fn(real.stat),
        writeFile: vi.fn(real.writeFile),
    }
})

import {
    CreateDocument,
    CreateDocumentFolder,
    DeleteDocument,
    DocumentAbsolutePath,
    MakeDocument,
    MoveDocument,
    ReadDocument,
    ReadDocumentStyle,
    ReadPdf,
    RenameDocument,
    SaveDocumentAs,
    TrashFolderIfEmpty,
    WriteDocument,
    WriteDocumentStyle,
} from '../../../src/main/documents/documentFiles'
import {
    FindDocumentPaths,
    IndexDocuments,
    ListDocuments,
} from '../../../src/main/documents/documentListing'
import { GetResumeFolder } from '../../../src/main/documents/documentRoots'
import {
    initDocumentStore,
    own,
    stopWatching,
} from '../../../src/main/documents/documentStoreState'
import {
    CopyDocumentInto,
    CreateStarter,
    CreateStartersIfEmpty,
    DefaultTemplatePath,
    NewFromTemplate,
    ReplaceDocumentStyle,
    SetTemplate,
} from '../../../src/main/documents/documentTemplates'
import { saveResumeFolders, WatchResumeFolder } from '../../../src/main/documents/resumeFolders'
import { AppError } from '../../../src/main/handlers/shared'
import { MAX_DOCUMENT_BYTES, MAX_PDF_BYTES, parseFrontMatter } from '../../../src/shared/documents'
import { setupTestDb, testDir } from '../helpers/db'
import { sendDocumentEdits } from '../../../src/main/telemetry/telemetry'
import { recordUsage } from '../helpers/usage'
import { makeUser } from '../helpers/factories'

setupTestDb()

const STARTERS = path.resolve('typst-templates/starters')

let root: string
let outside: string
const trashed: string[] = []

beforeEach(async () => {
    root = path.join(testDir(), 'resumes')
    outside = path.join(testDir(), 'outside')
    await rm(root, { recursive: true, force: true })
    await rm(outside, { recursive: true, force: true })
    await mkdir(outside, { recursive: true })
    await writeFile(path.join(outside, 'secret.md'), 'secret')
    trashed.length = 0
    initDocumentStore({
        defaultFolder: root,
        startersFolder: STARTERS,
        trash: async (target) => {
            trashed.push(target)
            await rm(target, { recursive: true })
        },
    })
    await makeUser()
})

const file = (relative: string) => path.join(root, ...relative.split('/'))

async function put(relative: string, content: string) {
    await mkdir(path.dirname(file(relative)), { recursive: true })
    await writeFile(file(relative), content)
}

/** A document folder with its markdown and a template. */
async function doc(relative: string, content: string, template = '// look') {
    await put(`${relative}/document.md`, content)
    await put(`${relative}/pandoc-template.typ`, template)
}

const markdown = (relative: string) => readFile(file(`${relative}/document.md`), 'utf8')
const classic = (kind: string) => readFile(path.join(STARTERS, 'classic', `${kind}.typ`), 'utf8')

describe('path guard', () => {
    const escapes = [
        '../outside/secret.md',
        'a/../../outside/secret.md',
        '..\\outside\\secret.md',
        '/etc/passwd',
        'C:\\Windows\\win.ini',
        'C:secret.md',
        '\\\\server\\share\\x.md',
        'a\0.md',
    ]

    it.each(escapes)('refuses %j on every operation', async (bad) => {
        await doc('real', 'x')
        const attempts = [
            () => ReadDocument(bad),
            () => WriteDocument(bad, 'x'),
            () => CreateDocument(bad, 'resume'),
            () => CreateDocumentFolder(bad),
            () => RenameDocument(bad, 'y'),
            () => MoveDocument(bad, ''),
            () => MoveDocument('real', bad),
            () => DeleteDocument(bad),
            () => MakeDocument(bad),
        ]
        for (const attempt of attempts) await expect(attempt()).rejects.toBeInstanceOf(AppError)
        expect(await readFile(path.join(outside, 'secret.md'), 'utf8')).toBe('secret')
        expect(trashed).toEqual([])
    })

    it('refuses a path through a symlink that leads out of the folder', async () => {
        await mkdir(root, { recursive: true })
        await symlink(outside, file('link'), 'junction')
        await expect(ReadDocument('link')).rejects.toBeInstanceOf(AppError)
        await expect(WriteDocument('link/x', 'pwned')).rejects.toBeInstanceOf(AppError)
        await expect(CreateDocument('link/new', 'resume')).rejects.toBeInstanceOf(AppError)
        await expect(DeleteDocument('link/secret.md')).rejects.toBeInstanceOf(AppError)
        expect(await readFile(path.join(outside, 'secret.md'), 'utf8')).toBe('secret')
        expect(existsSync(path.join(outside, 'new'))).toBe(false)
    })

    it('leaves symlinks and dot entries out of the list', async () => {
        await put('a.md', 'x')
        await put('.history/x.md', 'x')
        await symlink(outside, file('link'), 'junction')
        expect((await ListDocuments()).map((n) => n.name)).toEqual(['a.md'])
    })

    it('treats a symlinked document.md as no document', async () => {
        await mkdir(file('Linked'), { recursive: true })
        await symlink(path.join(outside, 'secret.md'), file('Linked/document.md'))
        await expect(ReadDocument('Linked')).rejects.toThrow('Linked is not a document')
        expect((await ListDocuments()).map((n) => n.type)).toEqual(['folder'])
    })

    it('refuses names that would not be valid on every platform', async () => {
        for (const name of ['', '  ', 'a:b', 'a*b', '.hidden', 'dots.', 'ok/bad?'])
            await expect(CreateDocument(name, 'resume')).rejects.toBeInstanceOf(AppError)
    })
})

describe('document folders', () => {
    it('creates a folder with document.md and the default look, then reads it back', async () => {
        const created = await CreateDocument('Applications/Acme/Cover', 'cover-letter')
        expect(created.path).toBe('Applications/Acme/Cover')
        expect(created.kind).toBe('cover-letter')
        expect(created.id).toMatch(/^[0-9a-f-]{36}$/)
        expect((await readdir(file('Applications/Acme/Cover'))).sort()).toEqual([
            'document.md',
            'style.typ',
        ])
        expect(await readFile(file('Applications/Acme/Cover/style.typ'), 'utf8')).toBe(
            await classic('cover-letter'),
        )
        expect(await ReadDocument('Applications/Acme/Cover')).toMatchObject({
            id: created.id,
            content: created.content,
        })
    })

    it('refuses to create over anything already there', async () => {
        await doc('A', 'mine')
        await expect(CreateDocument('A', 'resume')).rejects.toThrow(/already there/)
        expect(await markdown('A')).toBe('mine')
    })

    it('refuses to put a document, folder or move inside a document', async () => {
        await doc('Resume', 'x')
        await put('loose.md', 'x')
        await expect(CreateDocument('Resume/Inner', 'resume')).rejects.toThrow(
            'Resume is a document, not a folder',
        )
        await expect(CreateDocumentFolder('Resume/sub')).rejects.toThrow(/is a document/)
        await expect(MoveDocument('loose.md', 'Resume')).rejects.toThrow(/is a document/)
        expect(await readdir(file('Resume'))).toHaveLength(2)
    })

    it('saves document.md and keeps the id across saves', async () => {
        const { id } = await CreateDocument('R', 'resume')
        const saved = await WriteDocument('R', `---\nid: ${id}\nkind: resume\n---\n\n# Jane`)
        expect(saved.id).toBe(id)
        expect(await markdown('R')).toContain('# Jane')
    })

    it('gives a document without front matter an id on its first save', async () => {
        await doc('Plain', '# Plain')
        expect((await ReadDocument('Plain')).id).toBeNull()
        const saved = await WriteDocument('Plain', '# Plain, edited')
        expect(saved.id).not.toBeNull()
        expect(saved.content.endsWith('# Plain, edited')).toBe(true)
        expect(parseFrontMatter(await markdown('Plain')).id).toBe(saved.id)
    })

    it('recreates a deleted document with the default look, but never adds a template beside one', async () => {
        await WriteDocument('jobs/Gone', '---\nkind: cover-letter\n---\n\nHi')
        expect(await readFile(file('jobs/Gone/style.typ'), 'utf8')).toBe(
            await classic('cover-letter'),
        )
        await put('Kept/document.md', 'x')
        await WriteDocument('Kept', 'y')
        expect(await readdir(file('Kept'))).toEqual(['document.md'])
    })

    it('saves a document deleted while open under a new name with the default look', async () => {
        const saved = await SaveDocumentAs('Elsewhere', '---\nid: keep\n---\n\nText')
        expect(saved).toMatchObject({ path: 'Elsewhere', id: 'keep' })
        expect(existsSync(file('Elsewhere/style.typ'))).toBe(true)
        await expect(SaveDocumentAs('Elsewhere', 'x')).rejects.toThrow(/already there/)
    })

    it('renames a document as one folder rename, keeping its files and id', async () => {
        const { id } = await CreateDocument('Old', 'resume')
        await put('Old/photo.png', 'png')
        expect(await RenameDocument('Old', 'New')).toBe('New')
        expect(existsSync(file('Old'))).toBe(false)
        expect((await readdir(file('New'))).sort()).toEqual([
            'document.md',
            'photo.png',
            'style.typ',
        ])
        expect((await ReadDocument('New')).id).toBe(id)
    })

    it('allows a rename that only changes case', async () => {
        await doc('resume', 'x')
        expect(await RenameDocument('resume', 'Resume')).toBe('Resume')
        expect(await readdir(root)).toEqual(['Resume'])
    })

    it('refuses to rename onto an existing document', async () => {
        await doc('A', 'a')
        await doc('B', 'b')
        await expect(RenameDocument('A', 'B')).rejects.toThrow(/already there/)
        expect(await markdown('B')).toBe('b')
    })

    it('moves documents and folders, and not a folder into itself', async () => {
        await doc('Masters/Resume', 'x')
        await CreateDocumentFolder('Archive')
        expect(await MoveDocument('Masters/Resume', 'Archive')).toBe('Archive/Resume')
        expect(await MoveDocument('Archive/Resume', '')).toBe('Resume')
        expect(await MoveDocument('Masters', 'Archive')).toBe('Archive/Masters')
        await expect(MoveDocument('Archive', 'Archive/Masters')).rejects.toThrow(/inside itself/)
        await expect(MoveDocument('Resume', 'missing')).rejects.toThrow(/not a folder/)
    })

    it('creates folders with their parents and refuses an existing one', async () => {
        expect(await CreateDocumentFolder('a/b')).toBe('a/b')
        await expect(CreateDocumentFolder('a/b')).rejects.toThrow(/already there/)
    })

    it('deletes documents, loose markdown and folders through the trash', async () => {
        await doc('Old/Resume', 'x')
        await doc('Letter', 'x')
        await put('b.md', 'x')
        await DeleteDocument('Letter')
        await DeleteDocument('b.md')
        await DeleteDocument('Old')
        expect(trashed).toEqual([file('Letter'), file('b.md'), file('Old')])
        expect(await ListDocuments()).toEqual([])
    })

    it('lists folders first, then documents and files by name, without a document inside', async () => {
        await put('b.md', 'x')
        await put('a.pdf', 'x')
        await doc('Z/Resume', 'x')
        await put('Z/Resume/photo.pdf', 'x')
        await doc('resume 10', 'x')
        await doc('resume 9', 'x')
        const list = await ListDocuments()
        expect(list.map((n) => [n.path, n.type])).toEqual([
            ['Z', 'folder'],
            ['a.pdf', 'other'],
            ['b.md', 'markdown'],
            ['resume 9', 'document'],
            ['resume 10', 'document'],
        ])
        expect(list[0]).toMatchObject({ children: [{ path: 'Z/Resume', type: 'document' }] })
    })

    it('treats files other than documents as read-only', async () => {
        await put('scan.pdf', 'pdf')
        await put('loose.md', 'loose')
        await expect(ReadDocument('scan.pdf')).rejects.toBeInstanceOf(AppError)
        await expect(ReadDocument('loose.md')).rejects.toBeInstanceOf(AppError)
        await expect(WriteDocument('scan.pdf', 'x')).rejects.toBeInstanceOf(AppError)
        await expect(WriteDocument('loose.md', 'x')).rejects.toBeInstanceOf(AppError)
        await expect(RenameDocument('scan.pdf', 'x.pdf')).rejects.toBeInstanceOf(AppError)
        await expect(MoveDocument('scan.pdf', '')).rejects.toBeInstanceOf(AppError)
        await expect(DeleteDocument('scan.pdf')).rejects.toBeInstanceOf(AppError)
        expect(await readFile(file('scan.pdf'), 'utf8')).toBe('pdf')
        expect(await readFile(file('loose.md'), 'utf8')).toBe('loose')
    })

    it('reads a PDF for the preview, and nothing else', async () => {
        await put('Jobs/scan.pdf', '%PDF-1.7')
        await put('a.md', '# A')
        expect(Buffer.from(await ReadPdf('Jobs/scan.pdf')).toString()).toBe('%PDF-1.7')
        await expect(ReadPdf('a.md')).rejects.toThrow('only PDF files can be previewed')
        await expect(ReadPdf('../outside.pdf')).rejects.toBeInstanceOf(AppError)
        await expect(ReadPdf('gone.pdf')).rejects.toThrow(
            "Couldn't open gone.pdf: it no longer exists",
        )
    })

    it('says when a document is gone', async () => {
        await mkdir(root, { recursive: true })
        await expect(ReadDocument('Missing')).rejects.toThrow(
            "Couldn't open Missing: it no longer exists",
        )
    })
})

describe('making a loose file a document', () => {
    it('moves the file into a folder of its name as document.md, with the default look', async () => {
        await put('drafts/old idea.md', '---\nid: o1\nkind: cover-letter\n---\n\nText')
        const made = await MakeDocument('drafts/old idea.md')
        expect(made).toMatchObject({ path: 'drafts/old idea', id: 'o1', kind: 'cover-letter' })
        expect(existsSync(file('drafts/old idea.md'))).toBe(false)
        expect(await readFile(file('drafts/old idea/style.typ'), 'utf8')).toBe(
            await classic('cover-letter'),
        )
    })

    it('takes the next free name, and refuses what is not loose markdown', async () => {
        await put('a.md', 'x')
        await put('a/keep.txt', 'x')
        expect((await MakeDocument('a.md')).path).toBe('a 2')
        await put('scan.pdf', 'x')
        await expect(MakeDocument('scan.pdf')).rejects.toBeInstanceOf(AppError)
        await expect(MakeDocument('a 2')).rejects.toBeInstanceOf(AppError)
    })
})

describe('the style file (sc-318)', () => {
    it('reads and saves whichever look file the document has', async () => {
        await CreateDocument('R', 'resume')
        expect(await ReadDocumentStyle('R')).toEqual({
            path: 'R',
            name: 'style.typ',
            content: await classic('resume'),
        })
        expect(await WriteDocumentStyle('R', '// mine\n')).toMatchObject({ name: 'style.typ' })
        expect(await readFile(file('R/style.typ'), 'utf8')).toBe('// mine\n')

        await doc('Full', 'x')
        await WriteDocumentStyle('Full', '$body$\n')
        expect(await ReadDocumentStyle('Full')).toMatchObject({
            name: 'pandoc-template.typ',
            content: '$body$\n',
        })
        expect(existsSync(file('Full/style.typ'))).toBe(false)
    })

    it('refuses a document with both look files or neither, a loose file and a style too large', async () => {
        await doc('Both', 'x')
        await put('Both/style.typ', '// style')
        await expect(ReadDocumentStyle('Both')).rejects.toThrow('has both style.typ')
        await expect(WriteDocumentStyle('Both', 'x')).rejects.toThrow('has both style.typ')
        await put('None/document.md', 'x')
        await expect(ReadDocumentStyle('None')).rejects.toThrow('has no style.typ')
        await put('loose.md', 'x')
        await expect(ReadDocumentStyle('loose.md')).rejects.toThrow('loose.md is not a document')
        await expect(WriteDocumentStyle('Both', 'x'.repeat(256 * 1024 + 1))).rejects.toThrow(
            'the style is too large',
        )
    })

    it('replaces the look with a template’s, leaving document.md alone', async () => {
        await CreateDocument('R', 'resume')
        const before = await markdown('R')
        await doc('Template', '---\nkind: resume\ntemplate: true\n---\n', '$body$\n')

        expect(await ReplaceDocumentStyle('R', 'Template')).toMatchObject({
            name: 'pandoc-template.typ',
            content: '$body$\n',
        })
        expect((await readdir(file('R'))).sort()).toEqual(['document.md', 'pandoc-template.typ'])
        expect(await markdown('R')).toBe(before)

        await CreateDocument('Sans', 'resume')
        await WriteDocumentStyle('Sans', '// sans\n')
        await ReplaceDocumentStyle('R', 'Sans')
        expect((await readdir(file('R'))).sort()).toEqual(['document.md', 'style.typ'])
        expect(await readFile(file('R/style.typ'), 'utf8')).toBe('// sans\n')
    })

    it("takes a full template's saved settings with it, and drops them for a style (sc-324)", async () => {
        await CreateDocument('R', 'resume')
        await doc('Template', '---\nkind: resume\ntemplate: true\n---\n', '$body$\n')
        await put('Template/template-settings.json', '{"gap":{"type":"length"}}')
        await ReplaceDocumentStyle('R', 'Template')
        expect(await readFile(file('R/template-settings.json'), 'utf8')).toBe(
            '{"gap":{"type":"length"}}',
        )
        await CreateDocument('Sans', 'resume')
        await ReplaceDocumentStyle('R', 'Sans')
        expect((await readdir(file('R'))).sort()).toEqual(['document.md', 'style.typ'])
    })

    it('refuses a source of another kind, or the document itself', async () => {
        await CreateDocument('R', 'resume')
        await CreateDocument('C', 'cover-letter')
        await expect(ReplaceDocumentStyle('R', 'C')).rejects.toThrow(
            'C is a cover letter, not a resume',
        )
        await expect(ReplaceDocumentStyle('R', 'R')).rejects.toThrow("R can't take its own style")
        expect(await readFile(file('R/style.typ'), 'utf8')).toBe(await classic('resume'))
    })
})

describe('atomic save', () => {
    const before = '---\nid: keep\n---\n\nold'

    it('leaves the old file whole when the rename fails', async () => {
        await doc('R', before)
        vi.mocked(rename).mockRejectedValueOnce(Object.assign(new Error('EIO'), { code: 'EIO' }))
        await expect(WriteDocument('R', '---\nid: keep\n---\n\nnew')).rejects.toThrow()
        expect(await markdown('R')).toBe(before)
        expect((await readdir(file('R'))).sort()).toEqual(['document.md', 'pandoc-template.typ'])
    })

    it('leaves the old file whole when writing the temp file fails', async () => {
        await doc('R', before)
        vi.mocked(writeFile).mockRejectedValueOnce(
            Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }),
        )
        await expect(WriteDocument('R', 'new')).rejects.toThrow("Couldn't save R: the disk is full")
        expect(await markdown('R')).toBe(before)
        expect((await readdir(file('R'))).sort()).toEqual(['document.md', 'pandoc-template.typ'])
    })

    // Windows refuses the rename while another program has the file open for a moment (sc-523).
    it('waits out a brief lock on the file on Windows', async () => {
        await doc('R', before)
        const platform = process.platform
        Object.defineProperty(process, 'platform', { value: 'win32' })
        const locked = () => Object.assign(new Error('EPERM'), { code: 'EPERM' })
        vi.mocked(rename).mockRejectedValueOnce(locked()).mockRejectedValueOnce(locked())
        try {
            await WriteDocument('R', '---\nid: keep\n---\n\nnew')
        } finally {
            Object.defineProperty(process, 'platform', { value: platform })
        }
        expect(await markdown('R')).toBe('---\nid: keep\n---\n\nnew')
    })
})

describe('templates', () => {
    const template = (kind: string, role = 'default', extra = '') =>
        `---\nid: t-${kind}\nkind: ${kind}\ntemplate: ${role}\n${extra}---\n\nBody\n`
    const roles = async () =>
        Object.fromEntries((await IndexDocuments()).map((e) => [e.path, e.template]))

    it('writes a starter per look and kind into an empty folder, Classic the defaults, once', async () => {
        await mkdir(path.join(root, '.hidden'), { recursive: true })
        expect(await CreateStartersIfEmpty()).toEqual(['Classic Resume', 'Classic Cover Letter'])
        expect(await CreateStartersIfEmpty()).toEqual([])
        expect(await roles()).toEqual({
            'Classic Cover Letter': 'default',
            'Classic Resume': 'default',
            'Sans Cover Letter': 'template',
            'Sans Resume': 'template',
        })
        const resume = parseFrontMatter(await markdown('Classic Resume'))
        expect(resume).toMatchObject({ kind: 'resume', template: 'default' })
        expect(resume.data).toMatchObject({ name: 'Test User', email: 'test@example.com' })
        const letter = parseFrontMatter(await markdown('Classic Cover Letter'))
        expect(letter).toMatchObject({ kind: 'cover-letter', template: 'default' })
        expect(letter.id).not.toBe(resume.id)
        expect(await readFile(file('Sans Resume/style.typ'), 'utf8')).toBe(
            await readFile(path.join(STARTERS, 'sans', 'resume.typ'), 'utf8'),
        )
    })

    it('leaves a folder with anything in it alone', async () => {
        await put('notes/x.txt', 'x')
        expect(await CreateStartersIfEmpty()).toEqual([])
        expect(await readdir(root)).toEqual(['notes'])
    })

    it('copies the whole template folder with a new id, without its template keys, recording the fork', async () => {
        await doc('T', template('resume', 'default', 'template-name: Main\nname: Jane\n'), 'look')
        await put('T/photo.png', 'png')
        await put('T/.scratch.tmp', 'x')
        const copy = await NewFromTemplate('T', 'jobs', 'Acme')
        expect(copy.path).toBe('jobs/Acme')
        expect(copy.id).not.toBe('t-resume')
        expect(copy.content).toBe(
            `---\nforkedFrom: t-resume\nid: ${copy.id}\nkind: resume\nname: Jane\n---\n\nBody\n`,
        )
        expect((await readdir(file('jobs/Acme'))).sort()).toEqual([
            'document.md',
            'pandoc-template.typ',
            'photo.png',
        ])
        expect(await readFile(file('jobs/Acme/pandoc-template.typ'), 'utf8')).toBe('look')
        expect(await roles()).toMatchObject({ T: 'default', 'jobs/Acme': null })
        await expect(NewFromTemplate('T', 'jobs', 'Acme')).rejects.toThrow(/already there/)
        expect((await NewFromTemplate('T', '', 'Top')).path).toBe('Top')
    })

    it('copies the picked template, not the default, and forks from it', async () => {
        await doc('Main', template('resume'))
        await doc('Lead', '---\nid: lead\nkind: resume\ntemplate: true\n---\n\nLead\n')
        const copy = await NewFromTemplate('Lead', 'jobs', 'Acme')
        expect(copy.content).toBe(
            `---\nforkedFrom: lead\nid: ${copy.id}\nkind: resume\n---\n\nLead\n`,
        )
    })

    it('finds the default template, falling back to the first one', async () => {
        await expect(DefaultTemplatePath('resume')).rejects.toThrow('There is no resume template')
        await doc('A', template('resume', 'true'))
        await doc('B', template('resume', 'true'))
        expect(await DefaultTemplatePath('resume')).toBe('A')
        await doc('C', template('resume'))
        expect(await DefaultTemplatePath('resume')).toBe('C')
        await expect(DefaultTemplatePath('cover-letter')).rejects.toThrow(
            'There is no cover letter template',
        )
    })

    it('never takes a loose markdown file as a template', async () => {
        await put('loose.md', template('resume'))
        await expect(DefaultTemplatePath('resume')).rejects.toThrow('There is no resume template')
    })

    it('keeps several templates of a kind', async () => {
        await doc('A', template('resume'))
        await doc('B', '---\nid: b\n---\n')
        await SetTemplate('B', 'template')
        expect(await roles()).toEqual({ A: 'default', B: 'template' })
    })

    it('moves the default within its kind, leaving the old one a template', async () => {
        await doc('A', template('resume'))
        await doc('B', template('resume', 'true'))
        await doc('CL', template('cover-letter'))
        await doc('C', '---\nid: c\n---\n')
        await SetTemplate('C', 'default')
        expect(await roles()).toEqual({
            A: 'template',
            B: 'template',
            C: 'default',
            CL: 'default',
        })
        expect(await markdown('A')).toBe(template('resume', 'true'))
    })

    it('removes a template, and its name, from a document', async () => {
        await doc('A', template('resume', 'default', 'template-name: Main\n'))
        await SetTemplate('A', null)
        expect(await markdown('A')).toBe('---\nid: t-resume\nkind: resume\n---\n\nBody\n')
    })

    it('refuses an unknown role', async () => {
        await doc('A', template('resume'))
        await expect(SetTemplate('A', 'main' as never)).rejects.toThrow(/unknown template role/)
    })

    it('writes a Classic starter beside one that took its name, the default only when first', async () => {
        await put('Classic Resume/notes.txt', 'not a template')
        const first = await CreateStarter('resume')
        expect(first.path).toBe('Classic Resume 2')
        const second = await CreateStarter('resume')
        expect(second.path).toBe('Classic Resume 3')
        expect(await roles()).toMatchObject({
            'Classic Resume 2': 'default',
            'Classic Resume 3': 'template',
        })
        expect((await CreateStarter('cover-letter')).path).toBe('Classic Cover Letter')
        expect(await readFile(file('Classic Resume 2/style.typ'), 'utf8')).toBe(
            await classic('resume'),
        )
    })
})

describe('index', () => {
    it('lists documents with their front matter, loose markdown and PDFs, and nothing else', async () => {
        await doc(
            'Template',
            '---\nid: m1\nkind: resume\ntemplate: default\ntemplate-name: Main\n---\n',
        )
        await put('jobs/Acme letter/document.md', '---\nid: c1\nkind: cover-letter\n---\n')
        await put('jobs/Acme letter/style.typ', '// look')
        await put('jobs/plain.md', '---\nid: p1\ntemplate: default\n---\n')
        await put('jobs/sent.pdf', 'pdf')
        await put('notes.txt', 'text')

        const entries = await IndexDocuments()

        const none = { template: null, templateName: null }
        expect(entries.map(({ modified: _modified, ...rest }) => rest)).toEqual([
            {
                path: 'jobs/Acme letter',
                name: 'Acme letter',
                type: 'document',
                id: 'c1',
                kind: 'cover-letter',
                ...none,
                hasStyle: true,
            },
            {
                path: 'jobs/plain.md',
                name: 'plain.md',
                type: 'markdown',
                id: 'p1',
                kind: 'resume',
                ...none,
            },
            { path: 'jobs/sent.pdf', name: 'sent.pdf', type: 'pdf', id: null, kind: null, ...none },
            {
                path: 'Template',
                name: 'Template',
                type: 'document',
                id: 'm1',
                kind: 'resume',
                template: 'default',
                templateName: 'Main',
                hasStyle: false,
            },
        ])
        expect(entries.every((e) => e.modified instanceof Date)).toBe(true)
    })
})

describe('front matter is read once per version of a file', () => {
    const resume = '---\nid: r1\nkind: resume\n---\n'
    const kinds = async () =>
        Object.fromEntries((await IndexDocuments()).map((e) => [e.path, [e.id, e.kind]]))
    const reads = (relative: string) =>
        vi.mocked(readFile).mock.calls.filter(([target]) => target === file(relative)).length

    beforeEach(() => void vi.mocked(readFile).mockClear())

    it('does not reread a document or a loose file that has not changed', async () => {
        await doc('Resume', resume)
        await put('loose.md', '---\nid: l1\n---\n')
        const first = await IndexDocuments()

        expect(await IndexDocuments()).toEqual(first)
        expect(await FindDocumentPaths(['r1'])).toEqual(new Map([['r1', 'Resume']]))

        expect(reads('Resume/document.md')).toBe(1)
        expect(reads('loose.md')).toBe(1)
    })

    it('rereads a document another program changed, by its size or its modified time alone', async () => {
        await doc('Resume', resume)
        await kinds()

        // Written in place, so the inode stays, and the time is put back: only the size tells.
        const first = await lstat(file('Resume/document.md'))
        await put('Resume/document.md', '---\nid: r1\nkind: cover-letter\n---\n')
        await utimes(file('Resume/document.md'), first.atime, first.mtime)
        expect(await kinds()).toEqual({ Resume: ['r1', 'cover-letter'] })

        // The same size and inode: only the time tells.
        const before = await lstat(file('Resume/document.md'))
        await put('Resume/document.md', '---\nid: r2\nkind: cover-letter\n---\n')
        await utimes(file('Resume/document.md'), before.atime, new Date(before.mtimeMs + 5000))
        expect(await kinds()).toEqual({ Resume: ['r2', 'cover-letter'] })
        expect(await FindDocumentPaths(['r1', 'r2'])).toEqual(new Map([['r2', 'Resume']]))
    })

    it("sees the app's own save even on a disk whose stamp it did not move", async () => {
        const real = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises')
        vi.mocked(lstat).mockImplementation((async (target: string) => {
            const info = await real.lstat(target)
            if (path.basename(target) === 'document.md') Object.assign(info, { mtimeMs: 1, ino: 1 })
            return info
        }) as typeof lstat)
        try {
            await doc('Resume', resume)
            await kinds()

            // The same length as the text it replaces.
            await WriteDocument('Resume', resume.replace('r1', 'r2'))

            expect(await kinds()).toEqual({ Resume: ['r2', 'resume'] })
            expect(await FindDocumentPaths(['r1', 'r2'])).toEqual(new Map([['r2', 'Resume']]))
        } finally {
            vi.mocked(lstat).mockImplementation(real.lstat)
        }
    })

    it("forgets what a write names in another case than the disk's, and nothing beside it", async () => {
        const real = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises')
        vi.mocked(lstat).mockImplementation((async (target: string) => {
            const info = await real.lstat(target)
            if (path.basename(target) === 'document.md') Object.assign(info, { mtimeMs: 1, ino: 1 })
            return info
        }) as typeof lstat)
        try {
            await doc('Resume', resume)
            await doc('Resume2', resume.replace('r1', 'x1'))
            await kinds()

            // As a case-insensitive disk takes a write to `resume`: the text lands in `Resume`.
            await own(root, [['resume']], () =>
                put('Resume/document.md', resume.replace('r1', 'r2')),
            )

            expect(await kinds()).toEqual({ Resume: ['r2', 'resume'], Resume2: ['x1', 'resume'] })
            expect(reads('Resume2/document.md')).toBe(1)
        } finally {
            vi.mocked(lstat).mockImplementation(real.lstat)
        }
    })

    it('forgets a document that is gone, so another at its path is read', async () => {
        await doc('Resume', resume)
        await kinds()
        await rename(file('Resume'), file('Old'))
        await kinds()

        await rename(file('Old'), file('Resume'))

        expect(await kinds()).toEqual({ Resume: ['r1', 'resume'] })
        expect(reads('Resume/document.md')).toBe(2)
    })
})

describe('lookups that overlap share a walk', () => {
    const resume = '---\nid: r1\nkind: resume\n---\n'
    const walks = () => vi.mocked(readdir).mock.calls.filter(([target]) => target === root).length

    beforeEach(() => void vi.mocked(readdir).mockClear())

    it('walks the folders once for lookups made together', async () => {
        await doc('Resume', resume)

        const [index, paths, again] = await Promise.all([
            IndexDocuments(),
            FindDocumentPaths(['r1']),
            IndexDocuments(),
        ])

        expect(walks()).toBe(1)
        expect(index.map((e) => e.path)).toEqual(['Resume'])
        expect(again).toEqual(index)
        expect(paths).toEqual(new Map([['r1', 'Resume']]))
    })

    it('gives a lookup made after a write its own walk, not one that listed the folder before it', async () => {
        await doc('Resume', resume)
        const real = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises')
        let release!: () => void
        const held = new Promise<void>((resolve) => (release = resolve))
        // The first walk lists the folder, then is held until the write and the second lookup are in.
        vi.mocked(readdir).mockImplementationOnce(async (...args: Parameters<typeof readdir>) => {
            const listed = await real.readdir(...args)
            await held
            return listed
        })
        const early = IndexDocuments()
        await vi.waitFor(() => expect(walks()).toBe(1))

        await CreateDocument('Letter', 'cover-letter')
        const late = IndexDocuments()
        release()

        expect((await early).map((e) => e.path)).toEqual(['Resume'])
        expect((await late).map((e) => e.path)).toEqual(['Letter', 'Resume'])
    })

    it('fails every lookup that joined a walk that failed, and walks again for the next', async () => {
        await doc('Resume', resume)
        vi.mocked(readdir).mockRejectedValueOnce(new Error('unplugged'))

        const joined = await Promise.allSettled([IndexDocuments(), FindDocumentPaths(['r1'])])

        expect(joined.map((r) => r.status)).toEqual(['rejected', 'rejected'])
        expect(await FindDocumentPaths(['r1'])).toEqual(new Map([['r1', 'Resume']]))
        expect(walks()).toBe(2)
    })

    it('walks again for a lookup made once the last one is done', async () => {
        await doc('Resume', resume)

        await IndexDocuments()
        await IndexDocuments()

        expect(walks()).toBe(2)
    })
})

describe('copies sharing an id (sc-521)', () => {
    const original = '---\nid: r1\nkind: resume\n# my note\n---\n# Resume\n'
    // The copy's folder must be made after the original's, so its birthtime (or ctime) is later.
    const later = () => new Promise((r) => setTimeout(r, 30))

    /** `Resume`, then a Finder-style copy that lists before it. */
    async function copied() {
        await doc('Resume', original)
        await later()
        await doc('A copy', original)
    }

    const ids = async () => Object.fromEntries((await IndexDocuments()).map((e) => [e.path, e.id]))

    function watching(changes: unknown[]) {
        initDocumentStore({
            defaultFolder: root,
            startersFolder: STARTERS,
            trash: (target) => rm(target, { recursive: true }),
            onChanges: (c) => changes.push(...c),
            watchDebounceMs: 20,
        })
    }

    /**
     * A Finder or Explorer duplicate: both folders report the same birthtime,
     * and the original's ctime is the newer one, as after a save since the copy.
     */
    async function finderTimes() {
        const real = (await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises'))
            .stat
        vi.mocked(stat).mockImplementation((async (target: string) => {
            const info = await real(target)
            const name = path.basename(target)
            if (name === 'Resume' || name === 'A copy') {
                info.birthtimeMs = 1_000
                info.ctimeMs = name === 'Resume' ? 3_000 : 2_000
            }
            return info
        }) as typeof stat)
        return () => vi.mocked(stat).mockImplementation(real)
    }

    it('keeps the id with the document it was last seen on, though a duplicate has the same birthtime and lists first', async () => {
        await doc('Resume', original)
        expect(await ids()).toEqual({ Resume: 'r1' })
        await doc('A copy', original)
        const restore = await finderTimes()
        try {
            const index = await ids()

            expect(index['Resume']).toBe('r1')
            expect(index['A copy']).not.toBe('r1')
        } finally {
            restore()
        }
    })

    it('follows a rename in the app when telling the original apart', async () => {
        await doc('Old name', original)
        await ids()
        await RenameDocument('Old name', 'Resume')
        await doc('A copy', original)
        const restore = await finderTimes()
        try {
            expect((await ids())['Resume']).toBe('r1')
        } finally {
            restore()
        }
    })

    it('falls back to ctime, then list order, with nothing else to go on', async () => {
        await doc('Resume', original)
        await doc('A copy', original)
        const restore = await finderTimes()
        try {
            // Only ctime is left, and here the original's is newer, so the copy wins: the case history covers.
            expect((await ids())['A copy']).toBe('r1')
        } finally {
            restore()
        }
    })

    it('gives the newer copy its own id, keeping the rest of its front matter', async () => {
        await copied()

        const index = await ids()

        expect(index['Resume']).toBe('r1')
        expect(index['A copy']).not.toBe('r1')
        expect(await markdown('Resume')).toBe(original)
        expect(await markdown('A copy')).toBe(original.replace('r1', index['A copy']!))
    })

    it('repairs once: a second scan writes nothing and keeps the same ids', async () => {
        await copied()
        const first = await ids()
        vi.mocked(rename).mockClear()

        expect(await ids()).toEqual(first)
        expect(vi.mocked(rename)).not.toHaveBeenCalled()
    })

    it('resolves the id to the original even when the copy lists first', async () => {
        await copied()

        expect(await FindDocumentPaths(['r1'])).toEqual(new Map([['r1', 'Resume']]))
        expect(parseFrontMatter(await markdown('A copy')).id).not.toBe('r1')
    })

    it("keeps the copy's new id when a buffer read before the repair is saved", async () => {
        await copied()
        const fresh = (await ids())['A copy']!

        await WriteDocument('A copy', original.replace('# Resume', '# Edited'))

        expect(await markdown('A copy')).toBe(
            original.replace('r1', fresh).replace('# Resume', '# Edited'),
        )
    })

    it('tells the window, and leaves a copy whose settings block it cannot edit', async () => {
        const changes: unknown[] = []
        watching(changes)
        await copied()
        // A folded id is more than one plain line, which the app won't edit.
        await doc('Z folded', '---\nid: >-\n  r1\n---\n')

        const index = await ids()

        expect(changes).toEqual([{ type: 'changed', path: 'A copy' }])
        expect(index['Z folded']).toBe('r1')
        expect(await FindDocumentPaths(['r1'])).toEqual(new Map([['r1', 'Resume']]))
    })

    it('repairs a copy made while the folder is watched', async () => {
        const changes: unknown[] = []
        watching(changes)
        await doc('Resume', original)
        try {
            await WatchResumeFolder()
            await later()
            await doc('A copy', original)

            // Both in the wait: the window is told just after the new id lands on disk.
            await vi.waitFor(
                async () => {
                    expect(parseFrontMatter(await markdown('A copy')).id).not.toBe('r1')
                    expect(changes).toContainEqual({ type: 'changed', path: 'A copy' })
                },
                { timeout: 3000 },
            )
            expect(parseFrontMatter(await markdown('Resume')).id).toBe('r1')
        } finally {
            stopWatching()
        }
    })
})

describe('showing a document in the file manager', () => {
    it('resolves a document or file in the folder to its absolute path', async () => {
        await doc('jobs/Acme', 'x')
        const absolute = await DocumentAbsolutePath('jobs/Acme')
        expect(absolute).toBe(path.join(await GetResumeFolder(), 'jobs', 'Acme'))
    })

    it('refuses a path outside the folder and one that is gone', async () => {
        await expect(DocumentAbsolutePath('../outside/secret.md')).rejects.toThrow(AppError)
        await expect(DocumentAbsolutePath('gone.md')).rejects.toThrow('no longer exists')
    })
})

describe('resume folder setting', () => {
    it('uses the default folder until one is chosen, creating it', async () => {
        expect(await GetResumeFolder()).toBe(root)
        expect(existsSync(root)).toBe(true)
    })

    it('points at a chosen folder without moving files, and back', async () => {
        await doc('A', 'x')
        const other = path.join(testDir(), 'other')
        expect((await saveResumeFolders(other, [])).deviceSettings.resumeFolder).toBe(other)
        expect(await GetResumeFolder()).toBe(other)
        expect(await ListDocuments()).toEqual([])
        expect(existsSync(file('A/document.md'))).toBe(true)
        await saveResumeFolders(null, [])
        expect((await ListDocuments()).map((n) => n.path)).toEqual(['A'])
    })
})

describe('other resume folders (sc-372)', () => {
    let archive: string
    const inArchive = (relative: string) => path.join(archive, ...relative.split('/'))

    beforeEach(async () => {
        archive = path.join(testDir(), 'Archive')
        await rm(archive, { recursive: true, force: true })
        await mkdir(path.join(archive, 'Old'), { recursive: true })
        await writeFile(inArchive('Old/document.md'), '---\nid: old-1\n---\n# Old\n')
        await writeFile(inArchive('Old/pandoc-template.typ'), '// look')
        await doc('Mine', '---\nid: mine-1\n---\n# Mine\n')
        await saveResumeFolders(null, [archive])
    })

    it('lists the primary, then each other folder at its mount', async () => {
        const nodes = await ListDocuments()
        expect(nodes.map((n) => [n.type, n.name, n.path])).toEqual([
            ['document', 'Mine', 'Mine'],
            ['folder', 'Archive', '.Archive'],
        ])
        const mounted = nodes[1]
        expect(mounted?.type === 'folder' && mounted.children.map((n) => n.path)).toEqual([
            '.Archive/Old',
        ])
        expect((await IndexDocuments()).map((e) => [e.path, e.id])).toEqual([
            ['Mine', 'mine-1'],
            ['.Archive/Old', 'old-1'],
        ])
    })

    it('numbers mounts of folders with the same name', async () => {
        const twin = path.join(testDir(), 'elsewhere', 'Archive')
        await mkdir(twin, { recursive: true })
        await saveResumeFolders(null, [archive, twin])

        expect((await ListDocuments()).map((n) => n.path)).toEqual([
            'Mine',
            '.Archive',
            '.Archive 2',
        ])
    })

    it('reads, saves and creates in another folder', async () => {
        expect((await ReadDocument('.Archive/Old')).id).toBe('old-1')

        const saved = await WriteDocument('.Archive/Old', '---\nid: old-1\n---\n# Edited\n')
        expect(saved.path).toBe('.Archive/Old')
        expect(await readFile(inArchive('Old/document.md'), 'utf8')).toContain('# Edited')

        const created = await CreateDocument('.Archive/jobs/New', 'resume')
        expect(created.path).toBe('.Archive/jobs/New')
        expect(existsSync(inArchive('jobs/New/document.md'))).toBe(true)
        expect(existsSync(file('.Archive'))).toBe(false)
    })

    it('renames within another folder', async () => {
        expect(await RenameDocument('.Archive/Old', 'Older')).toBe('.Archive/Older')
        expect(existsSync(inArchive('Older/document.md'))).toBe(true)
    })

    it('refuses a move to another resume folder', async () => {
        await expect(MoveDocument('Mine', '.Archive')).rejects.toThrow(
            "Couldn't move Mine: it can't go to another resume folder",
        )
        await expect(MoveDocument('.Archive/Old', '')).rejects.toThrow(
            "Couldn't move .Archive/Old: it can't go to another resume folder",
        )
        expect(existsSync(file('Mine/document.md'))).toBe(true)
    })

    it('refuses to rename or delete a folder itself, or create a hidden name in it', async () => {
        await expect(RenameDocument('.Archive', 'Gone')).rejects.toThrow(
            '.Archive is a resume folder',
        )
        await expect(DeleteDocument('.Archive')).rejects.toThrow('.Archive is a resume folder')
        await expect(CreateDocument('.Archive/.hidden', 'resume')).rejects.toThrow(
            'name can\'t start with "."',
        )
    })

    it('lists a folder that is gone as empty', async () => {
        await rm(archive, { recursive: true })

        expect((await ListDocuments()).map((n) => n.path)).toEqual(['Mine', '.Archive'])
        expect((await IndexDocuments()).map((e) => e.path)).toEqual(['Mine'])
    })

    it('says which folder is missing when a listed one is gone', async () => {
        await rm(archive, { recursive: true })

        await expect(ReadDocument('.Archive/Old')).rejects.toThrow(
            `Couldn't open .Archive/Old: the resume folder ${archive} can't be found`,
        )
    })

    it('refuses a path under a mount that no longer exists, writing nothing in the primary', async () => {
        await saveResumeFolders(null, [])

        await expect(
            WriteDocument('.Archive/Old', '---\nid: old-1\n---\n# Stale\n'),
        ).rejects.toThrow('.Archive is not one of your resume folders')
        await expect(CreateDocument('.Archive/New', 'resume')).rejects.toThrow(
            '.Archive is not one of your resume folders',
        )
        expect(existsSync(file('.Archive'))).toBe(false)
    })

    it('writes no starters into an empty primary while another folder has a template', async () => {
        await rm(file('Mine'), { recursive: true })
        await writeFile(
            inArchive('Old/document.md'),
            '---\nid: old-1\ntemplate: default\n---\n# Old\n',
        )

        expect(await CreateStartersIfEmpty()).toEqual([])
        expect(await readdir(root)).toEqual([])
    })

    it('writes starters into an empty primary when no folder has a template', async () => {
        await rm(file('Mine'), { recursive: true })

        expect(await CreateStartersIfEmpty()).toEqual(['Classic Resume', 'Classic Cover Letter'])
    })

    it("reports another program's changes there by the renderer's path", async () => {
        const changes: unknown[] = []
        initDocumentStore({
            defaultFolder: root,
            startersFolder: STARTERS,
            trash: (target) => rm(target, { recursive: true }),
            onChanges: (c) => changes.push(...c),
            watchDebounceMs: 20,
        })
        try {
            await WatchResumeFolder()
            // One write is enough: the watcher's settling walks see it even if the OS watch wasn't live yet (sc-425, sc-523).
            await writeFile(inArchive('Old/document.md'), '---\nid: old-1\n---\n# Outside\n')

            await vi.waitFor(
                () => expect(changes).toContainEqual({ type: 'changed', path: '.Archive/Old' }),
                { timeout: 3000 },
            )
        } finally {
            stopWatching()
        }
    })
})

describe('size limits', () => {
    const HEADER = '---\nid: big\nkind: resume\n---\n\n'
    /** `HEADER` padded with `fill` to exactly `bytes` bytes. */
    const sized = (bytes: number, fill = 'a') =>
        HEADER + fill.repeat((bytes - Buffer.byteLength(HEADER)) / Buffer.byteLength(fill))

    it('opens a document of exactly the limit and refuses one byte more', async () => {
        await doc('Big', sized(MAX_DOCUMENT_BYTES))
        expect((await ReadDocument('Big')).content).toHaveLength(MAX_DOCUMENT_BYTES)
        await put('Big/document.md', sized(MAX_DOCUMENT_BYTES + 1))
        await expect(ReadDocument('Big')).rejects.toThrow('Big is too large to open')
    })

    it('saves a document of exactly the limit and refuses one byte more, writing nothing', async () => {
        await doc('Big', HEADER)
        expect((await WriteDocument('Big', sized(MAX_DOCUMENT_BYTES))).id).toBe('big')
        // Counted in bytes, not characters.
        const over = sized(MAX_DOCUMENT_BYTES - 1) + 'é'
        await expect(WriteDocument('Big', over)).rejects.toThrow('document is too large')
        await expect(SaveDocumentAs('Other', over)).rejects.toThrow('document is too large')
        expect(await markdown('Big')).toHaveLength(MAX_DOCUMENT_BYTES)
        expect(existsSync(file('Other'))).toBe(false)
    })

    it('refuses a document at the limit that its new id would take over it', async () => {
        await doc('Big', HEADER)
        const noId = '---\nkind: resume\n---\n\n'
        const atLimit = noId + 'a'.repeat(MAX_DOCUMENT_BYTES - Buffer.byteLength(noId))
        await expect(WriteDocument('Big', atLimit)).rejects.toThrow('document is too large')
        await expect(SaveDocumentAs('Other', atLimit)).rejects.toThrow('document is too large')
        expect(await markdown('Big')).toBe(HEADER)
        expect(existsSync(file('Other'))).toBe(false)
    })

    it('previews a PDF of exactly the limit and refuses one byte more', async () => {
        await put('scan.pdf', '%PDF')
        await truncate(file('scan.pdf'), MAX_PDF_BYTES)
        expect((await ReadPdf('scan.pdf')).byteLength).toBe(MAX_PDF_BYTES)
        await truncate(file('scan.pdf'), MAX_PDF_BYTES + 1)
        await expect(ReadPdf('scan.pdf')).rejects.toThrow('scan.pdf is too large to preview')
    })
})

describe('document kinds', () => {
    it.each([
        ['CreateDocument', () => CreateDocument('X', 'memo' as never)],
        ['CreateStarter', () => CreateStarter('memo' as never)],
        ['DefaultTemplatePath', () => DefaultTemplatePath('memo' as never)],
    ])('%s refuses an unknown kind, writing nothing', async (_, attempt) => {
        await expect(attempt()).rejects.toThrow('unknown document kind memo')
        expect(existsSync(file('X'))).toBe(false)
        expect(await IndexDocuments()).toEqual([])
    })
})

describe('copying a document into a folder', () => {
    const resume = '---\nid: src\nkind: resume\nname: Jane\n---\n\nBody\n'

    beforeEach(() => doc('Source', resume))

    it('takes the next free name, with a new id each time', async () => {
        const first = await CopyDocumentInto('Source', 'resume', 'jobs', 'Acme')
        const second = await CopyDocumentInto('Source', 'resume', 'jobs', 'Acme')
        const third = await CopyDocumentInto('Source', 'resume', 'jobs', 'Acme')
        expect([first.path, second.path, third.path]).toEqual([
            'jobs/Acme',
            'jobs/Acme 2',
            'jobs/Acme 3',
        ])
        expect(new Set([first.id, second.id, third.id, 'src']).size).toBe(4)
        expect(await readFile(file('jobs/Acme 2/pandoc-template.typ'), 'utf8')).toBe('// look')
    })

    it('tries up to its limit of names, then refuses', async () => {
        // 1000 in the app; 999 real folders timed out under a full parallel run.
        initDocumentStore({
            defaultFolder: root,
            startersFolder: STARTERS,
            trash: (target) => rm(target, { recursive: true }),
            maxNameTries: 3,
        })
        await mkdir(file('jobs/Acme'), { recursive: true })
        await mkdir(file('jobs/Acme 2'))

        expect((await CopyDocumentInto('Source', 'resume', 'jobs', 'Acme')).path).toBe(
            'jobs/Acme 3',
        )
        await expect(CopyDocumentInto('Source', 'resume', 'jobs', 'Acme')).rejects.toThrow(
            "Couldn't create Acme: too many documents with that name",
        )
        expect(existsSync(file('jobs/Acme 4'))).toBe(false)
    })

    it('refuses a source of another kind', async () => {
        await expect(CopyDocumentInto('Source', 'cover-letter', 'jobs', 'Acme')).rejects.toThrow(
            'Source is a resume, not a cover letter',
        )
        expect(existsSync(file('jobs'))).toBe(false)
    })

    it("writes the edit's text, or the copy's when the edit gives null", async () => {
        const edited = await CopyDocumentInto('Source', 'resume', 'jobs', 'A', (text) =>
            text.replace('Body', 'Edited'),
        )
        const kept = await CopyDocumentInto('Source', 'resume', 'jobs', 'B', () => null)
        expect(edited.content).toContain('Edited')
        expect(kept.content).toBe(`---\nid: ${kept.id}\nkind: resume\nname: Jane\n---\n\nBody\n`)
    })

    it("refuses a template whose name the app can't remove", async () => {
        await doc('T', '---\nid: t\nkind: resume\ntemplate: true\ntemplate-name: >\n  Main\n---\n')
        await expect(CopyDocumentInto('T', 'resume', 'jobs', 'Acme')).rejects.toThrow(
            "T: its settings block can't be edited by the app",
        )
        expect(existsSync(file('jobs'))).toBe(false)
    })
})

describe('trashing a folder left empty', () => {
    it('trashes a folder that holds only hidden files', async () => {
        await put('jobs/Acme/.DS_Store', 'x')
        await put('jobs/Acme/.scratch.tmp', 'x')
        expect(await TrashFolderIfEmpty('jobs/Acme')).toBe(true)
        expect(trashed).toEqual([file('jobs/Acme')])
    })

    it('trashes an empty folder', async () => {
        await mkdir(file('jobs/Acme'), { recursive: true })
        expect(await TrashFolderIfEmpty('jobs/Acme')).toBe(true)
    })

    it('keeps a folder with anything visible in it', async () => {
        await put('jobs/Acme/.DS_Store', 'x')
        await put('jobs/Acme/notes.txt', 'x')
        expect(await TrashFolderIfEmpty('jobs/Acme')).toBe(false)
        expect(trashed).toEqual([])
    })

    it('is false for a folder that is already gone', async () => {
        await mkdir(root, { recursive: true })
        expect(await TrashFolderIfEmpty('jobs/Gone')).toBe(false)
    })
})

describe('usage events', () => {
    const letter = (role: string | null = null) =>
        `---\nid: c-1\nkind: cover-letter\n${role ? `template: ${role}\n` : ''}---\n\nDear\n`

    it('counts a copy of a template as made from a template, and of anything else as a copy', async () => {
        await doc('T', letter('true'))
        await doc('Plain', '---\nid: r-1\nkind: resume\n---\n')
        const usage = recordUsage()
        await NewFromTemplate('T', 'jobs', 'One')
        await NewFromTemplate('Plain', 'jobs', 'Two')
        expect(usage.named('document created')).toEqual([
            { kind: 'cover-letter', source: 'template', origin: 'app' },
            { kind: 'resume', source: 'copy', origin: 'app' },
        ])
    })

    it('counts a new starter, with its kind', async () => {
        const usage = recordUsage()
        await CreateStarter('cover-letter')
        expect(usage.named('document created')).toEqual([
            { kind: 'cover-letter', source: 'starter', origin: 'app' },
        ])
    })

    it('names each template change by what it did', async () => {
        await doc('C', letter())
        const usage = recordUsage()
        await SetTemplate('C', 'template')
        await SetTemplate('C', 'default')
        await SetTemplate('C', null)
        expect(usage.named('template changed')).toEqual([
            { action: 'make', kind: 'cover-letter', origin: 'app' },
            { action: 'make-default', kind: 'cover-letter', origin: 'app' },
            { action: 'remove', kind: 'cover-letter', origin: 'app' },
        ])
    })

    it('counts a replaced style, and nothing for a refused one', async () => {
        await CreateDocument('R', 'resume')
        await CreateDocument('Sans', 'resume')
        await CreateDocument('C', 'cover-letter')
        const usage = recordUsage()
        await ReplaceDocumentStyle('R', 'Sans')
        await expect(ReplaceDocumentStyle('R', 'C')).rejects.toThrow(AppError)
        expect(usage.named('style replaced')).toEqual([{ kind: 'resume', origin: 'app' }])
    })

    it("counts the style file editor's first save of the launch only", async () => {
        await CreateDocument('L', 'cover-letter')
        await CreateDocument('R', 'resume')
        const usage = recordUsage()
        await WriteDocumentStyle('L', '// one\n')
        await WriteDocumentStyle('R', '// two\n')
        expect(usage.named('style editor used')).toEqual([
            { mode: 'file', kind: 'cover-letter', origin: 'app' },
        ])
    })

    it('counts a document edited under one name and then another once, by its id', async () => {
        await CreateDocument('R', 'resume')
        const usage = recordUsage()
        await WriteDocument('R', '# Typed\n', ['hand'])
        await RenameDocument('R', 'S')
        const { content } = await ReadDocument('S')
        await WriteDocument('S', `${content}more\n`, ['ai'])
        await sendDocumentEdits()
        expect(usage.named('document edited')).toEqual([{ how: 'both', origin: 'app' }])
    })

    it("counts the Style form's first save of the launch apart from the file editor's", async () => {
        await CreateDocument('L', 'cover-letter')
        await CreateDocument('R', 'resume')
        const usage = recordUsage()
        await WriteDocument('R', '---\nkind: resume\n---\n')
        await WriteDocument('R', '---\nkind: resume\npaper: a4\n---\n', ['style-form'])
        await WriteDocument('L', '---\nkind: cover-letter\npaper: a4\n---\n', ['style-form'])
        await WriteDocumentStyle('L', '// one\n')
        expect(usage.named('style editor used')).toEqual([
            { mode: 'form', kind: 'resume', origin: 'app' },
            { mode: 'file', kind: 'cover-letter', origin: 'app' },
        ])
    })
})
