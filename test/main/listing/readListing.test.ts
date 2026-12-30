// readListing over recorded responses from each board, through a fetcher that
// serves fixtures by url. Pins the whole result per board, which urls each
// source claims and what it requests, and the merge order between layers.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { AppError } from '../../../src/main/handlers/shared'
import type { Fetcher } from '../../../src/main/listing/fetcher'
import {
    mergeListings,
    readListing,
    readSentPage,
    type ListingAiReader,
} from '../../../src/main/listing/parseListing'
import { basePackage } from '../../../src/main/listing/pay'
import { avature as avatureSource } from '../../../src/main/listing/sources/avature'
import { linkedin as linkedinSource } from '../../../src/main/listing/sources/linkedin'
import { trimListingHtml } from '../../../src/main/listing/trimListingHtml'
import type { NewCompensation, NewCompensationItem } from '../../../src/models'
import { blankCompensationItem as item } from '../../../src/shared/compensation'
import { EMPTY_PARSED_LISTING, type ParsedListing } from '../../../src/shared/listingImport'

const NOW = new Date(2026, 9, 13, 12)
const yearly = (min: number, max: number) =>
    basePackage({ min, max, currency: 'USD', period: 'year' })
const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', name), 'utf8')

/** Serves `routes` by exact url; anything else answers as a 404 would. */
function fakeFetcher(routes: Record<string, string>) {
    const requested: string[] = []
    const body = (url: URL) => {
        requested.push(url.toString())
        const source = routes[url.toString()]
        if (source === undefined) throw new AppError('errors.listing.fetcher.gone')
        return source
    }
    // Through a promise so a miss rejects, as a real request does, rather than throwing.
    const later = <T>(read: () => T) => Promise.resolve().then(read)
    const fetcher: Fetcher = {
        html: (url) => later(() => ({ source: body(url), url: url.toString() })),
        page: (url) => later(() => trimListingHtml(body(url), url.toString())),
        json: (url) => later(() => JSON.parse(body(url)) as unknown),
    }
    return { fetcher, requested }
}

const read = (url: string, routes: Record<string, string>) => {
    const fake = fakeFetcher(routes)
    return readListing(new URL(url), fake.fetcher, NOW).then((listing) => ({ listing, ...fake }))
}

const GREENHOUSE_API =
    'https://boards-api.greenhouse.io/v1/boards/anthropic/jobs/4461450008?pay_transparency=true'
const LEVER_PAGE = 'https://jobs.lever.co/zoox/e8a190f0-7a89-4c11-a6a0-452ff6234749'
const LEVER_API = 'https://api.lever.co/v0/postings/zoox/e8a190f0-7a89-4c11-a6a0-452ff6234749'
const LINKEDIN_GUEST = 'https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/4430717030'
const LINKEDIN_COMPANY = 'https://www.linkedin.com/company/holmanhq'
// The About block of a public company page, as LinkedIn serves it signed out.
const LINKEDIN_COMPANY_PAGE = `<html><body><div data-test-id="about-us__website"><dt>Website</dt><dd>
<a href="https://www.linkedin.com/redir/redirect?url=https%3A%2F%2Fwww%2Eholman%2Ecom%2F&amp;urlhash=mh8I&amp;trk=about_website" rel="noopener">https://www.holman.com/</a>
</dd></div></body></html>`
const JOBRIGHT_PAGE = 'https://jobright.ai/jobs/info/6ac00683d9621c5b28395e7f'
const WORKABLE_JOB = 'https://apply.workable.com/api/v2/accounts/fuseenergy/jobs/5E494FB5A4'
const WORKABLE_ACCOUNT = 'https://apply.workable.com/api/v1/accounts/fuseenergy'
const ADP_CENTER = 'cid=73cf368b-04c2-4dcf-a039-8dc3482f9b69&ccId=19000101_000001'
const ADP_PAGE = `https://workforcenow.adp.com/mascsr/default/mdf/recruitment/recruitment.html?${ADP_CENTER}&type=JS&lang=en_US&jobId=578071`
const ADP_API = `https://workforcenow.adp.com/mascsr/default/careercenter/public/events/staffing/v1/job-requisitions/578071?${ADP_CENTER}`
const FLO_JOB = 'crowell/jobs/MjI4MTl-a0pGQVBJcU1Wc1VvMGZvUTZqUlNGV1dtRWJieFoy'
const FLO_API =
    'https://florecruit.com/api/v2/public-jobs/crowell/career-page-jobs/MjI4MTl-a0pGQVBJcU1Wc1VvMGZvUTZqUlNGV1dtRWJieFoy/job-details'
const AVATURE_PAGE =
    'https://synopsys.avature.net/careers/JobDetail/ASIC-Digital-Design-Sr-Staff-Engineer-SW/19066'
const WORKDAY_PAGE =
    'https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite/job/US-CA-Santa-Clara/Demand-Planning-Analyst_JR2022819'

