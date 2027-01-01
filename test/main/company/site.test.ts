// readSite: what a homepage says about the company, and where its about and careers pages are.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readSite } from '../../../src/main/company/site'
import { fakeWeb, fixture, html } from './fakeWeb'

const HOME = 'https://acme.com/'
const read = () => readSite(new URL(HOME), 'acme.com')
const ldJson = (value: unknown) =>
    `<script type="application/ld+json">${JSON.stringify(value)}</script>`
const sentence = (n: number) =>
    `This is sentence number ${n} about what Acme does for its customers around the world.`

afterEach(() => vi.unstubAllGlobals())

describe('meta tags', () => {
    it('prefers Open Graph, and reads the document language', async () => {
        fakeWeb({
            [HOME]: {
                type: 'text/html',
                body: `<html lang="en-US"><head><title>Acme | Home</title>
                <meta property="og:title" content="Acme">
                <meta property="og:description" content="Rockets for everyone">
                <meta name="description" content="Plain description">
                <meta property="og:site_name" content="Acme Co"></head></html>`,
            },
        })
        const { site } = await read()
        expect(site).toMatchObject({
            title: 'Acme',
            description: 'Rockets for everyone',
            siteName: 'Acme Co',
            language: 'en-US',
        })
    })

    it('falls back to <title> and the plain description', async () => {
        fakeWeb({
            [HOME]: html(
                '<head><title> Acme  Rockets </title><meta name="description" content="Plain"></head>',
            ),
        })
        const { site } = await read()
        expect(site).toMatchObject({ title: 'Acme Rockets', description: 'Plain', siteName: null })
    })

    it('throws on a blocked homepage, for the caller to record as an error', async () => {
        fakeWeb({ [HOME]: { status: 403, body: 'blocked' } })
        await expect(read()).rejects.toThrow('403')
    })

    it('reads as empty when the homepage is missing', async () => {
        fakeWeb({})
        expect(await read()).toEqual({
            site: null,
            links: {},
            pages: [],
            wikidataId: null,
            careersUrl: null,
        })
    })
})

describe('schema.org Organization', () => {
    it('finds it inside @graph and a publisher', async () => {
        fakeWeb({
            [HOME]: html(
                `<head>${ldJson({
                    '@graph': [
                        {
                            '@type': 'WebSite',
                            publisher: {
                                '@type': 'Corporation',
                                url: 'https://acme.com',
                                legalName: 'Acme, Inc.',
                                foundingDate: '1949',
                            },
                        },
                    ],
                })}</head>`,
            ),
        })
        const { site } = await read()
        expect(site).toMatchObject({ legalName: 'Acme, Inc.', foundingDate: '1949' })
    })

    it("picks the one at this site's url over a partner listed first", async () => {
        fakeWeb({
            [HOME]: html(
                `<head>${ldJson([
                    {
                        '@type': 'Organization',
                        url: 'https://partner.com',
                        legalName: 'Partner LLC',
                    },
                    {
                        '@type': 'Organization',
                        url: 'https://www.acme.com/',
                        legalName: 'Acme, Inc.',
                    },
                ])}</head>`,
            ),
        })
        expect((await read()).site?.legalName).toBe('Acme, Inc.')
    })

    it('reads a headcount range and a postal address', async () => {
        fakeWeb({
            [HOME]: html(
                `<head>${ldJson({
                    '@type': 'Organization',
                    numberOfEmployees: {
                        '@type': 'QuantitativeValue',
                        minValue: 1000,
                        maxValue: 5000,
                    },
                    address: {
                        '@type': 'PostalAddress',
                        addressLocality: 'Phoenix',
                        addressRegion: 'AZ',
                        addressCountry: { '@type': 'Country', name: 'US' },
                    },
                })}</head>`,
            ),
        })
        expect((await read()).site).toMatchObject({
            employees: '1000–5000',
            address: 'Phoenix, AZ, US',
        })
    })

    it('reads an exact headcount and a lower bound', async () => {
        fakeWeb({
            [HOME]: html(
                `<head>${ldJson({ '@type': 'Organization', numberOfEmployees: 1200 })}</head>`,
            ),
        })
        expect((await read()).site?.employees).toBe('1,200')
        fakeWeb({
            [HOME]: html(
                `<head>${ldJson({ '@type': 'Organization', numberOfEmployees: { minValue: 50 } })}</head>`,
            ),
        })
        expect((await read()).site?.employees).toBe('50+')
    })
})

