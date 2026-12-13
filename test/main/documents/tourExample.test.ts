// The tour's example documents: while they show, a folder of their own is the only resume
// folder, so the Documents page's starters land there and the user's folder is left alone;
// hiding deletes it and its history.
import { existsSync } from 'node:fs'
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { IndexDocuments } from '../../../src/main/documents/documentListing'
import { initDocumentStore } from '../../../src/main/documents/documentStoreState'
import { CreateStartersIfEmpty } from '../../../src/main/documents/documentTemplates'
import { CommitHistoryNow, historyGitdir, initHistory } from '../../../src/main/documents/history'
import {
    DiscardExampleDocuments,
    HideExampleDocuments,
    ShowExampleDocuments,
} from '../../../src/main/documents/tourExample'
import { setupTestDb, testDir } from '../helpers/db'
import { makeUser } from '../helpers/factories'

setupTestDb()

let root: string
let example: string
let historyRoot: string

beforeEach(async () => {
    const base = path.join(testDir(), 'tour-example')
    await rm(base, { recursive: true, force: true })
    root = path.join(base, 'Documents')
    example = path.join(base, 'example')
    historyRoot = path.join(base, 'history')
    await mkdir(path.join(root, 'My Resume'), { recursive: true })
    await writeFile(path.join(root, 'My Resume', 'document.md'), '---\nkind: resume\n---\nMine\n')
    initHistory({ root: historyRoot })
    initDocumentStore({
        defaultFolder: root,
        startersFolder: path.resolve('typst-templates/starters'),
        trash: (target) => rm(target, { recursive: true }),
        exampleFolder: example,
    })
    await makeUser()
})

const listed = async () => (await IndexDocuments()).map((e) => e.path)

describe('showing the example', () => {
    it("lists only the example's documents, and the starters go there", async () => {
        await ShowExampleDocuments()
        expect(await listed()).toEqual([])
        expect(await CreateStartersIfEmpty()).not.toEqual([])
        expect((await readdir(example)).length).toBeGreaterThan(0)
        expect(await readdir(root)).toEqual(['My Resume'])
    })

    it('starts empty though the last tour left documents behind', async () => {
        await mkdir(path.join(example, 'Left Over'), { recursive: true })
        await writeFile(path.join(example, 'Left Over', 'document.md'), 'old')
        await ShowExampleDocuments()
        expect(await listed()).toEqual([])
    })
})

describe('hiding it', () => {
    it("lists the user's documents again and deletes the example with its history", async () => {
        await ShowExampleDocuments()
        await CreateStartersIfEmpty()
        await CommitHistoryNow(example)
        expect(existsSync(historyGitdir(historyRoot, example))).toBe(true)

        await HideExampleDocuments()

        expect(await listed()).toEqual(['My Resume'])
        expect(existsSync(example)).toBe(false)
        expect(existsSync(historyGitdir(historyRoot, example))).toBe(false)
    })

    it('a hide sent while the show is still setting up runs after it', async () => {
        const showing = ShowExampleDocuments()
        const hiding = HideExampleDocuments()
        await Promise.all([showing, hiding])
        expect(await listed()).toEqual(['My Resume'])
        expect(existsSync(example)).toBe(false)
    })

    it('does nothing when the example isn’t showing', async () => {
        await HideExampleDocuments()
        expect(await listed()).toEqual(['My Resume'])
    })
})

describe('discarding leftovers at startup', () => {
    it('deletes a folder a crash left behind', async () => {
        await mkdir(path.join(example, 'Left Over'), { recursive: true })
        await DiscardExampleDocuments()
        expect(existsSync(example)).toBe(false)
    })
})
