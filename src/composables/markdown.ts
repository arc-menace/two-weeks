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

export function renderMarkdown(source: string): string {
    const html = marked.parse(source.replace(TYPOGRAPHIC_BULLET, '$1- '), {
        async: false,
        gfm: true,
        breaks: true,
    })
    return DOMPurify.sanitize(html, { FORBID_TAGS, FORBID_ATTR })
}
