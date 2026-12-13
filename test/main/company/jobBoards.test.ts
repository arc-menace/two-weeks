// Finding a company's job board and counting its open roles. Board responses are real ones cut
// to what the readers use (fixtures/), served by url.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { detectBoard, findBoard, findJobs } from '../../../src/main/company/jobBoards'
import { fakeWeb, fixture, html } from './fakeWeb'

afterEach(() => vi.unstubAllGlobals())

const link = (href: string) => `<a href="${href}">Jobs</a>`
/** findJobs with the board linked from the homepage. */
const jobsFrom = (boardUrl: string, names = ['Acme']) =>
    findJobs([link(boardUrl)], null, 'acme.com', names)

describe('detectBoard', () => {
    it.each([
        ['https://boards.greenhouse.io/acme', 'greenhouse', 'acme'],
        ['https://job-boards.eu.greenhouse.io/acme/jobs/123', 'greenhouse', 'acme'],
        ['https://boards.greenhouse.io/embed/job_board?b=1&amp;for=acme', 'greenhouse', 'acme'],
        ['https://boards-api.greenhouse.io/v1/boards/acme/jobs', 'greenhouse', 'acme'],
        ['https://jobs.lever.co/acme/abc-123', 'lever', 'acme'],
        ['https://jobs.eu.lever.co/acme', 'lever', 'acme'],
        ['https://jobs.ashbyhq.com/acme/abc', 'ashby', 'acme'],
        ['https://apply.workable.com/acme/', 'workable', 'acme'],
        ['https://jobs.smartrecruiters.com/AcmeCorp/123', 'smartrecruiters', 'AcmeCorp'],
        ['https://acme.wd5.myworkdayjobs.com/en-US/External/job/1', 'workday', 'External'],
        ['https://acme.wd1.myworkdayjobs.com/Careers', 'workday', 'Careers'],
        ['https://acme.recruitee.com/o/engineer', 'recruitee', 'acme'],
        ['https://acme.bamboohr.com/careers', 'bamboohr', 'acme'],
        ['https://acme.teamtailor.com/jobs', 'teamtailor', 'acme'],
        ['https://acme.breezy.hr/', 'breezy', 'acme'],
        ['https://acme.jobs.personio.de/', 'personio', 'acme'],
        ['https://jobs.jobvite.com/acme/jobs', 'jobvite', 'acme'],
        ['https://ats.rippling.com/acme/jobs', 'rippling', 'acme'],
        ['https://careers-acme.icims.com/jobs', 'icims', 'acme'],
        // A locale is only the whole first segment.
        ['https://acme.wd1.myworkdayjobs.com/Global-en-US', 'workday', 'Global-en-US'],
        ['https://acme.wd1.myworkdayjobs.com/en-USA/Careers', 'workday', 'en-USA'],
    ])('%s is %s:%s', (url, provider, slug) => {
        expect(detectBoard(url)).toMatchObject({ provider, slug })
    })

    it.each([
        'https://apply.workable.com/j/ABC123',
        'https://www.recruitee.com/',
        'https://acme.com/jobs',
        'not a url',
    ])('%s is no board', (url) => {
        expect(detectBoard(url)).toBeNull()
    })

    // A board's host inside a longer one, or a slug with characters no board uses.
    it.each([
        'https://boards.greenhouse.io.example.org/acme',
        'https://myboards.greenhouse.io/acme',
        'https://boards-api.greenhouse.io.example.org/v1/boards/acme',
        'https://myboards-api.greenhouse.io/v1/boards/acme',
        'https://jobs.lever.co.example.org/acme',
        'https://myjobs.lever.co/acme',
        'https://jobs.smartrecruiters.com.example.org/acme',
        'https://myjobs.smartrecruiters.com/acme',
        'https://acme.wd1.myworkdayjobs.com.example.org/Careers',
        'https://acme.recruitee.com.example.org/',
        'https://x.acme.recruitee.com/',
        'https://acme.bamboohr.com.example.org/',
        'https://x.acme.bamboohr.com/',
        'https://acme.teamtailor.com.example.org/',
        'https://x.acme.teamtailor.com/',
        'https://acme.breezy.hr.example.org/',
        'https://x.acme.breezy.hr/',
        'https://acme.jobs.personio.de.example.org/',
        'https://x.acme.jobs.personio.de/',
        'https://careers-acme.icims.com.example.org/',
        'https://x.careers-acme.icims.com/',
        'https://www.icims.com/',
        'https://app.bamboohr.com/',
        'https://jobs.lever.co/ac%20me',
    ])('%s is no board', (url) => {
        expect(detectBoard(url)).toBeNull()
    })

    it('keeps the Lever EU host and the Workday host for the API calls', () => {
        expect(detectBoard('https://jobs.eu.lever.co/acme')).toMatchObject({ eu: true })
        expect(detectBoard('https://acme.wd5.myworkdayjobs.com/External')).toMatchObject({
            host: 'acme.wd5.myworkdayjobs.com',
            boardUrl: 'https://acme.wd5.myworkdayjobs.com/External',
        })
    })
})

