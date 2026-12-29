/**
 * The fonts the Style form offers and how fonts get into the resume folder's
 * `.fonts/` (sc-319, sc-417). Renders keep `--ignore-system-fonts`, so an
 * installed family is copied in when picked rather than read from the OS:
 * the PDF stays the same on every machine and the document carries its font.
 * Paths always come from typst's own list or the file dialog, never the renderer.
 */
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { GetResumeFolder } from '../documents/documentRoots'
import { noteHistory } from '../documents/history'
import { AppError } from '../handlers/shared'
import { formatNumber } from '../../i18n'
import { USER_FONTS_FOLDER } from '../../shared/documents'
import { SIGNATURE_FONTS } from '../../shared/signature'
import type { AddedFont, RenamedFont, StyleFormOptions } from '../../shared/styleSettings'
import { fontLicense } from './fontLicense'
import { fontPaths, listFontVariants } from './renderDocument'

/** Keeps a CJK or emoji family (100 MB and more) out of the folder and its history. */
const MAX_COPY_BYTES = 50 * 1024 * 1024
export const FONT_FILE_EXTENSIONS = ['ttf', 'otf'] as const

/** Family → where each variant lives: a file, or null for one built into typst. */
export type FontVariants = Map<string, (string | null)[]>

/** Parses `typst fonts --variants`: a family at the start of a line, then `├`/`└` lines per variant. */
export function parseFontVariants(stdout: string): FontVariants {
    const families: FontVariants = new Map()
    let current: (string | null)[] | null = null
    for (const line of stdout.split(/\r?\n/)) {
        if (/^\S/.test(line)) {
            current = families.get(line.trim()) ?? []
            families.set(line.trim(), current)
            continue
        }
        const variant = VARIANT.exec(line)
        if (variant && current) current.push(variant[1] === '(Embedded)' ? null : variant[1]!)
    }
    return families
}

const VARIANT = /^\s*[├└]\S*\s+(.*?)(?: \(Variable\))?\s*$/

/**
 * Per family in `typst fonts --variants`, the file nearest an upright 400
 * weight, to draw its name with. Built-in variants have no file to send.
 */
export function previewFiles(stdout: string) {
    const best = new Map<string, { file: string; off: number }>()
    let family: string | null = null
    let file: string | null = null
    for (const line of stdout.split(/\r?\n/)) {
        if (/^\S/.test(line)) {
            family = line.trim()
            file = null
            continue
        }
        const variant = VARIANT.exec(line)
        if (variant) {
            file = variant[1] === '(Embedded)' ? null : variant[1]!
            continue
        }
        // A variable font gives a weight range and no style.
        const weight = /Weight: (\d+)(?:-(\d+))?/.exec(line)
        if (!weight || !family || !file) continue
        const [low, high] = [Number(weight[1]), Number(weight[2] ?? weight[1])]
        const off =
            (/Style: (Italic|Oblique)/.test(line) ? 1000 : 0) + Math.max(low - 400, 400 - high, 0)
        if (off < (best.get(family)?.off ?? Infinity)) best.set(family, { file, off })
        file = null
    }
    return new Map([...best].map(([name, { file }]) => [name, file]))
}

const isInside = (file: string, folder: string) => {
    const relative = path.relative(folder, file)
    return !!relative && !relative.startsWith('..') && !path.isAbsolute(relative)
}

/**
 * Splits the list into what a render can use now (built in, the app's or
 * `.fonts/`) and families only installed on this machine, with their files.
 * `installed` is every family with a file outside those, which the UI can draw too.
 * Math fonts are left out: they set equations, not text.
 */
export function splitFonts(variants: FontVariants, ownFolders: string[]) {
    const fonts: string[] = []
    const system = new Map<string, string[]>()
    const installed: string[] = []
    for (const [family, where] of variants) {
        if (/ Math$/.test(family)) continue
        if (where.some((f) => f !== null && !ownFolders.some((o) => isInside(f, o))))
            installed.push(family)
        const usable = where.some((f) => f === null || ownFolders.some((o) => isInside(f, o)))
        if (usable) fonts.push(family)
        else if (where.length) system.set(family, [...new Set(where as string[])])
    }
    return { fonts, system, installed }
}

/** Installed families by name, from the last list, so a pick copies what was offered. */
let installed = new Map<string, string[]>()
/** Families only a render can draw, by their preview file, from the last list. */
let previewable = new Map<string, string>()

async function listFonts() {
    const stdout = (await listFontVariants()) ?? ''
    const variants = parseFontVariants(stdout)
    const own = await fontPaths()
    const split = splitFonts(variants, own)
    installed = split.system
    previewable = new Map(
        [...previewFiles(stdout)].filter(
            ([family, file]) =>
                !split.installed.includes(family) &&
                own.some((o) => isInside(file, o)) &&
                FONT_FILE.test(file),
        ),
    )
    return { ...split, variants }
}

// A collection (.ttc) can't be handed to the page's FontFace.
const FONT_FILE = new RegExp(`\\.(${FONT_FILE_EXTENSIONS.join('|')})$`, 'i')
/** Past this a preview isn't worth the copy over IPC; the name stays in the UI font. */
const MAX_PREVIEW_BYTES = 10 * 1024 * 1024

