/**
 * Markdown → PDF for the resume editor: pandoc writes typst source, typst
 * compiles it. Two steps rather than `--pdf-engine=typst` so a typst error's
 * line can be traced back to the markdown.
 *
 * A document is a folder (sc-316): `document.md` goes through the folder's own
 * `pandoc-template.typ`, or the app's glue template importing its `style.typ`
 * (sc-317, documentTemplate.ts), and our Lua filter for the markdown conventions (docs/rendering.md, "Resume markdown").
 * Only our filter and reader (markdown-lines.lua) run; templates may come from strangers.
 *
 * Renders are debounced and cancelled per document, so the preview can follow
 * typing. PDFs go to a cache folder keyed by the document's folder path,
 * written beside and renamed over the last one, so a failed render keeps it.
 * A cached PDF whose inputs haven't changed is reused rather than re-rendered
 * (renderStamp.ts), so opening a tab is instant.
 */
import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { mkdir, readdir, readFile, stat, unlink } from 'node:fs/promises'
import path from 'node:path'
import { renameOver } from '../atomicWrite'
import { DocumentFolderPath, ReadDocument } from '../documents/documentFiles'
import { ListDocumentPaths } from '../documents/documentListing'
import { UserFontFolders } from '../documents/documentRoots'
import { styleFile } from '../documents/documentFolder'
import { pathSegments } from '../documents/documentPaths'
import { AppError } from '../handlers/shared'
import {
    DOCUMENT_KINDS,
    frontMatterLines,
    MAX_DOCUMENT_BYTES,
    parseFrontMatter,
    STYLE_FILE,
    type DocumentKind,
} from '../../shared/documents'
import { CLOSING_KEY, readSignature, SIGNATURE_KEYS } from '../../shared/signature'
import { declaredValues, schemaFrom, type StyleSchema } from '../../shared/styleSettings'
import {
    RENDER_TOOLS,
    type RenderedPdf,
    type RenderNotice,
    type RenderResult,
    type RenderTool,
} from '../../shared/render'
import {
    documentLook,
    documentTemplate,
    TemplateError,
    templateSettingsSchema,
} from './documentTemplate'
import { pdfPageCount } from './pdfPages'
import { forgetStamp, freshPdf, inputsStamp, writeStamp } from './renderStamp'
import { renderToolPath } from './tools'
import { formatNumber, t, type MessageKey, type MessageParams } from '../../i18n'

const DEFAULT_DEBOUNCE_MS = 800
const PROCESS_TIMEOUT_MS = 60_000
const MAX_OUTPUT_BYTES = 64 * 1024 * 1024
const MAX_MESSAGE_LENGTH = 2000
/** A temp file this old belongs to no running render. */
const STALE_TEMP_MS = 10 * 60_000

type ToolCommand = { command: string; prefixArgs: string[] }

type RenderOptions = {
    cacheFolder: string
    /** typst-templates/: `two-weeks.lua`, the app's `fonts/`, `glue/` and the built-in `starters/`. */
    templateFolder: string
    debounceMs?: number
    /** Tests point this at a fake; the app runs the bundled tools. */
    tool?: (tool: RenderTool) => ToolCommand
    /** How long a tool may run, and how much it may print. Tests shrink them. */
    timeoutMs?: number
    maxOutputBytes?: number
}

let options: Required<RenderOptions> | null = null

export function initRenderService(opts: RenderOptions) {
    stopAllRenders()
    schemas.clear()
    // Another cache folder holds other PDFs; an earlier one's would be found there by findLastGood.
    lastGood.clear()
    options = {
        debounceMs: DEFAULT_DEBOUNCE_MS,
        timeoutMs: PROCESS_TIMEOUT_MS,
        maxOutputBytes: MAX_OUTPUT_BYTES,
        tool: (tool) => ({ command: renderToolPath(tool), prefixArgs: [] }),
        ...opts,
    }
}

function getOptions() {
    if (!options) throw new Error('render service not initialized — call initRenderService() first')
    return options
}

type Pending = {
    timer: NodeJS.Timeout | null
    controller: AbortController
    settle: (result: RenderResult | null) => void
}

/** Per cache key: the render waiting out its debounce or running now. */
const pending = new Map<string, Pending>()
const lastGood = new Map<string, RenderedPdf>()

/** A PDF a render returned. Any other path, even one inside the cache, is refused. */
export async function ReadRenderedPdf(pdfPath: string): Promise<Uint8Array> {
    const { cacheFolder } = getOptions()
    if (
        typeof pdfPath !== 'string' ||
        path.dirname(pdfPath) !== cacheFolder ||
        !/^[\w-]+\.pdf$/.test(path.basename(pdfPath))
    )
        throw new AppError('errors.render.renderDocument.notRenderedPdf')
    try {
        return await readFile(pdfPath)
    } catch {
        throw new AppError('errors.render.renderDocument.pdfMissing')
    }
}