describe('social links', () => {
    it('takes sameAs before page links, one per network', async () => {
        fakeWeb({
            [HOME]: html(
                `<head>${ldJson({
                    '@type': 'Organization',
                    sameAs: [
                        'https://www.linkedin.com/company/acme/',
                        'https://www.wikidata.org/wiki/Q42',
                    ],
                })}</head>
                <body><a href="https://www.linkedin.com/company/acme-partner">Partner</a>
                <a href="https://github.com/acme">GitHub</a></body>`,
            ),
        })
        const { links, wikidataId } = await read()
        expect(links).toEqual({
            linkedin: 'https://www.linkedin.com/company/acme',
            github: 'https://github.com/acme',
        })
        expect(wikidataId).toBe('Q42')
    })

    it('ignores share buttons and deep links', async () => {
        fakeWeb({
            [HOME]: html(
                `<body>
                <a href="https://twitter.com/intent/tweet?text=hi">Tweet</a>
                <a href="https://www.facebook.com/sharer/sharer.php?u=acme">Share</a>
                <a href="https://github.com/acme/rockets">A repo</a>
                <a href="https://www.instagram.com/p/abc123">A post</a>
                <a href="https://x.com/acme">X</a></body>`,
            ),
        })
        expect((await read()).links).toEqual({ x: 'https://x.com/acme' })
    })
})

