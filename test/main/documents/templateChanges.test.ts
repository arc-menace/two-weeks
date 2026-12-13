// A copy of a template records where it came from (sc-157), so the template's
// later changes to its text and style can be shown, wherever the template has moved.
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
    RenameDocument,
    WriteDocument,
    WriteDocumentStyle,
} from '../../../src/main/documents/documentFiles'
import { initDocumentStore } from '../../../src/main/documents/documentStoreState'
import {
    NewFromTemplate,
    ReplaceDocumentStyle,
} from '../../../src/main/documents/documentTemplates'
import { saveResumeFolders } from '../../../src/main/documents/resumeFolders'
import { DocumentVersions, SnapshotVersion } from '../../../src/main/documents/documentVersions'
import { initHistory, stopHistory } from '../../../src/main/documents/history'
import { GetTemplateChanges, TemplateUpToDate } from '../../../src/main/documents/templateChanges'
import { parseFrontMatter } from '../../../src/shared/documents'
import { setupTestDb, testDir } from '../helpers/db'
import { makeUser } from '../helpers/factories'

setupTestDb()

let root: string

const TEMPLATE = '---\nid: t1\ntemplate: default\nkind: resume\n---\n\n## Skills\n\n- Typo here\n'
const template = (body: string) => TEMPLATE.replace('- Typo here\n', body)

beforeEach(async () => {
    root = path.join(testDir(), 'resumes')
    const historyRoot = path.join(testDir(), 'history')
    await rm(root, { recursive: true, force: true })
    await rm(historyRoot, { recursive: true, force: true })
    await mkdir(path.join(root, 'Classic'), { recursive: true })
    await writeFile(path.join(root, 'Classic/document.md'), TEMPLATE)
    await writeFile(path.join(root, 'Classic/pandoc-template.typ'), '$body$')
    initHistory({ root: historyRoot })
    initDocumentStore({
        defaultFolder: root,
        startersFolder: path.resolve('typst-templates/starters'),
        trash: (target) => rm(target, { recursive: true }),
    })
    await makeUser()
})

afterEach(() => stopHistory())

const forkedFrom = (content: string) => parseFrontMatter(content).data?.forkedFrom

describe('forking', () => {
    it("records the template's id and the commit it was copied at", async () => {
        const copy = await NewFromTemplate('Classic', 'jobs', 'Acme')
        const [newest] = await DocumentVersions('Classic')
        expect(forkedFrom(copy.content)).toBe(`t1@${newest!.oid}`)
        expect(await GetTemplateChanges('jobs/Acme')).toBeNull()
    })
})

describe("the template's changes", () => {
    it('notices the commits that changed the template since the fork', async () => {
        const copy = await NewFromTemplate('Classic', 'jobs', 'Acme')
        await WriteDocument('Classic', template('- Typo fixed\n'))
        await SnapshotVersion('Classic')
        await WriteDocument('jobs/Acme', `${copy.content}mine\n`)
        await SnapshotVersion('Classic')
        await WriteDocument('Classic', template('- Typo fixed\n- Go\n'))
        await SnapshotVersion('Classic')

        const changes = await GetTemplateChanges('jobs/Acme')
        expect(changes).toMatchObject({
            templatePath: 'Classic',
            templateName: 'Classic',
            text: true,
            style: false,
        })
        expect(changes!.hunks).toHaveLength(1)
        expect(changes!.hunks[0]!.lines).toEqual([
            ' ## Skills',
            ' ',
            '-- Typo here',
            '+- Typo fixed',
            '+- Go',
        ])
    })

    it('notices saved template edits not in the history yet', async () => {
        await NewFromTemplate('Classic', 'jobs', 'Acme')
        await WriteDocument('Classic', template('- Typo fixed\n'))
        expect((await GetTemplateChanges('jobs/Acme'))?.text).toBe(true)
    })

    it('finds a renamed template by its id', async () => {
        await NewFromTemplate('Classic', 'jobs', 'Acme')
        await RenameDocument('Classic', 'Classic Resume')
        await WriteDocument('Classic Resume', template('- Typo fixed\n'))
        await SnapshotVersion('Classic')

        const changes = await GetTemplateChanges('jobs/Acme')
        expect(changes).toMatchObject({ templatePath: 'Classic Resume', text: true })
        expect(changes!.hunks[0]!.lines).toContain('+- Typo fixed')
    })

    it('marks a copy up to date with the template as it is now', async () => {
        const copy = await NewFromTemplate('Classic', 'jobs', 'Acme')
        await WriteDocument('Classic', template('- Typo fixed\n'))

        const value = await TemplateUpToDate('jobs/Acme')
        const [newest] = await DocumentVersions('Classic')
        expect(value).toBe(`t1@${newest!.oid}`)
        await WriteDocument(
            'jobs/Acme',
            copy.content.replace(/forkedFrom: .*/, `forkedFrom: ${value}`),
        )
        expect(await GetTemplateChanges('jobs/Acme')).toBeNull()
    })
})

