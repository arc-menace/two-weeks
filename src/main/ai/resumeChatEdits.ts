// The resume chat's edits (sc-292): each <edit> block the model sends holds text to
// find in the document and its replacement, or a section's heading and the section's
// new text, and each <style-edit> block a find and replacement for
// the document's look file (format in prompts/resume-chat/edit-format.md).
// The model's output is untrusted, so an edit applies only when its find text or
// heading sits in the file exactly once; anything else is skipped with a reason.
import { MAX_DOCUMENT_BYTES, frontMatterLines, parseFrontMatter } from '../../shared/documents'
import { MAX_TEMPLATE_BYTES } from '../render/documentTemplate'

export const EDIT_OPEN = '<edit>'
export const EDIT_CLOSE = '</edit>'
export const STYLE_EDIT_OPEN = '<style-edit>'
export const STYLE_EDIT_CLOSE = '</style-edit>'

// One line break inside each tag belongs to the tag, not the text.
const part = (tag: string) => `<${tag}>\\r?\\n?([\\s\\S]*?)\\r?\\n?<\\/${tag}>`
const EDIT_BODY = new RegExp(`^\\s*${part('find')}\\s*${part('replace')}\\s*$`)
const SECTION_BODY = new RegExp(`^\\s*${part('section')}\\s*${part('replace')}\\s*$`)

/** `hint` is for the model alone: text of the file that helps it correct the block. */
export type EditError = { error: string; hint?: string }
export type EditResult = { text: string } | EditError

/** How an error names the edit: the start of its find text or heading. */
function quoted(find: string) {
    const line = find.trim().split('\n')[0]!.slice(0, 80)
    return `"${line}${line.length < find.trim().length ? '…' : ''}"`
}

// Each maps one character to one, so a match in the plain copy sits at the same offsets in the original.
const PLAIN = new Map([
    ['‘', "'"],
    ['’', "'"],
    ['“', '"'],
    ['”', '"'],
    ['–', '-'],
    ['—', '-'],
    ['\u00a0', ' '],
])
const TYPOGRAPHIC = new RegExp(`[${[...PLAIN.keys()].join('')}]`, 'g')
const plain = (s: string) => s.replace(TYPOGRAPHIC, (c) => PLAIN.get(c)!)

/** `text` without the whitespace that ends each line, and where in `text` each kept character sits. */
function withoutLineEnds(text: string) {
    const at: number[] = []
    let out = ''
    let offset = 0
    for (const line of text.split('\n')) {
        const kept = line.trimEnd()
        for (let i = 0; i < kept.length; i++) at.push(offset + i)
        out += kept
        offset += line.length
        if (offset < text.length) {
            at.push(offset)
            out += '\n'
        }
        offset++
    }
    return { text: out, at }
}

type Span = { start: number; end: number }

/** The one place `needle` sits in `hay`, as offsets into `hay`. */
function once(hay: string, needle: string): Span | 'missing' | 'repeated' {
    const at = hay.indexOf(needle)
    if (at === -1) return 'missing'
    if (hay.indexOf(needle, at + 1) !== -1) return 'repeated'
    return { start: at, end: at + needle.length }
}

/**
 * Where `find` sits in `text`: exactly, or else ignoring curly quotes, dashes and
 * non-breaking spaces, which the writing rules (sc-231) push models to straighten,
 * or else also ignoring the spaces that end a line (sc-645), which models drop.
 * The first way that finds it decides, so a looser one never turns a match into two.
 */
function locate(text: string, find: string): Span | 'missing' | 'repeated' {
    for (const [hay, needle] of [
        [text, find],
        [plain(text), plain(find)],
    ] as const) {
        const found = once(hay, needle)
        if (found !== 'missing') return found
    }
    const loose = withoutLineEnds(text)
    const found = once(plain(loose.text), plain(withoutLineEnds(find).text))
    if (typeof found === 'string') return found
    // Ends after the last character matched, so spaces ending that line (a markdown line break) stay.
    return { start: loose.at[found.start]!, end: loose.at[found.end - 1]! + 1 }
}

/** Find lines compared when looking for the closest text, which bounds the work on a long find. */
const MAX_CLOSEST_LINES = 30
/** Below this the closest lines are some other text, which would only mislead. */
const MIN_CLOSENESS = 0.5

/** How much a line counts by how far it sits from where the find has it. */
const NEAR = [
    [0, 1],
    [-1, 0.9],
    [1, 0.9],
] as const

const comparable = (line: string) => plain(line).trim().replace(/\s+/g, ' ')

function pairs(line: string) {
    const set = new Set<string>()
    for (let i = 0; i < line.length - 1; i++) set.add(line.slice(i, i + 2))
    return set
}

