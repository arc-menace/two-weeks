// What a pay range was for, kept as the base pay's notes: the heading or words beside the range
// ("Ontario Pay Range", "for Level 3") and the listing's other ranges. Nothing decides which
// range is the reader's; the notes only show what the saved one was for.
import { t } from '../../i18n'
import type { NewCompensation } from '../../models'
import { formatMoneyRange, toHundredths } from '../../shared/compensation'
import { basePackage, bestFigure, CODE, payFigures, type ParsedPay, type PayFigure } from './pay'

type LabelledPay = { label: string | null; pay: ParsedPay }
/** Words around the range, or the line above it: a heading about pay, or any other line of the page. */
type Label = { text: string | null; from: 'words' | 'payHeading' | 'bareLine' }

const MAX_LABEL = 120
// Regional ranges sit together; one further off is likelier another job's on the same page.
const MAX_GAP = 600
const MAX_OTHERS = 6

// A label of only these says nothing the amount doesn't: "Annual Salary", "for this role".
const GENERIC = new Set(
    `a an the of is are be will for in this that our your we what and or to on at with from between per plus
    annual annually yearly year hourly hour hours weekly week monthly month daily day base pay salary salaries
    wage wages rate rates range ranges band scale compensation compensations total cash target earnings ote
    bonus equity benefits package gross expected estimated anticipated approximate starting typical competitive
    hiring new hire hires role position job opportunity offer offers transparency information details following
    below listed full time right candidate candidates addition depending dependent based experience skills
    qualifications location locations those these doe negotiable currently`.split(/\s+/),
)
const CURRENCY = new RegExp(`^${CODE}$`, 'i')
const isGeneric = (word: string) =>
    GENERIC.has(word.toLowerCase()) || CURRENCY.test(word) || /^\d+$/.test(word)

const PAY_WORD = /\b(?:salary|salaries|pay|compensation|wages?|base|rate|range)\b/i
// Without "range", "rate" and "base", which a deal size or a discount has too.
const PAY_WORD_STRICT = /\b(?:salary|salaries|pay|compensation|wages?)\b/i
// "U.S. " ends no sentence.
const SENTENCE_END = /;|(?<!\b[A-Z])\.(?=\s|$)/g
/** Between two ranges on one line, a ", and" parts them too. */
const CLAUSE_END = new RegExp(
    String.raw`${SENTENCE_END.source}|,\s+(?:and|or|while|whereas)\b`,
    'g',
)

/** A heading without its colon, or null when it only says that this is pay. */
export function payLabel(value: string | null | undefined): string | null {
    const label = (value ?? '')
        .replace(/\s+/g, ' ')
        .replace(/^[\s,;:.•*–—-]+/, '')
        .replace(/^(?:and|or|while|whereas)\s+/i, '')
        .replace(/[\s,;:–—-]+$/, '')
        .replace(/\s+(?:and|or|while|whereas)$/i, '')
    if (label.length > MAX_LABEL) return null
    const words = label.match(/[\p{L}\d]+/gu) ?? []
    return words.every(isGeneric) ? null : label
}

/** What follows the last `end` in the text, or all of it. */
function afterLast(text: string, end: RegExp): string {
    const last = [...text.matchAll(end)].at(-1)
    return last ? text.slice(last.index + last[0].length) : text
}

/** A label from inside a sentence, where one with a pay word is a stretch of the sentence, not a place. */
function phraseLabel(text: string | undefined): string | null {
    const place = text?.replace(/^(?:this|the)\s+(?:role|position|job)\s+(?:in|for|across)\s+/i, '')
    return place && !PAY_WORD.test(place) ? payLabel(place) : null
}

/** "Ontario pay range: $X" or "The range for Ontario is $X". */
function labelBefore(text: string): string | null {
    if (/[:–—-]\s*$/.test(text)) return payLabel(text)
    const named =
        /\b(?:for|in)\s+(.+?)\s+(?:is|are|will be|ranges?)(?:\s+(?:from|between|currently))*\s*$/i
    return phraseLabel(text.match(named)?.[1])
}

/** "$X for Ontario" or "$X (Ontario)". */
function labelAfter(text: string): string | null {
    const match = text.match(/^\s*(?:\(([^)]+)\)|(?:for|in)\s+(.+))/i)
    return phraseLabel(match?.[1] ?? match?.[2])
}

