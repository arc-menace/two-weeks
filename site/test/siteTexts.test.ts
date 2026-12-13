import { describe, expect, it } from 'vitest'
import { GUIDE_GROUPS } from '../.vitepress/theme/guide/nav'
import { llmsTxt, securityTxt } from '../.vitepress/siteTexts'

const SITE = {
    origin: 'https://two-weeks.net',
    description: 'A job search app.',
    email: 'contact@two-weeks.net',
}

describe('llms.txt', () => {
    it('links every guide page by its full url', () => {
        const text = llmsTxt(SITE)
        for (const page of GUIDE_GROUPS.flatMap((group) => group.pages))
            expect(text).toContain(`(https://two-weeks.net${page.link})`)
    })

    it('opens with the title and the summary quote the format asks for', () => {
        expect(llmsTxt(SITE).startsWith('# two weeks\n\n> A job search app.\n')).toBe(true)
    })
})

describe('security.txt', () => {
    it('expires a year after the build, in the form RFC 9116 asks for', () => {
        const text = securityTxt(SITE, new Date('2026-12-03T10:00:00.123Z'))
        expect(text).toContain('Contact: mailto:contact@two-weeks.net\n')
        expect(text).toContain('Expires: 2027-12-03T10:00:00Z\n')
    })
})
