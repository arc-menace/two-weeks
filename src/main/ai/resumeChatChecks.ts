// The resume chat's check of its own edits: the draft (the editor's text and the
// style buffer, neither saved) rendered in a scratch copy of the document's folder,
// and the user's resume checks that can be judged without reading the PDF's text
// (page count, file size, tables), plus whether it renders at all and whether an edit
// left an entry in twice. Only problems the
// reply made are reported, so the model isn't asked to fix what was already there,
// except a page count over the limit when the user asked to shorten (sc-294).
import { cp, mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DocumentFolderPath } from '../documents/documentFiles'
import { RenderFolder } from '../render/renderDocument'
import { DOCUMENT_FILE, STYLE_FILE, TEMPLATE_FILE, type DocumentKind } from '../../shared/documents'
import type { ResumeChatStyle } from '../../shared/resumeChat'
import {
    MAX_PAGES_KEY,
    VALIDATION_CHECKS,
    countTables,
    documentValidationSettings,
    formatFileSize,
    type ResumeValidationSettings,
    type ValidationCheckId,
} from '../../shared/resumeValidation'

/** The files a reply works on: the markdown and the look file. */
export type Draft = { text: string; style: ResumeChatStyle | null }

export type DraftRender =
    { ok: true; pages: number | null; bytes: number | null } | { ok: false; message: string }

/** Renders a draft; null when there is nothing to judge it by (no folder, tools missing). */
export type DraftRenderer = (path: string, draft: Draft) => Promise<DraftRender | null>

/** Renders `draft` from a copy of `relative`'s folder, so nothing in the resume folder changes. */
export const renderDraft: DraftRenderer = async (relative, draft) => {
    let scratch: string | null = null
    try {
        const folder = await DocumentFolderPath(relative)
        scratch = await mkdtemp(path.join(tmpdir(), 'two-weeks-chat-check-'))
        // Images and fonts come along; the history doesn't, and isn't read by a render.
        await cp(folder, scratch, {
            recursive: true,
            filter: (source) => path.basename(source) !== '.git',
        })
        await writeFile(path.join(scratch, DOCUMENT_FILE), draft.text, 'utf8')
        if (draft.style) await writeLook(scratch, draft.style)
        const key = `chat-check-${path.basename(scratch)}`
        const result = await RenderFolder(draft.text, scratch, key)
        if (!result.ok) {
            const where = result.styleLine
                ? ` (${draft.style?.name ?? STYLE_FILE}, line ${result.styleLine})`
                : result.line
                  ? ` (document line ${result.line})`
                  : ''
            return { ok: false, message: `${result.message}${where}` }
        }
        const bytes = await stat(result.pdfPath).then(
            (s) => s.size,
            () => null,
        )
        return { ok: true, pages: result.pages, bytes }
    } catch {
        // A document that isn't a folder, or render tools that can't run: no check, not a failure.
        return null
    } finally {
        if (scratch) await rm(scratch, { recursive: true, force: true }).catch(() => {})
    }
}

/** Only over the look file the folder already has, so the draft never changes its kind. */
async function writeLook(scratch: string, style: ResumeChatStyle) {
    const other = style.name === STYLE_FILE ? TEMPLATE_FILE : STYLE_FILE
    const has = (name: string) =>
        stat(path.join(scratch, name)).then(
            () => true,
            () => false,
        )
    if ((await has(style.name)) && !(await has(other))) {
        await writeFile(path.join(scratch, style.name), style.text, 'utf8')
    }
}

/** The checks a draft is judged by, when on for this kind. */
const JUDGED = ['pages', 'fileSize', 'hidden'] as const satisfies readonly ValidationCheckId[]

export function activeChecks(settings: ResumeValidationSettings, kind: DocumentKind) {
    return JUDGED.filter(
        (id) =>
            !settings.disabled.includes(id) &&
            VALIDATION_CHECKS.find((c) => c.id === id)!.kinds.includes(kind),
    )
}

/** What the model is told up front about the checks its edits will meet. */
export function checksPrompt(settings: ResumeValidationSettings, kind: DocumentKind) {
    const on = activeChecks(settings, kind)
    const lines = ['After a reply that edits, the app renders the document and checks it.']
    if (on.includes('pages')) {
        lines.push(
            `- Page count: the PDF must be at most ${settings.maxPages} ${settings.maxPages === 1 ? 'page' : 'pages'}. Keep your edits within that.`,
        )
    }
    if (on.includes('fileSize')) {
        lines.push(
            `- File size: the PDF must be under ${formatFileSize(settings.maxFileSizeKb * 1024)}.`,
        )
    }
    if (on.includes('hidden')) {
        lines.push(
            '- Images and tables: the app warns about tables, because resume parsers often miss what is in them. ' +
                "Don't lay anything out with a markdown table or a typst `#table`; use the style instead, such as " +
                "typst's `columns`. If a table is the only way to do what the user asked, ask them first, saying " +
                'the app will warn about it, and use one only once they agree.',
        )
    }
    if (lines.length === 1) lines.push('- It must still render.')
    return lines.join('\n')
}

