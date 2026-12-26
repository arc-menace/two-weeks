import { describe, expect, it } from 'vitest'
import en from '../.vitepress/i18n/en'
import { downloadLink } from '../.vitepress/theme/download/sendLink'

const linkFrom = (origin: string, path = '/download') =>
    downloadLink(origin, path, en.download.send)

describe('the link a phone sends to a computer', () => {
    it('is the download page on the same site, whatever page it was made on', () => {
        const link = linkFrom('https://two-weeks.net')
        expect(link.url).toBe('https://two-weeks.net/download')
        expect(link.shown).toBe('two-weeks.net/download')
    })

    it('keeps a local preview on its own host and port', () => {
        expect(linkFrom('http://localhost:5173').shown).toBe('localhost:5173/download')
    })

    it("keeps the visitor's language", () => {
        expect(linkFrom('https://two-weeks.net', '/fr/download').shown).toBe(
            'two-weeks.net/fr/download',
        )
    })

    it('fills in an email with no recipient, carrying the link in its body', () => {
        const mail = new URL(linkFrom('https://two-weeks.net').mailto)
        expect(mail.protocol).toBe('mailto:')
        expect(mail.pathname).toBe('')
        expect(mail.searchParams.get('subject')).toBe('Download two weeks')
        expect(mail.searchParams.get('body')).toContain('https://two-weeks.net/download')
    })
})