describe('about and careers pages', () => {
    it('finds them by path, whatever the link says', async () => {
        fakeWeb({
            [HOME]: html(
                `<body><a href="/en-us/about">Learn more</a><a href="/careers/">Work here</a></body>`,
            ),
        })
        const { site, careersUrl } = await read()
        expect(site?.aboutUrl).toBe('https://acme.com/en-us/about')
        expect(careersUrl).toBe('https://acme.com/careers/')
    })

    it('falls back to link text, which may leave the site', async () => {
        fakeWeb({
            [HOME]: html(
                `<body><a href="/our-team-and-values">About us</a>
                <a href="https://careers.acme-jobs.com/">Careers</a></body>`,
            ),
        })
        const { site, careersUrl } = await read()
        expect(site?.aboutUrl).toBe('https://acme.com/our-team-and-values')
        expect(careersUrl).toBe('https://careers.acme-jobs.com/')
    })

    it('keeps the about prose and drops nav-sized lines', async () => {
        const web = fakeWeb({
            [HOME]: html('<body><a href="/about">About</a></body>'),
            'https://acme.com/about': html(
                `<body><main><p>Contact sales</p><p>${sentence(1)}</p><ul><li>${sentence(2)}</li></ul>
                <p>${sentence(1)}</p></main></body>`,
            ),
        })
        const { site, pages } = await read()
        expect(site?.about).toBe(`${sentence(1)}\n\n${sentence(2)}`)
        expect(pages).toHaveLength(2)
        expect(web.requested).toEqual([HOME, 'https://acme.com/about'])
    })

    const aboutOf = async (body: string) => {
        fakeWeb({
            [HOME]: html('<body><a href="/about">About</a></body>'),
            'https://acme.com/about': html(`<body><main>${body}</main></body>`),
        })
        return (await read()).site?.about
    }

    // ashbyhq.com/story numbers its list this way.
    it('reads a paragraph in a list item once, without the number beside it', async () => {
        expect(
            await aboutOf(
                `<ul><div><li><span>1</span><p>${sentence(1)}</p></li>
                <li><span>2</span><p>${sentence(2)}</p></li></div></ul>`,
            ),
        ).toBe(`${sentence(1)}\n\n${sentence(2)}`)
    })

    it('reads an item of short paragraphs as one, and a line break as a space', async () => {
        const ending = 'even when it costs us the whole sale.'
        expect(
            await aboutOf(
                `<ul><li><p>Integrity comes first.</p><p>We tell customers what we know, ${ending}</p></li></ul>
                <p>${sentence(1)}<br>We are based in Ohio.</p>`,
            ),
        ).toBe(
            `Integrity comes first. We tell customers what we know, ${ending}\n\n${sentence(1)} We are based in Ohio.`,
        )
    })

    it('keeps the text an item has of its own beside a nested list', async () => {
        expect(
            await aboutOf(`<ul><li>${sentence(1)}<ul><li>${sentence(2)}</li></ul></li></ul>`),
        ).toBe(`${sentence(1)}\n\n${sentence(2)}`)
    })

    // trueanomaly.space/about-us heads each bio with the name, then the job title.
    it.each([
        'CEO and Co-Founder',
        'Chief Engineer and Co-Founder',
        'Chief Operating Officer',
        'Senior Vice President, Space Defense',
        'VP of Engineering',
        'VP of Sales and Marketing',
        'Co-founder & CEO',
        'Chief R&D Officer and President',
        'Vice President of Engineering, EMEA',
        'VP of Product & Design, CTO and Co-Founder',
    ])('skips the bio under "%s", up to the next heading', async (title) => {
        expect(
            await aboutOf(
                `<h2>Jo Bloggs</h2><h2>${title}</h2><p>${sentence(1)}</p><p>${sentence(2)}</p>
                <h2>Our mission</h2><p>${sentence(3)}</p>`,
            ),
        ).toBe(sentence(3))
    })

    it.each([
        "Our founder's story",
        'A letter from Jo Bloggs, CEO',
        'Founder of modern scheduling',
    ])('keeps what is under "%s"', async (heading) => {
        expect(await aboutOf(`<h2>${heading}</h2><p>${sentence(1)}</p>`)).toBe(sentence(1))
    })

    // Under the length cap, each took over 100 ms while the parts of a title could overlap.
    it('reads headings built to make the job title match backtrack', async () => {
        const headings = `<h2>${'vp of a / '.repeat(14)}!</h2>`.repeat(100)
        const start = performance.now()
        expect(await aboutOf(`${headings}<p>${sentence(1)}</p>`)).toBe(sentence(1))
        expect(performance.now() - start).toBeLessThan(3000)
    })

    it('does not take a heading too long for a job title as one', async () => {
        const heading = `CEO${' and CEO'.repeat(20)}`
        expect(await aboutOf(`<h2>${heading}</h2><p>${sentence(1)}</p>`)).toBe(sentence(1))
    })

    it.each([
        ['a name heading', '<h3>Jo Bloggs</h3><h4>CEO</h4>'],
        ['a name that is not a heading', '<strong>Jo Bloggs</strong><h4>CEO</h4>'],
        ['the title above the name', '<h4>CEO</h4><h3>Jo Bloggs</h3>'],
    ])('leaves out bios in list cards with %s, and keeps what follows', async (_, head) => {
        expect(
            await aboutOf(
                `<ul><li>${head}<p>${sentence(1)}</p></li><li>${head}<p>${sentence(2)}</p></li></ul>
                <p>${sentence(3)}</p>`,
            ),
        ).toBe(sentence(3))
    })

    it('leaves out a list inside a bio card, and keeps the item the cards are in', async () => {
        expect(
            await aboutOf(
                `<ul><li><h2>Leadership</h2><p>${sentence(1)}</p>
                <ul><li><h3>Jo Bloggs</h3><h4>CEO</h4><ul><li>${sentence(2)}</li></ul></li></ul></li>
                <li>${sentence(3)}</li></ul>`,
            ),
        ).toBe(`Leadership ${sentence(1)}\n\n${sentence(3)}`)
    })

    it('keeps items with a heading and text, with a space between them', async () => {
        expect(
            await aboutOf(
                `<ol><li><h3>Integrity</h3><p>${sentence(1)}</p></li>
                <li><span>2</span><h3>Care</h3><p>${sentence(2)}</p></li></ol>`,
            ),
        ).toBe(`Integrity ${sentence(1)}\n\nCare ${sentence(2)}`)
    })

    it('keeps the company text above a bio in the same item', async () => {
        expect(
            await aboutOf(
                `<ul><li><h2>Our story</h2><p>${sentence(1)}</p>
                <h3>Jo Bloggs</h3><h4>CEO</h4><p>${sentence(2)}</p></li></ul>`,
            ),
        ).toBe(`Our story ${sentence(1)}`)
    })

    it('skips a list under a job title that is outside it', async () => {
        expect(
            await aboutOf(
                `<h2>CEO</h2><ul><li><h3>Background</h3><p>${sentence(1)}</p></li></ul><h2>Our mission</h2><p>${sentence(2)}</p>`,
            ),
        ).toBe(sentence(2))
    })

    it('caps the about prose', async () => {
        const many = Array.from({ length: 40 }, (_, i) => `<p>${sentence(i)}</p>`).join('')
        fakeWeb({
            [HOME]: html('<body><a href="/about">About</a></body>'),
            'https://acme.com/about': html(`<body>${many}</body>`),
        })
        const about = (await read()).site?.about ?? ''
        expect(about.length).toBeLessThanOrEqual(1500)
        expect(about.endsWith('world.')).toBe(true)
    })

    it('does not fetch the homepage twice when it is its own about link', async () => {
        const web = fakeWeb({ [HOME]: html('<body><a href="https://acme.com/">About</a></body>') })
        const { site, careersUrl } = await read()
        expect(web.requested).toEqual([HOME])
        expect(site?.about).toBeNull()
        expect(careersUrl).toBeNull()
    })
})