describe('each board, end to end', () => {
    it('Greenhouse reads the board API and never the page', async () => {
        const { listing, requested } = await read(
            'https://job-boards.greenhouse.io/anthropic/jobs/4461450008',
            { [GREENHOUSE_API]: fixture('greenhouse.json') },
        )
        expect(requested).toEqual([GREENHOUSE_API])
        expect(listing).toEqual({
            jobTitle: 'Account Executive, AI Native',
            companyName: 'Anthropic',
            companyUrl: null,
            description:
                '## About the role\n\nYou will own a book of AI-native accounts.\n\n- Close deals',
            datePosted: new Date(2024, 11, 20),
            employmentType: null,
            engagementType: null,
            workplaceType: 'onsite',
            onsiteDaysPerWeek: null,
            travelPercent: null,
            seniority: null,
            location: 'New York City, NY; San Francisco, CA | New York City, NY',
            skills: null,
            compensation: yearly(222800, 290000),
        })
    })

    it('Lever reads the page JSON-LD and the postings API together', async () => {
        const { listing, requested } = await read(LEVER_PAGE, {
            [LEVER_PAGE]: fixture('lever.html'),
            [LEVER_API]: fixture('lever.json'),
        })
        expect(requested.sort()).toEqual([LEVER_API, LEVER_PAGE])
        expect(listing).toEqual({
            jobTitle: 'Administrative Business Partner, Floater',
            companyName: 'Zoox',
            companyUrl: null,
            description:
                'Zoox is building the future of transportation.\n\nThis role requires an onsite presence.',
            datePosted: new Date(2026, 9, 6),
            employmentType: 'fullTime',
            engagementType: null,
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: null,
            travelPercent: null,
            seniority: null,
            location: 'Foster City, CA',
            skills: null,
            compensation: yearly(123000, 168000),
        })
    })

    it('Ashby needs no source: its JSON-LD has everything', async () => {
        const url = 'https://jobs.ashbyhq.com/ramp/34413f8d-26bf-4bbc-8ade-eb309a0e2245'
        const { listing, requested } = await read(url, { [url]: fixture('ashby.html') })
        expect(requested).toEqual([url])
        expect(listing).toEqual({
            jobTitle: 'Security Engineer, Cloud',
            companyName: 'Ramp',
            companyUrl: 'https://ramp.com',
            description:
                '# About Ramp\n\nRamp is building the smart infrastructure for finance teams.',
            datePosted: new Date(2026, 3, 7),
            employmentType: 'fullTime',
            engagementType: null,
            workplaceType: 'remote',
            onsiteDaysPerWeek: null,
            travelPercent: null,
            seniority: null,
            location: 'New York City, NY, USA',
            skills: null,
            compensation: yearly(211400, 290600),
        })
    })

    it('Workable reads the careers API, not its empty page', async () => {
        const { listing, requested } = await read(
            'https://apply.workable.com/fuseenergy/j/5E494FB5A4/apply/',
            {
                [WORKABLE_JOB]: fixture('workable.json'),
                [WORKABLE_ACCOUNT]: fixture('workable-account.json'),
            },
        )
        expect(requested.sort()).toEqual([WORKABLE_ACCOUNT, WORKABLE_JOB])
        expect(listing).toEqual({
            ...EMPTY_PARSED_LISTING,
            jobTitle: 'AI Inference Engineer',
            companyName: 'Fuse Energy',
            companyUrl: 'https://www.fuseenergy.com',
            description:
                'Fuse Energy is an energy startup.\n\n### Responsibilities\n\n- Own the serving layer\n\n' +
                '## Requirements\n\n- 4+ years building inference systems\n\n## Benefits\n\n- Competitive salary',
            datePosted: new Date(2026, 10, 10),
            employmentType: 'fullTime',
            workplaceType: 'remote',
            location: 'London, England, United Kingdom; United States',
        })
    })

    it('ADP reads the career center API and leaves the employer empty', async () => {
        const { listing, requested } = await read(ADP_PAGE, { [ADP_API]: fixture('adp.json') })
        expect(requested).toEqual([ADP_API])
        expect(listing).toEqual({
            ...EMPTY_PARSED_LISTING,
            jobTitle: 'Branch Senior (San Marcos)',
            description: '**JOB OBJECTIVE:** Assist the Branch Manager.\n\n- Open accounts',
            datePosted: new Date(2026, 11, 29),
            employmentType: 'fullTime',
            location: 'San Marcos, CA',
            seniority: 'senior',
            compensation: basePackage({
                min: 28.5658,
                max: 35.7073,
                currency: 'USD',
                period: 'hour',
            }),
        })
    })

    it('Flo Recruit reads the careers page API and leaves the firm empty', async () => {
        const { listing, requested } = await read(
            `https://www.florecruit.com/v2/app/${FLO_JOB}/apply`,
            { [FLO_API]: fixture('florecruit.json') },
        )
        expect(requested).toEqual([FLO_API])
        expect(listing).toEqual({
            ...EMPTY_PARSED_LISTING,
            jobTitle: 'Litigation Associate Attorney (Health Care Focused)',
            description:
                'Crowell & Moring is an international law firm.\n\nThe salary range is $290,000 - $355,000.',
            datePosted: new Date(2026, 0, 5),
            employmentType: 'fullTime',
            location:
                'San Francisco, California; Los Angeles, California; Orange County, California',
            compensation: yearly(290000, 355000),
        })
    })

    it('Avature reads its labeled fields, where "Remote Eligible: No" is not remote', async () => {
        const { listing } = await read(AVATURE_PAGE, { [AVATURE_PAGE]: fixture('avature.html') })
        expect(listing).toMatchObject({
            jobTitle: 'ASIC Digital Design, Sr Staff Engineer - SW',
            companyName: 'Synopsys',
            datePosted: new Date(2026, 8, 29),
            workplaceType: null,
            location: 'Boxborough, Massachusetts',
            seniority: 'staff',
            compensation: yearly(144000, 216000),
        })
    })

    it('Adecco needs no source: its JSON-LD has everything, escaped by number', async () => {
        const url =
            'https://www.adecco.com/en-us/job-search/manufacturing-engineer-corry-pennsylvania/us_en_99_025357_2631583'
        const { listing } = await read(url, { [url]: fixture('adecco.html') })
        expect(listing).toMatchObject({
            jobTitle: 'Manufacturing Engineer',
            description:
                'Adecco is seeking a full-time Manufacturing Engineer on 1st shift.\n\n- Lean & Six Sigma',
            datePosted: new Date(2026, 11, 1),
            engagementType: 'contract',
            location: 'Corry, Pennsylvania, US',
            compensation: basePackage({ min: 23, max: 26, currency: 'USD', period: 'hour' }),
        })
    })

    it('Workday strips the entity code and finds pay in the description', async () => {
        const { listing } = await read(WORKDAY_PAGE, { [WORKDAY_PAGE]: fixture('workday.html') })
        expect(listing).toEqual({
            jobTitle: 'Demand Planning Analyst',
            companyName: 'NVIDIA USA',
            companyUrl: null,
            description:
                'We are now looking for a Demand Planning Analyst.\n\nThe base salary range is 92,000 USD - 143,750 USD for Level 3, and 128,000 USD - 195,500 USD for Level 4.',
            datePosted: new Date(2026, 9, 13),
            employmentType: 'fullTime',
            engagementType: null,
            workplaceType: null,
            onsiteDaysPerWeek: null,
            travelPercent: null,
            seniority: null,
            location: 'US, CA, Santa Clara, United States of America',
            skills: null,
            compensation: yearly(92000, 143750),
        })
    })

    it('Jobright reads its JSON-LD, and the page state for workplace and locations', async () => {
        const { listing, requested } = await read(JOBRIGHT_PAGE, {
            [JOBRIGHT_PAGE]: fixture('jobright.html'),
        })
        expect(requested).toEqual([JOBRIGHT_PAGE])
        expect(listing).toEqual({
            jobTitle: 'Software Engineer, New Grad (2027)',
            companyName: 'Harvey',
            companyUrl: 'https://www.harvey.ai',
            description:
                'Harvey is hiring a new graduate Software Engineer to build AI-powered products for law firms.\n\nResponsibilities\n\n- Design, implement, and ship production-level code across the stack',
            datePosted: new Date(2026, 9, 24),
            employmentType: 'fullTime',
            engagementType: null,
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: null,
            travelPercent: null,
            seniority: 'entry',
            location: 'New York, NY; San Francisco, CA',
            skills: null,
            compensation: yearly(165000, 182000),
        })
    })

    it('LinkedIn reads a search url through the guest posting', async () => {
        const { listing, requested } = await read(
            'https://www.linkedin.com/jobs/search-results/?currentJobId=4430717030&keywords=dev',
            {
                [LINKEDIN_GUEST]: fixture('linkedin.html'),
                [LINKEDIN_COMPANY]: LINKEDIN_COMPANY_PAGE,
            },
        )
        expect(requested).toEqual([LINKEDIN_GUEST, LINKEDIN_COMPANY])
        expect(listing).toEqual({
            jobTitle: 'Developer III',
            companyName: 'Holman',
            companyUrl: 'https://www.holman.com',
            description:
                '**Holman is a family-owned, global automotive services organization.**\n\n- Build and maintain internal services\n- Work with product teams',
            datePosted: new Date(2026, 9, 6),
            employmentType: 'fullTime',
            engagementType: null,
            workplaceType: null,
            onsiteDaysPerWeek: null,
            travelPercent: null,
            seniority: null,
            location: 'United States',
            skills: null,
            compensation: null,
        })
    })
})

