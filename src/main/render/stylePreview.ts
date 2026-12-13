// "Copy style from…" thumbnails (sc-413): the user's own saved document in a
// candidate template's style, rendered in a scratch folder as history versions
// are, so nothing in the resume folder changes.
import { createHash } from 'node:crypto'
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
    DOCUMENT_FILE,
    STYLE_FILE,
    TEMPLATE_FILE,
    TEMPLATE_SETTINGS_FILE,
} from '../../shared/documents'
import type { RenderedPdf } from '../../shared/render'
import { DocumentFolderPath, ReadDocument } from '../documents/documentFiles'
import { RenderFolder } from './renderDocument'

/** The look files a document folder may hold; the template's replace the document's. */
const LOOK_FILES = new Set([STYLE_FILE, TEMPLATE_FILE, TEMPLATE_SETTINGS_FILE])

/**
 * The saved `document.md` of `relative` rendered with the look of the template at
 * `template`, as ReplaceDocumentStyle would leave it. Images come from both folders,
 * the document's winning. Null when it doesn't render.
 */
export async function StylePreview(
    relative: string,
    template: string,
): Promise<RenderedPdf | null> {
    let scratch: string | null = null
    try {
        const [source, docFolder, templateFolder] = await Promise.all([
            ReadDocument(relative),
            DocumentFolderPath(relative),
            DocumentFolderPath(template),
        ])
        scratch = await mkdtemp(path.join(tmpdir(), 'two-weeks-style-preview-'))
        const skip = (names: Set<string>, root: string) => (file: string) =>
            path.basename(file) !== '.git' &&
            !(path.dirname(file) === root && names.has(path.basename(file)))
        await cp(templateFolder, scratch, {
            recursive: true,
            filter: skip(new Set([DOCUMENT_FILE]), templateFolder),
        })
        await cp(docFolder, scratch, {
            recursive: true,
            force: true,
            filter: skip(LOOK_FILES, docFolder),
        })
        await writeFile(path.join(scratch, DOCUMENT_FILE), source.content, 'utf8')
        const key = `style-preview-${createHash('sha256').update(`${relative}\0${template}`).digest('hex').slice(0, 32)}`
        const result = await RenderFolder(source.content, scratch, key)
        if (!result.ok) return null
        const { pdfPath, pages, renderedAt } = result
        return { pdfPath, pages, renderedAt }
    } catch {
        // A thumbnail is a hint; the template's own first page shows instead.
        return null
    } finally {
        if (scratch) await rm(scratch, { recursive: true, force: true }).catch(() => {})
    }
}