describe('findBoard', () => {
    it('picks the most linked board, not the first', () => {
        const page = [
            link('https://boards.greenhouse.io/partner'),
            link('https://jobs.lever.co/acme/1'),
            `<script src="https://jobs.lever.co/acme/embed.js"></script>`,
            `{"apply":"https://jobs.lever.co/acme/2"}`,
        ].join('')
        expect(findBoard([page])).toMatchObject({ provider: 'lever', slug: 'acme' })
    })

    it('counts across pages and ignores case in the slug', () => {
        const board = findBoard([
            link('https://jobs.ashbyhq.com/Acme'),
            link('https://jobs.ashbyhq.com/acme') + link('https://boards.greenhouse.io/other'),
        ])
        expect(board?.provider).toBe('ashby')
    })

    it('is null with no board links', () => {
        expect(findBoard([link('https://acme.com/careers')])).toBeNull()
    })
})

describe('each board, from a recorded response', () => {
    it('Greenhouse counts leaf departments, cost-center codes stripped', async () => {
        fakeWeb({
            'https://boards-api.greenhouse.io/v1/boards/stripe/departments': fixture(
                'greenhouse-departments.json',
            ),
        })
        expect(await jobsFrom('https://boards.greenhouse.io/stripe')).toEqual({
            provider: 'greenhouse',
            boardUrl: 'https://boards.greenhouse.io/stripe',
            count: 7,
            sampled: null,
            departments: [
                { name: 'AMER Sales Development Reps', count: 2 },
                { name: 'APAC Sales Development Reps', count: 2 },
                { name: 'Global Sales Development Mgrs', count: 2 },
                { name: 'EMEA Sales Development Reps', count: 1 },
            ],
            locations: [
                { name: 'Chicago, Illinois', count: 2 },
                { name: 'Dublin', count: 2 },
                { name: 'Bengaluru', count: 1 },
                { name: 'Chicago, IL', count: 1 },
                { name: 'Sydney', count: 1 },
            ],
            remote: 0,
        })
    })

    it('Lever falls back to the team when there is no department', async () => {
        fakeWeb({ 'https://api.lever.co/v0/postings/palantir?mode=json': fixture('lever.json') })
        expect(await jobsFrom('https://jobs.lever.co/palantir')).toMatchObject({
            provider: 'lever',
            count: 4,
            departments: [{ name: 'Administrative', count: 4 }],
            locations: [
                { name: 'London, United Kingdom', count: 1 },
                { name: 'New York, NY', count: 1 },
                { name: 'Singapore, Singapore', count: 1 },
                { name: 'Washington, D.C.', count: 1 },
            ],
            remote: 0,
        })
    })

    it('Ashby counts a role open to remote work as remote', async () => {
        fakeWeb({ 'https://api.ashbyhq.com/posting-api/job-board/ramp': fixture('ashby.json') })
        expect(await jobsFrom('https://jobs.ashbyhq.com/ramp')).toMatchObject({
            provider: 'ashby',
            count: 4,
            departments: [
                { name: 'Engineering', count: 3 },
                { name: 'Risk', count: 1 },
            ],
            locations: [{ name: 'New York, NY (HQ)', count: 4 }],
            remote: 4,
        })
    })

    it('Workable joins city and country, skipping an empty city', async () => {
        fakeWeb({
            'https://apply.workable.com/api/v1/widget/accounts/huggingface':
                fixture('workable.json'),
        })
        expect(await jobsFrom('https://apply.workable.com/huggingface')).toMatchObject({
            provider: 'workable',
            count: 4,
            departments: [
                { name: 'Open Source', count: 2 },
                { name: 'Product', count: 1 },
                { name: 'Science', count: 1 },
            ],
            locations: [
                { name: 'Paris, France', count: 2 },
                { name: 'France', count: 1 },
                { name: 'New York, United States', count: 1 },
            ],
            remote: 4,
        })
    })

    it('SmartRecruiters reports the full count and a sampled breakdown', async () => {
        fakeWeb({
            'https://api.smartrecruiters.com/v1/companies/BoschGroup/postings?limit=100':
                fixture('smartrecruiters.json'),
        })
        expect(await jobsFrom('https://jobs.smartrecruiters.com/BoschGroup')).toMatchObject({
            provider: 'smartrecruiters',
            count: 5075,
            sampled: 3,
            departments: [
                { name: 'Consulting', count: 1 },
                { name: 'Engineering', count: 1 },
                { name: 'Other', count: 1 },
            ],
            locations: [
                { name: 'Guadalajara, Jal., Mexico', count: 2 },
                { name: 'Mexicali, BAJA CALIFORNIA, Mexico', count: 1 },
            ],
            remote: 0,
        })
    })

    it('Recruitee skips a role with no department', async () => {
        fakeWeb({ 'https://bunq.recruitee.com/api/offers/': fixture('recruitee.json') })
        expect(await jobsFrom('https://bunq.recruitee.com/')).toMatchObject({
            provider: 'recruitee',
            count: 4,
            departments: [
                { name: 'Product', count: 2 },
                { name: 'Growth', count: 1 },
            ],
            locations: [{ name: 'Amsterdam, Noord-Holland, Netherlands', count: 4 }],
            remote: 0,
        })
    })

    it("Workday reads the whole board's facets from one POST", async () => {
        const api =
            'https://nvidia.wd5.myworkdayjobs.com/wday/cxs/nvidia/NVIDIAExternalCareerSite/jobs'
        const bodies: unknown[] = []
        fakeWeb({
            [api]: (init) => {
                const body =
                    typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : null
                bodies.push({ method: init?.method, body })
                return { type: 'application/json', body: fixture('workday.json') }
            },
        })
        const jobs = await jobsFrom(
            'https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite',
        )
        expect(bodies).toEqual([
            {
                method: 'POST',
                body: { appliedFacets: {}, limit: 1, offset: 0, searchText: '' },
            },
        ])
        expect(jobs).toEqual({
            provider: 'workday',
            boardUrl: 'https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite',
            count: 2000,
            sampled: null,
            departments: [
                { name: 'Engineering', count: 1752 },
                { name: 'Sales', count: 334 },
                { name: 'Univ Employment', count: 170 },
                { name: 'Operations', count: 117 },
            ],
            locations: [
                { name: 'Australia', count: 13 },
                { name: 'Canada', count: 11 },
                { name: 'Armenia', count: 2 },
                { name: 'Brazil', count: 1 },
            ],
            remote: 588,
        })
    })

    it('takes the locations facet, not one whose name only starts or ends like it', async () => {
        const facet = (facetParameter: string, descriptor: string, value: string) => ({
            facetParameter,
            descriptor,
            values: [{ descriptor: value, count: 3 }],
        })
        fakeWeb({
            'https://acme.wd1.myworkdayjobs.com/wday/cxs/acme/Careers/jobs': {
                total: 3,
                facets: [
                    facet('locationsGroup', 'Location group', 'Group'),
                    facet('homeCountry', 'Home country', 'Home'),
                    facet('birthCountry', 'Country of birth', 'Birth'),
                    facet('locations', 'Locations', 'Canada'),
                ],
            },
        })
        expect((await jobsFrom('https://acme.wd1.myworkdayjobs.com/Careers'))?.locations).toEqual([
            { name: 'Canada', count: 3 },
        ])
    })

    it('names a board with no public API without counting it', async () => {
        const web = fakeWeb({})
        expect(await jobsFrom('https://acme.bamboohr.com/careers')).toEqual({
            provider: 'bamboohr',
            boardUrl: 'https://acme.bamboohr.com',
            count: null,
            sampled: null,
            departments: [],
            locations: [],
            remote: null,
        })
        expect(web.requested).toEqual([])
    })
})