/** How alike two lines are, 0 to 1, by the letter pairs they share. */
function closeness(
    a: { line: string; pairs: Set<string> },
    b: { line: string; pairs: Set<string> },
) {
    if (a.line === b.line) return 1
    if (!a.pairs.size || !b.pairs.size) return 0
    let shared = 0
    for (const pair of a.pairs) if (b.pairs.has(pair)) shared++
    return (2 * shared) / (a.pairs.size + b.pairs.size)
}

/**
 * The lines of `text` most like `find`, for a find that isn't there: what the model
 * most likely meant, so it can copy them without being sent the whole file again.
 * Null when nothing is close.
 */
export function closestLines(text: string, find: string): string | null {
    const keyed = (line: string, index: number) => {
        const key = comparable(line)
        return { line: key, pairs: pairs(key), index }
    }
    // Blank lines are left out of the comparison: they match anywhere, and would vouch for unrelated text.
    const written = (lines: string[]) => lines.map(keyed).filter((l) => l.line)
    const wanted = written(find.split('\n')).slice(0, MAX_CLOSEST_LINES)
    const lines = text.split('\n').map((line) => line.trimEnd())
    const have = written(lines)
    let best = { first: -1, last: -1, score: 0 }
    for (let at = 0; at < have.length; at++) {
        let score = 0
        let [first, last] = [at, at]
        for (let i = 0; i < wanted.length; i++) {
            let nearest = 0
            // A line either side counts too, for less, so a find that dropped or added a line
            // still lines up without a start one line off scoring the same.
            for (const [d, weight] of NEAR) {
                const line = have[at + i + d]
                const likeness = line ? weight * closeness(wanted[i]!, line) : 0
                if (likeness <= nearest) continue
                nearest = likeness
                // The lines shown reach as far as any line that was matched.
                first = Math.min(first, at + i + d)
                last = Math.max(last, at + i + d)
            }
            score += nearest
        }
        if (score > best.score) best = { first, last, score }
    }
    if (best.first === -1 || best.score / wanted.length < MIN_CLOSENESS) return null
    return lines.slice(have[best.first]!.index, have[best.last]!.index + 1).join('\n')
}

function missing(text: string, find: string, file: string): EditError {
    const closest = closestLines(text, find)
    return {
        error: `The <find> text starting ${quoted(find)} is not in the ${file}. It must match the ${file} exactly.`,
        ...(closest !== null && {
            hint: `The closest text in the ${file} is:\n\n<closest>\n${closest}\n</closest>`,
        }),
    }
}

/** `text` with one find/replace made, or why it could not be. `file` names it in errors. */
function applyFind(
    text: string,
    find: string,
    replace: string,
    tag: string,
    file: string,
): EditResult {
    if (!find.trim()) {
        // Nothing to find only makes sense as the first text of an empty file.
        if (text.trim()) return { error: `An ${tag} block has an empty <find>.` }
        return { text: replace }
    }
    const at = locate(text, find)
    if (at === 'missing') return missing(text, find, file)
    if (at === 'repeated') {
        return {
            error: `The <find> text starting ${quoted(find)} is in the ${file} more than once. Include more of the text around it.`,
        }
    }
    return { text: text.slice(0, at.start) + replace + text.slice(at.end) }
}

type Heading = { level: number; title: string; line: number }

