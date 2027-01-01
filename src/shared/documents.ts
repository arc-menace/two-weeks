// Resumes and cover letters: what crosses IPC and the front matter rules.
// The files on disk are the source of truth; see docs/documents.md.
import { parseDocument } from 'yaml'

export const DOCUMENT_KINDS = ['resume', 'cover-letter'] as const
export type DocumentKind = (typeof DOCUMENT_KINDS)[number]

/** Who made an edit a save holds: the user in the editor, the AI chat, or the Style form. Usage only. */
export const EDIT_SOURCES = ['hand', 'ai', 'style-form'] as const
export type EditSource = (typeof EDIT_SOURCES)[number]

export const MARKDOWN_EXTENSIONS = ['.md', '.markdown'] as const

/**
 * A document is a folder holding these (sc-316). Fixed names, so changing
 * `kind` strands nothing; the folder's name is the document's.
 */
export const DOCUMENT_FILE = 'document.md'
/** A document's look is one of these (sc-317): plain typst, or a full pandoc template. */
export const STYLE_FILE = 'style.typ'
export const TEMPLATE_FILE = 'pandoc-template.typ'
/** Beside a full template: the `settings` its style declared when converted (sc-324), as the schema read gave them. */
export const TEMPLATE_SETTINGS_FILE = 'template-settings.json'
/** The only files in a document folder the app writes. */
export const DOCUMENT_FILES = [
    DOCUMENT_FILE,
    STYLE_FILE,
    TEMPLATE_FILE,
    TEMPLATE_SETTINGS_FILE,
] as const

/** The user's own fonts, in the resume folder, on typst's font path for every document. */
export const USER_FONTS_FOLDER = '.fonts'

/** The user's signatures, in the primary resume folder, to sign any letter with (sc-792). */
export const SIGNATURES_FOLDER = '.signatures'

/** Larger than any resume by far; stops a stray huge file hanging a read. */
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024

/** PDFs in the folder open read-only in the preview up to this size, and attached files are capped at it. */
export const MAX_PDF_BYTES = 50 * 1024 * 1024

/**
 * Paths are relative to the resume folder, `/`-separated, on every platform. A
 * `document` is a folder with a `document.md`; its insides aren't listed.
 */
export type DocumentNode =
    | { type: 'folder'; name: string; path: string; modified: Date; children: DocumentNode[] }
    | { type: 'document'; name: string; path: string; modified: Date }
    | { type: 'markdown' | 'other'; name: string; path: string; modified: Date; size: number }

export type DocumentFile = {
    /** The document's folder. */
    path: string
    content: string
    /** Null until the app first saves a file that had none. */
    id: string | null
    kind: DocumentKind
    modified: Date
}

/**
 * Something another program changed in the resume folder (sc-146). A document
 * counts as one path, its folder, whichever of its files changed. Paths are
 * relative, like everywhere else.
 */
export type DocumentChange =
    | { type: 'added' | 'changed' | 'removed'; path: string }
    | { type: 'renamed'; from: string; to: string }

/**
 * A document, or a loose markdown or PDF file, for the navigator (sc-255). A
 * loose markdown file isn't a document until "Make document" wraps it in one.
 */
export type DocumentEntry = {
    path: string
    /** The folder's name for a document, else the file's. */
    name: string
    type: 'document' | 'markdown' | 'pdf'
    /** Front matter `id`; always null for a PDF. */
    id: string | null
    /** Null for a PDF. */
    kind: DocumentKind | null
    template: TemplateRole
    /** Front matter `template-name`. */
    templateName: string | null
    modified: Date
    /** A document whose look is a `style.typ` (sc-317). */
    hasStyle?: boolean
}

/** A document's look file as the Style tab edits it (sc-318). */
export type DocumentStyle = {
    /** The document's folder. */
    path: string
    name: typeof STYLE_FILE | typeof TEMPLATE_FILE
    content: string
}

/** One commit in a document's history (sc-156). */
export type DocumentVersion = {
    oid: string
    /** The commit message's first line. */
    message: string
    date: Date
    /** The document's folder at that commit; an older path when it was renamed since. */
    path: string
    /** Its `document.md` changed; false for a rename or a change to its template alone. */
    edited: boolean
}

