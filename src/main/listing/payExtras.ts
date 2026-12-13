// Everything a listing's prose says about pay besides the base range: bonus,
// equity, benefits, hours. Conservative on purpose: a kind is named only by
// wording that can't mean something else ("RSUs", not "equity", which is as
// often "pay equity"), and a figure joins a kind only when the words between
// them are filler ("15% annual target bonus", "match of up to 4%"). A kind with
// no figure is still worth knowing, so it comes back with no amount.
import type { CompensationCategory, NewCompensation, NewCompensationItem } from '../../models'
import { blankCompensationItem, isValidHoursPerWeek, toHundredths } from '../../shared/compensation'
import { SYMBOL, currencyOfSymbol } from './pay'

type Span = { start: number; end: number }
type Figure = Span &
    (
        | { type: 'money'; min: number; max: number; currency: string }
        | { type: 'percent'; min: number; max: number }
        | { type: 'count'; value: number; unit: 'days' | 'weeks' }
    )
type Hit = Span & { rule: Rule; text: string }

type Rule = {
    kind: string
    category: CompensationCategory
    /** None for health, dental and vision, which COVERAGE finds together. */
    pattern?: RegExp
    fields?: Partial<NewCompensationItem> | ((hit: string) => Partial<NewCompensationItem>)
    /** The item fields a figure gives, or null when it doesn't fit this kind. */
    figure?: (figure: Figure) => Partial<NewCompensationItem> | null
}