function labelOf(text: string, figures: PayFigure[], i: number): Label {
    const { start, end } = figures[i]!
    const previousEnd = figures[i - 1]?.end ?? 0
    const nextStart = figures[i + 1]?.start ?? text.length
    // Bounded, since a page can hold thousands of figures on one line.
    const from = Math.max(previousEnd, start - 2 * MAX_LABEL)
    const above = text.slice(from, start).split('\n')
    const line = above.pop()!
    const sharesLine = i > 0 && !above.length && from === previousEnd
    const before = labelBefore(afterLast(line, sharesLine ? CLAUSE_END : SENTENCE_END))
    if (before) return { text: before, from: 'words' }

    const [rest, ...below] = text.slice(end, Math.min(nextStart, end + 2 * MAX_LABEL)).split('\n')
    const nextSharesLine = !below.length && end + rest!.length === nextStart
    const after = labelAfter(rest!.split(nextSharesLine ? CLAUSE_END : SENTENCE_END)[0]!)
    if (after) return { text: after, from: 'words' }

    // The first of `above` may be cut short, or be the end of the previous range's line.
    const heading = !line.trim() && (above.length > 1 || from === 0) ? above.at(-1) : undefined
    return {
        text: payLabel(heading),
        from: PAY_WORD.test(heading ?? '') ? 'payHeading' : 'bareLine',
    }
}

const payKey = ({ min, max, currency }: ParsedPay) => `${min} ${max} ${currency}`

/** What the saved range was for and which others of its period the listing gives, or null for neither. */
export function payNotes(chosen: LabelledPay, others: LabelledPay[]): string | null {
    const seen = new Set([payKey(chosen.pay)])
    const distinct = others.filter(({ pay }) => {
        if (pay.period !== chosen.pay.period || seen.has(payKey(pay))) return false
        seen.add(payKey(pay))
        return true
    })
    if (!distinct.length) return chosen.label
    const texts = distinct.slice(0, MAX_OTHERS).map(({ label, pay }) => {
        const range = formatMoneyRange(
            { min: toHundredths(pay.min ?? pay.max), max: toHundredths(pay.max) },
            pay.currency,
        )
        return label ? t('main.listing.payNotes.labelled', { label, range }) : range
    })
    if (distinct.length > MAX_OTHERS) texts.push('…')
    // Not formatList: a label has commas of its own ("CA, WA and NY").
    const ranges = texts.join('; ')
    return chosen.label
        ? t('main.listing.payNotes.labelAndOthers', { label: chosen.label, ranges })
        : t('main.listing.payNotes.others', { ranges })
}

const NOT_BASE_PAY =
    /\b(?:commissions?|bonus(?:es)?|ote|on-target|revenue|quota|budgets?|deals?|arr)\b/i

/** Whether a range near a pay range is pay too, and not a deal size or another job's pay. `between`
 *  is the text from one to the other. */
function isAlsoPay(label: Label, between: string, lineStart: string): boolean {
    if (NOT_BASE_PAY.test(label.text ?? '') || NOT_BASE_PAY.test(lineStart)) return false
    if (label.from === 'payHeading' || PAY_WORD_STRICT.test(lineStart)) return true
    // One sentence gives both: "$X for Ohio, and $Y for Texas".
    if (!between.includes('\n') && between.split(SENTENCE_END).length === 1) return true
    if (!label.text) return false
    // A bare line counts only as the whole gap, as in a list of places and their ranges.
    if (label.from === 'bareLine') return between.trim().split('\n').length === 1
    return /:\s*$/.test(lineStart) || !lineStart.trim()
}

/** The figure `parsePayText` picks, as base pay with its notes. Each line of `text` is a block of
 *  the page, so a heading can be told from the prose around it. */
export function payFromText(text: string): NewCompensation | null {
    const figures = payFigures(text)
    const best = bestFigure(figures)
    if (!best) return null

    const at = figures.indexOf(best)
    const others: LabelledPay[] = []
    let inList = false
    for (const step of [-1, 1]) {
        let last = best
        for (let i = at + step; figures[i]; i += step) {
            const figure = figures[i]!
            const [first, second] = step < 0 ? [figure, last] : [last, figure]
            if (second.start - first.end > MAX_GAP) break
            if (!figure.isRange || figure.pay.period !== best.pay.period) continue
            const label = labelOf(text, figures, i)
            const between = text.slice(first.end, second.start)
            const lineStart = text
                .slice(Math.max(figures[i - 1]?.end ?? 0, figure.start - MAX_LABEL), figure.start)
                .split('\n')
                .at(-1)!
            if (!isAlsoPay(label, between, lineStart)) continue
            inList ||= label.from === 'bareLine' && label.text !== null
            others.push({ label: label.text, pay: figure.pay })
            last = figure
        }
        // Walked backwards from the chosen range, so put back in the page's order.
        if (step < 0) others.reverse()
    }
    const label = labelOf(text, figures, at)
    return basePackage(
        best.pay,
        payNotes(
            { label: label.from === 'bareLine' && !inList ? null : label.text, pay: best.pay },
            others,
        ),
    )
}