/** Cancels every waiting and running render; their callers get null. Called on quit. */
export function stopAllRenders() {
    for (const entry of pending.values()) cancel(entry)
    pending.clear()
}

function cancel(entry: Pending) {
    if (entry.timer) clearTimeout(entry.timer)
    entry.controller.abort()
    entry.settle(null)
}

/** By folder path, not front matter id: a copied document keeps its original's id. */
export function renderCacheKey(relativePath: string) {
    return createHash('sha256').update(relativePath).digest('hex').slice(0, 32)
}

/**
 * Renders `content` (the editor's buffer) or, when null, the saved file.
 * Resolves null when a later call for the same document replaced this one.
 * Unless `force`, a cached PDF made from the same inputs comes back without a render:
 * at once, or after the debounce for a call that replaced one.
 */
export async function RenderDocument(
    relativePath: string,
    content: string | null,
    force: boolean = false,
): Promise<RenderResult | null> {
    pathSegments(relativePath)
    if (content !== null && typeof content !== 'string')
        throw new AppError('errors.render.renderDocument.contentNotText')
    if (typeof force !== 'boolean')
        throw new AppError('errors.render.renderDocument.forceNotBoolean')
    if (content !== null && Buffer.byteLength(content, 'utf8') > MAX_DOCUMENT_BYTES)
        throw new AppError('errors.render.renderDocument.documentTooLarge')
    const source = content ?? (await ReadDocument(relativePath)).content
    const key = renderCacheKey(relativePath)
    const { debounceMs } = getOptions()

    const previous = pending.get(key)
    if (previous) cancel(previous)

    return new Promise((resolve, reject) => {
        let settled = false
        const entry: Pending = {
            timer: null,
            controller: new AbortController(),
            settle: (result) => {
                if (settled) return
                settled = true
                if (pending.get(key) === entry) pending.delete(key)
                resolve(result)
            },
        }
        const fail = (err: unknown) => {
            if (settled) return
            settled = true
            if (pending.get(key) === entry) pending.delete(key)
            reject(err instanceof Error ? err : new Error(String(err)))
        }
        const { signal } = entry.controller
        const hit = (cached: RenderedPdf): RenderResult => ({
            ok: true,
            durationMs: 0,
            cached: true,
            ...cached,
        })
        const start = (check: boolean) => {
            entry.timer = setTimeout(() => {
                entry.timer = null
                const cached = check ? reusable(relativePath, source, key, signal) : null
                Promise.resolve(cached)
                    .then((fresh) => {
                        if (fresh) return hit(fresh)
                        if (signal.aborted) return null
                        // A document deleted while open has no folder; its render fails on that.
                        return DocumentFolderPath(relativePath)
                            .catch(() => null)
                            .then((folder) => render(source, key, signal, folder, [], true))
                    })
                    .then((result) => entry.settle(signal.aborted ? null : result), fail)
            }, debounceMs)
        }
        pending.set(key, entry)
        if (force) return start(false)
        // Replacing a call is typing: its check waits out the debounce, so a keystroke reads no files.
        if (previous) return start(true)
        reusable(relativePath, source, key, signal).then((cached) => {
            if (signal.aborted) return
            if (cached) entry.settle(hit(cached))
            else start(false)
        }, fail)
    })
}

/** The cached PDF, when it was made from what a render now would read. */
async function reusable(relativePath: string, source: string, key: string, signal: AbortSignal) {
    const folder = await DocumentFolderPath(relativePath).catch(() => null)
    if (!folder || signal.aborted) return null
    const fonts = await fontPaths()
    if (signal.aborted) return null
    const inputs = await documentInputs(source, folder, fonts, signal)
    const fresh = inputs && (await freshPdf(renderedPdfPath(key), inputs))
    if (fresh) lastGood.set(key, fresh)
    return fresh || null
}

function documentInputs(source: string, folder: string, fonts: string[], signal?: AbortSignal) {
    const { templateFolder, tool } = getOptions()
    return inputsStamp({
        source,
        folder,
        fonts,
        signal,
        files: [
            path.join(templateFolder, 'two-weeks.lua'),
            path.join(templateFolder, 'markdown-lines.lua'),
            path.join(templateFolder, 'glue', 'resume.typ'),
            path.join(templateFolder, 'glue', 'cover-letter.typ'),
            ...RENDER_TOOLS.map((name) => tool(name).command),
        ],
    })
}

const previews = new Map<string, Promise<RenderedPdf | null>>()

