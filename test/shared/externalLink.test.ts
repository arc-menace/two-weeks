// Which urls may leave the app. toSiteUrl turns stored company urls into links;
// isExternalLink is main's allow-list before it hands a url to the OS. A hole
// in either launches something the user never meant to open.
import { describe, expect, it } from 'vitest'
import { isExternalLink, toSiteUrl } from '../../src/shared/externalLink'

describe('toSiteUrl', () => {
    it.each([
        ['a bare domain', 'acme.com', 'https://acme.com/'],
        ['a bare domain with a path', 'acme.com/careers', 'https://acme.com/careers'],
        ['a bare domain with a port', 'acme.com:8080', 'https://acme.com:8080/'],
        ['a subdomain', 'jobs.acme.co.uk', 'https://jobs.acme.co.uk/'],
        ['an https url', 'https://acme.com', 'https://acme.com/'],
        ['an http url, left as http', 'http://acme.com', 'http://acme.com/'],
        ['an upper-case scheme and host', 'HTTPS://Acme.COM/Jobs?q=1', 'https://acme.com/Jobs?q=1'],
        ['a url with a query and fragment', 'acme.com/a?b=c#d', 'https://acme.com/a?b=c#d'],
        ['an IPv4 address', '192.168.1.1', 'https://192.168.1.1/'],
        ['surrounding whitespace', '  \t acme.com \n', 'https://acme.com/'],
    ])('accepts %s', (_label, raw, expected) => {
        expect(toSiteUrl(raw)?.href).toBe(expected)
    })

    it.each([
        ['null', null],
        ['an empty string', ''],
        ['only spaces', '   '],
        ['only a newline and tab', '\n\t'],
        ['a javascript: url', 'javascript:alert(1)'],
        ['a javascript:// url', 'javascript://acme.com/%0aalert(1)'],
        ['a data: url', 'data:text/html,<script>alert(1)</script>'],
        ['a data:// url', 'data://acme.com'],
        ['a file: url', 'file:///etc/passwd'],
        ['a ftp: url', 'ftp://acme.com'],
        ['a mailto:// url', 'mailto://acme.com'],
        ['a custom scheme', 'two-weeks-asset://image/logo.png'],
        ['a bare scheme with no host', 'https://'],
        ['a bare scheme-like prefix', '://acme.com'],
        ['a single-label host', 'acme'],
        ['localhost', 'localhost'],
        ['localhost with a scheme and port', 'http://localhost:3000'],
        ['text with spaces', 'garbage text'],
        ['a space inside the host', 'http://acme .com'],
        ['a space inside the scheme', 'ht tp://acme.com'],
    ])('rejects %s', (_label, raw) => {
        expect(toSiteUrl(raw)).toBeNull()
    })
})

describe('isExternalLink', () => {
    it.each([
        ['an https url', 'https://acme.com/jobs'],
        ['an http url', 'http://acme.com'],
        ['a mailto link', 'mailto:recruiter@acme.com'],
        ['a tel link', 'tel:+15551234567'],
        ['an sms link', 'sms:+15551234567'],
        ['an Apple Maps link', 'maps://?saddr=Home&daddr=Work&dirflg=d'],
        ['an upper-case scheme', 'HTTPS://ACME.COM'],
        ['a url with leading whitespace', '  https://acme.com'],
    ])('allows %s', (_label, url) => {
        expect(isExternalLink(url)).toBe(true)
    })

    it.each([
        ['a javascript: url', 'javascript:alert(1)'],
        ['a javascript: url with leading whitespace', '  javascript:alert(1)'],
        ['a javascript: url split by a tab', 'java\tscript:alert(1)'],
        ['an upper-case javascript: url', 'JAVASCRIPT:alert(1)'],
        ['a data: url', 'data:text/html,hi'],
        ['a file: url', 'file:///etc/passwd'],
        ['a ftp: url', 'ftp://acme.com'],
        ['the app asset scheme', 'two-weeks-asset://image/logo.png'],
        ['a custom protocol handler', 'vscode://open?path=/etc/passwd'],
        ['a scheme-relative url', '//acme.com'],
        ['a bare domain', 'acme.com'],
        ['a path', '/etc/passwd'],
        ['an empty string', ''],
        ['whitespace', '   '],
        ['garbage', 'not a url at all'],
    ])('blocks %s', (_label, url) => {
        expect(isExternalLink(url)).toBe(false)
    })
})
