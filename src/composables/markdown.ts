// Markdown -> sanitized HTML. The source is user text today and may be AI
// output later, so nothing marked produces reaches the DOM unsanitized.
import DOMPurify from 'dompurify'
import { marked } from 'marked'

// A link must never navigate the app's own window away from itself.
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
        node.setAttribute('target', '_blank')
        node.setAttribute('rel', 'noopener noreferrer')
    }
    // The only input marked emits is a GFM task-list box. Any input is made one.
    if (node.tagName === 'INPUT') {
        node.setAttribute('type', 'checkbox')
        node.setAttribute('disabled', '')
    }
})

// No script runs without these, but a form, a style or the app's own CSS
// classes and ids could still dress rendered text up as part of the app.
const FORBID_TAGS = ['form', 'button', 'textarea', 'select', 'option', 'style']
const FORBID_ATTR = ['style', 'class', 'id']

// Pasted or AI-written lists often use a typographic bullet, which markdown
// leaves as text.
const TYPOGRAPHIC_BULLET = /^(\s*)[•‣◦▪·]\s*/gm

// A page visit renders the same journal text again, so the last results are kept, oldest out first.
export const MEMO_ENTRIES = 500
export const MEMO_SOURCE_LENGTH = 4000
const memo = new Map<string, string>()

/** `remember: false` is for text still changing (a streaming reply), which would push out text that returns. */
export function renderMarkdown(source: string, remember = true): string {
    const known = memo.get(source)
    if (known !== undefined) return known
    const parsed = marked.parse(source.replace(TYPOGRAPHIC_BULLET, '$1- '), {
        async: false,
        gfm: true,
        breaks: true,
    })
    const html = DOMPurify.sanitize(parsed, { FORBID_TAGS, FORBID_ATTR })
    if (remember && source.length <= MEMO_SOURCE_LENGTH) {
        if (memo.size >= MEMO_ENTRIES) memo.delete(memo.keys().next().value ?? '')
        memo.set(source, html)
    }
    return html
}
