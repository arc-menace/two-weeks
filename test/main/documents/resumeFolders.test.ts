// Which folders are resume folders (sc-372): a pick is used as is, folders never
// overlap, a parent of listed folders or a large folder waits for a yes, and the
// primary can be swapped or reset.
import { existsSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { initDocumentStore } from '../../../src/main/documents/documentStoreState'
import { saveResumeFolders } from '../../../src/main/documents/resumeFolders'
import {
    ConfirmResumeFolder,
    countFiles,
    ListResumeFolders,
    MakePrimaryResumeFolder,
    ProposeResumeFolder,
    RemoveResumeFolder,
    UseDefaultResumeFolder,
} from '../../../src/main/documents/resumeFolders'
import { GetDeviceSettings } from '../../../src/main/handlers/userHandler'
import type { ResumeFolderPick } from '../../../src/shared/resumeFolders'
import { setupTestDb, testDir } from '../helpers/db'
import { makeUser } from '../helpers/factories'

setupTestDb()

let base: string
let root: string
let data: string
/** Folders of 501 and 500 files, outside `base` so no test changes them. */
let big: string
let full: string

/** A folder under the test's own, created with `files` empty files in it. */
async function folder(relative: string, files = 0) {
    const absolute = path.join(base, ...relative.split('/'))
    await mkdir(absolute, { recursive: true })
    for (let i = 0; i < files; i++) await writeFile(path.join(absolute, `f${i}.md`), '')
    return absolute
}

function confirmOf(pick: ResumeFolderPick) {
    if (pick.status !== 'confirm') throw new Error(`expected confirm, got ${pick.status}`)
    return pick
}

async function list() {
    const device = await GetDeviceSettings()
    return { primary: device?.resumeFolder, others: device?.otherResumeFolders }
}

// Once per file: writing 500 files was most of each test's time, and a timed-out writer broke the next wipe (sc-449)
beforeAll(async () => {
    const large = async (name: string, files: number) => {
        const dir = path.join(testDir(), 'large', name)
        await mkdir(dir, { recursive: true })
        await Promise.all(
            Array.from({ length: files }, (_, i) => writeFile(path.join(dir, `f${i}.md`), '')),
        )
        return dir
    }
    big = await large('Big', 501)
    full = await large('Full', 500)
})

beforeEach(async () => {
    base = path.join(testDir(), 'folders')
    await rm(base, { recursive: true, force: true })
    root = await folder('Documents/two weeks')
    data = await folder('app-data')
    initDocumentStore({
        defaultFolder: root,
        dataFolder: data,
        startersFolder: path.resolve('typst-templates/starters'),
        trash: (target) => rm(target, { recursive: true }),
    })
    await makeUser()
})

describe('picking a folder', () => {
    it('uses a folder that already has files as the primary, with no two weeks folder inside', async () => {
        const picked = await folder('Resumes', 3)

        const pick = await ProposeResumeFolder(picked, 'primary')

        expect(pick.status).toBe('saved')
        expect(await list()).toEqual({ primary: picked, others: [] })
        expect(existsSync(path.join(picked, 'two weeks'))).toBe(false)
        expect(existsSync(path.join(picked, 'two weeks Dev'))).toBe(false)
    })

    it('adds other folders below the others, in order', async () => {
        const a = await folder('A')
        const b = await folder('B')

        await ProposeResumeFolder(a, 'other')
        await ProposeResumeFolder(b, 'other')

        expect(await list()).toEqual({ primary: null, others: [a, b] })
    })

    it('refuses a folder already in the list', async () => {
        const a = await folder('A')
        await ProposeResumeFolder(a, 'other')

        await expect(ProposeResumeFolder(a, 'other')).rejects.toThrow(
            `${a} is already a resume folder`,
        )
        await expect(ProposeResumeFolder(root, 'other')).rejects.toThrow(
            `${root} is already a resume folder`,
        )
        expect(await list()).toEqual({ primary: null, others: [a] })
    })

    it('refuses a folder inside a listed one', async () => {
        const inner = await folder('Documents/two weeks/jobs')

        await expect(ProposeResumeFolder(inner, 'other')).rejects.toThrow(
            `${inner} is inside ${root}, which already includes all its subfolders`,
        )
        expect(await list()).toEqual({ primary: null, others: [] })
    })

    it('refuses a folder that holds the app data', async () => {
        await expect(ProposeResumeFolder(base, 'other')).rejects.toThrow(
            `${base} holds two weeks' own data, so it can't be a resume folder`,
        )
    })

    it('refuses a folder inside the app data, where the history gitdirs are', async () => {
        const inside = await folder('app-data/history')

        await expect(ProposeResumeFolder(inside, 'other')).rejects.toThrow(
            `${inside} is inside two weeks' own data folder, so it can't be a resume folder`,
        )
        await expect(ProposeResumeFolder(data, 'primary')).rejects.toThrow(
            `${data} holds two weeks' own data, so it can't be a resume folder`,
        )
    })

    it('moves one of the others up when it is picked as the primary', async () => {
        const a = await folder('A')
        const b = await folder('B')
        await ProposeResumeFolder(a, 'other')
        await ProposeResumeFolder(b, 'other')

        const pick = await ProposeResumeFolder(b, 'primary')

        expect(pick).toMatchObject({
            status: 'saved',
            moves: [
                { from: '', to: null },
                { from: '.B', to: '' },
            ],
        })
        expect(await list()).toEqual({ primary: b, others: [a] })
    })

    it('refuses a relative path', async () => {
        await expect(ProposeResumeFolder('relative/path', 'other')).rejects.toThrow(
            'resume folder must be an absolute path',
        )
    })
})

describe('a folder that holds listed folders', () => {
    it('asks first, then takes their place among the others', async () => {
        const one = await folder('Archive/2024')
        const two = await folder('Archive/2025')
        await ProposeResumeFolder(one, 'other')
        await ProposeResumeFolder(two, 'other')
        const archive = path.join(base, 'Archive')

        const pick = confirmOf(await ProposeResumeFolder(archive, 'other'))

        expect(pick).toMatchObject({ folder: archive, replaces: [one, two], large: false })
        expect(await list()).toEqual({ primary: null, others: [one, two] })
        await ConfirmResumeFolder(pick.token)
        expect(await list()).toEqual({ primary: null, others: [archive] })
    })

    it("takes the primary's place when it holds the primary", async () => {
        const documents = path.join(base, 'Documents')

        const pick = confirmOf(await ProposeResumeFolder(documents, 'other'))

        expect(pick.replaces).toEqual([root])
        await ConfirmResumeFolder(pick.token)
        expect(await list()).toEqual({ primary: documents, others: [] })
    })
})

describe('a large folder', () => {
    it('asks first when it has more than 500 files', async () => {
        const pick = confirmOf(await ProposeResumeFolder(big, 'other'))

        expect(pick).toMatchObject({ folder: big, replaces: [], large: true })
        await ConfirmResumeFolder(pick.token)
        expect(await list()).toEqual({ primary: null, others: [big] })
    })

    it('saves at once with exactly 500', async () => {
        expect((await ProposeResumeFolder(full, 'other')).status).toBe('saved')
    })

    it('skips dot files and folders, as the watcher does', async () => {
        const repo = await folder('Repo', 2)
        await folder('Repo/.git/objects', 50)
        await writeFile(path.join(repo, '.DS_Store'), '')

        expect(await countFiles(repo, 10)).toBe(2)
    })

    it('counts files in subfolders and stops just past the limit', async () => {
        const nested = await folder('Nested', 3)
        await folder('Nested/a/b', 4)

        expect(await countFiles(nested, 100)).toBe(7)
        expect(await countFiles(nested, 2)).toBe(3)
    })
})

describe('confirming', () => {
    it('refuses an unknown or used token', async () => {
        const pick = confirmOf(await ProposeResumeFolder(big, 'other'))

        await expect(ConfirmResumeFolder('nope')).rejects.toThrow('That folder choice has expired')
        await ConfirmResumeFolder(pick.token)
        await expect(ConfirmResumeFolder(pick.token)).rejects.toThrow(
            'That folder choice has expired',
        )
    })

    it('drops a waiting pick when the list changes', async () => {
        const pick = confirmOf(await ProposeResumeFolder(big, 'other'))

        await ProposeResumeFolder(await folder('Other'), 'other')

        await expect(ConfirmResumeFolder(pick.token)).rejects.toThrow(
            'That folder choice has expired',
        )
    })
})

describe('the primary and the others', () => {
    it('swaps a folder with the default primary, storing the default as null when it is the primary', async () => {
        const a = await folder('A')
        await ProposeResumeFolder(a, 'other')

        await MakePrimaryResumeFolder(a)
        expect(await list()).toEqual({ primary: a, others: [root] })

        await MakePrimaryResumeFolder(root)
        expect(await list()).toEqual({ primary: null, others: [a] })
    })

    it("says how each folder's paths moved when one is made primary", async () => {
        const one = await folder('one/Resumes')
        const two = await folder('two/Resumes')
        await ProposeResumeFolder(one, 'other')
        await ProposeResumeFolder(two, 'other')

        expect((await MakePrimaryResumeFolder(two)).moves).toEqual([
            { from: '', to: '.two weeks' },
            { from: '.Resumes 2', to: '' },
        ])
    })

    it('says which folder left and which was renumbered when one is removed', async () => {
        const one = await folder('one/Resumes')
        const two = await folder('two/Resumes')
        await ProposeResumeFolder(one, 'other')
        await ProposeResumeFolder(two, 'other')

        expect((await RemoveResumeFolder(one)).moves).toEqual([
            { from: '.Resumes', to: null },
            { from: '.Resumes 2', to: '.Resumes' },
        ])
    })

    it("won't make a folder that can't be found the primary, and creates nothing", async () => {
        const gone = path.join(base, 'Unplugged')
        await saveResumeFolders(null, [gone])

        await expect(MakePrimaryResumeFolder(gone)).rejects.toThrow(
            `${gone} can't be found, so it can't be the primary folder`,
        )
        expect(existsSync(gone)).toBe(false)
        expect(await list()).toEqual({ primary: null, others: [gone] })
    })

    it('goes back to the default as the primary', async () => {
        await ProposeResumeFolder(await folder('Picked'), 'primary')

        expect((await UseDefaultResumeFolder()).status).toBe('saved')
        expect(await list()).toEqual({ primary: null, others: [] })
    })

    it('removes only a listed other folder, leaving its files', async () => {
        const a = await folder('A', 1)
        await ProposeResumeFolder(a, 'other')

        await expect(RemoveResumeFolder(root)).rejects.toThrow(
            "isn't one of your other resume folders",
        )
        await expect(MakePrimaryResumeFolder(path.join(base, 'B'))).rejects.toThrow(
            "isn't one of your resume folders",
        )
        await RemoveResumeFolder(a)
        expect(await list()).toEqual({ primary: null, others: [] })
        expect(existsSync(path.join(a, 'f0.md'))).toBe(true)
    })

    it('creates a missing primary rather than calling it gone', async () => {
        await rm(root, { recursive: true })

        const [primary] = await ListResumeFolders()

        expect(primary).toMatchObject({ path: root, missing: false })
        expect(existsSync(root)).toBe(true)
    })

    it('lists the primary first and marks a folder that is gone', async () => {
        const gone = path.join(base, 'Unplugged')
        await saveResumeFolders(null, [gone])

        expect(await ListResumeFolders()).toEqual([
            { path: root, primary: true, isDefault: true, missing: false },
            { path: gone, primary: false, isDefault: false, missing: true },
        ])
    })
})