describe('LinkedIn details', () => {
    const JOB = 'https://www.linkedin.com/jobs/view/4430717030'
    const linkedin = (source: string) => read(JOB, { [LINKEDIN_GUEST]: source })
    // Without the page heuristics, which re-find the same words and hide a misread.
    const sourceOnly = async (source: string) =>
        (
            await linkedinSource.read(
                new URL(JOB),
                fakeFetcher({ [LINKEDIN_GUEST]: source }).fetcher,
                NOW,
            )
        ).listing
    const atLocation = (location: string) =>
        fixture('linkedin.html').replace(/United States\s*<\/span>/, `${location}</span>`)

    it('still reads the listing when the company page that names its site cannot be read', async () => {
        const { listing, requested } = await linkedin(fixture('linkedin.html'))
        expect(requested).toEqual([LINKEDIN_GUEST, LINKEDIN_COMPANY])
        expect(listing).toMatchObject({ companyName: 'Holman', companyUrl: null })
    })

    it.each([
        ['no About block', '<html><body><h1>Holman</h1></body></html>'],
        [
            'a link that stays on LinkedIn',
            '<div data-test-id="about-us__website"><a href="/company/holmanhq/about">About</a></div>',
        ],
        [
            'a social profile as its website',
            '<div data-test-id="about-us__website"><a href="https://www.linkedin.com/redir/redirect?url=https%3A%2F%2Fwww%2Efacebook%2Ecom%2Fholman">Site</a></div>',
        ],
    ])('finds no company site in a company page with %s', async (_what, page) => {
        const { listing } = await read(JOB, {
            [LINKEDIN_GUEST]: fixture('linkedin.html'),
            [LINKEDIN_COMPANY]: page,
        })
        expect(listing.companyUrl).toBeNull()
    })

    it('reads a listed salary', async () => {
        const source = fixture('linkedin.html').replace(
            '<ul class="description__job-criteria-list">',
            '<div class="salary compensation__salary">$120,000.00/yr - $150,000.00/yr</div><ul class="description__job-criteria-list">',
        )
        expect((await sourceOnly(source)).compensation).toEqual(yearly(120000, 150000))
    })

    it.each([
        ['United States (Remote)', 'remote', 'United States'],
        ['United States(Hybrid)', 'hybrid', 'United States'],
        // Parentheses inside a location are part of it.
        ['New York (Manhattan), NY', null, 'New York (Manhattan), NY'],
        ['Toronto (Remote) Area, ON', null, 'Toronto (Remote) Area, ON'],
    ])('reads %j as a workplace after the location', async (shown, workplaceType, location) => {
        expect(await sourceOnly(atLocation(shown))).toMatchObject({ workplaceType, location })
    })

    it('reads its seniority level, leaving Mid-Senior to the title', async () => {
        const level = (label: string) => fixture('linkedin.html').replace(/Not Applicable/, label)
        expect((await linkedin(level('Entry level'))).listing.seniority).toBe('entry')
        expect((await linkedin(level('Mid-Senior level'))).listing.seniority).toBeNull()
    })

    it('reads the title by its current class alone', async () => {
        const source = fixture('linkedin.html').replace('mb-0 topcard__title', 'mb-0')
        expect((await sourceOnly(source)).jobTitle).toBe('Developer III')
    })

    it('falls back to the older title and company classes', async () => {
        const source = fixture('linkedin.html')
            .replace('top-card-layout__title ', '')
            .replace('topcard__org-name-link ', '')
        expect(await sourceOnly(source)).toMatchObject({
            jobTitle: 'Developer III',
            companyName: 'Holman',
        })
    })

    it('reads no location or workplace when the posting gives none', async () => {
        // The applicant count shares the location's class, so both go.
        const source = fixture('linkedin.html').replace(
            /<span class="[^"]*topcard__flavor--bullet">[\s\S]*?<\/span>/g,
            '',
        )
        expect((await linkedin(source)).listing).toMatchObject({
            workplaceType: null,
            location: null,
        })
    })

    it.each([
        ['missing', (s: string) => s.replace('show-more-less-html__markup ', '')],
        [
            'empty',
            (s: string) =>
                s.replace(
                    /(<div class="show-more-less-html__markup[^"]*">)[\s\S]*?<\/div>/,
                    '$1</div>',
                ),
        ],
    ])('reads no description when its markup is %s', async (_case, edit) => {
        expect((await sourceOnly(edit(fixture('linkedin.html')))).description).toBeNull()
    })

    it('skips a criteria item with no heading or no value', async () => {
        const source = fixture('linkedin.html').replace(
            '<ul class="description__job-criteria-list">',
            '<ul class="description__job-criteria-list">' +
                '<li class="description__job-criteria-item"><h3>Job function</h3></li>' +
                '<li class="description__job-criteria-item"><span>Engineering</span></li>',
        )
        expect(await sourceOnly(source)).toMatchObject({
            employmentType: 'fullTime',
            seniority: null,
        })
    })
})

describe('seniority', () => {
    const JOB_URL = 'https://careers.acme.com/jobs/1'
    const page = (fields: Record<string, unknown>) =>
        `<html><head><script type="application/ld+json">${JSON.stringify({
            '@type': 'JobPosting',
            ...fields,
        })}</script></head><body></body></html>`
    const seniorityOf = async (fields: Record<string, unknown>) =>
        (await read(JOB_URL, { [JOB_URL]: page(fields) })).listing.seniority

    it('reads it from the title when no layer states one', async () => {
        expect(await seniorityOf({ title: 'Sr. Data Engineer' })).toBe('senior')
    })

    it("lets the JSON-LD's level outrank the title", async () => {
        expect(
            await seniorityOf({ title: 'Senior Analyst', experienceRequirements: 'Director' }),
        ).toBe('director')
    })

    it('ignores a description that mentions a level', async () => {
        expect(
            await seniorityOf({
                title: 'Software Engineer',
                description: '<p>You will work with senior engineers and the director of IT.</p>',
            }),
        ).toBeNull()
    })
})