/**
 * A family's preview file from the last `StyleOptions`, for the Style form to
 * draw its name in; only render-only families, since installed ones the page
 * draws itself. Null when there is none, it's too big or it's gone.
 */
export async function FontPreview(family: string): Promise<Uint8Array | null> {
    if (typeof family !== 'string') throw new AppError('errors.render.fonts.notFamily')
    const file = previewable.get(family)
    if (!file) return null
    try {
        if ((await stat(file)).size > MAX_PREVIEW_BYTES) return null
        return await readFile(file)
    } catch {
        return null
    }
}

/** What the Style form's font pickers list. */
export async function StyleOptions(): Promise<StyleFormOptions> {
    const { fonts, system, installed, variants } = await listFonts()
    // Handwriting for a letter's signature, not text; `FontPreview` still has them. One the
    // user has too stays, since a style may already use it.
    const [appFonts] = await fontPaths()
    const handwriting: readonly string[] = SIGNATURE_FONTS.filter((family) =>
        variants.get(family)?.every((file) => file !== null && isInside(file, appFonts!)),
    )
    return {
        fonts: fonts.filter((f) => !handwriting.includes(f)),
        systemFonts: [...system.keys()],
        installedFonts: installed,
    }
}

/** How a family name and a font file name are matched: template export takes files by this prefix. */
export const fontKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Drops what template export's `isFont` refuses, so every copy can be exported. */
const safeName = (name: string) => name.replace(/[^\w .-]/g, '').trim()

/**
 * The copy's file name: the file's own when it starts with the family, else the
 * family in front, since template export takes `.fonts/` files by that prefix.
 */
export function copyName(family: string, file: string) {
    const base = safeName(path.basename(file)) || path.basename(file)
    if (fontKey(base).startsWith(fontKey(family))) return base
    const safe = safeName(family)
    return safe ? `${safe}-${base}` : base
}

/** `Inter-Regular.ttf` → `Inter-Regular-2.ttf`: extension and family prefix stay, so render and export still take it. */
function numbered(name: string, n: number) {
    const ext = path.extname(name)
    return `${name.slice(0, name.length - ext.length)}-${n}${ext}`
}

/**
 * Where `bytes` would go in `folder` as `name` (sc-524): the first of `name`,
 * `name-2`, … that is free or already holds the same bytes, flagged `exists`.
 * `taken` stands in for files a dry run would have written.
 */
async function fontSlot(
    folder: string,
    name: string,
    bytes: Uint8Array,
    taken?: Map<string, Uint8Array>,
) {
    for (let n = 1; ; n++) {
        const candidate = n === 1 ? name : numbered(name, n)
        const there =
            taken?.get(candidate) ??
            (await readFile(path.join(folder, candidate)).catch((err: NodeJS.ErrnoException) => {
                if (err.code === 'ENOENT') return null
                throw err
            }))
        if (!there) return { name: candidate, exists: false }
        if (Buffer.from(there).equals(bytes)) return { name: candidate, exists: true }
    }
}

/**
 * Writes a font into `folder` as `name`, or numbered when a different file has
 * that name, so neither font is lost (sc-524). Nothing is written when the
 * same bytes are already there. Resolves to the name it is under.
 */
export async function placeFont(folder: string, name: string, bytes: Uint8Array) {
    await mkdir(folder, { recursive: true })
    for (;;) {
        const slot = await fontSlot(folder, name, bytes)
        if (slot.exists) return { name: slot.name, added: false }
        try {
            await writeFile(path.join(folder, slot.name), bytes, { flag: 'wx' })
            return { name: slot.name, added: true }
        } catch (err) {
            // Written since the read: look again rather than replace it.
            if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err
        }
    }
}

/** The fonts `placeFont` would number if written into `folder` in this order, without writing. */
export async function plannedRenames(folder: string, files: Iterable<[string, Uint8Array]>) {
    const taken = new Map<string, Uint8Array>()
    const renamed: RenamedFont[] = []
    for (const [name, bytes] of files) {
        const slot = await fontSlot(folder, name, bytes, taken)
        taken.set(slot.name, bytes)
        // A numbered file already holding these bytes gets nothing new, so there is nothing to tell.
        if (slot.name !== name && !slot.exists) renamed.push({ from: name, to: slot.name })
    }
    return renamed
}

/** Font writes skip the store's `own()`, so they tell history themselves (sc-525). `names` are files in `.fonts/`. */
export function noteFonts(resumeFolder: string, names: string[]) {
    if (names.length)
        noteHistory(
            resumeFolder,
            names.map((n) => `${USER_FONTS_FOLDER}/${n}`),
        )
}

/** Copies into the primary folder's `.fonts/` unless told where; returns each file's meant and actual name. */
async function copyIn(files: { from: string; name: string }[], into?: string) {
    // A folder of its own (an import's staging) isn't a resume folder and has no history.
    if (into) return placeAll(files, into)
    const resumeFolder = await GetResumeFolder()
    const placed = await placeAll(files, path.join(resumeFolder, USER_FONTS_FOLDER))
    noteFonts(
        resumeFolder,
        placed.filter((p) => p.added).map((p) => p.to),
    )
    return placed
}

