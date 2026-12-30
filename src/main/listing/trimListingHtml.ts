/**
 * Reduces a job listing page to what a reader (or a model) needs: headings,
 * paragraphs, lists, tables and links, with every attribute but `href` gone.
 * Site chrome (scripts, styles, the page header and footer, nav) is dropped,
 * and layout wrappers are unwrapped to their text.
 */
import { HTMLElement, NodeType, parse, TextNode, type Node } from 'node-html-parser'

/** A fetched page, trimmed. Main-only: the renderer gets a ParsedListing. */
export type ListingPage = {
    /** Where the redirects landed. */
    url: string
    title: string | null
    siteName: string | null
    description: string | null
    /** Every JSON-LD block that parsed. */
    structuredData: unknown[]
    /** The body reduced to text-bearing tags, with no attribute but `href`. */
    html: string
}

const DROP = new Set([
    'head',
    'script',
    'style',
    'noscript',
    'template',
    'svg',
    'canvas',
    'iframe',
    'object',
    'embed',
    'video',
    'audio',
    'picture',
    'img',
    'map',
    'input',
    'select',
    'textarea',
    'button',
    'datalist',
    'nav',
])

// Site chrome only at the page level. Inside an article or section the spec
// makes these part of that content, and a listing's <header> there is often
// where the job title is.
const PAGE_CHROME = new Set(['header', 'footer', 'aside'])
const SECTIONING = 'article, aside, main, nav, section'
const CHROME_ROLES = new Set(['banner', 'navigation', 'contentinfo'])

const KEEP = new Set([
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'p',
    'ul',
    'ol',
    'li',
    'a',
    'strong',
    'b',
    'em',
    'i',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
    'dl',
    'dt',
    'dd',
    'blockquote',
    'pre',
])

const INLINE = new Set(['strong', 'b', 'em', 'i'])

// Unwrapped, but kept apart from their neighbours by a line break.
const BLOCK = new Set([
    'div',
    'section',
    'article',
    'main',
    'header',
    'footer',
    'aside',
    'form',
    'fieldset',
    'figure',
    'figcaption',
    'details',
    'summary',
    'address',
    'center',
    'label',
    'body',
])

export const escapeText = (text: string) =>
    text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function isChrome(el: HTMLElement, tag: string): boolean {
    const role = el.getAttribute('role')?.toLowerCase()
    if (role && CHROME_ROLES.has(role)) return true
    return PAGE_CHROME.has(tag) && !el.parentNode?.closest(SECTIONING)
}

/** An absolute http(s) or mailto href, or null for anything not worth keeping. */
function resolveHref(href: string | undefined, base: URL): string | null {
    if (!href || href.startsWith('#')) return null
    try {
        const url = new URL(href, base)
        return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.toString() : null
    } catch {
        return null
    }
}

type Context = { base: URL; heading: HTMLElement | null }

// An application form on the listing page is questions, not listing. A form
// holding the page's <h1> is an old-style wrapper around the whole page.
const isApplicationForm = (el: HTMLElement, { heading }: Context) =>
    heading !== null && heading.closest('form') !== el

// Whitespace is collapsed everywhere, <pre> included: listings use it for
// wrapping, not for code.
function render(node: Node, context: Context): string {
    if (node.nodeType === NodeType.TEXT_NODE) return escapeText(node.text).replace(/\s+/g, ' ')
    if (!(node instanceof HTMLElement)) return '' // comments

    const tag = node.tagName?.toLowerCase() ?? ''
    if (tag === 'br') return '<br>'
    if (DROP.has(tag) || isChrome(node, tag)) return ''
    if (tag === 'form' && isApplicationForm(node, context)) return ''

    const inner = node.childNodes.map((child) => render(child, context)).join('')

    if (tag === 'a') {
        const href = resolveHref(node.getAttribute('href'), context.base)
        if (!href || !inner.trim()) return inner
        return `<a href="${href.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">${inner}</a>`
    }
    if (KEEP.has(tag)) {
        // An empty cell still holds its column; any other empty tag is noise.
        const empty = !inner.replace(/<[^>]*>/g, '').trim()
        // `<strong> </strong>` between two words is the space between them.
        if (empty && tag !== 'td' && tag !== 'th') return INLINE.has(tag) && inner ? ' ' : ''
        return `<${tag}>${inner}</${tag}>`
    }
    if (BLOCK.has(tag)) return `\n${inner}\n`
    return inner
}

export function meta(root: HTMLElement, selector: string): string | null {
    return root.querySelector(selector)?.getAttribute('content')?.trim() || null
}

export function structuredData(root: HTMLElement): unknown[] {
    return root.querySelectorAll('script[type="application/ld+json"]').flatMap((script) => {
        try {
            const parsed: unknown = JSON.parse(script.rawText)
            return Array.isArray(parsed) ? (parsed as unknown[]) : [parsed]
        } catch {
            return []
        }
    })
}