/** A document deleted in recent history (sc-156). */
export type DeletedDocument = {
    path: string
    /** The last commit that had it. */
    oid: string
    deleted: Date
}

/** `template: default` or `template: true` in the front matter (sc-269); null for any other document. */
export type TemplateRole = 'default' | 'template' | null

/**
 * A kind's templates, the default first: the first flagged `default` in list
 * order, else the first template, so a kind with templates always has one.
 */
export function templatesOf(entries: readonly DocumentEntry[], kind: DocumentKind) {
    const all = entries.filter((e) => e.type === 'document' && e.template && e.kind === kind)
    const i = Math.max(
        0,
        all.findIndex((e) => e.template === 'default'),
    )
    return all.length ? [all[i]!, ...all.filter((_, j) => j !== i)] : []
}

/**
 * Folder documents by front matter id. A copy made outside the app shares its
 * id until main repairs it (sc-521); the first in list order wins, in main and
 * the renderer alike. Loose files are left out: nothing links them.
 */
export function documentsById<T extends { id: string | null; type: string }>(
    entries: readonly T[],
): Map<string, T> {
    const byId = new Map<string, T>()
    for (const e of entries) if (e.type === 'document' && e.id && !byId.has(e.id)) byId.set(e.id, e)
    return byId
}

/** `template-name`, else the folder name. */
export function templateName(entry: Pick<DocumentEntry, 'name' | 'templateName'>) {
    return entry.templateName ?? entry.name
}

export function isMarkdownName(name: string) {
    const lower = name.toLowerCase()
    return MARKDOWN_EXTENSIONS.some((ext) => lower.endsWith(ext) && lower.length > ext.length)
}

export function isPdfName(name: string) {
    const lower = name.toLowerCase()
    return lower.endsWith('.pdf') && lower.length > '.pdf'.length
}

/** Adds `.md` unless the name already has a markdown extension. */
export function withMarkdownExtension(name: string) {
    return isMarkdownName(name) ? name : `${name}.md`
}

/** The name without a markdown extension. */
export function withoutMarkdownExtension(name: string) {
    return name.replace(/\.(md|markdown)$/i, '')
}

