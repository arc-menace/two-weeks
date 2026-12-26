import type { FunctionalComponent } from 'vue'

/** `Read the <a>guide</a>.` as its plain and tagged parts. */
export function richParts(text: string): { tag?: string; text: string }[] {
    const parts: { tag?: string; text: string }[] = []
    let at = 0
    for (const match of text.matchAll(/<(\w+)>(.*?)<\/\1>/gs)) {
        if (match.index > at) parts.push({ text: text.slice(at, match.index) })
        parts.push({ tag: match[1]!, text: match[2]! })
        at = match.index + match[0].length
    }
    if (at < text.length) parts.push({ text: text.slice(at) })
    return parts
}

/** A catalog sentence with a link or bold text in it, kept whole so a translation can move it. The
 *  slot named after a tag draws what is inside it; `<` stays text anywhere else. */
export const RichText: FunctionalComponent<{ text: string }> = ({ text }, { slots }) =>
    richParts(text).map((part) => (part.tag && slots[part.tag]?.({ text: part.text })) || part.text)
RichText.props = ['text']