describe('bot block pages', () => {
    it('throws on the page microsoft.com serves our User-Agent, though it answers 200', async () => {
        fakeWeb({
            'https://www.microsoft.com/': {
                type: 'text/html; charset=utf-8',
                body: fixture('microsoft-blocked.html'),
            },
        })
        await expect(
            readSite(new URL('https://www.microsoft.com/'), 'microsoft.com'),
        ).rejects.toThrow('a bot block page')
    })

    it.each([
        'Just a moment...',
        'Attention Required! | Cloudflare',
        'Access Denied',
        'Pardon Our Interruption',
        'Are you a robot?',
    ])('throws on a page titled "%s"', async (title) => {
        fakeWeb({ [HOME]: html(`<head><title>${title}</title></head>`) })
        await expect(read()).rejects.toThrow('a bot block page')
    })

    it('throws on a challenge page by its markup', async () => {
        fakeWeb({
            [HOME]: html(
                '<head><title>acme.com</title><script>window._cf_chl_opt={}</script></head>',
            ),
        })
        await expect(read()).rejects.toThrow('a bot block page')
    })

    it.each([
        ['a title that only mentions access', 'Access Control Systems | Acme'],
        ['a title that starts like a challenge', 'Just a moment with Acme'],
    ])('reads %s as the site', async (_case, title) => {
        fakeWeb({ [HOME]: html(`<head><title>${title}</title></head>`) })
        expect((await read()).site?.title).toBe(title)
    })

    it("reads a page that only embeds Cloudflare's form check", async () => {
        fakeWeb({
            [HOME]: html(
                '<head><title>Acme</title><script src="https://challenges.cloudflare.com/turnstile/v0/api.js"></script></head>',
            ),
        })
        expect((await read()).site?.title).toBe('Acme')
    })

    it('drops a blocked about page and keeps the homepage', async () => {
        fakeWeb({
            [HOME]: html('<head><title>Acme</title></head><body><a href="/about">About</a></body>'),
            'https://acme.com/about': html(
                `<head><title>Access Denied</title></head><p>${sentence(1)}</p>`,
            ),
        })
        const { site, pages } = await read()
        expect(site).toMatchObject({
            title: 'Acme',
            about: null,
            aboutUrl: 'https://acme.com/about',
        })
        expect(pages).toHaveLength(1)
    })
})