// Table tags, and the raw-text blocks and comments to step over. Each may also run to the end
// unclosed: failing there instead rescans the rest from every opener, minutes on a hostile page.
const TABLE_TAG =
    /<(script|style|noscript)\b[\s\S]*?(?:<\/\1\s*>|$)|<!--[\s\S]*?(?:-->|$)|<(\/?)(table|thead|tbody|tfoot|tr|td|th)\b[^>]*(?:>|$)/gi

/**
 * Writes the end tags HTML lets a table leave out (`<tr><td>a<td>b`), which the
 * parser would otherwise read as each row nested in the cell before it, taking
 * whatever follows the table with it.
 */
export function closeImpliedTableTags(source: string): string {
    // One stack per open table: its open section, row and cell, innermost last.
    const tables: string[][] = []
    return source.replace(TABLE_TAG, (tag, _raw, slash: string, name: string) => {
        if (!name || !tag.endsWith('>')) return tag
        const lower = name.toLowerCase()
        const open = tables.at(-1)
        if (lower === 'table') {
            if (slash) {
                const closing = tables.pop()
                return closing ? closeAll(closing, 0) + tag : tag
            }
            tables.push([])
            return tag
        }
        if (!open) return tag
        const closeFrom = (names: string[]) => {
            const at = open.findIndex((n) => names.includes(n))
            return at === -1 ? '' : closeAll(open, at)
        }
        if (slash) {
            const at = open.lastIndexOf(lower)
            return at === -1 ? '' : closeAll(open, at + 1) + (open.pop(), tag)
        }
        const cell = lower === 'td' || lower === 'th'
        const prefix =
            lower === 'tr'
                ? closeFrom(['tr', 'td', 'th'])
                : cell
                  ? closeFrom(['td', 'th'])
                  : closeFrom(['thead', 'tbody', 'tfoot', 'tr', 'td', 'th'])
        open.push(lower)
        return prefix + tag
    })
}

/** End tags for `open` from `from` inward, popping them. */
function closeAll(open: string[], from: number): string {
    return open
        .splice(from)
        .reverse()
        .map((n) => `</${n}>`)
        .join('')
}

/** Past this, a subtree is read as plain text: render and toMarkdown recurse per level. */
const MAX_DEPTH = 200
const RAW_TEXT = new Set(['script', 'style', 'noscript', 'template'])

/** Replaces every element `MAX_DEPTH` levels down with its text, without recursing. */
function flattenDeep(root: HTMLElement) {
    const stack: [Node, number][] = [[root, 0]]
    while (stack.length) {
        const [node, depth] = stack.pop()!
        if (!(node instanceof HTMLElement)) continue
        if (depth < MAX_DEPTH) {
            for (const child of node.childNodes) stack.push([child, depth + 1])
            continue
        }
        const parent = node.parentNode
        if (parent) parent.exchangeChild(node, new TextNode(rawTextOf(node), parent))
    }
}

function rawTextOf(root: HTMLElement): string {
    const parts: string[] = []
    const stack: Node[] = [root]
    while (stack.length) {
        const node = stack.pop()!
        if (node instanceof TextNode) parts.push(node.rawText)
        else if (node instanceof HTMLElement && !RAW_TEXT.has(node.tagName?.toLowerCase() ?? ''))
            for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]!)
    }
    return parts.join(' ')
}

// Without parseNoneClosedTags an unclosed tag (any truncated page, and plenty of
// whole ones) sends the parser down a quadratic repair that also loses <body>.
// The default raw-text elements include <pre>, whose markup would then render as
// literal tags; it is left out so it parses like any other.
export function parseHtml(source: string) {
    const root = parse(closeImpliedTableTags(source), {
        comment: false,
        parseNoneClosedTags: true,
        blockTextElements: { script: true, noscript: true, style: true },
    })
    flattenDeep(root)
    return root
}

/** An element's content reduced the same way as a whole page's body. */
export function cleanHtml(element: HTMLElement, base: string): string {
    return render(element, { base: new URL(base), heading: element.querySelector('h1') })
        .replace(/[ \t]*\n[\s]*/g, '\n')
        .replace(/ {2,}/g, ' ')
        .trim()
}

/** `url` is where the page was actually served from, for resolving hrefs. Takes
 *  an already parsed root too, so a caller that queried it needn't parse twice. */
export function trimListingHtml(source: string | HTMLElement, url: string): ListingPage {
    const root = typeof source === 'string' ? parseHtml(source) : source
    const html = cleanHtml(root.querySelector('body') ?? root, url)

    return {
        url,
        title:
            meta(root, 'meta[property="og:title"]') ||
            root.querySelector('title')?.text.trim() ||
            null,
        siteName: meta(root, 'meta[property="og:site_name"]'),
        description:
            meta(root, 'meta[property="og:description"]') ?? meta(root, 'meta[name="description"]'),
        structuredData: structuredData(root),
        html,
    }
}
