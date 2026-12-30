// The last-resort layer, read off the trimmed page. Its risk is reading prose as
// a fact, so workplace, employment and posted date only count near the top.
import { describe, expect, it } from 'vitest'
import { fromDescription, fromPage } from '../../../src/main/listing/heuristics'
import { basePackage } from '../../../src/main/listing/pay'
import type { ListingPage } from '../../../src/main/listing/trimListingHtml'

const NOW = new Date(2026, 9, 13, 12)
const page = (html: string, fields: Partial<ListingPage> = {}): ListingPage => ({
    url: 'https://jobs.example.com/1',
    title: null,
    siteName: null,
    description: null,
    structuredData: [],
    html,
    ...fields,
})
const filler = `<p>${'Lorem ipsum dolor sit amet. '.repeat(80)}</p>`

describe('title and company', () => {
    it('takes the title from the first h1', () => {
        expect(fromPage(page('<h1>Senior  Engineer</h1><h1>Other</h1>'), NOW).jobTitle).toBe(
            'Senior Engineer',
        )
    })

    it('reads a heading holding inline tags and entities as its text', () => {
        expect(fromPage(page('<h1>Senior <b>R&amp;D</b><br>Engineer</h1>'), NOW).jobTitle).toBe(
            'Senior R&D Engineer',
        )
    })

    it("falls back to the page's title", () => {
        expect(fromPage(page('<p>Body</p>', { title: 'Engineer | Acme' }), NOW).jobTitle).toBe(
            'Engineer | Acme',
        )
    })

    it('takes the company from the site name', () => {
        expect(fromPage(page('', { siteName: 'Acme' }), NOW).companyName).toBe('Acme')
    })

    it('uses the trimmed page as the description', () => {
        expect(fromPage(page('<p>Body</p>'), NOW).description).toBe('<p>Body</p>')
        expect(fromPage(page(''), NOW).description).toBeNull()
    })
})

describe('the top of the page', () => {
    it('reads workplace and employment type', () => {
        const listing = fromPage(page('<h1>Engineer</h1><p>Remote</p><p>Full-time</p>'), NOW)
        expect(listing).toMatchObject({ workplaceType: 'remote', employmentType: 'fullTime' })
    })

    it.each([
        ['Remote Eligible No', null],
        ['Remote Eligible Yes', 'remote'],
        ['Remote: No experience needed', 'remote'],
    ])('reads the workplace of "%s"', (text, workplaceType) => {
        expect(fromPage(page(`<p>${text}</p>`), NOW).workplaceType).toBe(workplaceType)
    })

    it('keeps words in neighbouring tags apart', () => {
        expect(fromPage(page('<p>Hybrid</p><p>Contract</p>'), NOW)).toMatchObject({
            workplaceType: 'hybrid',
            engagementType: 'contract',
        })
    })

    it('ignores the same words further down', () => {
        const listing = fromPage(page(`<h1>Engineer</h1>${filler}<p>Remote, full-time</p>`), NOW)
        expect(listing).toMatchObject({ workplaceType: null, employmentType: null })
    })

    it('reads a relative posted date', () => {
        expect(fromPage(page('<p>Posted 2 days ago</p>'), NOW).datePosted).toEqual(
            new Date(2026, 9, 11),
        )
    })

    it('reads an absolute posted date', () => {
        expect(fromPage(page('<p>Posted: October 1, 2026</p>'), NOW).datePosted).toEqual(
            new Date(2026, 9, 1),
        )
    })
})

describe('anywhere in the prose', () => {
    it('reads pay', () => {
        expect(fromPage(page(`${filler}<p>Pay: $90,000 - $110,000</p>`), NOW).compensation).toEqual(
            basePackage({ min: 90000, max: 110000, currency: 'USD', period: 'year' }),
        )
    })

    it('reads extras beside the base pay', () => {
        const html = `${filler}<p>Pay: $90,000 - $110,000 plus a 10% annual bonus.</p>`
        expect(fromPage(page(html), NOW).compensation?.items).toEqual([
            expect.objectContaining({ kind: 'base', amountMin: 9_000_000 }),
            expect.objectContaining({ kind: 'bonus', percentMin: 1000, isGuaranteed: false }),
        ])
    })

    it('reads onsite days, which make the job hybrid', () => {
        expect(fromPage(page(`${filler}<p>3 days a week in the office.</p>`), NOW)).toMatchObject({
            onsiteDaysPerWeek: 3,
            workplaceType: 'hybrid',
        })
    })

    it('calls five onsite days onsite, not hybrid', () => {
        expect(fromPage(page('<p>5 days a week in the office.</p>'), NOW)).toMatchObject({
            onsiteDaysPerWeek: 5,
            workplaceType: 'onsite',
        })
    })

    it('lets a stated workplace win over one implied by onsite days', () => {
        const html = '<p>On-site</p><p>Hybrid flexibility: 2 days a week in the office.</p>'
        expect(fromPage(page(html), NOW).workplaceType).toBe('onsite')
    })
})

describe('travel', () => {
    it('reads travel anywhere in the prose', () => {
        expect(fromPage(page(`${filler}<p>Up to 25% travel.</p>`), NOW).travelPercent).toBe(25)
    })

    it('reads no seniority from the prose', () => {
        const html = '<h1>Software Engineer</h1><p>You will work with senior engineers.</p>'
        expect(fromPage(page(html), NOW).seniority).toBeUndefined()
    })
})

describe('fromDescription', () => {
    it('reads pay and onsite days from a description', () => {
        expect(
            fromDescription(
                '<p>Base: 92,000 USD - 143,750 USD.</p><p>2 days per week on-site.</p>',
            ),
        ).toEqual({
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 2,
            travelPercent: null,
            compensation: basePackage({ min: 92000, max: 143750, currency: 'USD', period: 'year' }),
        })
    })

    it('reads nothing without one', () => {
        expect(fromDescription(null)).toEqual({})
    })
})
