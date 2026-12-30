import { describe, expect, it } from 'vitest'
import {
    cellDate,
    cellPay,
    cellTravel,
    cellUrl,
    readImportRow,
} from '../../../src/main/import/rows'
import { tm } from '../../../src/i18n'
import { urlKey } from '../../../src/shared/externalLink'
import { autoMapHeaders } from '../../../src/shared/applicationImport'

describe('autoMapHeaders', () => {
    it('maps the export headers and common aliases, ignoring case and punctuation', () => {
        expect(autoMapHeaders(['Job_Title ', 'EMPLOYER', 'Salary Range', 'Stage'])).toEqual({
            jobTitle: 0,
            company: 1,
            pay: 2,
            status: 3,
        })
    })

    it('leaves unknown headers unmapped', () => {
        expect(autoMapHeaders(['Recruiter', 'Title'])).toEqual({ jobTitle: 1 })
    })

    it('gives a field the first column that names it, and each column one field', () => {
        expect(autoMapHeaders(['Role', 'Title'])).toEqual({ jobTitle: 0 })
    })
})

describe('cellDate', () => {
    it('reads a date cell as local midnight of its day', () => {
        expect(cellDate(new Date(2026, 4, 3, 15, 30))).toEqual(new Date(2026, 4, 3))
    })

    it('reads text dates', () => {
        expect(cellDate('2026-05-03')).toEqual(new Date(2026, 4, 3))
        expect(cellDate('May 3, 2026')).toEqual(new Date(2026, 4, 3))
    })

    it('tells a blank cell from one that is not a date', () => {
        expect(cellDate(null)).toBeNull()
        expect(cellDate('  ')).toBeNull()
        expect(cellDate('soon')).toBeUndefined()
        expect(cellDate(45000)).toBeUndefined()
    })
})

describe('cellPay', () => {
    it('accepts a bare number, guessing the period from its size', () => {
        expect(cellPay(120000)).toEqual({
            min: 120000,
            max: 120000,
            currency: null,
            period: 'year',
        })
        expect(cellPay('45')).toEqual({ min: 45, max: 45, currency: null, period: 'hour' })
    })

    it('reads ranges and k without a currency', () => {
        expect(cellPay('120k-150k')).toEqual({
            min: 120000,
            max: 150000,
            currency: null,
            period: 'year',
        })
    })

    it('reads text with a symbol or code, including a lone figure', () => {
        expect(cellPay('$120,000 - $150,000')).toMatchObject({ currency: 'USD', period: 'year' })
        expect(cellPay('£45/hr')).toEqual({ min: 45, max: 45, currency: 'GBP', period: 'hour' })
        expect(cellPay('$120,000')).toEqual({
            min: 120000,
            max: 120000,
            currency: 'USD',
            period: 'year',
        })
        expect(cellPay('92,000 EUR')).toMatchObject({ min: 92000, currency: 'EUR' })
    })

    it('tells a blank cell from one that is not pay', () => {
        expect(cellPay(null)).toBeNull()
        expect(cellPay('competitive')).toBeUndefined()
        expect(cellPay(3)).toBeUndefined()
    })
})

describe('cellTravel', () => {
    it('reads a percent, a bare number and "up to"', () => {
        expect(cellTravel('25%')).toBe(25)
        expect(cellTravel('25')).toBe(25)
        expect(cellTravel('up to 25%')).toBe(25)
        expect(cellTravel('25 %')).toBe(25)
        expect(cellTravel('25 percent')).toBe(25)
        expect(cellTravel('0%')).toBe(0)
        expect(cellTravel('Up to 25% domestic travel')).toBe(25)
        expect(cellTravel('Up to 25%.')).toBe(25)
        expect(cellTravel('20% (domestic)')).toBe(20)
        expect(cellTravel('10% or less')).toBe(10)
        expect(cellTravel('Less than 10%')).toBe(10)
    })

    it('takes the upper bound of a range', () => {
        expect(cellTravel('10-20%')).toBe(20)
        expect(cellTravel('10% to 20%')).toBe(20)
    })

    it('reads "none" and "no travel" as 0', () => {
        expect(cellTravel('none')).toBe(0)
        expect(cellTravel('No travel')).toBe(0)
        expect(cellTravel(false)).toBe(0)
        expect(cellTravel(true)).toBeUndefined()
    })

    it('reads a fraction with no % as a share, so 0.25 is 25', () => {
        expect(cellTravel(0.25)).toBe(25)
        expect(cellTravel('0.25')).toBe(25)
        expect(cellTravel(40)).toBe(40)
    })

    it('tells a blank cell from an unreadable or out-of-range one', () => {
        expect(cellTravel(null)).toBeNull()
        expect(cellTravel(' ')).toBeNull()
        expect(cellTravel('N/A')).toBeNull()
        expect(cellTravel('n.a.')).toBeNull()
        expect(cellTravel('—')).toBeNull()
        expect(cellTravel('150%')).toBeUndefined()
        expect(cellTravel(150)).toBeUndefined()
        expect(cellTravel(-0.2)).toBeUndefined()
        expect(cellTravel('sometimes')).toBeUndefined()
    })
})

