import { describe, expect, it } from 'vitest'
import { isUsageEvent, listingBoard, scrubProps } from '../../../src/main/telemetry/events'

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
    it('sends only the declared fields, of the declared kind', () => {
        expect(
            scrubProps('listing added', {
                board: 'greenhouse.io',
                jobTitle: 'Rocket Engineer',
                company: 'Acme',
            }),
        ).toEqual({ board: 'greenhouse.io' })
    })

    it('drops a declared field that is not text', () => {
        expect(scrubProps('listing added', { board: { company: 'Acme' } })).toEqual({})
    })

    it('scrubs and caps declared text', () => {
        const { board } = scrubProps('listing added', {
            board: `https://acme.com/jobs ${'x'.repeat(200)}`,
        })
        expect(board).toMatch(/^<url> x+$/)
        expect(board).toHaveLength(100)
    })
})

describe('isUsageEvent', () => {
    it('knows only the declared events', () => {
        expect(isUsageEvent('listing added')).toBe(true)
        expect(isUsageEvent('toString')).toBe(false)
        expect(isUsageEvent('company viewed')).toBe(false)
    })
})
