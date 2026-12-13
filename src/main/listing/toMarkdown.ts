/**
 * cleanHtml's output as markdown, for display and for the AI tools (fewer
 * tokens). The input is that fixed tag set, so this covers only those tags;
 * anything else is unwrapped. A line break stays a bare newline, which the
 * renderer shows as one (marked `breaks`).
 */
import { HTMLElement, NodeType, type Node } from 'node-html-parser'
import { parseHtml } from './trimListingHtml'

const BLOCKS = new Set([
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'p',
    'pre',
    'ul',
    'ol',
    'li',
    'dl',
    'dt',
    'dd',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
    'blockquote',
])

/** `plain` drops emphasis where the markup already sets the text apart. */
type Context = { plain: boolean }

const tagOf = (node: Node) =>
    node instanceof HTMLElement ? (node.tagName?.toLowerCase() ?? '') : ''
const isBlock = (node: Node) => BLOCKS.has(tagOf(node))
const elements = (node: HTMLElement) =>
    node.childNodes.filter((child): child is HTMLElement => child instanceof HTMLElement)

const escapeInline = (text: string) =>
    text.replace(/[\\`*_[\]<~]/g, '\\$&').replace(/&(?=#?\w+;)/g, '\\&')

// What would start a heading, quote, list, or setext underline at a line's start.
const escapeLineStart = (line: string) =>
    line.replace(/^([#>+=-])/, '\\$1').replace(/^(\d+)([.)])/, '$1\\$2')

/** Whitespace moved outside the markers, which emphasis and links need. */
function wrap(inner: string, open: string, close: string): string {
    const [, lead, body, trail] = inner.match(/^(\s*)([\s\S]*?)(\s*)$/)!
    return body ? `${lead}${open}${body}${close}${trail}` : inner
}

function inline(node: Node, context: Context): string {
    if (node.nodeType === NodeType.TEXT_NODE) return escapeInline(node.text)
    if (!(node instanceof HTMLElement)) return ''
    const tag = tagOf(node)
    if (tag === 'br') return '\n'
    const inner = node.childNodes.map((child) => inline(child, context)).join('')

    if (tag === 'strong' || tag === 'b') return context.plain ? inner : wrap(inner, '**', '**')
    if (tag === 'em' || tag === 'i') return context.plain ? inner : wrap(inner, '*', '*')
    if (tag === 'a') {
        const href = node.getAttribute('href')
        if (!href) return inner
        // Text that is the address itself becomes an autolink.
        const shown = href.replace(/^mailto:/, '')
        if (inner.trim() === escapeInline(shown))
            return inner.replace(/\S(?:[\s\S]*\S)?/, `<${shown}>`)
        return wrap(
            inner,
            '[',
            `](${href.replace(/[()\\ ]/g, (c) => (c === ' ' ? '%20' : `\\${c}`))})`,
        )
    }
    // A block inside inline markup degrades to its own lines.
    return isBlock(node) ? `\n${inner}\n` : inner
}

const linesOf = (text: string) =>
    text
        .split('\n')
        .map((line) => line.replace(/ {2,}/g, ' ').trim())
        .filter(Boolean)

/** A run of inline markup; a blank line in it starts a new paragraph. */
const paragraphs = (run: string) =>
    run
        .split(/\n[ \t]*\n/)
        .map((paragraph) => linesOf(paragraph).map(escapeLineStart).join('\n'))
        .filter(Boolean)

function blocks(nodes: Node[], context: Context): string[] {
    const out: string[] = []
    let run = ''
    for (const node of nodes) {
        if (!isBlock(node)) {
            run += inline(node, context)
            continue
        }
        out.push(...paragraphs(run), ...block(node as HTMLElement, context))
        run = ''
    }
    return [...out, ...paragraphs(run)]
}

const inlineOf = (node: HTMLElement, context: Context) =>
    node.childNodes.map((child) => inline(child, context)).join('')

const LIST_ITEM = /^(?:-|\d+\.) /

/** Blocks inside one container. A nested list stays tight under its text. */
const joinBlocks = (parts: string[]) =>
    parts.reduce(
        (joined, part) =>
            joined ? `${joined}${LIST_ITEM.test(part) ? '\n' : '\n\n'}${part}` : part,
        '',
    )

const indent = (text: string, width: number) => text.replace(/\n(?=.)/g, `\n${' '.repeat(width)}`)

function list(node: HTMLElement, context: Context): string[] {
    const ordered = tagOf(node) === 'ol'
    const items: string[] = []
    for (const child of node.childNodes) {
        const tag = tagOf(child)
        // A list written straight inside a list belongs to the item before it.
        if ((tag === 'ul' || tag === 'ol') && items.length) {
            items[items.length - 1] += `\n${list(child as HTMLElement, context).join('')}`
            continue
        }
        const content = joinBlocks(
            tag === 'li' ? blocks(child.childNodes, context) : blocks([child], context),
        )
        if (content) items.push(content)
    }
    const marked = items.map((item, i) => {
        const marker = ordered ? `${i + 1}. ` : '- '
        return marker + indent(item, marker.length)
    })
    return marked.length ? [marked.join('\n')] : []
}

function definitions(node: HTMLElement, context: Context): string[] {
    const out: string[] = []
    let term = false
    for (const child of node.childNodes) {
        const tag = tagOf(child)
        if (tag === 'dt') {
            const text = linesOf(inlineOf(child as HTMLElement, { plain: true })).join(' ')
            if (text) out.push(`**${text}**`)
            term = Boolean(text)
            continue
        }
        const content = joinBlocks(
            tag === 'dd' ? blocks(child.childNodes, context) : blocks([child], context),
        )
        if (!content) continue
        // A definition sits on the line under its term.
        if (term) out[out.length - 1] += `\n${content}`
        else out.push(content)
        term = false
    }
    return out
}

function rowsOf(table: HTMLElement): HTMLElement[] {
    return elements(table).flatMap((child) => {
        const tag = tagOf(child)
        if (tag === 'tr') return [child]
        return tag === 'thead' || tag === 'tbody'
            ? elements(child).filter((row) => tagOf(row) === 'tr')
            : []
    })
}

const cellsOf = (row: HTMLElement) =>
    elements(row).filter((cell) => ['td', 'th'].includes(tagOf(cell)))

// GFM tables need a header row and hold only inline text. A table used for
// layout (its cells hold blocks, or there is one column) is unwrapped instead.
function table(node: HTMLElement, context: Context): string[] {
    const rows = rowsOf(node)
        .map(cellsOf)
        .filter((cells) => cells.length)
    const cells = rows.flat()
    const layout =
        rows.every((row) => row.length <= 1) || cells.some((cell) => cell.childNodes.some(isBlock))
    if (!rows.length || layout) return cells.flatMap((cell) => blocks(cell.childNodes, context))

    const width = Math.max(...rows.map((row) => row.length))
    const line = (row: HTMLElement[], plain: boolean) => {
        const texts = row.map((cell) =>
            linesOf(inlineOf(cell, { plain: plain || tagOf(cell) === 'th' }))
                .join('<br>')
                .replace(/\|/g, '\\|'),
        )
        while (texts.length < width) texts.push('')
        return `| ${texts.join(' | ')} |`
    }
    const [header, ...body] = rows
    return [
        [
            line(header!, true),
            `|${' --- |'.repeat(width)}`,
            ...body.map((row) => line(row, false)),
        ].join('\n'),
    ]
}

function block(node: HTMLElement, context: Context): string[] {
    const tag = tagOf(node)
    const heading = tag.match(/^h([1-6])$/)
    if (heading) {
        const text = linesOf(inlineOf(node, { plain: true }))
            .join(' ')
            .replace(/(\s)(#+)$/, '$1\\$2')
        return text ? [`${'#'.repeat(Number(heading[1]))} ${text}`] : []
    }
    // cleanHtml collapsed a <pre>'s whitespace already: listings use it for
    // wrapping prose, not for code.
    if (tag === 'p' || tag === 'pre') return paragraphs(inlineOf(node, context))
    if (tag === 'ul' || tag === 'ol') return list(node, context)
    if (tag === 'dl') return definitions(node, context)
    if (tag === 'table') return table(node, context)
    if (tag === 'blockquote') {
        const inner = blocks(node.childNodes, context).join('\n\n')
        return inner ? [inner.replace(/^/gm, '> ').replace(/^> $/gm, '>')] : []
    }
    // A list item, cell or term outside its parent.
    return blocks(node.childNodes, context)
}

export function htmlToMarkdown(html: string | null): string | null {
    if (!html) return null
    return blocks(parseHtml(html).childNodes, { plain: false }).join('\n\n').trim() || null
}