const pagesText = (n: number) => `${n} ${n === 1 ? 'page' : 'pages'}`

/** How to get under a page limit (sc-294): by the words, not by squeezing the layout. */
export const SHORTEN_GUIDANCE =
    'To bring the document within its page limit, cut or tighten the weaker or less relevant ' +
    'bullets first. Do not shrink the margins, font size, line spacing or other layout settings, ' +
    `or change \`${MAX_PAGES_KEY}\`, unless the user asked for that.`

/**
 * The hidden instructions behind a request to shorten the document to `limit`
 * pages; with `shorten` on, the check then holds the reply to that limit.
 */
export function shortenPrompt(limit: number) {
    return `The user wants the document shortened to at most ${pagesText(limit)}. ${SHORTEN_GUIDANCE}`
}

/** Each heading line in `text` with how often it appears; fenced typst is skipped, as it isn't markdown. */
function headingCounts(text: string) {
    const counts = new Map<string, number>()
    let fenced = false
    for (const raw of text.split('\n')) {
        const line = raw.trim()
        if (line.startsWith('```')) fenced = !fenced
        if (fenced || !/^#{1,6}\s+\S/.test(line)) continue
        const heading = line.replace(/\s+/g, ' ')
        counts.set(heading, (counts.get(heading) ?? 0) + 1)
    }
    return counts
}

/**
 * Headings the edits left in the document twice: a second copy of an entry, which edits
 * can still write beside the first, such as a new copy put above the old one.
 */
function repeatedHeadings(before: string, after: string) {
    const was = headingCounts(before)
    return [...headingCounts(after)]
        .filter(([heading, count]) => count > 1 && count > (was.get(heading) ?? 0))
        .map(
            ([heading, count]) =>
                `The heading "${heading}" is now in the document ${count} times, so an edit likely added a second copy of its entry instead of replacing it. Remove the extra copy unless the user asked for it.`,
        )
}

/**
 * What the reply's edits broke, as sentences for the model; empty when nothing.
 * `before` is rendered only when needed, so a reply that passes costs one render.
 * The page limit is the draft's own `max-pages` when it has a valid one. With
 * `shorten`, a draft over the limit is a problem even when it was already over.
 */
export async function draftProblems(options: {
    path: string
    kind: DocumentKind
    settings: ResumeValidationSettings
    before: Draft
    after: Draft
    render: DraftRenderer
    shorten?: boolean
}): Promise<string[]> {
    const { kind, before, after, render } = options
    const settings = documentValidationSettings(options.settings, after.text)
    const on = activeChecks(settings, kind)
    const problems: string[] = [...repeatedHeadings(before.text, after.text)]

    if (on.includes('hidden')) {
        const added = countTables(after.text) - countTables(before.text)
        if (added > 0) {
            problems.push(
                `The edits added ${added === 1 ? 'a table' : `${added} tables`}, and the "Images and tables" check warns about tables.`,
            )
        }
    }

    const now = await render(options.path, after)
    if (!now) return problems
    let was: DraftRender | null | undefined
    const previous = async () =>
        was === undefined ? (was = await render(options.path, before)) : was

    if (!now.ok) {
        const prior = await previous()
        if (prior?.ok) problems.push(`The document no longer renders: ${now.message}`)
        return problems
    }
    if (on.includes('pages') && now.pages !== null && now.pages > settings.maxPages) {
        if (options.shorten) {
            problems.push(
                `The PDF is ${pagesText(now.pages)}, over the page limit of ${settings.maxPages} the user asked to shorten it to.`,
            )
        } else {
            const prior = await previous()
            const priorPages = prior?.ok ? prior.pages : null
            if (priorPages === null || now.pages > priorPages) {
                problems.push(
                    `The PDF is now ${now.pages} pages${priorPages !== null ? ` (it was ${priorPages})` : ''}, over the page limit of ${settings.maxPages}.`,
                )
            }
        }
    }
    const limit = settings.maxFileSizeKb * 1024
    if (on.includes('fileSize') && now.bytes !== null && now.bytes > limit) {
        const prior = await previous()
        const priorBytes = prior?.ok ? prior.bytes : null
        if (priorBytes === null || now.bytes > priorBytes) {
            problems.push(
                `The PDF is now ${formatFileSize(now.bytes)}, over the size limit of ${formatFileSize(limit)}.`,
            )
        }
    }
    return problems
}