describe('the company site', () => {
    const ASHBY = 'https://jobs.ashbyhq.com/ramp/34413f8d-26bf-4bbc-8ade-eb309a0e2245'
    const ashby = (sameAs: unknown) =>
        read(ASHBY, {
            [ASHBY]: fixture('ashby.html').replace(
                '"sameAs":"https://ramp.com"',
                `"sameAs":${JSON.stringify(sameAs)}`,
            ),
        }).then((r) => r.listing.companyUrl)

    it("skips the employer's profiles for its own site", async () => {
        expect(
            await ashby([
                'https://www.linkedin.com/company/ramp',
                'https://x.com/ramp',
                'ramp.com',
            ]),
        ).toBe('https://ramp.com')
    })

    it('drops a link back to the board', async () => {
        expect(await ashby('https://jobs.ashbyhq.com/ramp')).toBeNull()
    })

    it("reads Jobright's page state when the page has no JSON-LD", async () => {
        const source = fixture('jobright.html')
            .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, '')
            .replace(
                '"dataSource":{',
                '"dataSource":{"companyResult":{"companyURL":"https://www.harvey.ai/"},',
            )
        const { listing } = await read(JOBRIGHT_PAGE, { [JOBRIGHT_PAGE]: source })
        expect(listing.companyUrl).toBe('https://www.harvey.ai')
    })
})

describe('Greenhouse embedded on a company site', () => {
    const PAGE = 'https://careers.airbnb.com/positions/8306554?gh_jid=8306554'
    const api = (board: string) =>
        `https://boards-api.greenhouse.io/v1/boards/${board}/jobs/8306554?pay_transparency=true`

    it('reads the board from the embed script, then the API', async () => {
        const { listing, requested } = await read(PAGE, {
            [PAGE]: fixture('greenhouse-embed.html'),
            [api('airbnb')]: fixture('greenhouse.json'),
        })
        expect(requested).toEqual([PAGE, api('airbnb')])
        expect(listing).toMatchObject({
            jobTitle: 'Account Executive, AI Native',
            compensation: yearly(222800, 290000),
        })
    })

    it("guesses the board from the site's name when the page links none", async () => {
        const page = 'https://www.acme.co.uk/careers/job?gh_jid=8306554'
        const { listing, requested } = await read(page, {
            [page]: '<h1>Engineer</h1>',
            [api('acme')]: fixture('greenhouse.json'),
        })
        expect(requested).toEqual([page, api('acme')])
        expect(listing.jobTitle).toBe('Account Executive, AI Native')
    })

    it('reads an EU board the page links from the main API host', async () => {
        const { listing, requested } = await read(PAGE, {
            [PAGE]: fixture('greenhouse-embed.html').replace(
                'https://boards.greenhouse.io/embed',
                'https://job-boards.eu.greenhouse.io/embed',
            ),
            [api('airbnb')]: fixture('greenhouse.json'),
        })
        expect(requested).toEqual([PAGE, api('airbnb')])
        expect(listing.jobTitle).toBe('Account Executive, AI Native')
    })

    it('tries the next board when one does not have the job', async () => {
        const { listing, requested } = await read(PAGE, {
            [PAGE]: fixture('greenhouse-embed.html').replace('for=airbnb', 'for=airbnbinc'),
            [api('airbnb')]: fixture('greenhouse.json'),
        })
        expect(requested).toEqual([PAGE, api('airbnbinc'), api('airbnb')])
        expect(listing.jobTitle).toBe('Account Executive, AI Native')
    })

    it('reads the page it already has when no board has the job', async () => {
        const { listing, requested } = await read(PAGE, {
            [PAGE]: fixture('greenhouse-embed.html'),
        })
        expect(requested).toEqual([PAGE, api('airbnb')])
        expect(listing.jobTitle).toBe('AirCover Specialist, Claims Experience')
    })

    it('reads a gh_jid on a Greenhouse board by the board url', async () => {
        const board = 'https://boards-api.greenhouse.io/v1/boards/robinhood/jobs/8319304'
        const { requested } = await read(
            'https://boards.greenhouse.io/robinhood/jobs/8319304?t=gh_src=&gh_jid=8319304',
            { [`${board}?pay_transparency=true`]: '{}' },
        )
        expect(requested).toEqual([`${board}?pay_transparency=true`])
    })

    // A host whose name is no board, so only the links on the page are tried.
    const OTHER = 'https://jobs.example-corp.com/role?gh_jid=8306554'
    const OTHER_GUESS = api('example-corp')
    const embed = (board: string, start = 'https://') =>
        `${start}boards.greenhouse.io/embed/job_board/js?for=${board}`
    const links = (...srcs: string[]) =>
        srcs.map((src) => `<script src="${src}"></script>`).join('') + '<h1>Engineer</h1>'
    const boardLinks = (...boards: string[]) => links(...boards.map((b) => embed(b)))

    it.each(['//', 'http://'])('reads a board from a link starting %s', async (start) => {
        const { listing, requested } = await read(OTHER, {
            [OTHER]: links(embed('acme', start)),
            [api('acme')]: fixture('greenhouse.json'),
        })
        expect(requested).toEqual([OTHER, api('acme')])
        expect(listing.jobTitle).toBe('Account Executive, AI Native')
    })

    it("skips Greenhouse's own site among the links", async () => {
        const { requested } = await read(OTHER, {
            [OTHER]: links('https://www.greenhouse.io/blog', embed('acme')),
            [api('acme')]: fixture('greenhouse.json'),
        })
        expect(requested).toEqual([OTHER, api('acme')])
    })

    it('tries a board linked twice, and also guessed, once', async () => {
        const page = 'https://www.acme.com/role?gh_jid=8306554'
        const { requested } = await read(page, { [page]: boardLinks('acme', 'acme') })
        expect(requested).toEqual([page, api('acme')])
    })

    it('tries at most three boards', async () => {
        const { requested } = await read(OTHER, { [OTHER]: boardLinks('a1', 'a2', 'a3', 'a4') })
        expect(requested).toEqual([OTHER, api('a1'), api('a2'), api('a3')])
        expect(requested).not.toContain(OTHER_GUESS)
    })

    it.each([
        'https://www.acme.com.au/role?gh_jid=8306554',
        'https://acme.org.uk/role?gh_jid=8306554',
        'https://careers.acme.net.nz/role?gh_jid=8306554',
        'https://acme.gov.uk/role?gh_jid=8306554',
        'https://acme.ac.uk/role?gh_jid=8306554',
        'https://acme.edu.au/role?gh_jid=8306554',
    ])('guesses the board past the country suffix of %s', async (page) => {
        const { requested } = await read(page, {
            [page]: '<h1>Engineer</h1>',
            [api('acme')]: fixture('greenhouse.json'),
        })
        expect(requested).toEqual([page, api('acme')])
    })

    it('guesses no board from a host that is only www', async () => {
        const page = 'https://www.com/role?gh_jid=8306554'
        const { requested } = await read(page, { [page]: '<h1>Engineer</h1>' })
        expect(requested).toEqual([page])
    })

    it.each(['null', '[]', '"posting"'])(
        'tries the next board when one answers %s',
        async (answer) => {
            const { listing, requested } = await read(OTHER, {
                [OTHER]: boardLinks('b1', 'b2'),
                [api('b1')]: answer,
                [api('b2')]: fixture('greenhouse.json'),
            })
            expect(requested).toEqual([OTHER, api('b1'), api('b2')])
            expect(listing.jobTitle).toBe('Account Executive, AI Native')
        },
    )

    it('ends the read on an error that is not a wrong board, like a cancel', async () => {
        const fake = fakeFetcher({
            [OTHER]: boardLinks('b1', 'b2'),
        })
        const cancelled = new DOMException('This operation was aborted', 'AbortError')
        const fetcher: Fetcher = {
            ...fake.fetcher,
            json: (url) => {
                fake.requested.push(url.toString())
                return Promise.reject(cancelled)
            },
        }
        await expect(readListing(new URL(OTHER), fetcher, NOW)).rejects.toBe(cancelled)
        expect(fake.requested).toEqual([OTHER, api('b1')])
    })
})

