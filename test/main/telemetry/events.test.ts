import { describe, expect, it } from 'vitest'
import {
    bucket,
    listingBoard,
    PROVIDER,
    scrubProps,
    USAGE_EVENTS,
    usageProvider,
} from '../../../src/main/telemetry/events'
import { aiProviders } from '../../../src/main/ai/providers'

describe('listingBoard', () => {
    it.each([
        ['https://boards.greenhouse.io/acme/jobs/123?gh_src=abc', 'greenhouse.io'],
        ['https://acme.greenhouse.io/jobs/123', 'greenhouse.io'],
        ['https://jobs.lever.co/acme/abc-123', 'lever.co'],
        ['https://acme.wd5.myworkdayjobs.com/en-US/careers/job/1', 'myworkdayjobs.com'],
        ['https://www.linkedin.com/jobs/view/123/', 'linkedin.com'],
        ['https://careers.acme.co.uk/jobs/rocket-engineer', 'acme.co.uk'],
        ['jobs.lever.co/acme', 'lever.co'],
        ['HTTPS://WWW.INDEED.COM/viewjob?jk=1', 'indeed.com'],
        ['http://192.168.1.10/jobs', 'other'],
        ['http://localhost:3000/jobs', 'other'],
        [null, 'none'],
        ['  ', 'none'],
    ])('%s is %s', (url, board) => {
        expect(listingBoard(url)).toBe(board)
    })
})

describe('scrubProps', () => {
    it('sends only the declared fields', () => {
        expect(
            scrubProps('listing added', {
                board: 'greenhouse.io',
                start: 'saved',
                has_pay: 'no',
                has_company: 'yes',
                jobTitle: 'Rocket Engineer',
                company: 'Acme',
            }),
        ).toEqual({ board: 'greenhouse.io', start: 'saved', has_pay: 'no', has_company: 'yes' })
    })

    it('drops a declared field that is not text', () => {
        expect(scrubProps('listing added', { board: { company: 'Acme' } })).toEqual({})
    })

    it("drops a value outside its field's enum", () => {
        expect(scrubProps('pro or con added', { side: 'Remote work' })).toEqual({})
    })

    it('scrubs and caps free text', () => {
        const { board } = scrubProps('listing added', {
            board: `https://acme.com/jobs ${'x'.repeat(200)}`,
        })
        expect(board).toMatch(/^<url> x+$/)
        expect(board).toHaveLength(100)
    })
})

describe('USAGE_EVENTS', () => {
    it('declares each field with values that are short enums, never origin (track sets it)', () => {
        for (const fields of Object.values(USAGE_EVENTS)) {
            expect(fields).not.toHaveProperty('origin')
            for (const spec of Object.values<readonly string[] | 'text'>(fields)) {
                if (spec === 'text') continue
                expect(spec.length).toBeGreaterThan(0)
                for (const value of spec) expect(value).toMatch(/^[\w+-]{1,30}$/)
            }
        }
    })

    it('names every registered AI provider', () => {
        for (const provider of aiProviders()) expect(PROVIDER).toContain(provider.id)
        expect(usageProvider('stand-in')).toBe('other')
    })
})

describe('bucket', () => {
    it.each([
        [0, null],
        [1, '1'],
        [2, '2-5'],
        [5, '2-5'],
        [6, '6-20'],
        [21, '21+'],
        [5000, '21+'],
    ])('%i is %s', (n, label) => {
        expect(bucket(n, ['1', '2-5', '6-20', '21+'])).toBe(label)
    })

    it('starts at zero when the first label does', () => {
        expect(bucket(0, ['0', '1-3', '4-10', '11+'])).toBe('0')
    })
})
