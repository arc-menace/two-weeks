// What a range read off a page's text was for. A wrong note is worse than none, so most of this is
// about when to stay quiet. `payFromText` picks the same figure parsePayText does (pay.test.ts).
import { describe, expect, it } from 'vitest'
import { fromDescription } from '../../../src/main/listing/heuristics'
import { payFromText, payLabel, payNotes } from '../../../src/main/listing/payNotes'

const base = (text: string) => payFromText(text)?.items[0]
const notes = (text: string) => base(text)?.notes

describe('the label of a lone range', () => {
    it.each([
        ['a heading over it', 'Ontario Pay Range\n$163,920 — $196,712 USD', 'Ontario Pay Range'],
        ['words before a colon', 'Salary in Denver: $90,000 - $110,000', 'Salary in Denver'],
        [
            'a place in the sentence before it',
            'We care. The pay range for this role in New York is $90,000 - $110,000.',
            'New York',
        ],
        [
            'a place after it',
            'Pay: $90,000 - $110,000 for U.S. residents. Apply!',
            'U.S. residents',
        ],
        ['brackets after it', 'Pay: $90,000 - $110,000 (Bay Area)', 'Bay Area'],
    ])('is %s', (_case, text, expected) => {
        expect(notes(text)).toBe(expected)
    })

    it.each([
        ['only pay words', 'Annual base salary range:\n$90,000 - $110,000 per year'],
        ['a generic sentence', 'The salary range for this role is $90,000 - $110,000.'],
        ['an unrelated line above', 'Full-time\n$90,000 - $110,000'],
        ['other pay after it', 'Pay: $90,000 - $110,000 plus equity in Acme'],
        [
            'a stretch of a sentence',
            'In compliance with the law, the pay range is $90,000 - $110,000.',
        ],
        ['a paragraph', `Salary ${'word '.repeat(30)}\n$90,000 - $110,000`],
    ])('is nothing for %s', (_case, text) => {
        expect(base(text)).toMatchObject({ amountMin: 9_000_000, notes: null })
    })
})

describe('several ranges', () => {
    it('splits a sentence between the ranges in it', () => {
        const text =
            'Pay is $165,000 - $225,000 for CA, WA, NY, NJ and CT, and $146,000 - $206,000 for all other states.'
        expect(notes(text)).toBe(
            'CA, WA, NY, NJ and CT. Other pay ranges in the listing: all other states: $146,000–$206,000',
        )
    })

    it('takes bare headings, which tell the ranges of a list apart', () => {
        expect(notes('California\n$165,000 - $225,000\nEverywhere else\n$146,000 - $206,000')).toBe(
            'California. Other pay ranges in the listing: Everywhere else: $146,000–$206,000',
        )
    })

    it('names the ones before the chosen range too', () => {
        const text = 'Ohio: $80,000 - $90,000\nTexas: $85,000 - $95,000 per year'
        expect(notes(text)).toBe('Texas. Other pay ranges in the listing: Ohio: $80,000–$90,000')
    })

    it('says so without labels when the ranges have none', () => {
        expect(notes('Salary: $165,000 - $225,000\nSalary: $146,000 - $206,000')).toBe(
            'Other pay ranges in the listing: $146,000–$206,000',
        )
    })

    it.each([
        ['the same range again', 'Salary: $90,000 - $110,000\nSalary: $90,000 - $110,000'],
        [
            "another job's pay",
            'Salary: $90,000 - $110,000\nApply now\nSimilar jobs\nAccountant\n$70,000 - $80,000',
        ],
        ['deal sizes', 'Salary: $90,000 - $110,000. Manage deals of $50,000 - $500,000 in ARR.'],
        ['commission', 'Base salary: $90,000 - $110,000. Commission: $20,000 - $40,000.'],
        ['a range that is not pay', 'Budgets of $40 - $60 per seat. Salary: $90 - $110'],
        ['another period', 'Salary: $90,000 - $110,000 per year\nIntern pay: $30 - $40 per hour'],
        [
            'one far down the page',
            `Salary: $90,000 - $110,000\n${'word '.repeat(200)}\nSalary: $50,000 - $60,000`,
        ],
    ])('leaves out %s', (_case, text) => {
        expect(notes(text)).toBeNull()
    })

    it('takes a place before a colon after a range with a pay word', () => {
        expect(notes('Pay in Ohio: $90,000 - $110,000\nTexas: $80,000 - $95,000')).toBe(
            'Pay in Ohio. Other pay ranges in the listing: Texas: $80,000–$95,000',
        )
    })

    it('tells the same figures in another currency apart', () => {
        expect(notes('US pay: $90,000 - $110,000\nCanada pay: CA$90,000 - CA$110,000')).toBe(
            'US pay. Other pay ranges in the listing: Canada pay: CA$90,000–CA$110,000',
        )
    })

    it('stops listing after six', () => {
        const pay = (min: number) => ({
            min,
            max: 99_000,
            currency: 'USD',
            period: 'year' as const,
        })
        const others = Array.from({ length: 9 }, (_, i) => ({ label: null, pay: pay(20_000 + i) }))
        const text = payNotes({ label: null, pay: pay(50_000) }, others)!
        expect(text.match(/\$99,000/g)).toHaveLength(6)
        expect(text.endsWith('; …')).toBe(true)
    })

    it('stays quick on a page dense with ranges', () => {
        const text = Array.from(
            { length: 40_000 },
            (_, i) => `Pay in Ohio: $${90_000 + i} - $${190_000 + i}`,
        ).join('\n')
        const started = performance.now()
        payFromText(text)
        expect(performance.now() - started).toBeLessThan(2500)
    })
})

it('tells blocks apart in markup, and not inline tags', () => {
    const html =
        '<p>About us</p>\nOntario <b>Pay</b> Range\n<p><strong>$163,920</strong> — $196,712 USD</p>'
    const [item] = fromDescription(html).compensation!.items
    expect(item!.notes).toBe('Ontario Pay Range')
})

it('reads a heading as written, without its colon', () => {
    expect(payLabel('  Zone 1  Salary: ')).toBe('Zone 1 Salary')
    expect(payLabel('Annual Salary:')).toBeNull()
    expect(payLabel(null)).toBeNull()
})