async function placeAll(files: { from: string; name: string }[], folder: string) {
    const placed: (RenamedFont & { added: boolean })[] = []
    for (const { from, name } of files) {
        const { name: to, added } = await placeFont(folder, name, await readFile(from))
        placed.push({ from: name, to, added })
    }
    return placed
}

/** Only files written under a new name are news; same bytes already there are not. */
const renames = (placed: (RenamedFont & { added: boolean })[]): RenamedFont[] =>
    placed.filter((p) => p.added && p.from !== p.to).map(({ from, to }) => ({ from, to }))

async function checkSize(files: string[], what: string) {
    let total = 0
    for (const file of files) total += (await stat(file)).size
    if (total > MAX_COPY_BYTES)
        throw new AppError('errors.render.fonts.tooLarge', {
            name: what,
            size: formatNumber(Math.round(total / 1024 / 1024)),
            limit: formatNumber(MAX_COPY_BYTES / 1024 / 1024),
        })
}

/** Copies an installed family's files into `.fonts/` so renders can use it; returns the ones put under new names. */
export async function AddSystemFont(family: string): Promise<RenamedFont[]> {
    if (typeof family !== 'string') throw new AppError('errors.render.fonts.notFamily')
    if (!installed.has(family)) await listFonts()
    const files = installed.get(family)
    if (!files) throw new AppError('errors.render.fonts.notInstalled', { family })
    await checkSize(files, family)
    const placed = await copyIn(files.map((from) => ({ from, name: copyName(family, from) })))
    installed.delete(family)
    return renames(placed)
}

/** Whether a font file in `folder` holds a family, by `fontKey`. */
async function broughtFamilies(folder: string) {
    const keys = new Set<string>()
    const unread: string[] = []
    for (const file of await readdir(folder).catch(() => [] as string[])) {
        const bytes = await readFile(path.join(folder, file)).catch(() => null)
        const family = bytes && fontLicense(bytes).family
        if (family) keys.add(fontKey(family))
        else unread.push(fontKey(file))
    }
    // By the name inside the file, so ArialNarrow.ttf doesn't stand in for Arial; a file
    // whose names can't be read falls back to export's file-name prefix.
    return (key: string) => keys.has(key) || unread.some((u) => u.startsWith(key))
}

/**
 * For an import: copies into `folder` each installed family that `wanted` (by
 * `fontKey`) names but no render font or file in `folder` has, as export
 * leaves licensed fonts out (sc-417). Returns the families and the files copied.
 */
export async function CopyInstalledFonts(wanted: Set<string>, folder: string) {
    const { fonts, system } = await listFonts()
    const have = new Set(fonts.map(fontKey))
    const brought = await broughtFamilies(folder)
    const families: string[] = []
    const files: string[] = []
    for (const [family, from] of system) {
        const key = fontKey(family)
        if (!wanted.has(key) || have.has(key) || brought(key)) continue
        // Too big to copy: the preview shows it as missing instead.
        if (
            await checkSize(from, family).then(
                () => false,
                () => true,
            )
        )
            continue
        const placed = await copyIn(
            from.map((f) => ({ from: f, name: copyName(family, f) })),
            folder,
        )
        families.push(family)
        files.push(...placed.map((p) => p.to))
    }
    return { families, files: [...new Set(files)] }
}

/**
 * Copies a font file the user picked into `.fonts/` and returns the families it
 * holds (empty when typst can't read it). Its family is only known once typst
 * has read the copy, so the copy moves after to the name `copyName` would give.
 */
export async function AddFontFile(file: string): Promise<AddedFont> {
    if (!FONT_FILE_EXTENSIONS.some((ext) => file.toLowerCase().endsWith(`.${ext}`)))
        throw new AppError('errors.render.fonts.pickFontFile')
    const picked = safeName(path.basename(file)) || path.basename(file)
    await checkSize([file], picked)
    const bytes = await readFile(file)
    const resumeFolder = await GetResumeFolder()
    const folder = path.join(resumeFolder, USER_FONTS_FOLDER)
    const first = await placeFont(folder, picked, bytes)
    let name = first.name
    let added = first.added
    const { fonts, variants } = await listFonts()
    // By name inside the folder, not the whole path, which typst may spell differently on Windows.
    const families = fonts.filter((f) =>
        variants
            .get(f)
            ?.some((where) => where && path.basename(where) === name && isInside(where, folder)),
    )
    let wanted = picked
    const byFamily = families[0] && copyName(families[0], picked)
    if (first.added && byFamily && byFamily !== picked) {
        wanted = byFamily
        const moved = await placeFont(folder, byFamily, bytes)
        if (moved.name !== name) await rm(path.join(folder, name))
        name = moved.name
        added = moved.added
    }
    if (first.added) noteFonts(resumeFolder, [...new Set([first.name, name])])
    // Same bytes already under a numbered name: nothing was added, so no "added as" note.
    const renamed = added && name !== wanted ? { from: wanted, to: name } : null
    return { name, families, renamed }
}