describe('Greenhouse postings', () => {
    const POSTING = 'https://job-boards.greenhouse.io/anthropic/jobs/4461450008'
    const base = JSON.parse(fixture('greenhouse.json')) as Record<string, unknown>
    const posting = async (patch: Record<string, unknown>) =>
        (await read(POSTING, { [GREENHOUSE_API]: JSON.stringify({ ...base, ...patch }) })).listing

    it('reads an answer that is not a posting as an empty listing', async () => {
        const { listing } = await read(POSTING, { [GREENHOUSE_API]: '[]' })
        expect(listing).toEqual(EMPTY_PARSED_LISTING)
    })

    it('reads employment and workplace from custom fields, skipping malformed ones', async () => {
        expect(
            await posting({
                metadata: [
                    null,
                    { name: 'Employment Type', value: 'Full-time' },
                    { name: 'Workplace', value: 'Remote' },
                ],
            }),
        ).toMatchObject({ employmentType: 'fullTime', workplaceType: 'remote' })
    })

    it('resolves links against the posting url, else the url read', async () => {
        const content = '<p><a href="/apply">Apply</a></p>'
        expect(
            (await posting({ content, absolute_url: 'https://careers.anthropic.com/jobs/1' }))
                .description,
        ).toBe('[Apply](https://careers.anthropic.com/apply)')
        expect((await posting({ content, absolute_url: null })).description).toBe(
            '[Apply](https://job-boards.greenhouse.io/apply)',
        )
    })

    it('falls back to the update date when it was never published', async () => {
        expect((await posting({ first_published: null })).datePosted).toEqual(new Date(2026, 7, 21))
    })

    it.each([
        ['no pay ranges', { pay_input_ranges: [] }],
        ['a pay range that is not an object', { pay_input_ranges: ['$100k'] }],
        ['pay ranges that are not a list', { pay_input_ranges: { min_cents: 1 } }],
    ])('reads no pay from %s', async (_case, patch) => {
        expect((await posting(patch)).compensation).toBeNull()
    })

    it('reads no location from one that is not an object', async () => {
        expect((await posting({ location: 'New York' })).location).toBeNull()
    })
})

describe('Jobright details', () => {
    it('takes the title without the prefix its JSON-LD adds', async () => {
        const source = fixture('jobright.html').replace(
            '"title":"Software Engineer',
            '"title":"[Remote] Software Engineer',
        )
        const { listing } = await read(JOBRIGHT_PAGE, { [JOBRIGHT_PAGE]: source })
        expect(listing.jobTitle).toBe('Software Engineer, New Grad (2027)')
    })

    it('falls back to the JSON-LD when the page state is missing', async () => {
        const source = fixture('jobright.html').replace(
            /<script id="__NEXT_DATA__"[\s\S]*?<\/script>/,
            '',
        )
        const { listing } = await read(JOBRIGHT_PAGE, { [JOBRIGHT_PAGE]: source })
        expect(listing).toMatchObject({
            jobTitle: 'Software Engineer, New Grad (2027)',
            workplaceType: null,
            location: 'New York, NY, US',
        })
    })
})