// Each row pairs a match with a near miss that only a pattern missing an anchor would take.
describe('pattern tables', () => {
    const linked = (...hrefs: string[]) =>
        html(`<body>${hrefs.map((href) => `<a href="${href}">Link</a>`).join('')}</body>`)

    it.each([
        [
            'linkedin',
            'https://uk.linkedin.com/company/acme/jobs',
            'https://uk.linkedin.com/company/acme',
            'https://share.example.com/?u=https://www.linkedin.com/company/acme',
        ],
        [
            'x',
            'https://twitter.com/acme?lang=en',
            'https://twitter.com/acme',
            'https://x.com/acme/status/123',
        ],
        [
            'facebook',
            'https://m.facebook.com/tracyco',
            'https://m.facebook.com/tracyco',
            'https://www.facebook.com/tr?id=1&ev=PageView',
        ],
        [
            'instagram',
            'https://www.instagram.com/acme/',
            'https://www.instagram.com/acme',
            'https://www.instagram.com/reel/abc',
        ],
        [
            'youtube',
            'https://www.youtube.com/@acme/videos',
            'https://www.youtube.com/@acme',
            'https://www.youtube.com/watch?v=abc',
        ],
        [
            'github',
            'https://github.com/acme/',
            'https://github.com/acme',
            'https://github.com/features',
        ],
        [
            'crunchbase',
            'https://www.crunchbase.com/organization/acme',
            'https://www.crunchbase.com/organization/acme',
            'https://www.example.org/?ref=https://www.crunchbase.com/organization/acme',
        ],
        [
            'glassdoor',
            'https://www.glassdoor.co.uk/Overview/Working-at-Acme-EI_IE1.htm',
            'https://www.glassdoor.co.uk/Overview/Working-at-Acme-EI_IE1.htm',
            'https://www.glassdoor.com.example.org/Overview/Working-at-Acme-EI_IE1.htm',
        ],
        [
            'wikipedia',
            'https://en.wikipedia.org/wiki/Acme_Corporation#History',
            'https://en.wikipedia.org/wiki/Acme_Corporation',
            'https://www.example.org/?ref=https://en.wikipedia.org/wiki/Acme',
        ],
    ])('reads a %s profile, and not its near miss', async (network, href, expected, nearMiss) => {
        fakeWeb({ [HOME]: linked(href) })
        expect((await read()).links).toEqual({ [network]: expected })
        // A share link carrying the profile url in its query is the sharer's, not the company's.
        fakeWeb({ [HOME]: linked(nearMiss, `https://share.example.com/?u=${href}`) })
        expect((await read()).links).toEqual({})
    })

    it.each([
        ['www.glassdoor.com', 'https://www.glassdoor.com/Reviews/Acme-Reviews-E1.htm'],
        ['glassdoor.com.au', 'https://www.glassdoor.com.au/Overview/Working-at-Acme-EI_IE1.htm'],
        ['glassdoor.de', 'https://www.glassdoor.de/Overview/Arbeit-bei-Acme-EI_IE1.htm'],
    ])("reads Glassdoor's %s site", async (_site, href) => {
        fakeWeb({ [HOME]: linked(href) })
        expect((await read()).links).toEqual({ glassdoor: href })
    })

    it.each([
        ['https://www.wikidata.org/wiki/Q42', 'Q42'],
        ['http://www.wikidata.org/entity/Q42', 'Q42'],
        ['https://www.example.org/?ref=wikidata.org/wiki/Q1', null],
        ['https://www.wikidata.org/wiki/Q42abc', null],
    ])('reads the Wikidata id in sameAs %s as %s', async (sameAs, id) => {
        fakeWeb({ [HOME]: html(`<head>${ldJson({ '@type': 'Organization', sameAs })}</head>`) })
        expect((await read()).wikidataId).toBe(id)
    })

    it.each([
        ['Your request has been blocked', 'Request blocking for ad networks'],
        ['Access Denied', 'Why access denied errors happen'],
        ['Just a moment...', 'Wait just a moment'],
        ['Just a moment…', 'Just a moment please'],
        ['Attention Required! | Cloudflare', 'Your attention required'],
        ['Are you a robot?', 'Are you a robotics engineer?'],
        ['Pardon Our Interruption', 'Beg pardon our interruption'],
        ['One more step', 'Only one more step'],
        ['Security check', 'Why a security check matters'],
        ['Human verification', 'Why human verification fails'],
        ['Unusual traffic from your network', 'Usual traffic'],
    ])('throws on a page titled "%s", and reads "%s" as the site', async (blocked, site) => {
        fakeWeb({ [HOME]: html(`<head><title>${blocked}</title></head>`) })
        await expect(read()).rejects.toThrow('a bot block page')
        fakeWeb({ [HOME]: html(`<head><title>${site}</title></head>`) })
        expect((await read()).site?.title).toBe(site)
    })

    const pageOf = async (key: 'aboutUrl' | 'careersUrl', href: string, text: string) => {
        fakeWeb({ [HOME]: html(`<body><a href="${href}">${text}</a></body>`) })
        return (await read()).site?.[key] ?? null
    }

    it.each([
        ['aboutUrl', '/about-us', 'Read', 'https://acme.com/about-us'],
        ['aboutUrl', '/fr-ca/company/', 'Read', 'https://acme.com/fr-ca/company/'],
        ['aboutUrl', '/blog/about', 'Read', null],
        ['aboutUrl', '/about/team', 'Read', null],
        ['aboutUrl', '/x', 'Our story', 'https://acme.com/x'],
        ['aboutUrl', '/x', 'Read our story', null],
        ['aboutUrl', '/x', 'Our story so far', null],
        ['careersUrl', '/en/jobs/', 'Read', 'https://acme.com/en/jobs/'],
        ['careersUrl', '/join-us', 'Read', 'https://acme.com/join-us'],
        ['careersUrl', '/blog/careers', 'Read', null],
        ['careersUrl', '/careers/engineer-123', 'Read', null],
        ['careersUrl', '/x', 'We’re hiring', 'https://acme.com/x'],
        ['careersUrl', '/x', 'Steve Jobs', null],
        ['careersUrl', '/x', 'Jobs to be done', null],
        ['careersUrl', 'https://acme.breezy.hr/', 'Open roles', 'https://acme.breezy.hr/'],
        ['careersUrl', 'mailto:jobs@acme.com', 'Jobs', null],
        ['careersUrl', "javascript:open('https://jobs.acme.com')", 'Careers', null],
    ] as const)('reads %s from <a href="%s">%s</a> as %s', async (key, href, text, expected) => {
        expect(await pageOf(key, href, text)).toBe(expected)
    })

    it('does not count the homepage as its own careers page', async () => {
        fakeWeb({ [HOME]: html('<body><a href="/">Careers</a></body>') })
        const { site, careersUrl } = await read()
        expect(site?.careersUrl).toBe(HOME)
        expect(careersUrl).toBeNull()
    })
})

