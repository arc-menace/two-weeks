// A company url on a site that hosts many companies would profile the host: LinkedIn's Wikidata,
// GitHub's DNS. The platform's own homepage stays allowed, for LinkedIn the company.
import { describe, expect, it } from 'vitest'
import { companyPlatformOf } from '../../src/shared/companyPlatform'

describe('companyPlatformOf', () => {
    it.each([
        ['https://www.linkedin.com/company/acme', 'LinkedIn'],
        ['linkedin.com/company/acme/', 'LinkedIn'],
        ['https://github.com/acme', 'GitHub'],
        ['https://www.crunchbase.com/organization/acme', 'Crunchbase'],
        ['https://acme.notion.site/', 'Notion'],
        ['https://sites.google.com/view/acme', 'Google Sites'],
        ['https://job-boards.greenhouse.io/acme', 'Greenhouse'],
        ['https://jobs.lever.co/acme', 'Lever'],
        ['https://acme.wd5.myworkdayjobs.com/External', 'Workday'],
        ['https://ats.rippling.com/acme/jobs', 'Rippling'],
        ['https://en.wikipedia.org/wiki/Acme', 'Wikipedia'],
    ])('names the platform for %s', (url, platform) => {
        expect(companyPlatformOf(url)).toBe(platform)
    })

    it.each([
        ['a company site', 'https://acme.com/about'],
        ["a careers subdomain of the company's own", 'https://careers.acme.com'],
        ["a platform's own homepage", 'https://www.linkedin.com/'],
        ['a bare platform domain', 'github.com'],
        ['a lookalike domain', 'https://notlinkedin.com/company/acme'],
        ['rippling.com itself, not its job board', 'https://www.rippling.com/careers'],
        ['nothing', null],
        ['something that is not a url', 'not a url'],
    ])('passes %s', (_case, url) => {
        expect(companyPlatformOf(url)).toBeNull()
    })

    it.each([
        ['GitLab', 'https://about.gitlab.com'],
        ['GitLab Inc.', 'https://about.gitlab.com'],
        ['Y Combinator', 'https://www.ycombinator.com/companies'],
    ])("passes the platform's own site for %s", (name, url) => {
        expect(companyPlatformOf(url, name)).toBeNull()
    })

    it.each([
        ['another company', 'Acme', 'https://acme.gitlab.com'],
        ['a name that only starts with the platform', 'Xero', 'https://x.com/xero'],
        ['no name', null, 'https://about.gitlab.com'],
    ])('still names the platform for %s', (_case, name, url) => {
        expect(companyPlatformOf(url, name)).not.toBeNull()
    })
})