describe('which urls a source claims', () => {
    it.each([
        [
            'boards.greenhouse.io/acme/jobs/123',
            'https://boards-api.greenhouse.io/v1/boards/acme/jobs/123',
        ],
        [
            'job-boards.eu.greenhouse.io/acme/jobs/123',
            'https://boards-api.greenhouse.io/v1/boards/acme/jobs/123',
        ],
        [
            'boards.greenhouse.io/embed/job_app?for=acme&token=123',
            'https://boards-api.greenhouse.io/v1/boards/acme/jobs/123',
        ],
    ])('Greenhouse reads %s from the API', async (path, api) => {
        const { requested } = await read(`https://${path}`, {
            [`${api}?pay_transparency=true`]: '{}',
        })
        expect(requested).toEqual([`${api}?pay_transparency=true`])
    })

    it('Lever reads the posting, not its apply form, and the EU API for an EU board', async () => {
        const page = 'https://jobs.eu.lever.co/acme/e8a190f0-7a89-4c11-a6a0-452ff6234749'
        const api = 'https://api.eu.lever.co/v0/postings/acme/e8a190f0-7a89-4c11-a6a0-452ff6234749'
        const { requested } = await read(`${page}/apply`, {
            [page]: '<h1>Engineer</h1>',
            [api]: '{}',
        })
        expect(requested.sort()).toEqual([api, page])
    })

    it("Workable keeps the job when its account can't be read", async () => {
        const { listing } = await read('https://apply.workable.com/fuseenergy/j/5E494FB5A4/', {
            [WORKABLE_JOB]: fixture('workable.json'),
        })
        expect(listing).toMatchObject({ jobTitle: 'AI Inference Engineer', companyName: null })
    })

    it.each([
        ['names the account', 'https://apply.workable.com/fuseenergy/j/5E494FB5A4', true],
        ['has closed', 'https://apply.workable.com/', false],
    ])('Workable follows a short link that %s', async (_, landed, open) => {
        const short = 'https://apply.workable.com/j/5E494FB5A4'
        const { fetcher } = fakeFetcher({
            [WORKABLE_JOB]: fixture('workable.json'),
            [WORKABLE_ACCOUNT]: fixture('workable-account.json'),
        })
        const redirecting = { ...fetcher, html: () => Promise.resolve({ source: '', url: landed }) }
        const listing = readListing(new URL(short), redirecting, NOW)
        if (open) expect(await listing).toMatchObject({ companyName: 'Fuse Energy' })
        else await expect(listing).rejects.toThrow('That page no longer exists')
    })

    // The salary keys are absent, not null, from a job without pay, like the fixture's.
    it('Workable reads stated pay and leaves out a hidden location', async () => {
        const job = {
            title: 'Account Executive',
            type: 'part',
            workplace: 'on_site',
            locations: [
                { city: 'Austin', region: 'Texas', country: 'United States', hidden: false },
                { city: 'Dallas', region: 'Texas', country: 'United States', hidden: true },
            ],
            salary_from: 110000,
            salary_to: 140000,
            salary_currency_iso_code: 'USD',
            salary_frequency: 'year',
        }
        const { listing } = await read('https://apply.workable.com/fuseenergy/j/5E494FB5A4/', {
            [WORKABLE_JOB]: JSON.stringify(job),
        })
        expect(listing).toMatchObject({
            employmentType: 'partTime',
            workplaceType: 'onsite',
            location: 'Austin, Texas, United States',
            compensation: yearly(110000, 140000),
        })
    })

    it.each([null, 0])('Workable reads a floor of %s as "up to"', async (floor) => {
        const { listing } = await read('https://apply.workable.com/fuseenergy/j/5E494FB5A4/', {
            [WORKABLE_JOB]: JSON.stringify({
                title: 'Account Executive',
                salary_from: floor,
                salary_to: 140000,
                salary_currency_iso_code: 'USD',
                salary_frequency: 'year',
            }),
        })
        expect(listing.compensation).toEqual(
            basePackage({ min: null, max: 140000, currency: 'USD', period: 'year' }),
        )
    })

    it('ADP reads a closed job, answered with empty lists, as gone', async () => {
        await expect(read(ADP_PAGE, { [ADP_API]: fixture('adp-closed.json') })).rejects.toThrow(
            'That page no longer exists',
        )
    })

    it('ADP reads a floor of 0 as "up to", and an office by its label', async () => {
        const job = JSON.parse(fixture('adp.json')) as Record<string, unknown>
        const { listing } = await read(ADP_PAGE, {
            [ADP_API]: JSON.stringify({
                ...job,
                payGradeRange: {
                    minimumRate: { amountValue: 0, currencyCode: 'USD' },
                    maximumRate: { amountValue: 15, currencyCode: 'USD' },
                },
                requisitionLocations: [{ nameCode: { shortName: ' Logan Heights' } }],
            }),
        })
        expect(listing).toMatchObject({
            location: 'Logan Heights',
            compensation: basePackage({ min: null, max: 15, currency: 'USD', period: 'hour' }),
        })
    })

    const avatureField = (label: string, value: string, prose = '') => {
        const field = 'article__content__view__field'
        return `<h1>Planner</h1><div class="${field} wide"><div class="${field}__label"> ${label} </div><div class="${field}__value"> ${value} </div></div>${prose}`
    }

    // The source alone: the page heuristics find the same words again.
    it.each([
        ['Company', 'Molex', { companyName: 'Molex' }],
        ['Location(s)', 'Clatskanie, Oregon', { location: 'Clatskanie, Oregon' }],
        ['Location:', 'Austin, TX', { location: 'Austin, TX' }],
        [
            'Location(s)',
            '<ul><li>Austin, TX</li><li>Dallas, TX</li></ul>',
            { location: 'Austin, TX; Dallas, TX' },
        ],
        ['Locations', 'Austin, TX<br>Dallas, TX', { location: 'Austin, TX; Dallas, TX' }],
        ['Location', '<p>R&amp;D Park,<br>Austin</p>', { location: 'R&D Park, Austin' }],
        ['Location', '<div>Austin</div>, <div>TX</div>', { location: 'Austin, TX' }],
        ['Remote Eligible', 'Yes', { workplaceType: 'remote' }],
        ['Remote Status', 'Not Remote', { workplaceType: null }],
        ['Workplace Type', 'Hybrid', { workplaceType: 'hybrid' }],
        ['Hire Type', 'Intern', { engagementType: 'internship' }],
        ['Posting Date', '17-Dec-2026', { datePosted: new Date(2026, 11, 17) }],
    ])("Avature's source reads an employer's %s field", async (label, value, expected) => {
        const { fetcher } = fakeFetcher({ [AVATURE_PAGE]: avatureField(label, value) })
        const { listing } = await avatureSource.read(new URL(AVATURE_PAGE), fetcher, NOW)
        expect(listing).toMatchObject(expected)
    })

    it.each([
        ['N/A', 'Workplace Type', 'Hybrid', 'hybrid'],
        ['No', 'Work Model', 'Hybrid', 'hybrid'],
        ['No', 'Work Model', 'On-site', 'onsite'],
        ['N/A', 'Work Model', 'Flexible', null],
        ['No', 'Workplace Address', '12 Office Park', null],
    ])('Avature with "Remote: %s" still reads "%s: %s"', async (remote, label, value, expected) => {
        const page = avatureField('Remote', remote) + avatureField(label, value)
        const { listing } = await read(AVATURE_PAGE, { [AVATURE_PAGE]: page })
        expect(listing.workplaceType).toBe(expected)
    })

    it('Avature reads engagement and hours from separate fields', async () => {
        const page =
            avatureField('Employment Type', 'Contract') + avatureField('Schedule', 'Full time')
        const { fetcher } = fakeFetcher({ [AVATURE_PAGE]: page })
        const { listing } = await avatureSource.read(new URL(AVATURE_PAGE), fetcher, NOW)
        expect(listing).toMatchObject({ engagementType: 'contract', employmentType: 'fullTime' })
    })

    it('Avature ruling out remote outranks the word in its prose', async () => {
        const prose = '<p>You will support remote teams.</p>'
        const workplaceOf = async (answer: string) =>
            (
                await read(AVATURE_PAGE, {
                    [AVATURE_PAGE]: avatureField('Remote Eligible', answer, prose),
                })
            ).listing.workplaceType
        expect(await workplaceOf('No')).toBeNull()
        expect(await workplaceOf('Yes')).toBe('remote')
    })

    it('Lever keeps the page when its API fails', async () => {
        const { listing } = await read(LEVER_PAGE, { [LEVER_PAGE]: fixture('lever.html') })
        expect(listing).toMatchObject({
            jobTitle: 'Administrative Business Partner, Floater',
            companyName: 'Zoox',
            compensation: null,
        })
    })

    it.each([
        ['a Greenhouse page that is not a job', 'https://boards.greenhouse.io/acme'],
        ['a Greenhouse job a level down', 'https://boards.greenhouse.io/x/acme/jobs/1'],
        ['a host ending in greenhouse.io', 'https://myboards.greenhouse.io/acme/jobs/1'],
        [
            'a host starting with a board host',
            'https://boards.greenhouse.io.evil.example/acme/jobs/1',
        ],
        ['an embed path that is no job app', 'https://boards.greenhouse.io/embed/jobs/123'],
        ['an embed with no board', 'https://boards.greenhouse.io/embed/job_app?token=123'],
        ['an embed with no job', 'https://boards.greenhouse.io/embed/job_app?for=acme'],
        [
            'an embed token ending in letters',
            'https://boards.greenhouse.io/embed/job_app?for=acme&token=12x',
        ],
        [
            'an embed token starting with letters',
            'https://boards.greenhouse.io/embed/job_app?for=acme&token=x12',
        ],
        ['a gh_jid ending in letters', 'https://careers.acme.com/jobs?gh_jid=123abc'],
        ['a gh_jid starting with letters', 'https://careers.acme.com/jobs?gh_jid=abc123'],
        ['a Lever page that is not a posting', 'https://jobs.lever.co/acme'],
        ['a LinkedIn url with no job id', 'https://www.linkedin.com/company/acme'],
        ['a Jobright page that is not a listing', 'https://jobright.ai/jobs/software-engineer'],
        ['any other site', 'https://careers.acme.com/jobs/1'],
    ])('leaves %s to the generic page read', async (_case, url) => {
        const { requested, listing } = await read(url, { [url]: '<h1>Engineer</h1>' })
        expect(requested).toEqual([url])
        expect(listing.jobTitle).toBe('Engineer')
    })

    it('fails the read when a source cannot get its listing', async () => {
        await expect(read('https://boards.greenhouse.io/acme/jobs/1', {})).rejects.toThrow(
            'That page no longer exists',
        )
    })
})

