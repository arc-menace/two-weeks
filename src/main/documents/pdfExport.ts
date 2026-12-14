/**
 * A document's PDF out of the app (sc-259): "Save PDF as…" and dragging it into
 * a browser upload or a folder. Both use the saved file, never the editor's
 * buffer. A drag needs a real file with the name the recipient sees, so each
 * document gets a named copy in a folder of its own, outside the render cache
 * the startup sweep prunes. Copies older than a day are swept.
 */
import { copyFile, mkdir, readdir, readFile, rm, stat, utimes } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { exportFileName } from '../../shared/documentExport'
import { writeAtomic } from '../atomicWrite'
import { parseFrontMatter } from '../../shared/documents'
import { starterProfile } from '../../shared/documentStarters'
import { GetApplicationTracker } from '../handlers/applicationTrackerHandler'
import { AppError, type PickSavePath } from '../handlers/shared'
import { GetUser } from '../handlers/userHandler'
import { renderCacheKey, RenderSaved } from '../render/renderDocument'
import { pathSegments, toRelative } from './documentPaths'
import { ReadDocument } from './documentFiles'
import { track, trackOnce } from '../telemetry/telemetry'

const COPY_MAX_AGE_MS = 24 * 60 * 60_000

type PdfExportOptions = {
    /** One folder per document, each holding its named copy. */
    copiesFolder: string
    /** Remembers the last folder "Save PDF as…" wrote to. */
    settingsFile: string
    /** Where "Save PDF as…" starts before anything was saved: the OS Documents folder. */
    documentsFolder: string
}

let options: PdfExportOptions | null = null

export function initPdfExport(opts: PdfExportOptions) {
    options = opts
    prepared.clear()
}

function getOptions() {
    if (!options) throw new Error('pdf export not initialized — call initPdfExport() first')
    return options
}

/** "Jane Doe - Acme - Resume.pdf": the user's name (else the document's), the application's company (else the document's). */
export async function ExportPdfName(relative: string, trackerId: string | null) {
    const { content } = await ReadDocument(relative)
    const front = parseFrontMatter(content)
    const tracker = trackerId ? await GetApplicationTracker(trackerId) : null
    return exportFileName({
        name: starterProfile(await GetUser()).name ?? front.data?.name,
        company: tracker?.jobListing.company?.name ?? front.data?.company,
        kind: front.kind,
    })
}

/** The saved file's rendered PDF and its export name. */
export async function SavedPdf(relative: string, trackerId: string | null) {
    const name = await ExportPdfName(relative, trackerId)
    const pdf = await RenderSaved(relative)
    return { name, pdfPath: pdf.pdfPath }
}

/** Drag copies ready to go, by document path. */
const prepared = new Map<string, string>()

/**
 * Writes the named copy of the saved file's PDF for a drag, replacing the
 * document's older copy. Resolves to its file name and path.
 */
export async function PrepareDragPdf(relative: string, trackerId: string | null) {
    const document = toRelative(pathSegments(relative))
    const { name, pdfPath } = await SavedPdf(document, trackerId)
    const folder = path.join(getOptions().copiesFolder, renderCacheKey(document))
    const target = path.join(folder, name)
    await mkdir(folder, { recursive: true })
    for (const old of await readdir(folder))
        if (old !== name) await rm(path.join(folder, old), { force: true })
    const [source, copy] = await Promise.all([stat(pdfPath), stat(target).catch(() => null)])
    if (!copy || copy.mtimeMs < source.mtimeMs || copy.size !== source.size)
        await copyFile(pdfPath, target)
    // A reused copy from days ago would otherwise look stale to the startup sweep (sc-323).
    else await utimes(target, new Date(), new Date())
    prepared.set(document, target)
    return { name, file: target }
}

/** Hands the prepared copy to `start` (webContents.startDrag), writing it again if it's gone (sc-323). */
export async function StartPdfDrag(
    relative: string,
    trackerId: string | null,
    start: (file: string) => void,
) {
    let file = prepared.get(toRelative(pathSegments(relative)))
    if (!file || !existsSync(file)) file = (await PrepareDragPdf(relative, trackerId)).file
    start(file)
    // Each drag says nothing new after the first, and one can start on every press.
    trackOnce('pdf drag', 'document exported', { format: 'pdf', route: 'drag' })
}

/** Deletes drag copies older than a day; one being dragged now is minutes old. */
export async function SweepPdfExports(now = Date.now()) {
    const { copiesFolder } = getOptions()
    let removed = 0
    for (const name of await readdir(copiesFolder).catch(() => [])) {
        const folder = path.join(copiesFolder, name)
        // A copy written over in place leaves the folder's own mtime alone.
        const files = await readdir(folder).catch(() => [])
        const times = await Promise.all(
            [folder, ...files.map((f) => path.join(folder, f))].map((p) =>
                stat(p).then(
                    (s) => s.mtimeMs,
                    () => 0,
                ),
            ),
        )
        if (now - Math.max(...times) < COPY_MAX_AGE_MS) continue
        await rm(folder, { recursive: true, force: true })
        for (const [document, file] of prepared)
            if (path.dirname(file) === folder) prepared.delete(document)
        removed++
    }
    return removed
}

/**
 * "Save PDF as…": asks where, starting in the last export's folder, and copies
 * the saved file's PDF there. Resolves to the written file's name; null when cancelled.
 */
export async function SavePdfAs(
    relative: string,
    trackerId: string | null,
    pickSavePath: PickSavePath,
) {
    const { name, pdfPath } = await SavedPdf(relative, trackerId)
    const folder = (await lastExportFolder()) ?? getOptions().documentsFolder
    const target = await pickSavePath(path.join(folder, name))
    if (!target) return null
    await copyFile(pdfPath, target)
    track('document exported', { format: 'pdf', route: 'save-dialog' })
    await rememberExportFolder(path.dirname(target))
    return path.basename(target)
}

/**
 * The CLI's "Save PDF as…" (sc-448): `target` in place of the dialog's pick, or a folder to
 * write into under the export name. Resolves to the file written.
 */
export async function WritePdf(
    relative: string,
    trackerId: string | null,
    target: string,
    replace = false,
) {
    if (!path.isAbsolute(target)) throw new AppError('errors.documents.pdfExport.notAbsolute')
    const { name, pdfPath } = await SavedPdf(relative, trackerId)
    const isFolder = (await stat(target).catch(() => null))?.isDirectory() ?? false
    const file = isFolder ? path.join(target, name) : target
    if (!(await stat(path.dirname(file)).catch(() => null))?.isDirectory())
        throw new AppError('errors.documents.pdfExport.noFolder', { folder: path.dirname(file) })
    // The dialog asks before replacing a file; the CLI's --yes is that yes.
    const existing = await stat(file).catch(() => null)
    if (existing?.isDirectory() || (existing && !replace))
        throw new AppError('errors.documents.pdfExport.exists', { file })
    await copyFile(pdfPath, file)
    track('document exported', { format: 'pdf', route: 'cli' })
    return file
}

/** The folder the last "Save PDF as…" wrote to, when it is still there. */
async function lastExportFolder() {
    try {
        const raw: unknown = JSON.parse(await readFile(getOptions().settingsFile, 'utf8'))
        const folder = (raw as { lastFolder?: unknown } | null)?.lastFolder
        return typeof folder === 'string' && existsSync(folder) ? folder : null
    } catch {
        return null
    }
}

async function rememberExportFolder(folder: string) {
    const { settingsFile } = getOptions()
    await writeAtomic(settingsFile, JSON.stringify({ lastFolder: folder }), { makeFolder: true })
}