describe('picking the Organization', () => {
    const orgs = async (...nodes: object[]) => {
        fakeWeb({ [HOME]: html(`<head>${ldJson(nodes)}</head>`) })
        return (await read()).site?.legalName
    }

    it('takes the first when none is at this site', async () => {
        expect(
            await orgs(
                { '@type': 'Organization', url: 'https://partner.com', legalName: 'Partner LLC' },
                { '@type': 'Organization', url: 'https://parent.com', legalName: 'Parent, Inc.' },
            ),
        ).toBe('Partner LLC')
    })

    it('counts a subtype of Organization, not a type that only starts with it', async () => {
        expect(
            await orgs(
                { '@type': 'OrganizationRole', legalName: 'A role' },
                { '@type': ['Thing', 'NewsMediaOrganization'], legalName: 'Acme News' },
            ),
        ).toBe('Acme News')
    })
})

describe('headcount', () => {
    it.each([
        [{ value: 250 }, '250'],
        [{ '@type': 'QuantitativeValue', value: { minValue: 10, maxValue: 50 } }, '10–50'],
        ['about 500', 'about 500'],
        [{ maxValue: 100 }, null],
        [{ minValue: '10' }, null],
        [true, null],
    ])('reads %j as %s', async (numberOfEmployees, employees) => {
        fakeWeb({
            [HOME]: html(`<head>${ldJson({ '@type': 'Organization', numberOfEmployees })}</head>`),
        })
        expect((await read()).site?.employees).toBe(employees)
    })
})

describe('about prose', () => {
    const aboutOf = async (...paragraphs: string[]) => {
        fakeWeb({
            [HOME]: html('<body><a href="/about">About</a></body>'),
            'https://acme.com/about': html(
                `<body>${paragraphs.map((p) => `<p>${p}</p>`).join('')}</body>`,
            ),
        })
        return (await read()).site?.about
    }
    const ofLength = (n: number, end = '.') => `${'a'.repeat(n - end.length)}${end}`

    it.each([
        ['80 characters ending in a full stop', ofLength(80), true],
        ['79 characters', ofLength(79), false],
        ['a question', ofLength(90, '?'), true],
        ['an exclamation', ofLength(90, '!'), true],
        ['a long line with no closing punctuation', `Acme. ${'a'.repeat(90)}`, false],
    ])('keeps a paragraph of %s: %s', async (_case, paragraph, kept) => {
        expect(await aboutOf(paragraph)).toBe(kept ? paragraph : null)
    })

    it('cuts a first paragraph longer than the cap', async () => {
        const about = await aboutOf(ofLength(2000))
        expect(about).toHaveLength(1500)
        expect(about?.endsWith('a…')).toBe(true)
    })

    it('counts the break between paragraphs toward the cap', async () => {
        const fits = await aboutOf(ofLength(1000), ofLength(498))
        expect(fits).toBe(`${ofLength(1000)}\n\n${ofLength(498)}`)
        expect(fits).toHaveLength(1500)
        expect(await aboutOf(ofLength(1000), ofLength(499))).toBe(ofLength(1000))
    })
})