const FRONT_MATTER = /^(\uFEFF?---[ \t]*\r?\n)(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/

/** Read-only and frozen: `parseFrontMatter` hands the same object to every caller. */
export type FrontMatter = Readonly<{
    /** Whether the file opens with a `---` block at all. */
    present: boolean
    /** The first YAML error, when the block doesn't parse. */
    error: string | null
    /** The file's 1-based line for `error`. */
    errorLine: number | null
    id: string | null
    /** Anything other than a known kind, or no block, reads as a resume. */
    kind: DocumentKind
    /** A file "New from template" can copy (sc-269). */
    template: TemplateRole
    templateName: string | null
    /** The block's parsed value when it is a mapping or empty. */
    data: Readonly<Record<string, unknown>> | null
}>

const NO_BLOCK = {
    error: null,
    errorLine: null,
    id: null,
    kind: 'resume',
    template: null,
    templateName: null,
    data: null,
} as const
const NO_FRONT_MATTER: FrontMatter = Object.freeze({ present: false, ...NO_BLOCK })

/** Freezes a parsed YAML value through its lists and mappings, so a write to a shared one throws. */
function frozen<T>(value: T): T {
    if (typeof value !== 'object' || value === null || Object.isFrozen(value)) return value
    // The bytes of a `!!binary` value, which can't be frozen.
    if (ArrayBuffer.isView(value)) return value
    Object.freeze(value)
    for (const inner of Object.values(value)) frozen(inner)
    return value
}

/** The latest blocks read, by their text: the editor asks several times per keystroke, mostly in the body. */
const parsed = new Map<string, FrontMatter>()
const MAX_PARSED = 16

/** The same object for the same block, shared by every caller, so read it and never change it. */
export function parseFrontMatter(content: string): FrontMatter {
    const match = FRONT_MATTER.exec(content)
    if (!match) return NO_FRONT_MATTER
    const block = match[0]
    let front = parsed.get(block)
    if (front) return front
    front = frozen(parseBlock(match[2] ?? ''))
    if (parsed.size >= MAX_PARSED) parsed.delete(parsed.keys().next().value!)
    parsed.set(block, front)
    return front
}

function parseBlock(yaml: string): FrontMatter {
    const doc = parseDocument(yaml)
    const firstError = doc.errors[0]
    if (firstError) {
        // The message repeats the position and quotes the source; keep the sentence.
        const message = firstError.message
            .split('\n')[0]!
            .replace(/ at line \d+, column \d+:?$/, '')
        // An error found at the end of the block points past it; the closing --- is the nearest line.
        const yamlLine = Math.min(firstError.linePos?.[0].line ?? 1, yaml.split('\n').length + 1)
        return { present: true, ...NO_BLOCK, error: message, errorLine: yamlLine + 1 }
    }

    const value: unknown = doc.toJS()
    const data =
        value == null
            ? {}
            : typeof value === 'object' && !Array.isArray(value)
              ? (value as Record<string, unknown>)
              : null
    const id = typeof data?.id === 'string' && data.id.trim() ? data.id.trim() : null
    const kind = DOCUMENT_KINDS.find((k) => k === data?.kind) ?? 'resume'
    const template =
        data?.template === 'default' ? 'default' : data?.template === true ? 'template' : null
    const name = data?.['template-name']
    const templateName = typeof name === 'string' && name.trim() ? name.trim() : null
    return { present: true, error: null, errorLine: null, id, kind, template, templateName, data }
}

/** The 1-based lines from the opening `---` to the closing one, or null with no block. */
export function frontMatterLines(content: string): { start: number; end: number } | null {
    const match = FRONT_MATTER.exec(content)
    if (!match) return null
    const block = match[0].replace(/\r?\n$/, '')
    return { start: 1, end: block.split('\n').length }
}

export function newDocumentContent(id: string, kind: DocumentKind) {
    return `---\nid: ${id}\nkind: ${kind}\n---\n\n`
}

/**
 * The content with an `id` in its front matter, adding a block when there is
 * none. Returns the content unchanged when it already has one, or when the
 * block doesn't parse or isn't a mapping, since editing it could lose text.
 */
export function withDocumentId(content: string, id: string) {
    const match = FRONT_MATTER.exec(content)
    if (!match) return newDocumentContent(id, 'resume') + content

    const front = parseFrontMatter(content)
    // An `id` that isn't a usable string stays; a second key would break the block.
    if (front.error || !front.data || 'id' in front.data) return content

    const opening = match[1]!
    const newline = opening.endsWith('\r\n') ? '\r\n' : '\n'
    return opening + `id: ${id}${newline}` + content.slice(opening.length)
}

/**
 * `content` as the new text of the document `current` holds: with no front matter it keeps
 * `current`'s, and with one that has no `id` it keeps the id, so links and history follow it.
 */
export function withSettingsOf(current: string, content: string) {
    const { id } = parseFrontMatter(current)
    if (FRONT_MATTER.test(content)) return id ? withDocumentId(content, id) : content
    const block = FRONT_MATTER.exec(current)?.[0]
    // One that doesn't parse stays too, since it can still hold the id once its typo is fixed.
    if (!block) return content
    return `${block.replace(/\r?\n$/, '')}\n\n${content.replace(/^\uFEFF?(?:\r?\n)*/, '')}`
}

/**
 * A top-level `key:` line: a quoted key as YAML allows, or a plain one up to its `: `. A plain
 * key may start with `-`, `?` or `:` only before a non-space, so `- item` and `? key` aren't keys.
 */
const KEY_LINE =
    /^(?:"((?:[^"\\\r\n]|\\.)*)"|'((?:[^'\r\n]|'')*)')[ \t]*:|^((?:[^\s#"'[\]{}&*!|>%@`,?:-]|[?:-](?=\S))[^\r\n]*?)[ \t]*:(?=[ \t]|$)/

/**
 * The key a front matter line sets at the top level, read as YAML reads it so
 * `"name":` and `'name':` match `name`, and `prefix`, the line through its colon
 * as written. Null for any other line.
 */