describe('urls', () => {
    it('adds a missing scheme and refuses what is not a web address', () => {
        expect(cellUrl('acme.example/jobs/1')).toBe('https://acme.example/jobs/1')
        expect(cellUrl('javascript:alert(1)')).toBeUndefined()
        expect(cellUrl('not a link')).toBeUndefined()
    })

    it('matches links that differ only in host case, a trailing slash or utm params', () => {
        expect(urlKey('https://ACME.example/jobs/1/?utm_source=x&id=2')).toBe(
            urlKey('https://acme.example/jobs/1?id=2'),
        )
        expect(urlKey('https://acme.example/jobs/1?id=2')).not.toBe(
            urlKey('https://acme.example/jobs/1?id=3'),
        )
    })
})

describe('readImportRow', () => {
    // Errors and warnings as the review table shows them
    const readShown = (...args: Parameters<typeof readImportRow>) => {
        const row = readImportRow(...args)
        return { ...row, errors: row.errors.map(tm), warnings: row.warnings.map(tm) }
    }

    const mapping = { jobTitle: 0, dateApplied: 1, pay: 2, employmentType: 3, workplaceType: 4 }

    it('flags a row with no title as an error and unreadable values as warnings', () => {
        const row = readShown({ row: 7, cells: [null, 'someday', 'lots', null, null] }, mapping)
        expect(row.errors).toEqual(['No job title'])
        expect(row.warnings).toEqual(["Date applied isn't a date", "Pay couldn't be read"])
        expect(row.dateApplied).toBeNull()
        expect(row.pay).toBeNull()
    })

    it('keeps a row applied, undated and with a warning, when its date is after today', () => {
        const now = new Date()
        const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
        const read = (date: Date | null) =>
            readShown({ row: 2, cells: ['Engineer', date, null, null, null] }, mapping)
        expect(read(tomorrow)).toMatchObject({
            errors: [],
            warnings: ['Date applied is in the future'],
            dateApplied: null,
            applied: true,
        })
        expect(read(today)).toMatchObject({ warnings: [], dateApplied: today, applied: true })
        expect(read(null)).toMatchObject({ dateApplied: null, applied: false })
    })

    it('maps a known seniority label and keeps an unknown one as written', () => {
        const read = (cells: (string | null)[]) =>
            readShown({ row: 2, cells }, { jobTitle: 0, seniority: 1, travelPercent: 2 })
        expect(read(['Engineer', 'Entry level', 'often'])).toMatchObject({
            seniority: 'entry',
            travelPercent: null,
            warnings: ["Travel couldn't be read"],
        })
        expect(read(['Engineer', 'Staff', null]).seniority).toBe('staff')
        expect(read(['Engineer', 'Band 4', null]).seniority).toBe('Band 4')
        expect(read(['Engineer', null, null])).toMatchObject({
            seniority: null,
            travelPercent: null,
        })
        expect(read(['Engineer', 'N/A', null]).seniority).toBeNull()
    })

    // covers APPS-IMP-35
    it("reads an origin by the export's name or the field's own, and keeps other text", () => {
        const read = (origin: string | null) =>
            readShown({ row: 2, cells: ['Engineer', origin] }, { jobTitle: 0, origin: 1 }).origin
        expect(read('Cold email sent')).toBe('coldEmailSent')
        expect(read('cold email you sent')).toBe('coldEmailSent')
        expect(read(' RECRUITER ')).toBe('recruiter')
        expect(read('A friend')).toBe('A friend')
        expect(read(null)).toBeNull()
    })

    it('maps employment and workplace text to the app values', () => {
        const row = readShown(
            { row: 2, cells: ['Engineer', null, null, 'Full-time contract', 'Remote (US)'] },
            mapping,
        )
        expect(row).toMatchObject({
            employmentType: 'fullTime',
            engagementType: 'contract',
            workplaceType: 'remote',
            errors: [],
            warnings: [],
        })
    })
})
