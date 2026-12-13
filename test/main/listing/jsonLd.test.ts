// schema.org JobPosting as boards really write it: wrapped in arrays and @graph,
// with fields that are a string on one site and an object or list on the next.
import { describe, expect, it } from 'vitest'
import { findJobPosting, fromJsonLd } from '../../../src/main/listing/jsonLd'
import { basePackage, type ParsedPay } from '../../../src/main/listing/pay'

const BASE = 'https://jobs.example.com/acme/1'
const posting = (fields: Record<string, unknown> = {}) => ({
    '@type': 'JobPosting',
    title: 'Engineer',
    ...fields,
})

describe('finding the JobPosting', () => {
    it.each([
        ['a top-level block', [posting()]],
        ['an array block', [[{ '@type': 'Organization' }, posting()]]],
        ['an @graph', [{ '@graph': [{ '@type': 'WebPage' }, posting()] }]],
        ['a list of types', [posting({ '@type': ['Thing', 'JobPosting'] })]],
        ['a later block', [{ '@type': 'BreadcrumbList' }, posting()]],
    ])('finds it in %s', (_case, data) => {
        expect(findJobPosting(data)?.title).toBe('Engineer')
    })

    it('reads nothing when there is none', () => {
        expect(fromJsonLd([{ '@type': 'Organization', name: 'Acme' }, 'text', null], BASE)).toEqual(
            {},
        )
    })
})

describe('fields', () => {
    const read = (fields: Record<string, unknown>) => fromJsonLd([posting(fields)], BASE)

    it('cleans the title', () => {
        expect(read({ title: ' Security Engineer, &amp; Cloud ' }).jobTitle).toBe(
            'Security Engineer, & Cloud',
        )
    })

    it('reads the company from an organization or a plain name', () => {
        expect(read({ hiringOrganization: { name: 'Ramp' } }).companyName).toBe('Ramp')
        expect(read({ hiringOrganization: 'Ramp' }).companyName).toBe('Ramp')
    })

    it('cleans the description and resolves its links', () => {
        expect(
            read({ description: '<p class="x">Read <a href="/more">more</a></p>' }).description,
        ).toBe('<p>Read <a href="https://jobs.example.com/more">more</a></p>')
    })

    it('reads the posted date as local midnight', () => {
        expect(read({ datePosted: '2026-04-07' }).datePosted).toEqual(new Date(2026, 3, 7))
    })

    it('maps employment type, including a list', () => {
        expect(read({ employmentType: ['FULL_TIME', 'CONTRACTOR'] })).toMatchObject({
            employmentType: 'fullTime',
            engagementType: 'contract',
        })
    })

    it('reads TELECOMMUTE as remote and leaves anything else unknown', () => {
        expect(read({ jobLocationType: 'TELECOMMUTE' }).workplaceType).toBe('remote')
        expect(read({ jobLocationType: ['TELECOMMUTE'] }).workplaceType).toBe('remote')
        expect(read({}).workplaceType).toBeNull()
    })

    it('reads seniority from a short experienceRequirements', () => {
        expect(read({ experienceRequirements: 'Senior level' }).seniority).toBe('senior')
        expect(read({ experienceRequirements: 'Entry Level' }).seniority).toBe('entry')
        expect(
            read({ experienceRequirements: { '@type': 'Thing', name: 'Director' } }).seniority,
        ).toBe('director')
    })

    it('reads no seniority from a sentence, months of experience or nothing', () => {
        expect(
            read({ experienceRequirements: 'You will partner with senior engineers daily' })
                .seniority,
        ).toBeNull()
        expect(
            read({
                experienceRequirements: {
                    '@type': 'OccupationalExperienceRequirements',
                    monthsOfExperience: 60,
                },
            }).seniority,
        ).toBeNull()
        expect(read({}).seniority).toBeNull()
    })

    it('reads no seniority from occupationalCategory, which names a field', () => {
        expect(read({ occupationalCategory: 'Executive Assistant' }).seniority).toBeNull()
        expect(read({ occupationalCategory: 'Management Occupations' }).seniority).toBeNull()
    })
})

describe('location', () => {
    const location = (jobLocation: unknown) => fromJsonLd([posting({ jobLocation })], BASE).location

    it('joins an address, dropping missing parts', () => {
        expect(
            location({
                '@type': 'Place',
                address: {
                    addressLocality: 'New York City',
                    addressRegion: 'NY',
                    addressCountry: 'USA',
                    postalCode: null,
                },
            }),
        ).toBe('New York City, NY, USA')
    })

    it('reads a country given as an object', () => {
        expect(
            location({
                address: { addressLocality: 'Toronto', addressCountry: { name: 'Canada' } },
            }),
        ).toBe('Toronto, Canada')
    })

    it('reads an address given as text', () => {
        expect(location({ address: 'Remote, US' })).toBe('Remote, US')
    })

    it('joins several places and drops repeats', () => {
        const place = (city: string) => ({ address: { addressLocality: city } })
        expect(location([place('Austin'), place('Denver'), place('Austin')])).toBe('Austin; Denver')
    })

    it('reads null when there is none', () => {
        expect(location(undefined)).toBeNull()
    })
})

describe('pay', () => {
    const pay = (baseSalary: unknown) => fromJsonLd([posting({ baseSalary })], BASE).compensation
    const base = (min: number, max: number, currency: string, period: ParsedPay['period']) =>
        basePackage({ min, max, currency, period })

    it('reads a QuantitativeValue range', () => {
        expect(
            pay({
                '@type': 'MonetaryAmount',
                currency: 'USD',
                value: {
                    '@type': 'QuantitativeValue',
                    minValue: 211400,
                    maxValue: 290600,
                    unitText: 'YEAR',
                },
            }),
        ).toEqual(base(211400, 290600, 'USD', 'year'))
    })

    it('reads a single QuantitativeValue', () => {
        expect(pay({ currency: 'USD', value: { value: 42, unitText: 'HOUR' } })).toEqual(
            base(42, 42, 'USD', 'hour'),
        )
    })

    it('reads a bare number with the unit on the amount', () => {
        expect(pay({ currency: 'GBP', value: 55000, unitText: 'YEAR' })).toEqual(
            base(55000, 55000, 'GBP', 'year'),
        )
    })

    it('reads numbers sent as strings', () => {
        expect(
            pay({
                currency: 'USD',
                value: { minValue: '100000', maxValue: '120000', unitText: 'YEAR' },
            })?.items[0]?.amountMax,
        ).toBe(12_000_000)
    })

    it('reads monthly pay', () => {
        expect(
            pay({ currency: 'USD', value: { minValue: 5000, maxValue: 6000, unitText: 'MONTH' } }),
        ).toEqual(base(5000, 6000, 'USD', 'month'))
    })

    it.each([
        ['one-time pay', { currency: 'USD', value: { value: 5000, unitText: 'one-time' } }],
        ['no value', { currency: 'USD' }],
        ['a plain string', '$100k'],
    ])('reads %s as null', (_case, salary) => {
        expect(pay(salary)).toBeNull()
    })

    it('reads extras from jobBenefits and incentiveCompensation', () => {
        const job = posting({
            baseSalary: { currency: 'USD', value: { value: 150000, unitText: 'YEAR' } },
            jobBenefits: ['<li>Medical, dental and vision insurance</li>', '20 days PTO'],
            incentiveCompensation: 'RSUs and a 15% target bonus',
        })
        expect(fromJsonLd([job], BASE).compensation?.items.map((i) => i.kind)).toEqual([
            'base',
            'bonus',
            'equity',
            'health',
            'dental',
            'vision',
            'pto',
        ])
    })
})
