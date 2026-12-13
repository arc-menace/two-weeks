// Which LinkedIn urls are read through the guest posting endpoint. A missed id
// fetches a sign-in page; a match on the wrong host sends a request to LinkedIn
// for a listing that isn't there.
import { describe, expect, it } from 'vitest'
import { linkedInJobId } from '../../../src/main/listing/sources/linkedin'

const jobId = (url: string) => linkedInJobId(new URL(url))

describe('LinkedIn', () => {
    it.each([
        [
            'a search url',
            'https://www.linkedin.com/jobs/search-results/?currentJobId=4430717030&keywords=dev&geoId=1',
        ],
        [
            'a collections url',
            'https://www.linkedin.com/jobs/collections/recommended/?currentJobId=4430717030',
        ],
        ['a job page', 'https://www.linkedin.com/jobs/view/4430717030'],
        [
            'a job page with a slug',
            'https://www.linkedin.com/jobs/view/developer-iii-at-holman-4430717030',
        ],
        ['a trailing slash', 'https://www.linkedin.com/jobs/view/4430717030/'],
        [
            'tracking params',
            'https://www.linkedin.com/jobs/view/4430717030?trk=public_jobs&refId=x',
        ],
        ['no www', 'https://linkedin.com/jobs/view/4430717030'],
        ['a country subdomain', 'https://uk.linkedin.com/jobs/view/4430717030'],
    ])('reads the job id from %s', (_kind, url) => {
        expect(jobId(url)).toBe('4430717030')
    })

    it.each([
        ['no job id', 'https://www.linkedin.com/jobs/search-results/?keywords=dev'],
        ['a non-numeric currentJobId', 'https://www.linkedin.com/jobs/search/?currentJobId=abc'],
        [
            'a currentJobId ending in letters',
            'https://www.linkedin.com/jobs/search/?currentJobId=123abc',
        ],
        [
            'a currentJobId starting with letters',
            'https://www.linkedin.com/jobs/search/?currentJobId=abc123',
        ],
        ['a path past the job id', 'https://www.linkedin.com/jobs/view/4430717030/similar'],
        ['a job page with no digits', 'https://www.linkedin.com/jobs/view/developer-at-holman'],
        ['a non-job page', 'https://www.linkedin.com/company/holmanhq'],
    ])('finds no job id in a url with %s', (_kind, url) => {
        expect(jobId(url)).toBeNull()
    })
})

it.each([
    ['a look-alike host', 'https://notlinkedin.com/jobs/view/4430717030'],
    [
        'a host that only contains the name',
        'https://linkedin.com.evil.example/jobs/view/4430717030',
    ],
    ['another board', 'https://job-boards.greenhouse.io/acme/jobs/4430717030'],
    ['a search param on another board', 'https://jobs.example.com/?currentJobId=4430717030'],
])('ignores %s', (_kind, url) => {
    expect(jobId(url)).toBeNull()
})
