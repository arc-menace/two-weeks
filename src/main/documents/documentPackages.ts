/**
 * Sharing templates (sc-302, sc-316): a document folder as a `.zip` to export
 * and import. A package holds `document.md`, `style.typ` or `pandoc-template.typ`
 * (sc-317) with a template's `template-settings.json` (sc-324), license `.txt` files, images (sc-325) and `fonts/`. Nothing else, since packages come from strangers:
 * see docs/documents.md, "Sharing templates".
 *
 * Import reads the zip into a staging folder under a token, renders a preview
 * from there, and only installs on the user's yes: a new template folder, with
 * its fonts in the resume folder's `.fonts/`.
 */
import { randomUUID } from 'node:crypto'
import { mkdir, readdir, readFile, rm, stat, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Unzip, UnzipInflate, unzipSync, zipSync } from 'fflate'
import type { DocumentImport } from '../../shared/documentPackages'
import {
    DOCUMENT_FILE,
    MAX_DOCUMENT_BYTES,
    STYLE_FILE,
    TEMPLATE_FILE,
    TEMPLATE_SETTINGS_FILE,
    USER_FONTS_FOLDER,
    parseFrontMatter,
    templateName,
    withFrontMatterEntries,
    withFrontMatterKey,
    type DocumentKind,
} from '../../shared/documents'
import { placeholderEntries } from '../../shared/documentStarters'
import { AppError, type PickSavePath } from '../handlers/shared'
import { t, type MessageKey } from '../../i18n'
import {
    documentLook,
    MAX_TEMPLATE_BYTES,
    MAX_TEMPLATE_SETTINGS_BYTES,
    TemplateError,
    usesPartial,
    type TemplateProblem,
} from '../render/documentTemplate'
import { fontLicense } from '../render/fontLicense'
import { CopyInstalledFonts, fontKey, noteFonts, placeFont, plannedRenames } from '../render/fonts'
import {
    renderedPdfPath,
    RenderFolder,
    StyleSchemaIn,
    StyleSchemaOf,
} from '../render/renderDocument'
import { isSignatureFile, readSignature, SIGNATURE_KEYS } from '../../shared/signature'
import type { StyleSchema } from '../../shared/styleSettings'
import { DocumentFolderPath, ReadDocument } from './documentFiles'
import { GetResumeFolder, UserFontFolders } from './documentRoots'
import { CreateTemplateDocument } from './documentTemplates'
import { track } from '../telemetry/telemetry'

const MAX_ZIP_BYTES = 20 * 1024 * 1024
const MAX_TOTAL_BYTES = 40 * 1024 * 1024
const MAX_ENTRIES = 64
const MAX_TEXT_BYTES = 256 * 1024
const MAX_FONT_BYTES = 10 * 1024 * 1024
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_NAME_LENGTH = 60
// Deflate expands up to ~1000x, so this caps what one push can inflate past a limit at ~8 MB.
const UNZIP_CHUNK_BYTES = 8 * 1024
const FONTS = 'fonts'

type Options = {
    /** Where imports wait for the user's yes. */
    stagingFolder: string
}

let options: Options | null = null

/** Empties the staging folder: imports from an earlier run can't be installed. */
export async function initDocumentPackages(opts: Options) {
    options = opts
    staged.clear()
    await rm(opts.stagingFolder, { recursive: true, force: true })
}

function getOptions() {
    if (!options)
        throw new Error('document packages not initialized — call initDocumentPackages() first')
    return options
}