/**
 * The saved document's PDF, for a template thumbnail (sc-303): the cached one
 * when fresh, else a render of the file. While the editor is rendering it,
 * whatever the cache holds, rather than cancel that. Null when it fails.
 */
export function TemplatePreview(relativePath: string): Promise<RenderedPdf | null> {
    pathSegments(relativePath)
    const key = renderCacheKey(relativePath)
    if (pending.has(key)) return findLastGood(key)
    let preview = previews.get(key)
    if (!preview) {
        preview = RenderDocument(relativePath, null)
            .then((result) => {
                if (!result) return findLastGood(key)
                if (!result.ok) return null
                const { pdfPath, pages, renderedAt } = result
                return { pdfPath, pages, renderedAt }
            })
            .finally(() => previews.delete(key))
        previews.set(key, preview)
    }
    return preview
}

/**
 * The saved file's PDF, for an export (sc-259): the editor's cached one when it
 * was made from the saved text, else a render under a key of its own, so an
 * editor render of unsaved edits is neither cancelled nor overwritten.
 */
export async function RenderSaved(relativePath: string): Promise<RenderedPdf> {
    pathSegments(relativePath)
    const source = (await ReadDocument(relativePath)).content
    const folder = await DocumentFolderPath(relativePath)
    const fonts = await fontPaths()
    const inputs = await documentInputs(source, folder, fonts)
    const key = renderCacheKey(relativePath)
    const savedKey = `saved-${key}`
    if (inputs) {
        for (const candidate of [key, savedKey]) {
            const fresh = await freshPdf(renderedPdfPath(candidate), inputs)
            if (fresh) return fresh
        }
    }
    const result = await render(source, savedKey, new AbortController().signal, folder, [], true)
    if (!result) throw new Error('an uncancelled render resolved null')
    if (!result.ok)
        throw new AppError('errors.render.renderDocument.savedRenderFailed', {
            message: result.message,
        })
    const { pdfPath, pages, renderedAt, notices } = result
    return { pdfPath, pages, renderedAt, notices }
}

/** The cache file a render under `key` writes. */
export function renderedPdfPath(key: string) {
    return path.join(getOptions().cacheFolder, `${key}.pdf`)
}

/**
 * Renders `source` with the template of the document folder at `folder`
 * (absolute, anywhere), now rather than debounced: the preview of a shared
 * template not installed yet. `fonts` go on typst's font path too.
 */
export async function RenderFolder(
    source: string,
    folder: string,
    key: string,
    fonts: string[] = [],
): Promise<RenderResult> {
    const result = await render(source, key, new AbortController().signal, folder, fonts)
    if (!result) throw new Error('an uncancelled render resolved null')
    return result
}

/**
 * Compiles one of the app's own typst sources (a report) to `target`, under a document
 * render's limits with `root` as the only folder it reads. The app's fonts only, since the
 * source names its own. Throws typst's message.
 */
export async function compileTypst(source: string, root: string, target: string) {
    const { templateFolder, tool } = getOptions()
    const fonts = [path.join(templateFolder, 'fonts')]
    const typst = await run(
        tool('typst'),
        ['compile', ...typstSandbox(root, fonts), '-', target],
        source,
        new AbortController().signal,
        typstEnv(),
        root,
    )
    if (!typst) throw new Error('an uncancelled compile resolved null')
    if (typst.code === null) {
        const { key, params } = stoppedMessage('errors.render.renderDocument', 'typst', typst)
        throw new AppError(key, params)
    }
    if (typst.code !== 0)
        throw typst.stderr.trim()
            ? new AppError('errors.render.renderDocument.typstFailed', {
                  message: typstError(typst.stderr, root).message,
              })
            : new AppError('errors.render.renderDocument.typstSilent')
}

/**
 * `typst fonts --variants` with the system's fonts as well as ours (sc-417),
 * so the Style form can offer installed families. Renders still ignore them.
 * Null when typst fails.
 */
export async function listFontVariants(): Promise<string | null> {
    const listed = await run(
        getOptions().tool('typst'),
        ['fonts', '--variants', ...(await fontPaths()).map((f) => `--font-path=${f}`)],
        '',
        new AbortController().signal,
        typstEnv(),
    )
    return listed?.code === 0 ? listed.stdout : null
}

/**
 * Imports the style and hands its `settings` (sc-320) to `typst eval` as plain
 * data: colors as hex, lengths in pt, anything else typst-only as its repr.
 */