const NUM = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?`
const DASH = String.raw`\s*(?:-|–|—|to)\s*`
const MONEY = new RegExp(
    String.raw`(${SYMBOL})\s?(${NUM})\s?([kK](?![a-z]))?(?:${DASH}(?:${SYMBOL})?\s?(${NUM})\s?([kK](?![a-z]))?)?`,
    'gi',
)
const PCT = String.raw`\d{1,3}(?:\.\d+)?`
const PERCENT = new RegExp(
    String.raw`(${PCT})\s?%(?:${DASH}(${PCT})\s?%)?|(${PCT})${DASH}(${PCT})\s?%`,
    'g',
)
// "after 90 days" is a waiting period, and "15-20 days" a range with no one answer.
const COUNT =
    /(?<!\b(?:after|within|first|following)\s+|\d\s*[-–]\s*)\b(\d{1,3})\s+(?:business\s+|working\s+|paid\s+)?(days?|weeks?)\b/gi
const HOURS =
    /\b(?:(\d{1,3})\s*(?:-|–|—|to)\s*)?(\d{1,3})\+?\s*(?:hours|hrs)\s*(?:per|a|\/|each)\s*week\b/gi

const money = (digits: string, k: string | undefined) =>
    Number(digits.replace(/,/g, '')) * (k ? 1000 : 1)

function figures(text: string): Figure[] {
    const found: Figure[] = []
    for (const m of text.matchAll(MONEY)) {
        const low = money(m[2]!, m[3])
        const high = m[4] ? money(m[4], m[5]) : low
        if (!(low > 0) || high < low) continue
        const span = { start: m.index, end: m.index + m[0].length }
        found.push({
            ...span,
            type: 'money',
            min: low,
            max: high,
            currency: currencyOfSymbol(m[1]!)!,
        })
    }
    for (const m of text.matchAll(PERCENT)) {
        const low = Number(m[1] ?? m[3])
        const high = Number(m[2] ?? m[4] ?? low)
        if (!(low > 0) || high < low || high > 100) continue
        found.push({
            start: m.index,
            end: m.index + m[0].length,
            type: 'percent',
            min: low,
            max: high,
        })
    }
    for (const m of text.matchAll(COUNT)) {
        const unit = m[2]!.toLowerCase().startsWith('week') ? 'weeks' : 'days'
        found.push({
            start: m.index,
            end: m.index + m[0].length,
            type: 'count',
            value: Number(m[1]),
            unit,
        })
    }
    return found
}

const basisPoints = (f: { min: number; max: number }) => ({
    percentMin: Math.round(f.min * 100),
    percentMax: Math.round(f.max * 100),
})
const amounts = (f: { min: number; max: number }) => ({
    amountMin: toHundredths(f.min),
    amountMax: toHundredths(f.max),
})
/** A count of days or weeks, if it is no more than `maxDays`. */
const countUpTo = (maxDays: number) => (f: Figure) =>
    f.type === 'count' && f.value * (f.unit === 'weeks' ? 7 : 1) <= maxDays
        ? { quantity: f.value, quantityUnit: f.unit }
        : null

const RETIREMENT = String.raw`(?:401\s?\(?k\)?|403\s?\(?b\)?|retirement|pension)`

const RULES: Rule[] = [
    {
        kind: 'bonus',
        category: 'pay',
        pattern: /(?<!\b(?:sign(?:ing|[- ]?on)|referral|retention)\s+)\bbonus(?:es)?\b/gi,
        fields: { isGuaranteed: false },
        figure: (f) =>
            f.type === 'percent'
                ? { ...basisPoints(f), percentOf: 'base', period: 'year' }
                : f.type === 'money'
                  ? { ...amounts(f), period: 'year' }
                  : null,
    },
    {
        kind: 'signOn',
        category: 'pay',
        pattern: /\bsign(?:ing|[- ]?on)\s+bonus(?:es)?\b/gi,
        figure: (f) => (f.type === 'money' ? { ...amounts(f), period: 'oneTime' } : null),
    },
    {
        kind: 'equity',
        category: 'pay',
        pattern:
            /\b(?:RSUs?|restricted stock(?: units?)?|stock options?|stock grants?|equity (?:grants?|packages?|awards?|compensation|stakes?|refreshers?)|(?:competitive|generous|meaningful|significant) equity)\b/gi,
    },
    {
        // Case-sensitive: "Equal Employment Opportunity Commission" is capitalised.
        kind: 'commission',
        category: 'pay',
        pattern: /\bcommissions?\b|\bOTE\b|\b[Oo]n[- ]target earnings\b/g,
        fields: { isGuaranteed: false },
    },
    {
        kind: 'tips',
        category: 'pay',
        pattern: /(?:\bplus|\+|\band|\bwith)\s+tips\b/gi,
        fields: { isGuaranteed: false },
    },
    {
        kind: 'retirementMatch',
        category: 'pay',
        pattern: new RegExp(
            String.raw`\b${RETIREMENT}[^.;,]{0,40}?\bmatch(?:ing|ed)?\b|\bmatch(?:ing|ed)?\b[^.;,]{0,30}?\b${RETIREMENT}`,
            'gi',
        ),
        figure: (f) =>
            f.type === 'percent' ? { ...basisPoints(f), percentOf: 'base', period: 'year' } : null,
    },
    { kind: 'health', category: 'benefit' },
    { kind: 'dental', category: 'benefit' },
    { kind: 'vision', category: 'benefit' },
    {
        kind: 'pto',
        category: 'benefit',
        pattern:
            /\bunlimited\s+(?:PTO|paid time off|vacation|time off)\b|\b(?:paid time off|PTO|vacation|annual leave)\b/gi,
        fields: (hit) => (/unlimited/i.test(hit) ? { details: { unlimited: true } } : {}),
        figure: countUpTo(60),
    },
    {
        kind: 'sickLeave',
        category: 'benefit',
        pattern: /\b(?:paid\s+)?sick\s+(?:leave|time|days?|pay)\b/gi,
        figure: countUpTo(30),
    },
    {
        kind: 'parentalLeave',
        category: 'benefit',
        pattern:
            /\b(?:paid\s+)?(?:parental|maternity|paternity|family|caregiver|bonding)\s+leave\b/gi,
        figure: countUpTo(365),
    },
    {
        kind: 'hsa',
        category: 'benefit',
        pattern: /\bHSA\b|\bhealth savings accounts?\b/gi,
    },
    {
        kind: 'lifeInsurance',
        category: 'benefit',
        pattern: /\blife insurance\b/gi,
    },
    {
        kind: 'tuition',
        category: 'benefit',
        pattern:
            /\b(?:tuition|education(?:al)?)\s+(?:assistance|reimbursement|support|benefits?)\b/gi,
    },
]

// Health, dental and vision count when listed together ("medical, dental and
// vision") or named as coverage ("vision insurance"), never alone: a lone
// "dental" may be the job, and "vision" the company's.
const COVER = String.raw`(?:health\s?care|health|medical|dental|vision)`
const COVERAGE = new RegExp(
    String.raw`\b${COVER}(?:\s*(?:,|\/|&|\+|\band\b)\s*(?:and\s+)?${COVER})*(?<named>\s+(?:insurance|coverage|benefits?|plans?)\b)?`,
    'gi',
)
const coverageKind = (word: string) =>
    /dental/i.test(word) ? 'dental' : /vision/i.test(word) ? 'vision' : 'health'

function hits(text: string): Hit[] {
    const found: Hit[] = []
    for (const rule of RULES) {
        if (!rule.pattern) continue
        for (const m of text.matchAll(rule.pattern)) {
            found.push({ rule, text: m[0], start: m.index, end: m.index + m[0].length })
        }
    }
    for (const m of text.matchAll(COVERAGE)) {
        const words = m[0].match(new RegExp(COVER, 'gi'))!
        if (words.length < 2 && !m.groups?.named) continue
        for (const word of words) {
            const rule = RULES.find((r) => r.kind === coverageKind(word))!
            found.push({ rule, text: m[0], start: m.index, end: m.index + m[0].length })
        }
    }
    return found.sort((a, b) => a.start - b.start)
}

// Words that may sit between a figure and its kind. Anything else ("and",
// "plus", a comma, a full stop) means the figure is about something else.
const FILLER = new Set(
    (
        'a an the of up to is at in on with for per year yearly annual annually target targeted ' +
        'potential performance discretionary eligible eligibility paid company employer base ' +
        'salary pay as your starting total generous competitive contribution contributions'
    ).split(' '),
)

const MAX_GAP = 40

/** How far apart a figure and a hit are, or null when the words between aren't filler. */
function distance(text: string, figure: Span, hit: Span): number | null {
    const [from, to] =
        figure.end <= hit.start
            ? [figure.end, hit.start]
            : hit.end <= figure.start
              ? [hit.end, figure.start]
              : [0, 0]
    // Measured before slicing, so a far hit costs nothing.
    if (to - from > MAX_GAP) return null
    const gap = text.slice(from, to)
    const words = gap.split(/\s+/).map((w) => w.replace(/^[(:–-]+|[):–-]+$/g, '').toLowerCase())
    return words.every((w) => !w || FILLER.has(w)) ? gap.length : null
}

/** Index of the first hit starting at or after `start`, in hits sorted by start. */
function firstStartingFrom(hits: Hit[], start: number): number {
    let low = 0
    let high = hits.length
    while (low < high) {
        const mid = (low + high) >> 1
        if (hits[mid]!.start < start) low = mid + 1
        else high = mid
    }
    return low
}

function fieldsOf(hit: Hit): Partial<NewCompensationItem> {
    const { fields } = hit.rule
    return typeof fields === 'function' ? fields(hit.text) : (fields ?? {})
}

/** Hours a week, when the text gives one figure rather than a range. */
function hoursPerWeek(text: string): number | null {
    for (const m of text.matchAll(HOURS)) {
        const hours = Number(m[2])
        if (!m[1] && isValidHoursPerWeek(hours)) return hours
    }
    return null
}

/** Null when the text names no extra pay, benefit or hours. */
export function readPayExtras(text: string): NewCompensation | null {
    const found = hits(text)
    const claims = new Map<Hit, { figure: Figure; fields: Partial<NewCompensationItem> }>()
    // A hit ending within MAX_GAP of a figure can start up to this much further back.
    const longestHit = found.reduce((most, hit) => Math.max(most, hit.end - hit.start), 0)

    // Each figure goes to the nearest kind it fits.
    for (const figure of figures(text)) {
        let best: { hit: Hit; gap: number; fields: Partial<NewCompensationItem> } | null = null
        // Only hits within MAX_GAP can fit; scanning just those keeps a pay-dense page linear.
        const from = firstStartingFrom(found, figure.start - MAX_GAP - longestHit)
        for (let i = from; i < found.length && found[i]!.start <= figure.end + MAX_GAP; i++) {
            const hit = found[i]!
            if (claims.has(hit)) continue
            const fields = hit.rule.figure?.(figure)
            if (!fields) continue
            const gap = distance(text, figure, hit)
            if (gap !== null && (!best || gap < best.gap)) best = { hit, gap, fields }
        }
        if (best) claims.set(best.hit, { figure, fields: best.fields })
    }

    // One item per kind: the first mention with a figure, else the first mention.
    const items: NewCompensationItem[] = []
    let currency: string | null = null
    for (const rule of RULES) {
        const mentions = found.filter((h) => h.rule === rule)
        if (!mentions.length) continue
        const hit = mentions.find((h) => claims.has(h)) ?? mentions[0]!
        const claim = claims.get(hit)
        if (claim?.figure.type === 'money') currency ??= claim.figure.currency
        items.push(
            blankCompensationItem(rule.category, rule.kind, {
                ...fieldsOf(hit),
                ...claim?.fields,
            }),
        )
    }

    const hours = hoursPerWeek(text)
    if (!items.length && hours === null) return null
    return {
        currency,
        hoursPerWeek: hours,
        notes: null,
        annualOverrideMin: null,
        annualOverrideMax: null,
        items,
    }
}