const isLicense = (name: string) => /^(?:LICENSE|[\w .-]+\.txt)$/i.test(name)
export const isFont = (name: string) => /^[\w .-]+\.(?:ttf|otf)$/i.test(name)
/** A visible name that is valid on every platform. */
const isPart = (part: string) =>
    /^[\p{L}\p{N}_(][\p{L}\p{N}_ ().-]*$/u.test(part) && !/[. ]$/.test(part)
/** An image typst reads, at any depth but not under `fonts/`, which is the package's own. */
function isImage(relative: string) {
    const parts = relative.split('/')
    return (
        /\.(?:png|jpe?g|gif|webp|svg)$/i.test(relative) &&
        parts.every(isPart) &&
        !(parts.length > 1 && parts[0] === FONTS)
    )
}

/** A file a package may hold, with its size limit; null when it may not. */
function allowed(name: string): number | null {
    if (name === DOCUMENT_FILE) return MAX_DOCUMENT_BYTES
    if (name === STYLE_FILE || name === TEMPLATE_FILE) return MAX_TEMPLATE_BYTES
    if (name === TEMPLATE_SETTINGS_FILE) return MAX_TEMPLATE_SETTINGS_BYTES
    if (isLicense(name)) return MAX_TEXT_BYTES
    if (isImage(name)) return MAX_IMAGE_BYTES
    if (name.startsWith(`${FONTS}/`)) {
        const font = name.slice(FONTS.length + 1)
        if (isFont(font)) return MAX_FONT_BYTES
        if (/^[\w .-]+\.txt$/i.test(font)) return MAX_TEXT_BYTES
    }
    return null
}

/** A name that is valid as a folder on every platform; see checkName in documentPaths.ts. */
function folderName(name: string) {
    const safe = name
        // eslint-disable-next-line no-control-regex
        .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ')
        .replace(/\s+/g, ' ')
        .slice(0, MAX_NAME_LENGTH)
        .replace(/^[.\s]+|[.\s]+$/g, '')
    // A folder name is the user's from here on, so it is written in the UI's language once
    return safe || t('main.documents.documentPackages.importedTemplate')
}

/**
 * The document as a template anyone can be given: header placeholders, no id,
 * flags or fork, and `template-name` set so the import has a name.
 */
export function shareableDocument(content: string, name: string) {
    const front = parseFrontMatter(content)
    if (front.error || !front.data)
        throw new AppError('errors.documents.documentPackages.fixSettingsBlock')
    let next: string | null = content
    for (const key of ['id', 'template', 'template-name', 'forkedFrom'])
        next = next === null ? null : withFrontMatterKey(next, key, null)
    const present = placeholderEntries().filter(([key]) => key in front.data!)
    // A signature is the sender's own, like the contact details (sc-792).
    const unsigned = SIGNATURE_KEYS.map((key): [string, string[]] => [key, []])
    next = next === null ? null : withFrontMatterEntries(next, [...present, ...unsigned])
    next = next === null ? null : withFrontMatterKey(next, 'template-name', JSON.stringify(name))
    if (next === null) throw new AppError('errors.documents.documentPackages.settingsBlockLocked')
    return next
}

/** The font families a template sets, from its `font: "..."` and `font: ("...", ...)`. */
export function templateFonts(template: string) {
    const families = new Set<string>()
    for (const match of template.matchAll(/font:\s*(\([^)]*\)|"[^"]*")/g))
        for (const quoted of match[1]!.matchAll(/"([^"]+)"/g)) families.add(fontKey(quoted[1]!))
    return families
}

/** The font families front matter picks: `font`, and the keys the style declares as fonts. */
function frontMatterFonts(schema: StyleSchema, data: Record<string, unknown> | null) {
    const keys = new Set(['font'])
    if (schema.kind === 'declared')
        for (const setting of schema.settings) if (setting.type === 'font') keys.add(setting.key)
    const families = new Set<string>()
    for (const key of keys) {
        const value = data?.[key]
        if (typeof value === 'string') families.add(fontKey(value))
    }
    return families
}

/**
 * The `.fonts/` files whose name starts with one of `families`, from every
 * resume folder since the render uses them all. A name in two keeps the primary's.
 */
async function fontsFor(wanted: Set<string>) {
    const families = [...wanted].filter(Boolean)
    if (!families.length) return []
    const byName = new Map<string, string>()
    for (const folder of await UserFontFolders())
        for (const e of await readdir(folder, { withFileTypes: true }))
            if (
                e.isFile() &&
                (isFont(e.name) || /\.txt$/i.test(e.name)) &&
                families.some((f) => fontKey(e.name).startsWith(f)) &&
                !byName.has(e.name)
            )
                byName.set(e.name, path.join(folder, e.name))
    return [...byName.values()].sort()
}

/** A document folder's images by `/` path, skipping dot entries and symlinks as the list does. */
async function imagesIn(folder: string, prefix = ''): Promise<string[]> {
    const found: string[] = []
    for (const entry of await readdir(path.join(folder, prefix), { withFileTypes: true })) {
        if (entry.name.startsWith('.')) continue
        const relative = prefix ? `${prefix}/${entry.name}` : entry.name
        if (entry.isDirectory() && relative !== FONTS)
            found.push(...(await imagesIn(folder, relative)))
        else if (entry.isFile() && isImage(relative)) found.push(relative)
    }
    return found
}

/** Refuses an export that import would refuse, before reading the files in. */
async function checkExportSizes(sources: Map<string, string>, documentBytes: number) {
    if (sources.size + 1 > MAX_ENTRIES)
        throw new AppError('errors.documents.documentPackages.tooManyFiles')
    let total = documentBytes
    for (const [name, file] of sources) {
        const { size } = await stat(file)
        if (size > allowed(name)!)
            throw new AppError('errors.documents.documentPackages.fileTooLargeToShare', { name })
        total += size
    }
    if (total > MAX_TOTAL_BYTES)
        throw new AppError('errors.documents.documentPackages.tooLargeToShare')
}

/** Splits export's fonts into ones any license lets travel and licensed ones, by family. */
async function byLicense(fonts: string[]) {
    const open: string[] = []
    const licensed = new Map<string, string>()
    for (const font of fonts) {
        if (!isFont(path.basename(font))) {
            open.push(font)
            continue
        }
        const { family, open: shareable } = fontLicense(await readFile(font))
        if (shareable) open.push(font)
        else licensed.set(font, family ?? path.basename(font))
    }
    return { open, licensed }
}

/** The families whose license may not allow sharing them that exporting `relative` would pack. */
export async function ExportLicensedFonts(relative: string): Promise<string[]> {
    const { licensed } = await exportSources(relative)
    return [...new Set(licensed.values())].sort()
}

/**
 * A document as zip bytes: its text made shareable, its look, license files,
 * images and the fonts its look and front matter use. Licensed fonts only when
 * asked (sc-417); importing it then copies them from the importer's own computer.
 */
export async function ExportDocument(
    relative: string,
    includeLicensed = false,
): Promise<Uint8Array> {
    const { files, sources, licensed } = await exportSources(relative)
    if (includeLicensed === true)
        for (const font of licensed.keys()) sources.set(`${FONTS}/${path.basename(font)}`, font)
    await checkExportSizes(sources, files[DOCUMENT_FILE]!.length)
    for (const [name, file] of sources) files[name] = await readFile(file)
    return zipSync(files, { level: 6 })
}

/** Zips the document, asks where to save it and writes it there; false when cancelled. */
export async function ExportDocumentAs(
    relative: string,
    includeLicensed: boolean | undefined,
    pickSavePath: PickSavePath,
) {
    // Zipped before the dialog, so a document too large to share fails without asking where.
    const bytes = await ExportDocument(relative, includeLicensed)
    const target = await pickSavePath(`${relative.split('/').pop()}.zip`)
    if (!target) return false
    await writeFile(target, bytes)
    track('document exported', { format: 'package', route: 'save-dialog' })
    return true
}

/** The look problems documentLook throws, with the document's path in front. */
const LOOK_PROBLEMS: Partial<Record<TemplateProblem, MessageKey>> = {
    both: 'errors.documents.documentPackages.look.both',
    neither: 'errors.documents.documentPackages.look.neither',
    tooLarge: 'errors.documents.documentPackages.look.tooLarge',
}

/** Whether `text` names the image file, and not one whose name only ends the same. */
const mentions = (text: string, image: string) =>
    [path.posix.basename(image), encodeURI(path.posix.basename(image))].some((name) =>
        text
            .toLowerCase()
            .split(name.toLowerCase())
            .slice(0, -1)
            .some((before) => !/[\w-]$/.test(before)),
    )

async function exportSources(relative: string) {
    const doc = await ReadDocument(relative)
    const folder = await DocumentFolderPath(doc.path)
    const front = parseFrontMatter(doc.content)
    const name = templateName({
        name: doc.path.split('/').pop()!,
        templateName: front.templateName,
    })
    const shared = shareableDocument(doc.content, name)
    const files: Record<string, Uint8Array> = {
        [DOCUMENT_FILE]: Buffer.from(shared),
    }
    const look = await documentLook(folder).catch((err: unknown) => {
        if (!(err instanceof TemplateError)) throw err
        const key = LOOK_PROBLEMS[err.problem]
        throw key ? new AppError(key, { path: doc.path, ...err.params }) : err
    })
    const sources = new Map<string, string>([[look.name, look.file]])
    for (const entry of await readdir(folder, { withFileTypes: true }))
        // A full template's saved settings (sc-324) travel with it; beside a style they mean nothing.
        if (entry.isFile() && entry.name === TEMPLATE_SETTINGS_FILE && !look.style)
            sources.set(entry.name, path.join(folder, entry.name))
        else if (entry.isFile() && isLicense(entry.name))
            sources.set(entry.name, path.join(folder, entry.name))
    const lookText = await readFile(look.file, 'utf8')
    // Unused ones too: the app leaves a replaced signature in the folder. A picture the body
    // or the look shows stays whatever its name, or the shared copy wouldn't render.
    const signature = path.posix.normalize(`/${readSignature(front.data).image}`).slice(1)
    for (const image of await imagesIn(folder))
        if (
            (!isSignatureFile(image) && image.toLowerCase() !== signature.toLowerCase()) ||
            mentions(shared, image) ||
            mentions(lookText, image)
        )
            sources.set(image, path.join(folder, ...image.split('/')))
    const families = templateFonts(lookText)
    for (const family of frontMatterFonts(await StyleSchemaOf(doc.path), front.data ?? {}))
        families.add(family)
    const { open, licensed } = await byLicense(await fontsFor(families))
    for (const font of open) sources.set(`${FONTS}/${path.basename(font)}`, font)
    return { files, sources, licensed }
}

/** The zip's entries by path, with a folder wrapping all of them (a zipped folder) taken off. */
function listEntries(bytes: Uint8Array) {
    const sizes = new Map<string, number>()
    try {
        unzipSync(bytes, {
            filter: (file) => {
                sizes.set(file.name, file.originalSize)
                return false
            },
        })
    } catch (err) {
        console.warn('[template import] not a zip:', err)
        throw new AppError('errors.documents.documentPackages.notZip')
    }
    const names = [...sizes.keys()].filter(
        (n) => !n.endsWith('/') && !n.startsWith('__MACOSX/') && !/(?:^|\/)\.DS_Store$/.test(n),
    )
    for (const name of names) {
        const parts = name.split('/')
        if (
            name.includes('\\') ||
            /^[a-zA-Z]:/.test(name) ||
            parts.some((p) => p === '' || p === '.' || p === '..')
        )
            throw new AppError('errors.documents.documentPackages.pathOutside', { name })
    }
    const first = names[0]?.split('/')[0]
    const wrapped =
        names.length > 0 && first !== FONTS && names.every((n) => n.startsWith(`${first}/`))
    const strip = wrapped ? `${first}/`.length : 0
    if (names.length > MAX_ENTRIES)
        throw new AppError('errors.documents.documentPackages.packageTooManyFiles')
    return names.map((name) => ({ name, relative: name.slice(strip), size: sizes.get(name)! }))
}

/**
 * Inflates the `wanted` entries by relative path, refusing one as soon as it
 * passes its limit: the sizes listEntries checked are only what the zip claims.
 */
function inflateEntries(bytes: Uint8Array, wanted: Map<string, string>) {
    const files = new Map<string, Uint8Array>()
    let total = 0
    const unzip = new Unzip((file) => {
        const relative = wanted.get(file.name)
        if (relative === undefined) return
        // A name twice would let a lying zip swap in content after the checks.
        if (files.has(relative))
            throw new AppError('errors.documents.documentPackages.twice', { name: relative })
        const limit = allowed(relative)!
        const chunks: Uint8Array[] = []
        let size = 0
        file.ondata = (err, data, final) => {
            if (err) throw err
            size += data.length
            total += data.length
            if (size > limit)
                throw new AppError('errors.documents.documentPackages.fileTooLarge', {
                    name: relative,
                })
            if (total > MAX_TOTAL_BYTES)
                throw new AppError('errors.documents.documentPackages.packageTooLarge')
            chunks.push(data)
            if (final) files.set(relative, Buffer.concat(chunks))
        }
        file.start()
    })
    unzip.register(UnzipInflate)
    try {
        // Small pushes, so a lying entry is refused before much of it is in memory.
        for (let at = 0; at < bytes.length; at += UNZIP_CHUNK_BYTES)
            unzip.push(
                bytes.subarray(at, at + UNZIP_CHUNK_BYTES),
                at + UNZIP_CHUNK_BYTES >= bytes.length,
            )
    } catch (err) {
        if (err instanceof AppError) throw err
        console.warn('[template import] could not unpack:', err)
        throw new AppError('errors.documents.documentPackages.notZip')
    }
    return files
}

/** Checks a package's bytes; resolves to its text, kind and files by relative path. */
export function readPackage(bytes: Uint8Array) {
    const entries = listEntries(bytes)
    let total = 0
    for (const { relative, size } of entries) {
        if (/\.lua$/i.test(relative))
            throw new AppError('errors.documents.documentPackages.luaFilter', { name: relative })
        const limit = allowed(relative)
        if (limit === null)
            throw new AppError('errors.documents.documentPackages.notAllowed', { name: relative })
        if (size > limit)
            throw new AppError('errors.documents.documentPackages.fileTooLarge', { name: relative })
        total += size
    }
    if (total > MAX_TOTAL_BYTES)
        throw new AppError('errors.documents.documentPackages.packageTooLarge')

    const files = inflateEntries(bytes, new Map(entries.map((e) => [e.name, e.relative])))
    const markdownBytes = files.get(DOCUMENT_FILE)
    if (!markdownBytes) throw new AppError('errors.documents.documentPackages.noDocument')
    const templateBytes = files.get(TEMPLATE_FILE)
    if (files.has(STYLE_FILE) && templateBytes)
        throw new AppError('errors.documents.documentPackages.bothLooks')
    if (!files.has(STYLE_FILE) && !templateBytes)
        throw new AppError('errors.documents.documentPackages.noLook')
    if (templateBytes && usesPartial(Buffer.from(templateBytes).toString('utf8')))
        throw new AppError('errors.documents.documentPackages.includesFile')
    const markdown = Buffer.from(markdownBytes).toString('utf8')
    const front = parseFrontMatter(markdown)
    if (front.error)
        throw new AppError('errors.documents.documentPackages.brokenSettings', {
            error: front.error,
        })
    return { markdown, kind: front.kind, templateName: front.templateName, files }
}

type Staged = {
    folder: string
    name: string
    kind: DocumentKind
    markdown: string
    files: Map<string, Uint8Array>
    previewKey: string
}

const staged = new Map<string, Staged>()

/** Reads, checks and stages a package, and renders its preview. Installs nothing. */
export async function OpenDocumentPackage(zipPath: string): Promise<DocumentImport> {
    return refusalsTracked(() => openPackage(zipPath))
}

/** A package refused at open or at install is the same failed import to the user. */
async function refusalsTracked<T>(job: () => Promise<T>) {
    try {
        return await job()
    } catch (err) {
        if (err instanceof AppError) track('template imported', { result: 'refused' })
        throw err
    }
}

async function openPackage(zipPath: string): Promise<DocumentImport> {
    const info = await stat(zipPath).catch(() => null)
    if (!info?.isFile()) throw new AppError('errors.documents.documentPackages.unreadable')
    if (info.size > MAX_ZIP_BYTES)
        throw new AppError('errors.documents.documentPackages.packageTooLarge')
    const pkg = readPackage(await readFile(zipPath))
    const name = folderName(pkg.templateName ?? path.basename(zipPath).replace(/\.zip$/i, ''))

    const token = randomUUID()
    const folder = path.join(getOptions().stagingFolder, token)
    await mkdir(path.join(folder, FONTS), { recursive: true })
    for (const [relative, data] of pkg.files) {
        const target = path.join(folder, ...relative.split('/'))
        await mkdir(path.dirname(target), { recursive: true })
        await writeFile(target, data)
    }

    const fonts = [...pkg.files.keys()]
        .filter((f) => f.startsWith(`${FONTS}/`) && isFont(f.slice(FONTS.length + 1)))
        .map((f) => f.slice(FONTS.length + 1))
    const local = await CopyInstalledFonts(
        await packageFonts(folder, pkg.markdown),
        path.join(folder, FONTS),
    )
    // Installed with the package's own fonts, so the template renders as it did for its author.
    for (const file of local.files)
        pkg.files.set(`${FONTS}/${file}`, await readFile(path.join(folder, FONTS, file)))

    const previewKey = `template-preview-${token}`
    staged.set(token, { folder, name, ...pkg, previewKey })
    const preview = await RenderFolder(pkg.markdown, folder, previewKey, [path.join(folder, FONTS)])
    // In install's order, so the names the dialog shows are the ones install writes; license files go unmentioned.
    const renamedFonts = (
        await plannedRenames(
            path.join(await GetResumeFolder(), USER_FONTS_FOLDER),
            packageFontFiles(pkg.files),
        )
    ).filter((r) => isFont(r.from))
    return { token, name, kind: pkg.kind, fonts, localFonts: local.families, renamedFonts, preview }
}

/** A package's `fonts/` files by name, in the order install writes them. */
function* packageFontFiles(files: Map<string, Uint8Array>): Generator<[string, Uint8Array]> {
    for (const [relative, data] of files)
        if (relative.startsWith(`${FONTS}/`)) yield [relative.slice(FONTS.length + 1), data]
}

/** The font families a staged package's look and front matter use, as export finds them. */
async function packageFonts(folder: string, markdown: string) {
    const look = await documentLook(folder).catch(() => null)
    if (!look) return new Set<string>()
    const families = templateFonts(await readFile(look.file, 'utf8'))
    const data = parseFrontMatter(markdown).data
    for (const family of frontMatterFonts(await StyleSchemaIn(folder), data)) families.add(family)
    return families
}

export async function DiscardDocumentImport(token: string) {
    const found = staged.get(token)
    if (!found) return
    staged.delete(token)
    await rm(found.folder, { recursive: true, force: true })
    await unlink(renderedPdfPath(found.previewKey)).catch(() => undefined)
}

/**
 * Installs a staged package as a new template folder at the top of the resume
 * folder. Its fonts go in `.fonts/`, numbered past a different file by the same name.
 */
export async function InstallDocumentPackage(token: string) {
    const doc = await refusalsTracked(() => installPackage(token))
    track('template imported', { result: 'installed' })
    return doc
}

async function installPackage(token: string) {
    const found = typeof token === 'string' ? staged.get(token) : undefined
    if (!found) throw new AppError('errors.documents.documentPackages.expired')
    const resumeFolder = await GetResumeFolder()
    const fonts = path.join(resumeFolder, USER_FONTS_FOLDER)
    const own = new Map<string, Uint8Array>()
    for (const [relative, data] of found.files)
        if (relative !== DOCUMENT_FILE && !relative.startsWith(`${FONTS}/`)) own.set(relative, data)
    const added: string[] = []
    for (const [name, data] of packageFontFiles(found.files)) {
        const placed = await placeFont(fonts, name, data)
        if (placed.added) added.push(placed.name)
    }
    noteFonts(resumeFolder, added)
    const doc = await CreateTemplateDocument(found.name, found.markdown, own)
    await DiscardDocumentImport(token)
    return doc
}