const SCHEMA_SOURCE = `#import "/style.typ" as tw-style
#let tw-plain(v) = if type(v) == color { (color: v.to-hex()) } else if type(v) == length { (length: if v.em == 0 { v.abs.pt() }, text: repr(v)) } else if type(v) == array { v.map(tw-plain) } else if type(v) == dictionary { v.pairs().map(((k, x)) => (k, tw-plain(x))).to-dict() } else if v == none or type(v) in (str, int, float, bool) { v } else { (other: repr(v)) }
#metadata(tw-plain(dictionary(tw-style).at("settings", default: none))) <tw-settings>
`

/** The schema read, with `data` the plain `settings` typst gave (null without any) when it read. */
type SettingsRead = { schema: StyleSchema; data?: unknown }

/** Per style.typ path: the schema read at its folder's stamp. */
const schemas = new Map<string, { stamp: string | null; read: SettingsRead }>()

/** The settings `style.typ` in `folder` declares, read by real typst under the render's sandbox. */
async function styleSchemaIn(folder: string, fonts: string[], signal: AbortSignal) {
    return (await styleSettingsRead(folder, fonts, signal))?.schema ?? null
}

async function styleSettingsRead(
    folder: string,
    fonts: string[],
    signal: AbortSignal,
): Promise<SettingsRead | null> {
    const file = styleFile(folder)
    if (!(await stat(file).catch(() => null))) return { schema: { kind: 'fixed' } }
    // Every file in the folder but document.md, since the style may import another one there.
    const stamp = await inputsStamp({ source: '', folder, fonts: [], files: [] })
    const cached = schemas.get(file)
    if (stamp && cached?.stamp === stamp) return cached.read
    const result = await run(
        getOptions().tool('typst'),
        ['eval', ...typstSandbox(folder, fonts), '--in', '-', 'query(<tw-settings>).first().value'],
        SCHEMA_SOURCE,
        signal,
        typstEnv(),
        folder,
    )
    if (!result) return null
    let read: SettingsRead
    if (result.code === null)
        read = { schema: { kind: 'error', message: stopped('typst', result) } }
    else if (result.code !== 0) {
        const error = typstError(result.stderr, folder)
        const message = error.file
            ? t('main.render.renderDocument.fileLine', {
                  file: error.file,
                  line: error.line ?? '',
                  message: error.message,
              })
            : error.message
        read = { schema: { kind: 'error', message: message.slice(0, MAX_MESSAGE_LENGTH) } }
    } else {
        try {
            const data: unknown = JSON.parse(result.stdout)
            read = { schema: schemaFrom(data), data }
        } catch {
            read = {
                schema: { kind: 'error', message: t('main.render.renderDocument.settingsNotJson') },
            }
        }
    }
    schemas.set(file, { stamp, read })
    return read
}

/**
 * The Style form's settings for the document at `relativePath` (sc-320): what
 * its saved `style.typ` declares, or a full template's saved `template-settings.json`
 * (sc-324), `fixed` without either or for a style without `settings`, or the error.
 */
export async function StyleSchemaOf(relativePath: string): Promise<StyleSchema> {
    pathSegments(relativePath)
    return StyleSchemaIn(await DocumentFolderPath(relativePath))
}

/** The same for a folder outside the resume folder, such as a staged import. */
export async function StyleSchemaIn(folder: string): Promise<StyleSchema> {
    try {
        if (!(await documentLook(folder)).style) return await templateSettingsSchema(folder)
    } catch (err) {
        if (err instanceof TemplateError) return { kind: 'error', message: err.message }
        throw err
    }
    const schema = await styleSchemaIn(folder, await fontPaths(), new AbortController().signal)
    if (!schema) throw new Error('an uncancelled schema read resolved null')
    return schema
}

/** typst's limits for anything a look runs: its folder as root, our fonts only, no packages. */
function typstSandbox(folder: string, fonts: string[]) {
    // Never created, so `@local` finds nothing; `@preview` is refused by typstEnv's proxy.
    const noPackages = path.join(getOptions().templateFolder, 'no-packages')
    return [
        '--diagnostic-format=short',
        // Glyphs a bundled font lacks would otherwise come from the OS, so output would differ per machine.
        '--ignore-system-fonts',
        ...fonts.map((f) => `--font-path=${f}`),
        `--package-path=${noPackages}`,
        `--package-cache-path=${noPackages}`,
        // typst reads files (images) only under its root: the document's folder.
        `--root=${folder}`,
    ]
}

/** The app's fonts, then each resume folder's `.fonts/` that is a real folder. */
export async function fontPaths() {
    return [path.join(getOptions().templateFolder, 'fonts'), ...(await UserFontFolders())]
}

/** The document folder's pandoc template, or why there is none. */
async function templateIn(
    folder: string | null,
    kind: DocumentKind,
): Promise<{ template: string; style: boolean; folder: string } | { error: string }> {
    try {
        if (!folder) throw new TemplateError('folderGone')
        const glue = path.join(getOptions().templateFolder, 'glue')
        return { ...(await documentTemplate(folder, kind, glue)), folder }
    } catch (err) {
        if (err instanceof TemplateError) return { error: err.message }
        throw err
    }
}

