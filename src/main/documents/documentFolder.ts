/**
 * A document is a folder (sc-316): `document.md` for the content,
 * `style.typ` or `pandoc-template.typ` for its look (sc-317), plus anything
 * the user puts beside them (images). What makes a folder a document lives here, so the store, the
 * watcher and the render agree on it.
 */
import { lstat, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { DOCUMENT_FILE, STYLE_FILE, TEMPLATE_FILE } from '../../shared/documents'

/** Null when nothing is there. lstat, so a symlink reads as one. */
export async function entryAt(file: string) {
    try {
        return await lstat(file)
    } catch {
        return null
    }
}

/** A real folder holding a real `document.md`; symlinks count as missing. */
export async function isDocumentFolder(absolute: string) {
    if (!(await entryAt(absolute))?.isDirectory()) return false
    return !!(await entryAt(path.join(absolute, DOCUMENT_FILE)))?.isFile()
}

export const documentFile = (folder: string) => path.join(folder, DOCUMENT_FILE)
export const styleFile = (folder: string) => path.join(folder, STYLE_FILE)
export const templateFile = (folder: string) => path.join(folder, TEMPLATE_FILE)

/**
 * Copies a folder's regular files and subfolders into `to`, which must exist.
 * Symlinks and dot entries are skipped, and so is any top-level name in `skip`.
 */
export async function copyFolderFiles(from: string, to: string, skip: readonly string[] = []) {
    for (const entry of await readdir(from, { withFileTypes: true })) {
        if (entry.name.startsWith('.') || skip.includes(entry.name)) continue
        const source = path.join(from, entry.name)
        const target = path.join(to, entry.name)
        if (entry.isDirectory()) {
            await mkdir(target)
            await copyFolderFiles(source, target)
        } else if (entry.isFile()) {
            await writeFile(target, await readFile(source), { flag: 'wx' })
        }
    }
}