describe('mergeListings', () => {
    it('takes each field from the first part that has it', () => {
        expect(
            mergeListings([
                { jobTitle: 'From source', companyName: null },
                { jobTitle: 'From JSON-LD', companyName: 'Acme', location: 'Austin' },
                { companyName: 'From page', location: 'Elsewhere', employmentType: 'fullTime' },
            ]),
        ).toEqual({
            ...EMPTY_PARSED_LISTING,
            jobTitle: 'From source',
            companyName: 'Acme',
            location: 'Austin',
            employmentType: 'fullTime',
        })
    })

    it('skips missing parts', () => {
        expect(mergeListings([null, undefined, { jobTitle: 'Engineer' }]).jobTitle).toBe('Engineer')
    })

    it('keeps onsite days only for a hybrid job', () => {
        expect(
            mergeListings([{ workplaceType: 'hybrid', onsiteDaysPerWeek: 3 }]).onsiteDaysPerWeek,
        ).toBe(3)
        expect(
            mergeListings([{ workplaceType: 'remote', onsiteDaysPerWeek: 3 }]).onsiteDaysPerWeek,
        ).toBeNull()
        expect(mergeListings([{ onsiteDaysPerWeek: 3 }]).onsiteDaysPerWeek).toBeNull()
    })

    it('lets the description fill only what the layers above left empty', async () => {
        const url = 'https://careers.acme.com/jobs/1'
        const html = `<html><head><script type="application/ld+json">${JSON.stringify({
            '@type': 'JobPosting',
            title: 'Engineer',
            jobLocationType: 'TELECOMMUTE',
            description: '<p>Pay: $90,000 - $110,000. 3 days a week in the office.</p>',
        })}</script></head><body></body></html>`
        const { listing } = await read(url, { [url]: html })
        expect(listing).toMatchObject({
            workplaceType: 'remote',
            onsiteDaysPerWeek: null,
            compensation: yearly(90000, 110000),
        })
    })

    it('takes base pay from the first part, and other kinds from any', () => {
        const extras = (...items: NewCompensationItem[]): NewCompensation => ({
            currency: null,
            hoursPerWeek: 30,
            notes: null,
            annualOverrideMin: null,
            annualOverrideMax: null,
            items,
        })
        const outranked = yearly(1, 2)!
        const merged = mergeListings([
            { compensation: yearly(90000, 110000) },
            {
                compensation: {
                    ...outranked,
                    items: [
                        ...outranked.items,
                        item('benefit', 'pto', { quantity: 20, quantityUnit: 'days' }),
                    ],
                },
            },
            { compensation: extras(item('pay', 'equity'), item('benefit', 'pto')) },
        ]).compensation
        expect(merged).toEqual({
            currency: 'USD',
            hoursPerWeek: 30,
            notes: null,
            annualOverrideMin: null,
            annualOverrideMax: null,
            items: [
                yearly(90000, 110000)!.items[0],
                item('pay', 'equity'),
                item('benefit', 'pto', { quantity: 20, quantityUnit: 'days' }),
            ],
        })
    })

    it('takes the currency from the part whose base pay wins', () => {
        const merged = mergeListings([
            {
                compensation: {
                    currency: null,
                    hoursPerWeek: null,
                    notes: null,
                    annualOverrideMin: null,
                    annualOverrideMax: null,
                    items: [item('pay', 'equity')],
                },
            },
            {
                compensation: basePackage({
                    min: 50000,
                    max: 60000,
                    currency: 'GBP',
                    period: 'year',
                }),
            },
        ]).compensation
        expect(merged?.currency).toBe('GBP')
        expect(merged?.items.map((i) => i.kind)).toEqual(['base', 'equity'])
    })

    it('drops a package that holds only hours', () => {
        const hoursOnly = {
            currency: null,
            hoursPerWeek: 40,
            notes: null,
            annualOverrideMin: null,
            annualOverrideMax: null,
            items: [],
        }
        expect(mergeListings([{ compensation: hoursOnly }]).compensation).toBeNull()
    })
})