async function render(
    source: string,
    key: string,
    signal: AbortSignal,
    documentFolder: string | null,
    extraFonts: string[] = [],
    /** Write the inputs beside the PDF so an unchanged document can reuse it. */
    stamp = false,
): Promise<RenderResult | null> {
    const started = Date.now()
    const front = parseFrontMatter(source)
    if (front.error)
        return failure(
            key,
            t('main.render.renderDocument.settingsBlock', { error: front.error }),
            front.errorLine,
        )

    const { cacheFolder, templateFolder, tool } = getOptions()
    const found = await templateIn(documentFolder, front.kind)
    if ('error' in found) return failure(key, found.error, null)
    const { template, style, folder } = found
    const fonts = [...(await fontPaths()), ...extraFonts]
    // Before the tools run, so a file changed during the render makes the next one re-render.
    const inputs = stamp ? await documentInputs(source, folder, fonts) : null

    // Declared settings go to typst as JSON in sys.inputs, so no value is ever typst source.
    const declared: string[] = []
    const fontKeys = ['font', 'signature-font']
    const metadata: string[] = []
    // As written: read as markdown, `Jane's.png` gets a curly quote and names no file.
    const { image } = readSignature(front.data)
    if (image && front.kind === 'cover-letter') metadata.push(`--metadata=signature-image:${image}`)
    // A converted full template's are saved beside it (sc-324); its glue decode reads them the same way.
    const schema = style
        ? await styleSchemaIn(folder, fonts, signal)
        : await templateSettingsSchema(folder)
    if (!schema) return null
    // A style's error is typst's, which the compile reports; nothing else would report the saved file's.
    if (!style && schema.kind === 'error') return failure(key, schema.message, null)
    if (schema.kind === 'declared') {
        for (const s of schema.settings) if (s.type === 'font') fontKeys.push(s.key)
        // Looks from before the app had signatures may have their own setting by that name.
        const taken: readonly string[] = SIGNATURE_KEYS
        if (schema.settings.some((s) => taken.includes(s.key)))
            metadata.push('--metadata=tw-own-signature:true')
        if (schema.settings.some((s) => s.key === CLOSING_KEY))
            metadata.push('--metadata=tw-own-closing:true')
        const checked = declaredValues(schema.settings, front.data)
        if ('key' in checked) return failure(key, checked.message, settingLine(source, checked.key))
        if (Object.keys(checked.values).length > 0)
            declared.push('--input', `tw-settings=${JSON.stringify(checked.values)}`)
    }

    const pandoc = await run(
        tool('pandoc'),
        [
            // Our reader, so a typst error can be traced back to its markdown line.
            `--from=${path.join(templateFolder, 'markdown-lines.lua')}`,
            '--to=typst',
            '--standalone',
            `--template=${template}`,
            `--lua-filter=${path.join(templateFolder, 'two-weeks.lua')}`,
            // Keeps a pandoc setup in the user's home folder out of the output.
            `--data-dir=${templateFolder}`,
            ...metadata,
        ],
        source,
        signal,
    )
    if (!pandoc) return null
    if (pandoc.code === null) return failure(key, stopped('pandoc', pandoc), null)
    if (pandoc.code !== 0) {
        const setting = settingError(pandoc.stderr)
        if (setting) return failure(key, setting.message, settingLine(source, setting.key))
        return failure(key, pandocMessage(pandoc.stderr), null)
    }

    await mkdir(cacheFolder, { recursive: true })
    const pdfPath = path.join(cacheFolder, `${key}.pdf`)
    const temp = path.join(cacheFolder, `.${key}.${randomBytes(4).toString('hex')}.pdf`)
    try {
        const typst = await run(
            tool('typst'),
            ['compile', ...typstSandbox(folder, fonts), ...declared, '-', temp],
            pandoc.stdout,
            signal,
            typstEnv(),
            // So typst names a file there (style.typ) by its name in the folder.
            folder,
        )
        if (!typst) return null
        if (typst.code === null) return failure(key, stopped('typst', typst), null)
        if (typst.code !== 0) {
            const error = typstError(typst.stderr, folder)
            if (error.file) {
                const message = t('main.render.renderDocument.fileLine', {
                    file: error.file,
                    line: error.line ?? '',
                    message: error.message,
                })
                return failure(key, message, null, error.file === STYLE_FILE ? error.line : null)
            }
            const contract = style ? styleContractError(pandoc.stdout, error) : null
            if (contract?.missing === front.kind) {
                const kindLine = settingLine(source, 'kind')
                // Parsed data, not the line, so a quoted `"kind":` still counts as set
                const mismatch = await kindMismatch(
                    folder,
                    front.kind,
                    'kind' in (front.data ?? {}),
                )
                if (mismatch) return failure(key, mismatch, kindLine)
            }
            if (contract) return failure(key, contract.message, null)
            const typstLines = pandoc.stdout.split(/\r?\n/)
            // The filter's line for a signature image (sc-792), which no markdown line made.
            if (error.line !== null && typstLines[error.line - 1]?.endsWith('// tw-signature')) {
                const message = t('main.render.renderDocument.signatureImage', { name: image })
                return failure(key, message, settingLine(source, 'signature-image'))
            }
            const line = markdownLine(source, typstLines, error.line)
            // A full template's literal lines reach the source as written.
            const styleLine =
                line === null && !style && error.line !== null
                    ? matchingLine(
                          await readFile(template, 'utf8').catch(() => ''),
                          typstLines[error.line - 1],
                      )
                    : null
            return failure(key, error.message, line, styleLine)
        }
        const bytes = await readFile(temp)
        await forgetStamp(pdfPath)
        await renameOver(temp, pdfPath)
        const notices = missingFonts(typst.stderr, source, front.data ?? {}, fontKeys)
        const rendered: RenderedPdf = {
            pdfPath,
            pages: pdfPageCount(bytes),
            renderedAt: new Date(),
            notices,
        }
        if (inputs) await writeStamp(rendered, inputs)
        lastGood.set(key, rendered)
        return { ok: true, durationMs: Date.now() - started, ...rendered }
    } finally {
        await unlink(temp).catch(() => undefined)
    }
}

