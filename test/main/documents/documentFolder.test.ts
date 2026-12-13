// What makes a folder a document, and the copy that new documents and template
// installs share (sc-316). Symlinks never count and are never followed.
import { mkdir, mkdtemp, readdir, readFile, symlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeEach, describe, expect, inject, it } from 'vitest'
import { copyFolderFiles, isDocumentFolder } from '../../../src/main/documents/documentFolder'

let dir: string

beforeEach(async () => {
    dir = await mkdtemp(path.join(inject('testRunDir'), 'folder-'))
})

const at = (...parts: string[]) => path.join(dir, ...parts)

async function listAll(folder: string, prefix = ''): Promise<string[]> {
    const out: string[] = []
    for (const entry of await readdir(folder, { withFileTypes: true })) {
        const relative = prefix + entry.name
        if (entry.isDirectory())
            out.push(
                `${relative}/`,
                ...(await listAll(path.join(folder, entry.name), `${relative}/`)),
            )
        else out.push(relative)
    }
    return out.sort()
}

describe('isDocumentFolder', () => {
    it('is true for a real folder with a real document.md', async () => {
        await mkdir(at('Resume'))
        await writeFile(at('Resume', 'document.md'), '# Me')
        expect(await isDocumentFolder(at('Resume'))).toBe(true)
    })

    it('is false for a folder without document.md', async () => {
        await mkdir(at('Resume'))
        await writeFile(at('Resume', 'pandoc-template.typ'), '$body$')
        expect(await isDocumentFolder(at('Resume'))).toBe(false)
    })

    it('is false for a symlink to a document folder', async () => {
        await mkdir(at('Real'))
        await writeFile(at('Real', 'document.md'), '# Me')
        await symlink(at('Real'), at('Linked'), 'dir')
        expect(await isDocumentFolder(at('Linked'))).toBe(false)
    })

    it('is false when document.md is a symlink', async () => {
        await writeFile(at('elsewhere.md'), '# Me')
        await mkdir(at('Resume'))
        await symlink(at('elsewhere.md'), at('Resume', 'document.md'))
        expect(await isDocumentFolder(at('Resume'))).toBe(false)
    })

    it('is false when document.md is a folder', async () => {
        await mkdir(at('Resume', 'document.md'), { recursive: true })
        expect(await isDocumentFolder(at('Resume'))).toBe(false)
    })

    it('is false for a file and for nothing at all', async () => {
        await writeFile(at('file.md'), '# Me')
        expect(await isDocumentFolder(at('file.md'))).toBe(false)
        expect(await isDocumentFolder(at('missing'))).toBe(false)
    })
})

describe('copyFolderFiles', () => {
    beforeEach(async () => {
        await mkdir(at('from'))
        await mkdir(at('to'))
    })

    it('copies files and subfolders with their contents', async () => {
        await writeFile(at('from', 'document.md'), '# Me')
        await mkdir(at('from', 'images', 'icons'), { recursive: true })
        await writeFile(at('from', 'images', 'photo.png'), Buffer.from([1, 2, 3]))
        await writeFile(at('from', 'images', 'icons', 'mail.svg'), '<svg/>')

        await copyFolderFiles(at('from'), at('to'))

        expect(await listAll(at('to'))).toEqual([
            'document.md',
            'images/',
            'images/icons/',
            'images/icons/mail.svg',
            'images/photo.png',
        ])
        expect(await readFile(at('to', 'images', 'photo.png'))).toEqual(Buffer.from([1, 2, 3]))
        expect(await readFile(at('to', 'document.md'), 'utf8')).toBe('# Me')
    })

    it('skips symlinked files and folders', async () => {
        await writeFile(at('secret.txt'), 'outside')
        await mkdir(at('outside'))
        await writeFile(at('outside', 'a.txt'), 'outside')
        await writeFile(at('from', 'document.md'), '# Me')
        await symlink(at('secret.txt'), at('from', 'linked.txt'))
        await symlink(at('outside'), at('from', 'linked-folder'), 'dir')

        await copyFolderFiles(at('from'), at('to'))

        expect(await listAll(at('to'))).toEqual(['document.md'])
    })

    it('skips dot entries at every level', async () => {
        await writeFile(at('from', '.DS_Store'), 'x')
        await mkdir(at('from', '.git'))
        await writeFile(at('from', '.git', 'HEAD'), 'x')
        await mkdir(at('from', 'images'))
        await writeFile(at('from', 'images', '.hidden'), 'x')
        await writeFile(at('from', 'images', 'photo.png'), 'x')

        await copyFolderFiles(at('from'), at('to'))

        expect(await listAll(at('to'))).toEqual(['images/', 'images/photo.png'])
    })

    it('skips top-level names in the skip list but not the same name in a subfolder', async () => {
        await writeFile(at('from', 'document.md'), '# Me')
        await writeFile(at('from', 'pandoc-template.typ'), '$body$')
        await mkdir(at('from', 'images'))
        await writeFile(at('from', 'images', 'document.md'), 'nested')

        await copyFolderFiles(at('from'), at('to'), ['document.md'])

        expect(await listAll(at('to'))).toEqual([
            'images/',
            'images/document.md',
            'pandoc-template.typ',
        ])
    })

    it('refuses to overwrite a file already there', async () => {
        await writeFile(at('from', 'document.md'), 'new')
        await writeFile(at('to', 'document.md'), 'old')

        await expect(copyFolderFiles(at('from'), at('to'))).rejects.toMatchObject({
            code: 'EEXIST',
        })
        expect(await readFile(at('to', 'document.md'), 'utf8')).toBe('old')
    })

    it('refuses to merge into a subfolder already there', async () => {
        await mkdir(at('from', 'images'))
        await writeFile(at('from', 'images', 'photo.png'), 'new')
        await mkdir(at('to', 'images'))

        await expect(copyFolderFiles(at('from'), at('to'))).rejects.toMatchObject({
            code: 'EEXIST',
        })
        expect(await listAll(at('to'))).toEqual(['images/'])
    })
})