describe("the template's style (sc-415)", () => {
    it('notices a change to its look file apart from its text', async () => {
        await NewFromTemplate('Classic', 'jobs', 'Acme')
        await WriteDocumentStyle('Classic', '$body$ spaced')
        await SnapshotVersion('Classic')

        expect(await GetTemplateChanges('jobs/Acme')).toMatchObject({
            text: false,
            style: true,
            styleEdited: false,
            hunks: [],
        })
    })

    it('notices one saved but not in the history yet, and both kinds of change at once', async () => {
        await NewFromTemplate('Classic', 'jobs', 'Acme')
        await WriteDocument('Classic', template('- Typo fixed\n'))
        await WriteDocumentStyle('Classic', '$body$ spaced')
        expect(await GetTemplateChanges('jobs/Acme')).toMatchObject({ text: true, style: true })
    })

    it("says when the copy's own style was edited since the fork", async () => {
        await NewFromTemplate('Classic', 'jobs', 'Acme')
        await WriteDocumentStyle('jobs/Acme', '$body$ mine')
        await WriteDocumentStyle('Classic', '$body$ spaced')
        expect(await GetTemplateChanges('jobs/Acme')).toMatchObject({
            style: true,
            styleEdited: true,
        })
    })

    it("doesn't call a style taken by Update style edited when the template changes again", async () => {
        await NewFromTemplate('Classic', 'jobs', 'Acme')
        await WriteDocumentStyle('Classic', '$body$ spaced')
        await SnapshotVersion('Classic')
        await ReplaceDocumentStyle('jobs/Acme', 'Classic')
        await WriteDocumentStyle('Classic', '$body$ spaced again')
        expect(await GetTemplateChanges('jobs/Acme')).toMatchObject({
            style: true,
            styleEdited: false,
        })
    })

    it("doesn't count the copy's own edit as the template's change", async () => {
        await NewFromTemplate('Classic', 'jobs', 'Acme')
        await WriteDocumentStyle('jobs/Acme', '$body$ mine')
        expect(await GetTemplateChanges('jobs/Acme')).toBeNull()
    })

    it("is gone once the copy takes the template's style", async () => {
        await NewFromTemplate('Classic', 'jobs', 'Acme')
        await WriteDocumentStyle('Classic', '$body$ spaced')
        await ReplaceDocumentStyle('jobs/Acme', 'Classic')
        expect(await GetTemplateChanges('jobs/Acme')).toBeNull()
    })

    it('is gone once the copy is marked up to date, its own style kept', async () => {
        const copy = await NewFromTemplate('Classic', 'jobs', 'Acme')
        await WriteDocumentStyle('Classic', '$body$ spaced')
        const value = await TemplateUpToDate('jobs/Acme')
        await WriteDocument(
            'jobs/Acme',
            copy.content.replace(/forkedFrom: .*/, `forkedFrom: ${value}`),
        )
        expect(await GetTemplateChanges('jobs/Acme')).toBeNull()
    })
})

describe('a template in another resume folder (sc-372)', () => {
    it("counts its changes from that folder's history and marks a copy up to date there", async () => {
        const archive = path.join(testDir(), 'Archive')
        await rm(archive, { recursive: true, force: true })
        await mkdir(archive, { recursive: true })
        await rename(path.join(root, 'Classic'), path.join(archive, 'Classic'))
        await saveResumeFolders(null, [archive])

        const copy = await NewFromTemplate('.Archive/Classic', 'jobs', 'Acme')
        const [newest] = await DocumentVersions('.Archive/Classic')
        expect(forkedFrom(copy.content)).toBe(`t1@${newest!.oid}`)

        await WriteDocument('.Archive/Classic', template('- Fixed\n'))
        const changes = await GetTemplateChanges('jobs/Acme')
        expect(changes).toMatchObject({ templatePath: '.Archive/Classic', text: true })

        const upToDate = await TemplateUpToDate('jobs/Acme')
        expect(upToDate).toBe(`t1@${(await DocumentVersions('.Archive/Classic'))[0]!.oid}`)
    })
})