async function failure(
    key: string,
    message: string,
    line: number | null,
    styleLine: number | null = null,
): Promise<RenderResult> {
    return {
        ok: false,
        message: message.slice(0, MAX_MESSAGE_LENGTH),
        line,
        styleLine,
        lastGood: await findLastGood(key),
    }
}

/** From this session, else a PDF an earlier session left in the cache. */
async function findLastGood(key: string): Promise<RenderedPdf | null> {
    const known = lastGood.get(key)
    if (known) return known
    const pdfPath = path.join(getOptions().cacheFolder, `${key}.pdf`)
    try {
        const info = await stat(pdfPath)
        const found = {
            pdfPath,
            pages: pdfPageCount(await readFile(pdfPath)),
            renderedAt: info.mtime,
        }
        lastGood.set(key, found)
        return found
    } catch {
        return null
    }
}

/** Why a tool that exited without a code was killed: it ran too long or printed too much. */
function stoppedMessage(
    under: 'errors.render.renderDocument' | 'main.render.renderDocument',
    tool: RenderTool,
    { overflowed }: RunResult,
): { key: MessageKey; params: MessageParams } {
    const { timeoutMs, maxOutputBytes } = getOptions()
    return overflowed
        ? {
              key: `${under}.tooMuchOutput`,
              params: { tool, size: formatNumber(maxOutputBytes / (1024 * 1024)) },
          }
        : { key: `${under}.timedOut`, params: { tool, seconds: formatNumber(timeoutMs / 1000) } }
}

// A render result's message is text, not a Message (docs/i18n.md), so main translates it
function stopped(tool: RenderTool, run: RunResult) {
    const { key, params } = stoppedMessage('main.render.renderDocument', tool, run)
    return t(key, params)
}

function pandocMessage(stderr: string) {
    const text = stderr.trim()
    return text
        ? t('main.render.renderDocument.pandocOutput', { text })
        : t('main.render.renderDocument.pandocSilent')
}

/** The Lua filter's checks fail as `two-weeks[<front matter key>]: <message>`. */
function settingError(stderr: string) {
    const match = /two-weeks\[([\w-]+)\]: (.*)/.exec(stderr)
    return match ? { key: match[1]!, message: match[2]!.trim() } : null
}

/** The front matter line that sets `key`. */
function settingLine(markdown: string, key: string) {
    const block = frontMatterLines(markdown)
    if (!block) return null
    const lines = markdown.split(/\r?\n/)
    for (let i = block.start; i < block.end - 1; i++) {
        if (lines[i]!.startsWith(`${key}:`)) return i + 1
    }
    return null
}

/**
 * typst's "unknown font family" warnings (it renders in a fallback and exits 0),
 * one per family, named as front matter spells it and with its line when a
 * font key there picked it. typst lowercases the name in the warning.
 */
