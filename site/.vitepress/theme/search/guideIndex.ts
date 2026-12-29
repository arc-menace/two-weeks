// Searching the guide. The build fills the index with this file's options and the browser reads it
// back with the same ones. Loaded when a visitor opens the search, never with the page.
import MiniSearch, { type Options } from 'minisearch'

/** One heading and the text under it, up to the next heading. */
export interface GuideSection {
    /** The section's address, which is its id in the index. */
    id: string
    /** The section's own heading, or the page's title for the text above the first one. */
    heading: string
    /** The headings it sits under, the page's title first. Empty for the page's opening. */
    parents: string[]
    text: string
}

export interface TextPart {
    text: string
    /** Whether the part is one of the words searched for. */
    hit: boolean
}

export interface GuideResult {
    link: string
    heading: TextPart[]
    parents: string[]
    excerpt: TextPart[]
}

const RESULT_LIMIT = 12
const EXCERPT_WORDS = 28
const EXCERPT_LEAD = 5

const WORD = /[\p{L}\p{M}\p{N}]+/gu

/** A word as it is compared: a search typed without accents still finds the accented word. */
const fold = (word: string) => word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const wordsOf = (text: string): string[] => text.match(WORD) ?? []

const OPTIONS: Options<GuideSection> = {
    fields: ['heading', 'parents', 'text'],
    storeFields: ['heading', 'parents', 'text'],
    tokenize: wordsOf,
    processTerm: fold,
    searchOptions: {
        boost: { heading: 4, parents: 2 },
        // The last word may be half typed. Before it, "I" would find every "is" and "install".
        prefix: (term, at, terms) => at === terms.length - 1 || term.length > 2,
        // A typo is forgiven only in a word long enough not to become another one.
        fuzzy: (term) => (term.length > 4 ? 0.2 : false),
    },
}

export type GuideIndex = MiniSearch<GuideSection>

export function createGuideIndex(sections: GuideSection[]): GuideIndex {
    const index = new MiniSearch(OPTIONS)
    index.addAll(sections)
    return index
}

export const readGuideIndex = (json: string): GuideIndex => MiniSearch.loadJSON(json, OPTIONS)

/** Where `phrase` starts among `words`, both folded, or -1. Its last word may be half typed. */
function phraseAt(words: string[], phrase: string[]): number {
    const last = phrase.length - 1
    return words.findIndex((_, at) =>
        phrase.every((word, i) =>
            i === last ? words[at + i]?.startsWith(word) : words[at + i] === word,
        ),
    )
}

export function searchGuide(index: GuideIndex, query: string): GuideResult[] {
    const phrase = wordsOf(query).map(fold)
    if (!phrase.length) return []
    // Every word first; a question typed in full ("how do I …") rarely has them all in one section.
    const every = index.search(query, { combineWith: 'AND' })
    const found = every.length ? every : index.search(query)

    const hasPhrase = (text: string) => phraseAt(wordsOf(text).map(fold), phrase) !== -1
    const matches = found.map((result) => {
        const { id, heading, parents, text } = result as unknown as GuideSection
        return {
            section: { id, heading, parents, text },
            terms: new Set(result.terms),
            // Someone who typed a piece of a page's text as it stands wants that section, however
            // often the same words turn up elsewhere.
            exact: hasPhrase(heading) || hasPhrase(text),
        }
    })
    return [...matches.filter((m) => m.exact), ...matches.filter((m) => !m.exact)]
        .slice(0, RESULT_LIMIT)
        .map(({ section, terms }) => ({
            link: section.id,
            heading: markHits(section.heading, terms),
            parents: section.parents,
            excerpt: excerptOf(section.text, terms, phrase),
        }))
}

function markHits(text: string, terms: Set<string>): TextPart[] {
    const parts: TextPart[] = []
    let end = 0
    for (const { 0: word, index } of text.matchAll(WORD)) {
        if (!terms.has(fold(word))) continue
        if (index > end) parts.push({ text: text.slice(end, index), hit: false })
        parts.push({ text: word, hit: true })
        end = index + word.length
    }
    if (end < text.length) parts.push({ text: text.slice(end), hit: false })
    return parts
}

/** The stretch of a section that shows why it was found: around the phrase as typed, else where the
 *  most different words of the search sit together, else its start. */
function excerptOf(text: string, terms: Set<string>, phrase: string[]): TextPart[] {
    const words = [...text.matchAll(WORD)]
    const folded = words.map(({ 0: word }) => fold(word))
    let at = phraseAt(folded, phrase)
    if (at === -1) {
        let most = 0
        folded.forEach((word, start) => {
            if (!terms.has(word)) return
            const near = folded.slice(start, start + EXCERPT_WORDS - EXCERPT_LEAD)
            const count = new Set(near.filter((w) => terms.has(w))).size
            if (count > most) [most, at] = [count, start]
        })
    }
    const first = Math.max(0, at - EXCERPT_LEAD)
    const next = words[first + EXCERPT_WORDS]
    const from = first === 0 ? 0 : words[first]!.index
    const cut = text.slice(from, next?.index).trimEnd()
    return markHits(`${from > 0 ? '… ' : ''}${cut}${next ? ' …' : ''}`, terms)
}
