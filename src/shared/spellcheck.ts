// Which words in a markdown document get spell checked (sc-274). The checking
// itself is Electron's spellchecker, reached through preload's `window.spellcheck`.
import { frontMatterLines } from './documents'

/** What preload exposes on `window.spellcheck`. Both calls are synchronous. */
export type SpellcheckBridge = {
    /** The words the dictionary doesn't know. */
    misspelled(words: string[]): string[]
    suggestions(word: string): string[]
}

/** Monaco positions: 1-based, `endColumn` exclusive. */
export type CheckedWord = { word: string; line: number; column: number; endColumn: number }

const FENCE = /^ {0,3}(`{3,}|~{3,})/

// Blanked out before words are found, so columns stay put.
const NOT_PROSE = [
    /(`+)[^`]*?\1/g, // inline code
    /\]\([^)]*\)/g, // link targets
    /<[^>\s]+[^>]*>/g, // autolinks and html tags
    /\b(?:https?:\/\/|www\.)\S+/gi,
    /\S+@\S+\.\S+/g,
    /\{[^}]*\}/g, // pandoc attributes: {.underline}
    /\\[a-z]+/gi, // \newpage
    /&#?\w+;/g,
]

const WORD = /[\p{L}\p{N}_]+(?:['’][\p{L}\p{N}_]+)*/gu

/** Skips acronyms and names like "TypeScript", and anything with a digit. */
function checkable(word: string) {
    return word.length > 1 && !/[\p{N}_]/u.test(word) && !/\p{Lu}/u.test(word.slice(1))
}

/** The prose words in `content`, skipping front matter, code, urls and markup. */
export function wordsToCheck(content: string): CheckedWord[] {
    const lines = content.split(/\r?\n/)
    const skipTo = frontMatterLines(content)?.end ?? 0
    const words: CheckedWord[] = []
    let fence: string | null = null

    lines.forEach((text, index) => {
        const line = index + 1
        if (line <= skipTo) return
        const marker = FENCE.exec(text)?.[1]
        if (fence) {
            if (marker && marker[0] === fence[0] && marker.length >= fence.length) fence = null
            return
        }
        if (marker) {
            fence = marker
            return
        }
        const prose = NOT_PROSE.reduce(
            (t, pattern) => t.replace(pattern, (m) => ' '.repeat(m.length)),
            text,
        )
        for (const match of prose.matchAll(WORD)) {
            if (!checkable(match[0])) continue
            const column = match.index + 1
            words.push({ word: match[0], line, column, endColumn: column + match[0].length })
        }
    })
    return words
}
