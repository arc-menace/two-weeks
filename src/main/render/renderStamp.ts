/**
 * Whether a cached PDF is still what a render would make (sc-272). A render
 * writes `<key>.json` beside `<key>.pdf` with a hash of everything it read:
 * the markdown, every file in the document folder (so any template file name
 * counts), the fonts on the path, the Lua filter and the tools. Files count by
 * stamp (size, mtime, inode), the markdown by content, since it may be a buffer.
 */
import { createHash } from 'node:crypto'
import { lstat, readdir, readFile, unlink } from 'node:fs/promises'
import path from 'node:path'
import { DOCUMENT_FILE } from '../../shared/documents'
import type { RenderedPdf, RenderNotice } from '../../shared/render'
import { writeAtomic } from '../atomicWrite'

/** Bump when the render's own options change, so older PDFs re-render. */
const STAMP_VERSION = '2'
/** A folder with more files than this isn't stamped; it just renders. */
const MAX_FILES = 500

type StampInputs = {
    source: string
    /** The document's folder; its `document.md` is `source`. */
    folder: string
    /** Font folders, walked like the document's. */
    fonts: string[]
    /** Single files: the Lua filter, the tool binaries. */
    files: string[]
    /** Stops the read between files, when a newer render replaced the one asking. */
    signal?: AbortSignal
}

/** Null when the inputs couldn't all be read or `signal` stopped it; such a render isn't reused. */
export async function inputsStamp({ source, folder, fonts, files, signal }: StampInputs) {
    const hash = createHash('sha256').update(`${STAMP_VERSION}\0${folder}\0`)
    hash.update(createHash('sha256').update(source).digest('hex'))
    try {
        const lines: string[] = []
        await walk(folder, '', lines, true, signal)
        for (const [i, font] of fonts.entries()) await walk(font, `font${i}:`, lines, false, signal)
        for (const file of files) {
            signal?.throwIfAborted()
            lines.push(`file:${file}\0${stamp(await lstat(file))}`)
        }
        if (lines.length > MAX_FILES) return null
        hash.update(lines.join('\n'))
        return hash.digest('hex')
    } catch {
        return null
    }
}

async function walk(
    root: string,
    prefix: string,
    lines: string[],
    isDocument: boolean,
    signal?: AbortSignal,
) {
    signal?.throwIfAborted()
    const entries = await readdir(root, { withFileTypes: true }).catch((err: unknown) => {
        // A font folder that isn't there is just empty.
        if (!isDocument && (err as NodeJS.ErrnoException).code === 'ENOENT') return []
        throw err
    })
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
        // Dot entries are the store's temp files and OS clutter.
        if (entry.name.startsWith('.') || (isDocument && !prefix && entry.name === DOCUMENT_FILE))
            continue
        signal?.throwIfAborted()
        const absolute = path.join(root, entry.name)
        const relative = `${prefix}${entry.name}`
        if (entry.isDirectory()) await walk(absolute, `${relative}/`, lines, isDocument, signal)
        else lines.push(`${relative}\0${stamp(await lstat(absolute))}`)
        if (lines.length > MAX_FILES) return
    }
}

const stamp = (info: { size: number; mtimeMs: number; ino: number }) =>
    `${info.size}\0${info.mtimeMs}\0${info.ino}`

type Sidecar = {
    inputs: string
    pages: number | null
    renderedAt: string
    notices?: RenderNotice[]
}

const sidecarPath = (pdfPath: string) => pdfPath.replace(/\.pdf$/, '.json')

/** The cached PDF when its sidecar says it was made from `inputs`. */
export async function freshPdf(pdfPath: string, inputs: string): Promise<RenderedPdf | null> {
    try {
        const sidecar = JSON.parse(await readFile(sidecarPath(pdfPath), 'utf8')) as Sidecar
        if (sidecar.inputs !== inputs) return null
        await lstat(pdfPath)
        return {
            pdfPath,
            pages: sidecar.pages,
            renderedAt: new Date(sidecar.renderedAt),
            // The render that wrote the sidecar read typst's warnings, so none written means none.
            notices: sidecar.notices ?? [],
        }
    } catch {
        return null
    }
}

/** Before the PDF is replaced, so a crash between the two can't vouch for the wrong one. */
export async function forgetStamp(pdfPath: string) {
    await unlink(sidecarPath(pdfPath)).catch(() => undefined)
}

export async function writeStamp(pdf: RenderedPdf, inputs: string) {
    const file = sidecarPath(pdf.pdfPath)
    const sidecar: Sidecar = {
        inputs,
        pages: pdf.pages,
        renderedAt: pdf.renderedAt.toISOString(),
        notices: pdf.notices,
    }
    // Without it the next open just renders.
    await writeAtomic(file, JSON.stringify(sidecar)).catch(() => undefined)
}