// Four spaces in is code, not a heading.
const HEADING_LINE = /^ {0,3}(#{1,6})\s+\S/

/** The document's markdown headings; front matter and fenced typst hold `#` lines that aren't any. */
export function headings(lines: string[], text: string): Heading[] {
    const found: Heading[] = []
    const bodyStart = frontMatterLines(text)?.end ?? 0
    // The fence that is open, which only a line of the same mark, at least as long, closes.
    let fence: string | null = null
    for (let line = bodyStart; line < lines.length; line++) {
        const raw = lines[line]!.trimEnd()
        const mark = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(raw)
        if (mark && fence === null) fence = mark[1]!
        else if (mark && !mark[2]!.trim() && mark[1]!.startsWith(fence!)) fence = null
        const match = fence === null && !mark ? HEADING_LINE.exec(raw) : null
        if (match) found.push({ level: match[1]!.length, title: comparable(raw), line })
    }
    return found
}

/** Lines that divide a section from the next one rather than belong to it; both of the guide's page break spellings count. */
const DIVIDER = /^\s*(\\newpage|\\pagebreak|-{3,}|\*{3,}|_{3,})?\s*$/

/** `replace` with the file's own line ends, so an edit never leaves a CRLF file mixed. */
const withLineEndsOf = (text: string, replace: string) =>
    text.includes('\r\n') ? replace.replace(/\r?\n/g, '\r\n') : replace

/**
 * The document with the section under one heading replaced (sc-645): the heading line
 * through the last line before the next heading of its level or above.
 */
function applySection(text: string, heading: string, replace: string): EditResult {
    const title = comparable(heading)
    if (!/^#{1,6} \S/.test(title) || heading.trim().includes('\n')) {
        return {
            error: 'A <section> must hold one heading line of the document, such as "### Title | Company".',
        }
    }
    const eol = text.includes('\r\n') ? '\r\n' : '\n'
    const lines = text.split(eol)
    const all = headings(lines, text)
    const matches = all.filter((h) => h.title === title)
    if (!matches.length) {
        const list = all.map((h) => lines[h.line]!.trim()).join('\n')
        return {
            error: `The <section> heading ${quoted(heading)} is not in the document. It must match a heading line exactly.`,
            ...(list && {
                hint: `The document's headings are:\n\n<headings>\n${list}\n</headings>`,
            }),
        }
    }
    if (matches.length > 1) {
        return {
            error: `The <section> heading ${quoted(heading)} is in the document more than once. Use a <find> with more of the text around it instead.`,
        }
    }
    const [start] = matches as [Heading]
    const next = all.find((h) => h.line > start.line && h.level <= start.level)
    let end = next ? next.line : lines.length
    const removes = !replace.trim()
    // An emptied section takes its blank lines with it; a rewritten one keeps them, and a page or
    // rule break before the next section, as the gap below.
    if (!removes) while (end > start.line + 1 && DIVIDER.test(lines[end - 1]!)) end--
    const kept = [...lines.slice(0, start.line), ...(removes ? [] : [replace])]
    return { text: [...kept, ...lines.slice(end)].join(eol) }
}

/**
 * Why a find of only a heading line can't take a replacement that writes lines under it (sc-530):
 * the old lines would stay below the new ones. Null when the find is more, or the replacement
 * ends at a heading (a rename, or text put before it), which the old lines rightly follow.
 */
function headingOnlyFind(text: string, find: string, replace: string): EditError | null {
    const title = comparable(find)
    if (
        find.trim().includes('\n') ||
        !headings(text.split('\n'), text).some((h) => h.title === title)
    ) {
        return null
    }
    const written = replace.split(/\r?\n/).filter((line) => line.trim())
    // With no heading left, the first line stands in for it, so turning the heading into text is a rename too.
    const last = Math.max(
        0,
        written.findLastIndex((line) => HEADING_LINE.test(line)),
    )
    if (written.length <= last + 1) return null
    return {
        error:
            `The <find> text ${quoted(find)} is only a heading, so the lines under it would stay below your replacement. ` +
            'To rewrite or remove the whole section, name the heading in a <section> instead of a <find>. ' +
            'To add a line under the heading, include the line below it in <find>.',
    }
}

/** `text` with one edit block's change made, or why it could not be. */
export function applyEditBlock(text: string, body: string): EditResult {
    const unix = body.replace(/\r\n/g, '\n')
    const section = SECTION_BODY.exec(unix)
    const find = section ? null : EDIT_BODY.exec(unix)
    if (!section && !find) {
        return {
            error: `An ${EDIT_OPEN} block needs a <find> or a <section> part followed by a <replace> part.`,
        }
    }
    const [, target = '', written = ''] = (section ?? find)!
    const replace = withLineEndsOf(text, written)
    const result = section
        ? applySection(text, target, replace)
        : (headingOnlyFind(text, target, replace) ??
          applyFind(text, target, replace, EDIT_OPEN, 'document'))
    if ('error' in result) return result
    if (result.text.length > MAX_DOCUMENT_BYTES) {
        return { error: 'The edit makes the document too long.' }
    }
    // The id ties the file to its applications and history.
    if (parseFrontMatter(result.text).id !== parseFrontMatter(text).id) {
        return { error: `The edit starting ${quoted(target)} changes the settings block's id.` }
    }
    return result
}

/** The look file with one style-edit block's change made, or why it could not be. */
export function applyStyleEditBlock(text: string, body: string): EditResult {
    const match = EDIT_BODY.exec(body.replace(/\r\n/g, '\n'))
    if (!match) {
        // No <section> here: typst has no headings to name one by.
        return {
            error: `An ${STYLE_EDIT_OPEN} block needs a <find> part followed by a <replace> part.`,
        }
    }
    const [, find = '', replace = ''] = match
    const result = applyFind(text, find, withLineEndsOf(text, replace), STYLE_EDIT_OPEN, 'style')
    if ('error' in result) return result
    // The same cap the style's own save enforces, so an AI edit can always be saved.
    if (Buffer.byteLength(result.text, 'utf8') > MAX_TEMPLATE_BYTES) {
        return { error: 'The edit makes the style too long.' }
    }
    return result
}