export function frontMatterKeyOf(line: string): { key: string; prefix: string } | null {
    const match = KEY_LINE.exec(line)
    if (!match) return null
    const [prefix, double, single, plain] = match
    if (plain !== undefined) return { key: plain, prefix }
    if (single !== undefined) return { key: single.replace(/''/g, "'"), prefix }
    // Double quotes take YAML's escapes; the parser `parseFrontMatter` uses decodes them.
    const doc = parseDocument(`"${double}"`)
    const key: unknown = doc.errors.length ? null : doc.toJS()
    return typeof key === 'string' ? { key, prefix } : null
}

/** The first of `lines` (each with or without its line end) that sets `key`, and its prefix. */
function keyLine(lines: readonly string[], key: string) {
    for (const [index, line] of lines.entries()) {
        const head = frontMatterKeyOf(line.replace(/\r?\n$/, ''))
        if (head?.key === key) return { index, prefix: head.prefix }
    }
    return null
}

/**
 * The content with a top-level front matter key set to a one-line YAML value,
 * or removed when `value` is null, editing only that line and keeping the key
 * as written, quoted or not. Null when the block doesn't parse, isn't a mapping,
 * or holds the key as more than one plain line.
 */
export function withFrontMatterKey(content: string, key: string, value: string | null) {
    const match = FRONT_MATTER.exec(content)
    if (!match) return value === null ? content : `---\n${key}: ${value}\n---\n\n` + content

    const front = parseFrontMatter(content)
    if (front.error || !front.data) return null
    const opening = match[1]!
    const newline = opening.endsWith('\r\n') ? '\r\n' : '\n'
    if (!(key in front.data))
        return value === null
            ? content
            : opening + `${key}: ${value}${newline}` + content.slice(opening.length)

    if (typeof front.data[key] === 'object' && front.data[key] !== null) return null
    const block = match[0]
    // Each line keeps its line end, so joining them gives the block back.
    const lines = block.slice(opening.length).split(/(?<=\n)/)
    const found = keyLine(lines, key)
    // An indented next line continues the value (a block scalar or a wrapped string).
    if (
        !found ||
        !lines[found.index]!.endsWith('\n') ||
        /^[ \t]/.test(lines[found.index + 1] ?? '')
    )
        return null
    lines.splice(found.index, 1, ...(value === null ? [] : [`${found.prefix} ${value}${newline}`]))
    return opening + lines.join('') + content.slice(block.length)
}

/**
 * The content with each top-level key's whole entry (its line and any indented
 * or `- ` lines under it) replaced by `lines`, or added at the end of the block.
 * Null when the block, before or after, doesn't parse or isn't a mapping.
 */
export function withFrontMatterEntries(content: string, entries: [key: string, lines: string[]][]) {
    const match = FRONT_MATTER.exec(content)
    if (!match) return ['---', ...entries.flatMap(([, l]) => l), '---', '', ''].join('\n') + content

    const front = parseFrontMatter(content)
    if (front.error || !front.data) return null
    const opening = match[1]!
    const newline = opening.endsWith('\r\n') ? '\r\n' : '\n'
    const yaml = match[2]
    const lines = yaml === undefined ? [] : yaml.split(/\r?\n/)
    for (const [key, entry] of entries) {
        const found = keyLine(lines, key)
        if (!found) {
            lines.push(...entry)
            continue
        }
        let end = found.index + 1
        while (end < lines.length && /^(?:[ \t]|-(?:[ \t]|$))/.test(lines[end]!)) end++
        const head = entry[0] === undefined ? null : frontMatterKeyOf(entry[0])
        const kept =
            head?.key === key
                ? [found.prefix + entry[0]!.slice(head.prefix.length), ...entry.slice(1)]
                : entry
        lines.splice(found.index, end - found.index, ...kept)
    }
    const closing = match[0].slice(opening.length + (yaml?.length ?? 0)).replace(/^\r?\n/, '')
    const next =
        opening + lines.map((l) => l + newline).join('') + closing + content.slice(match[0].length)
    const check = parseFrontMatter(next)
    return check.error || !check.data ? null : next
}
