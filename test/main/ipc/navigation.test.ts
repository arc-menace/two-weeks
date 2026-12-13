// The link guard's decision: which navigations stay in the app, which go to the
// OS browser, and which are dropped. A wrong 'allow' lets the sandboxed window
// navigate to a page that gets the preload bridge; a wrong 'external' hands the
// OS a scheme that could launch something.
import { describe, expect, it } from 'vitest'
import { decideLink, isAppUrl } from '../../../src/main/navigation'

const DEV = 'http://localhost:5173'
const PACKAGED_PAGE = 'file:///opt/two-weeks/resources/app/.vite/renderer/main_window/index.html'
const PACKAGED = PACKAGED_PAGE
const WINDOWS_PAGE =
    'file:///C:/Program%20Files/two-weeks/resources/app/.vite/renderer/main_window/index.html'

describe('decideLink against the dev server', () => {
    it.each([
        DEV,
        `${DEV}/`,
        `${DEV}/#/applications`,
        `${DEV}/applications/42?tab=timeline#notes`,
        `${DEV}/some/relative/href`,
    ])('allows %s as the app itself', (url) => {
        expect(decideLink(url, DEV)).toBe('allow')
    })

    it('allows the app url whether or not the configured dev url has a trailing path', () => {
        expect(decideLink(`${DEV}/x`, `${DEV}/index.html`)).toBe('allow')
    })

    it.each([
        'http://localhost:5174/',
        'http://localhost/',
        'https://localhost:5173/',
        'http://127.0.0.1:5173/',
        'http://localhost.evil.com:5173/',
        'http://localhost.evil.com/',
        'http://evil.com/?next=http://localhost:5173/',
        'http://localhost:5173@evil.com/',
    ])('sends %s out to the browser, never in the app', (url) => {
        expect(decideLink(url, DEV)).toBe('external')
    })

    it.each(['https://example.com/jobs/1', 'http://example.com', 'mailto:recruiter@example.com'])(
        'sends %s out to the browser',
        (url) => {
            expect(decideLink(url, DEV)).toBe('external')
        },
    )

    it.each([
        'javascript:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'file:///etc/passwd',
        PACKAGED_PAGE,
        'ftp://example.com/file',
        'two-weeks-asset://image/x.png',
        'vscode://open',
    ])('denies %s', (url) => {
        expect(decideLink(url, DEV)).toBe('deny')
    })

    it.each(['', 'not a url', '//example.com', '/relative/path', 'http://'])(
        'denies the malformed url %j',
        (url) => {
            expect(decideLink(url, DEV)).toBe('deny')
        },
    )

    it('is case-insensitive about the scheme and host of the app url', () => {
        expect(decideLink('HTTP://LOCALHOST:5173/x', DEV)).toBe('allow')
    })

    it('allows a blob: url minted by the dev server, since its origin is the dev server', () => {
        expect(decideLink('blob:http://localhost:5173/2c1d', DEV)).toBe('allow')
        expect(decideLink('blob:http://example.com/2c1d', DEV)).toBe('deny')
    })

    it('treats an unparseable dev url as matching nothing', () => {
        expect(decideLink(DEV, 'not a url')).toBe('external')
        expect(decideLink('https://example.com', 'not a url')).toBe('external')
    })
})

describe('decideLink in a packaged build', () => {
    it.each([
        PACKAGED_PAGE,
        `${PACKAGED_PAGE}#/applications`,
        `${PACKAGED_PAGE}?x=1#/companies/7`,
        'file:///opt/two-weeks/resources/app/.vite/renderer/main_window/../main_window/index.html',
    ])('allows %s as the app itself', (url) => {
        expect(decideLink(url, PACKAGED)).toBe('allow')
    })

    it('allows the app page on a Windows path', () => {
        expect(decideLink(`${WINDOWS_PAGE}#/applications`, WINDOWS_PAGE)).toBe('allow')
    })

    it.each([
        'file:///etc/passwd',
        'file:///home/user/Downloads/evil.html',
        'file:///C:/Users/me/Downloads/evil.html',
        'file:///opt/two-weeks/resources/app/.vite/renderer/main_window/other.html',
        'file:///opt/two-weeks/resources/app/.vite/renderer/main_window/',
        'file://evil-host/opt/two-weeks/resources/app/.vite/renderer/main_window/index.html',
    ])('denies %s, which is not the app page', (url) => {
        expect(decideLink(url, PACKAGED)).toBe('deny')
    })

    it('denies every file: url when the app url is empty', () => {
        expect(decideLink(PACKAGED_PAGE, '')).toBe('deny')
    })

    it.each([
        'http://example.com',
        'https://example.com/jobs',
        'https://localhost:5173/',
        'mailto:recruiter@example.com',
    ])('sends %s out to the browser', (url) => {
        expect(decideLink(url, PACKAGED)).toBe('external')
    })

    it.each([
        'javascript:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'blob:null/2c1d',
        'ftp://example.com/file',
        'two-weeks-asset://image/x.png',
        '',
        'not a url',
        '/relative/path',
    ])('denies %s', (url) => {
        expect(decideLink(url, PACKAGED)).toBe('deny')
    })
})

describe('isAppUrl', () => {
    it('compares origins in dev, so path, query and hash do not matter', () => {
        expect(isAppUrl(`${DEV}/a?b=c#d`, DEV)).toBe(true)
        expect(isAppUrl('http://localhost:5174/a', DEV)).toBe(false)
    })

    it('rejects a dev-server url when packaged', () => {
        expect(isAppUrl('http://localhost:5173/', PACKAGED)).toBe(false)
    })

    it('matches the packaged page by path, so query and hash do not matter', () => {
        expect(isAppUrl(`${PACKAGED_PAGE}?a=b#/c`, PACKAGED)).toBe(true)
        expect(isAppUrl('file:///opt/two-weeks/index.html', PACKAGED)).toBe(false)
    })
})