export function missingFonts(
    stderr: string,
    markdown: string,
    data: Record<string, unknown>,
    fontKeys: string[],
): RenderNotice[] {
    const notices = new Map<string, RenderNotice>()
    for (const match of stderr.matchAll(/warning: unknown font family: (.+?)\s*$/gm)) {
        const family = match[1]!
        if (notices.has(family)) continue
        const key = fontKeys.find(
            (k) => typeof data[k] === 'string' && data[k].trim().toLowerCase() === family,
        )
        const name = key ? (data[key] as string).trim() : family
        notices.set(family, {
            message: t('main.render.renderDocument.fontMissing', { name }),
            line: key ? settingLine(markdown, key) : null,
            font: name,
        })
    }
    return [...notices.values()]
}

type TypstError = {
    message: string
    line: number | null
    column: number | null
    /** A file in the document's folder (style.typ); null for the source on stdin. */
    file: string | null
}

/**
 * typst's short format: `<stdin>:12:4: error: unclosed delimiter`, or
 * `style.typ:3:2: error: ...` for a file in the folder it runs in.
 */
/** Typst on Windows can name a file by its absolute `//?/C:/…` path; give it relative to the folder. */
function inFolder(file: string, folder: string) {
    const full = file.replace(/^\/\/\?\//, '')
    const base = folder.replaceAll('\\', '/').replace(/\/?$/, '/')
    return full.toLowerCase().startsWith(base.toLowerCase()) ? full.slice(base.length) : file
}

function typstError(stderr: string, folder: string): TypstError {
    const match = /^(.+?):(\d+):(\d+): error: (.*)$/m.exec(stderr)
    if (match) {
        const file = match[1]!.replaceAll('\\', '/')
        return {
            message: match[4]!.trim(),
            line: Number(match[2]),
            column: Number(match[3]),
            file: file.endsWith('<stdin>') ? null : inFolder(file, folder),
        }
    }
    const firstError = stderr
        .split(/\r?\n/)
        .find((l) => /error/i.test(l))
        ?.trim()
    return {
        message: firstError || stderr.trim() || t('main.render.renderDocument.typstSilent'),
        line: null,
        column: null,
        file: null,
    }
}

/**
 * An error on the glue's own lines (up to the `)` closing its `#show:`) is the
 * style breaking the contract: a missing export or an argument it doesn't take.
 */
function styleContractError(typst: string, { message, line, column }: TypstError) {
    if (line === null) return null
    const lines = typst.split(/\r?\n/)
    const glueEnd = lines.indexOf(')')
    if (glueEnd === -1 || line > glueEnd + 1) return null
    if (message === 'unresolved import') {
        const name = /[\w-]+/.exec(lines[line - 1]!.slice(Math.max(0, (column ?? 1) - 1)))?.[0]
        if (name)
            return {
                message: t('main.render.renderDocument.styleMissingExport', { name }),
                missing: name,
            }
    }
    return { message: t('main.render.renderDocument.styleError', { message }), missing: null }
}

/** By the document's kind; the style is for the other one. */
const KIND_MISMATCH: Record<DocumentKind, { written: MessageKey; missing: MessageKey }> = {
    resume: {
        written: 'main.render.renderDocument.kindMismatch.resume.written',
        missing: 'main.render.renderDocument.kindMismatch.resume.missing',
    },
    'cover-letter': {
        written: 'main.render.renderDocument.kindMismatch.coverLetter.written',
        missing: 'main.render.renderDocument.kindMismatch.coverLetter.missing',
    },
}

/**
 * A style is made for one kind, so a style defining only the other one means `kind` is wrong, not the style.
 * Never suggests "Replace style from…": it only offers the document's own kind.
 */
async function kindMismatch(folder: string, kind: DocumentKind, kindWritten: boolean) {
    const other = DOCUMENT_KINDS.find((k) => k !== kind)!
    const text = await readFile(styleFile(folder), 'utf8').catch(() => '')
    // Not `\b`, which would take `#let resume-item` for `resume`.
    if (!new RegExp(`^#let ${other}(?![\\w-])`, 'm').test(text)) return null
    return t(KIND_MISMATCH[kind][kindWritten ? 'written' : 'missing'])
}

const LINE_MARKER = /^\/\/ tw-line:(\d+)-(\d+)$/
const END_MARKER = '// tw-end'

/**
 * The markdown line a typst line came from, by the `// tw-line:<first>-<last>`
 * marker markdown-lines.lua puts before each top-level block. Within the block,
 * the line with the same text when there is one (a raw typst block's), else its first.
 */
export function markdownLine(markdown: string, lines: string[], typstLine: number | null) {
    if (typstLine === null) return null
    for (let i = typstLine - 1; i >= 0; i--) {
        const line = lines[i]?.trim()
        // Template lines after the body, or blocks the reader couldn't place.
        if (line === END_MARKER) return null
        const marker = line && LINE_MARKER.exec(line)
        if (!marker) continue
        const first = Number(marker[1])
        const last = Number(marker[2])
        const within = matchingLine(
            markdown
                .split(/\r?\n/)
                .slice(first - 1, last)
                .join('\n'),
            lines[typstLine - 1],
        )
        return within === null ? first : first + within - 1
    }
    return null
}

/** The line of `text` that reads as `wanted`, when exactly one does; how a full template's literal line is found. */
export function matchingLine(text: string, wanted: string | undefined) {
    const target = wanted?.trim()
    if (!target) return null
    const hits: number[] = []
    text.split(/\r?\n/).forEach((line, i) => {
        if (line.trim() === target) hits.push(i + 1)
    })
    return hits.length === 1 ? hits[0]! : null
}

// Nothing listens here, so typst's `@preview` download fails rather than run code fetched by a template.
const DEAD_PROXY = 'http://127.0.0.1:9'

/** No TYPST_* overrides (font paths, root) or proxy exceptions from the user's shell. */
export function typstEnv(): NodeJS.ProcessEnv {
    const env = Object.fromEntries(
        Object.entries(process.env).filter(([name]) => !/^typst_|_proxy$/i.test(name)),
    )
    for (const name of ['HTTPS_PROXY', 'HTTP_PROXY', 'ALL_PROXY'])
        env[name] = env[name.toLowerCase()] = DEAD_PROXY
    return env
}

/** `code` is null when the tool was killed; `overflowed` says it was for printing too much. */
type RunResult = { code: number | null; stdout: string; stderr: string; overflowed: boolean }

/** Null when aborted. Never through a shell; input goes on stdin. */
function run(
    { command, prefixArgs }: ToolCommand,
    args: string[],
    input: string,
    signal: AbortSignal,
    env?: NodeJS.ProcessEnv,
    cwd?: string,
): Promise<RunResult | null> {
    if (signal.aborted) return Promise.resolve(null)
    const { timeoutMs, maxOutputBytes } = getOptions()
    return new Promise((resolve, reject) => {
        const child = spawn(command, [...prefixArgs, ...args], {
            signal,
            env,
            cwd,
            timeout: timeoutMs,
            windowsHide: true,
            stdio: ['pipe', 'pipe', 'pipe'],
        })
        const out: Buffer[] = []
        const err: Buffer[] = []
        let size = 0
        let overflowed = false
        child.stdout.on('data', (chunk: Buffer) => {
            size += chunk.length
            if (size <= maxOutputBytes) {
                out.push(chunk)
            } else {
                overflowed = true
                child.kill()
            }
        })
        child.stderr.on('data', (chunk: Buffer) => err.push(chunk))
        // A tool that exits before reading all its input closes the pipe; its exit code says why.
        child.stdin.on('error', () => undefined)
        child.on('error', (error: NodeJS.ErrnoException) => {
            if (signal.aborted) return resolve(null)
            if (error.code === 'ENOENT')
                reject(new AppError('errors.render.renderDocument.toolNotFound', { command }))
            else reject(error)
        })
        child.on('close', (code) => {
            if (signal.aborted) return resolve(null)
            resolve({
                // A tool that exited before the kill landed still left its output cut short.
                code: overflowed ? null : code,
                stdout: Buffer.concat(out).toString('utf8'),
                stderr: Buffer.concat(err).toString('utf8'),
                overflowed,
            })
        })
        child.stdin.end(input)
    })
}

/**
 * Deletes cached PDFs no document folder in the resume folder keys to, and temp files
 * a crash left. Keeps everything when the folder can't be listed, since an
 * unplugged drive would otherwise look like every document was deleted.
 * Resolves to the number of files removed, not counting stamps.
 */
export async function SweepRenderCache() {
    const { cacheFolder } = getOptions()
    let entries: string[]
    try {
        entries = await readdir(cacheFolder)
    } catch {
        return 0
    }
    const live = new Set(pending.keys())
    for (const relative of await ListDocumentPaths()) live.add(renderCacheKey(relative))
    let removed = 0
    for (const name of entries) {
        const file = path.join(cacheFolder, name)
        // A PDF and its stamp (`<key>.json`) go together.
        const key = name.replace(/\.(pdf|json)$/, '')
        if (name.startsWith('.')) {
            const info = await stat(file).catch(() => null)
            if (!info || Date.now() - info.mtimeMs < STALE_TEMP_MS) continue
        } else if (key === name || live.has(key)) continue
        try {
            await unlink(file)
            lastGood.delete(key)
            if (!name.endsWith('.json')) removed++
        } catch {
            // Gone already, or open elsewhere; the next sweep tries again.
        }
    }
    return removed
}