describe('the AI layer', () => {
    const JOB_URL = 'https://careers.acme.com/jobs/1'
    const PAGE = `<html><head><title>Careers | Acme</title><script type="application/ld+json">${JSON.stringify(
        {
            '@type': 'JobPosting',
            title: 'Staff Engineer',
        },
    )}</script></head><body><h1>Join us</h1><p>Hybrid. Full-time.</p></body></html>`

    const readWith = (
        routes: Record<string, string>,
        url: string,
        answer: Partial<ParsedListing>,
    ) => {
        const fake = fakeFetcher(routes)
        const calls: { page: { url: string; html: string }; found: ParsedListing }[] = []
        const reader: ListingAiReader = (page, found) => {
            calls.push({ page, found })
            return Promise.resolve(answer)
        }
        return readListing(new URL(url), fake.fetcher, NOW, reader).then((listing) => ({
            listing,
            calls,
        }))
    }

    it('outranks the page heuristics but not JSON-LD', async () => {
        const { listing } = await readWith({ [JOB_URL]: PAGE }, JOB_URL, {
            jobTitle: 'AI title',
            workplaceType: 'remote',
            location: 'Denver, CO',
        })
        expect(listing).toMatchObject({
            jobTitle: 'Staff Engineer', // JSON-LD
            workplaceType: 'remote', // AI over the heuristics' hybrid
            employmentType: 'fullTime', // heuristics, where the AI had nothing
            location: 'Denver, CO',
        })
    })

    it("outranks JSON-LD's skills, which never carry years (sc-171)", async () => {
        const withSkills = PAGE.replace(
            '"title":"Staff Engineer"',
            '"title":"Staff Engineer","skills":"Go, SQL"',
        )
        const skills = [{ name: 'Go', years: 5 }]
        const { listing } = await readWith({ [JOB_URL]: withSkills }, JOB_URL, { skills })
        expect(listing.skills).toEqual(skills)
        const none = await readWith({ [JOB_URL]: withSkills }, JOB_URL, {})
        expect(none.listing.skills).toEqual([
            { name: 'Go', years: null },
            { name: 'SQL', years: null },
        ])
    })

    it('gets the trimmed page and the parsers result', async () => {
        const { calls } = await readWith({ [JOB_URL]: PAGE }, JOB_URL, {})
        expect(calls).toHaveLength(1)
        expect(calls[0]!.page.url).toBe(JOB_URL)
        expect(calls[0]!.page.html).toContain('<h1>Join us</h1>')
        expect(calls[0]!.found).toMatchObject({
            jobTitle: 'Staff Engineer',
            workplaceType: 'hybrid',
        })
    })

    it('reads the AI description like any other, pay and onsite days included', async () => {
        const plain = `<html><body><p>Apply now.</p></body></html>`
        const { listing } = await readWith({ [JOB_URL]: plain }, JOB_URL, {
            description: '<p>Pay: $90,000 - $110,000. 3 days a week in the office.</p>',
        })
        expect(listing).toMatchObject({
            description: 'Pay: $90,000 - $110,000. 3 days a week in the office.',
            onsiteDaysPerWeek: 3,
            compensation: yearly(90000, 110000),
        })
    })

    it('gives a source with no page its description instead (Greenhouse)', async () => {
        const { calls } = await readWith(
            { [GREENHOUSE_API]: fixture('greenhouse.json') },
            'https://job-boards.greenhouse.io/anthropic/jobs/4461450008',
            {},
        )
        expect(calls[0]!.page.url).toBe(
            'https://job-boards.greenhouse.io/anthropic/jobs/4461450008',
        )
        expect(calls[0]!.page.html).toMatch(/^<(p|h\d|div|ul|strong)/)
    })

    it('fails on a page with nothing to read', async () => {
        await expect(
            readWith({ [JOB_URL]: '<html><body></body></html>' }, JOB_URL, {}),
        ).rejects.toThrow('There was nothing on that page to read')
    })
})

describe('a page the browser sent', () => {
    const ASHBY = 'https://jobs.ashbyhq.com/ramp/34413f8d-26bf-4bbc-8ade-eb309a0e2245'
    const GREENHOUSE_PAGE = 'https://job-boards.greenhouse.io/anthropic/jobs/4461450008'
    const SENT =
        '<html><head><title>Jobs</title></head><body><h1>Account Executive</h1></body></html>'

    const readSent = (url: string, html: string, routes: Record<string, string> = {}) => {
        const fake = fakeFetcher(routes)
        return readSentPage(new URL(url), html, fake.fetcher, NOW).then((listing) => ({
            listing,
            ...fake,
        }))
    }

    it('is read in place of a request for its url', async () => {
        const { listing, requested } = await readSent(ASHBY, fixture('ashby.html'))
        expect(requested).toEqual([])
        expect(listing).toMatchObject({ jobTitle: 'Security Engineer, Cloud', companyName: 'Ramp' })
    })

    it("still asks a board's API, which has more than its page", async () => {
        const { listing, requested } = await readSent(GREENHOUSE_PAGE, SENT, {
            [GREENHOUSE_API]: fixture('greenhouse.json'),
        })
        expect(requested).toEqual([GREENHOUSE_API])
        expect(listing.jobTitle).toBe('Account Executive, AI Native')
    })

    it("is passed over for a board's own signed-out page, which is the listing", async () => {
        const app =
            '<html><head><meta property="og:site_name" content="Jobright AI"></head><body><h1>Jobs</h1></body></html>'
        const { listing, requested } = await readSent(JOBRIGHT_PAGE, app, {
            [JOBRIGHT_PAGE]: fixture('jobright.html'),
        })
        expect(requested).toEqual([JOBRIGHT_PAGE])
        expect(listing.companyName).not.toBe('Jobright AI')
        expect(listing.jobTitle).not.toBe('Jobs')
    })

    it("fails rather than read a board's app as the listing (LinkedIn, Jobright)", async () => {
        const search = 'https://www.linkedin.com/jobs/search-results/?currentJobId=4430717030'
        await expect(readSent(search, SENT)).rejects.toThrow('That page no longer exists')
        await expect(readSent(JOBRIGHT_PAGE, SENT)).rejects.toThrow(AppError)
    })

    it.each([
        'https://www.linkedin.com/jobs/collections/recommended/',
        'https://linkedin.com/jobs/search/?keywords=engineer',
        'https://de.linkedin.com/jobs/',
        'https://jobright.ai/jobs/recommend',
        'https://www.jobright.ai/jobs/recommend',
    ])("fails on a page of a board's app that names no listing: %s", async (url) => {
        await expect(readSent(url, SENT)).rejects.toThrow("Couldn't read that page")
    })

    it.each(['https://notlinkedin.com/jobs/', 'https://jobright.ai.example.com/jobs/recommend'])(
        "is read on a site whose name only looks like a board's: %s",
        async (url) => {
            const { listing } = await readSent(url, SENT)
            expect(listing.jobTitle).toBe('Account Executive')
        },
    )

    it("is read alone when the board's own request fails", async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        const { listing } = await readSent(GREENHOUSE_PAGE, SENT)
        expect(listing).toMatchObject({ jobTitle: 'Account Executive', companyName: null })
        expect(warn).toHaveBeenCalledOnce()
        warn.mockRestore()
    })
})