describe('Greenhouse departments', () => {
    const departments = (value: object) => ({
        'https://boards-api.greenhouse.io/v1/boards/acme/departments': value,
    })

    it('counts a job listed under two departments once', async () => {
        fakeWeb(
            departments({
                departments: [
                    { id: 1, name: 'Engineering', jobs: [{ id: 9, location: { name: 'Remote' } }] },
                    { id: 2, name: 'Platform', jobs: [{ id: 9, location: { name: 'Remote' } }] },
                ],
            }),
        )
        expect(await jobsFrom('https://boards.greenhouse.io/acme')).toMatchObject({
            count: 1,
            departments: [{ name: 'Engineering', count: 1 }],
            remote: 1,
        })
    })

    it.each([
        ['1185 Account Executives', 'Account Executives'],
        ['42 Ops', '42 Ops'],
        ['Tier 100 Support', 'Tier 100 Support'],
    ])('reads department %j as %j', async (name, expected) => {
        fakeWeb(departments({ departments: [{ id: 1, name, jobs: [{ id: 1 }] }] }))
        expect((await jobsFrom('https://boards.greenhouse.io/acme'))?.departments).toEqual([
            { name: expected, count: 1 },
        ])
    })

    it.each([
        ['Remote - US', 1],
        ['New York or remote', 1],
        ['Remoteville, TX', 0],
        ['Nonremote', 0],
    ])('reads location %j as %i remote', async (name, remote) => {
        fakeWeb(
            departments({
                departments: [{ id: 1, name: 'Eng', jobs: [{ id: 1, location: { name } }] }],
            }),
        )
        expect((await jobsFrom('https://boards.greenhouse.io/acme'))?.remote).toBe(remote)
    })

    it('drops "No Department" and placeholder locations', async () => {
        fakeWeb(
            departments({
                departments: [
                    { id: 1, name: 'No Department', jobs: [{ id: 1, location: { name: 'N/A' } }] },
                    { id: 2, name: '4120 Design', jobs: [{ id: 2, location: { name: 'Denver' } }] },
                ],
            }),
        )
        expect(await jobsFrom('https://boards.greenhouse.io/acme')).toMatchObject({
            count: 2,
            departments: [{ name: 'Design', count: 1 }],
            locations: [{ name: 'Denver', count: 1 }],
        })
    })

    it('reads an EU board from the main API host', async () => {
        const web = fakeWeb(departments({ departments: [] }))
        expect(await jobsFrom('https://job-boards.eu.greenhouse.io/acme')).toMatchObject({
            boardUrl: 'https://job-boards.eu.greenhouse.io/acme',
        })
        expect(web.requested).toEqual([
            'https://boards-api.greenhouse.io/v1/boards/acme/departments',
        ])
    })
})

describe('findJobs', () => {
    const GH = 'https://boards-api.greenhouse.io/v1/boards/acme/departments'
    const ghBoard = { departments: [{ id: 1, name: 'Eng', jobs: [{ id: 1, location: null }] }] }

    it('reads a careers link that is the board itself without fetching it', async () => {
        const web = fakeWeb({ [GH]: ghBoard })
        await findJobs([], 'https://boards.greenhouse.io/acme', 'acme.com', ['Acme'])
        expect(web.requested).toEqual([GH])
    })

    it('looks for board links on the careers page', async () => {
        const web = fakeWeb({
            'https://acme.com/careers': html(link('https://boards.greenhouse.io/acme')),
            [GH]: ghBoard,
        })
        const jobs = await findJobs([], 'https://acme.com/careers', 'acme.com', ['Acme'])
        expect(jobs?.provider).toBe('greenhouse')
        expect(web.requested).toEqual(['https://acme.com/careers', GH])
    })

    it('follows a careers page that redirects to the board', async () => {
        fakeWeb({
            'https://acme.com/join': html('<p>Loading</p>', {
                url: 'https://boards.greenhouse.io/acme',
            }),
            [GH]: ghBoard,
        })
        expect((await findJobs([], 'https://acme.com/join', 'acme.com', ['Acme']))?.provider).toBe(
            'greenhouse',
        )
    })

    it('tries /careers when the homepage links no careers page', async () => {
        const web = fakeWeb({
            'https://acme.com/careers': html(link('https://boards.greenhouse.io/acme')),
            [GH]: ghBoard,
        })
        await findJobs([], null, 'acme.com', ['Acme'])
        expect(web.requested[0]).toBe('https://acme.com/careers')
    })

    it('accepts a guessed Greenhouse slug only when the board names the company', async () => {
        const web = fakeWeb({
            'https://boards-api.greenhouse.io/v1/boards/acme': { name: 'Acme, Inc.' },
            [GH]: ghBoard,
        })
        const jobs = await findJobs([], null, 'acme.com', ['Acme'])
        expect(jobs?.boardUrl).toBe('https://job-boards.greenhouse.io/acme')
        expect(web.requested).toContain(GH)
    })

    it('rejects a guessed slug that belongs to another company', async () => {
        const web = fakeWeb({
            'https://boards-api.greenhouse.io/v1/boards/acme': { name: 'Acme Bakery' },
            [GH]: ghBoard,
        })
        expect(await findJobs([], null, 'acme.com', ['Acme'])).toBeNull()
        expect(web.requested).not.toContain(GH)
    })

    it('reads a careers page that is not there and no board as none', async () => {
        fakeWeb()
        expect(await findJobs([], 'https://acme.com/jobs', 'acme.com', ['Acme'])).toBeNull()
    })

    it('throws when the careers page failed and no board was found', async () => {
        fakeWeb({ 'https://acme.com/jobs': { status: 503, body: 'down' } })
        await expect(findJobs([], 'https://acme.com/jobs', 'acme.com', ['Acme'])).rejects.toThrow(
            '503',
        )
    })

    it('still finds a guessed board when the careers page failed', async () => {
        fakeWeb({
            'https://acme.com/jobs': { status: 503, body: 'down' },
            'https://boards-api.greenhouse.io/v1/boards/acme': { name: 'Acme' },
            [GH]: ghBoard,
        })
        const jobs = await findJobs([], 'https://acme.com/jobs', 'acme.com', ['Acme'])
        expect(jobs?.provider).toBe('greenhouse')
    })

    it('throws when the board API failed rather than reading it as no board', async () => {
        fakeWeb({ [GH]: { status: 500, body: 'oops' } })
        await expect(jobsFrom('https://boards.greenhouse.io/acme')).rejects.toThrow('500')
    })

    it('guesses from the company name as well as the domain', async () => {
        const web = fakeWeb({
            'https://boards-api.greenhouse.io/v1/boards/acmerockets': { name: 'Acme Rockets' },
            'https://boards-api.greenhouse.io/v1/boards/acmerockets/departments': ghBoard,
        })
        const jobs = await findJobs([], null, 'getacme.io', ['Acme Rockets'])
        expect(jobs?.provider).toBe('greenhouse')
        expect(web.requested).toContain('https://boards-api.greenhouse.io/v1/boards/getacme')
    })
})
