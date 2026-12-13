// fetchSiteIcon talks to arbitrary web servers, so these tests run it against a
// local node:http server that scripts each route. They guard the parts that are
// invisible when broken: candidate ranking, redirects resolving relative hrefs,
// the byte caps (a page is truncated, an icon is rejected), sniffing over
// Content-Type, and never throwing at an unreachable or hostile site.
//
// The module bounds each request with AbortSignal.timeout(), which runs on
// node's internal timer and is out of reach of fake timers. The timeout tests
// replace it with a signal the test aborts once the server has seen the
// request, so nothing waits on a clock.
import {
    createServer,
    type IncomingHttpHeaders,
    type IncomingMessage,
    type Server,
    type ServerResponse,
} from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { lookUpSiteIcon } from '../../../src/main/images/siteIcon'
import { MAX_SCRAPED_IMAGE_BYTES } from '../../../src/shared/imageAsset'
import { PNG_BYTES } from '../helpers/factories'

// Most tests here are about which bytes come back; `blocked` has its own describe.
const fetchSiteIcon = async (url: string | null) => (await lookUpSiteIcon(url)).bytes

type Handler = (req: IncomingMessage, res: ServerResponse) => void
type Reply = {
    status?: number
    headers?: Record<string, string | number>
    body?: string | Uint8Array
}
type Route = Reply | Handler
type Hit = { path: string; headers: IncomingHttpHeaders }

type Site = {
    origin: string
    routes: Record<string, Route>
    hits: Hit[]
    paths: () => string[]
}

const servers: Server[] = []

async function serve(routes: Record<string, Route> = {}): Promise<Site> {
    const hits: Hit[] = []
    const site: Site = { origin: '', routes, hits, paths: () => hits.map((hit) => hit.path) }
    const server = createServer((req, res) => {
        const path = new URL(req.url ?? '/', 'http://local').pathname
        hits.push({ path, headers: req.headers })
        const route = site.routes[path]
        if (typeof route === 'function') return route(req, res)
        if (!route) {
            res.writeHead(404, { 'content-type': 'text/html' })
            res.end('<h1>Not found</h1>')
            return
        }
        res.writeHead(route.status ?? 200, route.headers)
        res.end(route.body)
    })
    servers.push(server)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    site.origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    return site
}

afterEach(async () => {
    vi.restoreAllMocks()
    await Promise.all(
        servers.splice(0).map((server) => {
            server.closeAllConnections()
            return new Promise<void>((resolve) => server.close(() => resolve()))
        }),
    )
})

const page = (head: string, extra = ''): Reply => ({
    headers: { 'content-type': 'text/html' },
    body: `<!doctype html><html><head>${head}</head><body>${extra}</body></html>`,
})
const redirect = (to: string, status = 302): Reply => ({ status, headers: { location: to } })
const json = (value: unknown): Reply => ({
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(value),
})

/** A valid PNG that is told apart from the others by its last byte. */
const pngBytes = (tag: number) => new Uint8Array([...PNG_BYTES, tag])
const png = (tag: number, type = 'image/png'): Reply => ({
    headers: { 'content-type': type },
    body: pngBytes(tag),
})

function expectIcon(actual: Uint8Array | null, tag: number) {
    expect(actual).not.toBeNull()
    expect(Buffer.compare(actual!, pngBytes(tag))).toBe(0)
}

/** Which icon urls are tried, in order, when every one of them is a 404. */
async function triedInOrder(head: string, routes: Record<string, Route> = {}) {
    const site = await serve({ '/': page(head), ...routes })
    expect(await fetchSiteIcon(site.origin)).toBeNull()
    return site.paths().filter((path) => path !== '/' && path !== '/manifest.json')
}

/** Streams `chunk` until the client hangs up; resolves `closed` when it does. */
function endless(
    chunk: Uint8Array,
    first?: string | Uint8Array,
    headers: Record<string, string> = {},
    status = 200,
) {
    let onClosed = () => {}
    const closed = new Promise<void>((resolve) => (onClosed = resolve))
    const handler: Handler = (_req, res) => {
        res.writeHead(status, headers)
        res.on('close', onClosed)
        if (first) res.write(first)
        const pump = () => {
            while (!res.destroyed && res.write(chunk));
            if (!res.destroyed) res.once('drain', pump)
        }
        pump()
    }
    return { handler, closed }
}

describe('fetchSiteIcon input', () => {
    it.each([
        ['null', null],
        ['an empty string', ''],
        ['whitespace', '   \t'],
        ['text that is not a url', 'not a url'],
        ['a bare scheme', 'http://'],
        ['a host with no dot', 'localhost'],
        ['a file url', 'file:///etc/passwd'],
        ['an ftp url', 'ftp://files.example.com'],
        ['a javascript url', 'javascript:alert(1)'],
        ['a data url', 'data:text/html,hello'],
    ])('returns null without fetching for %s', async (_label, input) => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch')
        expect(await fetchSiteIcon(input)).toBeNull()
        expect(fetchSpy).not.toHaveBeenCalled()
    })

    it('refuses a dotless host even when a server is listening there', async () => {
        const site = await serve({ '/favicon.ico': png(1) })
        const port = new URL(site.origin).port
        expect(await fetchSiteIcon(`http://localhost:${port}`)).toBeNull()
        expect(site.hits).toEqual([])
    })

    it('uses plain http as given and does not upgrade it', async () => {
        const site = await serve({ '/favicon.ico': png(1) })
        expectIcon(await fetchSiteIcon(site.origin), 1)
        expect(site.paths()).toEqual(['/', '/favicon.ico'])
    })

    it('puts https on a bare host, which a plain-http server cannot answer', async () => {
        const site = await serve({ '/favicon.ico': png(1) })
        const bare = site.origin.replace('http://', '')
        expect(await fetchSiteIcon(bare)).toBeNull()
        expect(site.hits).toEqual([])
    })

    it('trims the url it is given', async () => {
        const site = await serve({ '/favicon.ico': png(1) })
        expectIcon(await fetchSiteIcon(`  ${site.origin}  `), 1)
    })

    it('does not throw when nothing is listening', async () => {
        const site = await serve()
        const origin = site.origin
        servers.splice(0).forEach((server) => server.close())
        expect(await fetchSiteIcon(origin)).toBeNull()
    })

    it('identifies itself with a user agent and asks for the right types', async () => {
        const site = await serve({ '/': page('<link rel="icon" href="/i.png">'), '/i.png': png(1) })
        await fetchSiteIcon(site.origin)

        const [home, icon] = site.hits
        expect(home?.headers['user-agent']).toMatch(/two-weeks/)
        expect(home?.headers.accept).toBe('text/html')
        expect(icon?.headers['user-agent']).toMatch(/two-weeks/)
        expect(icon?.headers.accept).toBe('image/*')
    })
})

describe('fetchSiteIcon link discovery', () => {
    it('resolves an href relative to the page it was found on', async () => {
        const site = await serve({
            '/docs/page.html': page('<link rel="icon" href="icon.png">'),
            '/docs/icon.png': png(1),
        })
        expectIcon(await fetchSiteIcon(`${site.origin}/docs/page.html`), 1)
    })

    it('resolves root-relative and dot-dot hrefs', async () => {
        const root = await serve({
            '/docs/page.html': page('<link rel="icon" href="/static/a.png">'),
            '/static/a.png': png(1),
        })
        expectIcon(await fetchSiteIcon(`${root.origin}/docs/page.html`), 1)

        const up = await serve({
            '/docs/page.html': page('<link rel="icon" href="../up/b.png">'),
            '/up/b.png': png(2),
        })
        expectIcon(await fetchSiteIcon(`${up.origin}/docs/page.html`), 2)
    })

    it('follows an absolute href to another server', async () => {
        const cdn = await serve({ '/logo.png': png(7) })
        const site = await serve({ '/': page(`<link rel="icon" href="${cdn.origin}/logo.png">`) })
        expectIcon(await fetchSiteIcon(site.origin), 7)
        expect(site.paths()).toEqual(['/'])
    })

    it('follows a protocol-relative href', async () => {
        const cdn = await serve({ '/logo.png': png(7) })
        const host = cdn.origin.replace('http:', '')
        const site = await serve({ '/': page(`<link rel="icon" href="${host}/logo.png">`) })
        expectIcon(await fetchSiteIcon(site.origin), 7)
    })

    it.each([
        ['icon', '<link rel="icon" href="/a.png">'],
        ['shortcut icon', '<link rel="shortcut icon" href="/a.png">'],
        ['apple-touch-icon', '<link rel="apple-touch-icon" href="/a.png">'],
        ['apple-touch-icon-precomposed', '<link rel="apple-touch-icon-precomposed" href="/a.png">'],
        ['an upper-case tag and attributes', '<LINK REL="ICON" HREF="/a.png">'],
        ['single quotes', "<link rel='icon' href='/a.png'>"],
        ['unquoted values', '<link rel=icon href=/a.png>'],
        ['href before rel', '<link href="/a.png" rel="icon">'],
        ['a tag split across lines', '<link\n  rel="icon"\n  type="image/png"\n  href="/a.png"\n>'],
        ['spaces around the equals sign', '<link rel = "icon" href = "/a.png">'],
    ])('finds an icon declared as %s', async (_label, head) => {
        const site = await serve({ '/': page(head), '/a.png': png(3) })
        expectIcon(await fetchSiteIcon(site.origin), 3)
    })

    it('ignores links that are not icons, have no href, or have no rel', async () => {
        const head = [
            '<link rel="stylesheet" href="/style.css">',
            '<link rel="preload" href="/font.woff2">',
            '<link rel="icon">',
            '<link href="/norel.png">',
            '<link rel="" href="/emptyrel.png">',
        ].join('')
        expect(await triedInOrder(head)).toEqual(['/favicon.ico'])
    })

    it('skips an href that cannot be resolved and uses the next one', async () => {
        const head = '<link rel="icon" href="http://[bad"><link rel="icon" href="/ok.png">'
        const site = await serve({ '/': page(head), '/ok.png': png(4) })
        expectIcon(await fetchSiteIcon(site.origin), 4)
    })

    it('reads an icon embedded as a data url', async () => {
        const data = Buffer.from(pngBytes(9)).toString('base64')
        const site = await serve({
            '/': page(`<link rel="icon" href="data:image/png;base64,${data}">`),
        })
        expectIcon(await fetchSiteIcon(site.origin), 9)
        expect(site.paths()).toEqual(['/'])
    })

    it.each([
        ['a file url', 'file:///etc/passwd'],
        ['a javascript url', 'javascript:alert(1)'],
        ['an ftp url', 'ftp://files.example.com/a.png'],
    ])('never fetches an icon href that is %s', async (_label, href) => {
        const site = await serve({
            '/': page(`<link rel="icon" href="${href}">`),
            '/favicon.ico': png(5),
        })
        expectIcon(await fetchSiteIcon(site.origin), 5)
    })
})

describe('fetchSiteIcon candidate ranking', () => {
    it('tries apple-touch-icon, then icon, then /favicon.ico, whatever the page order', async () => {
        const head = '<link rel="icon" href="/i.png"><link rel="apple-touch-icon" href="/t.png">'
        expect(await triedInOrder(head)).toEqual(['/t.png', '/i.png', '/favicon.ico'])
    })

    it('never tries a mask-icon, which is a one-colour silhouette', async () => {
        const head = '<link rel="mask-icon" href="/mask.svg"><link rel="icon" href="/i.png">'
        expect(await triedInOrder(head)).toEqual(['/i.png', '/favicon.ico'])
    })

    it('ranks the kind above the size', async () => {
        const head =
            '<link rel="icon" sizes="512x512" href="/big.png">' +
            '<link rel="apple-touch-icon" sizes="16x16" href="/small-touch.png">'
        expect(await triedInOrder(head)).toEqual(['/small-touch.png', '/big.png', '/favicon.ico'])
    })

    it('puts manifest icons ahead of apple-touch-icon whatever their size', async () => {
        const head =
            '<link rel="apple-touch-icon" sizes="512x512" href="/t.png">' +
            '<link rel="manifest" href="/manifest.json">'
        const routes = { '/manifest.json': json({ icons: [{ src: '/m.png', sizes: '16x16' }] }) }
        expect(await triedInOrder(head, routes)).toEqual(['/m.png', '/t.png', '/favicon.ico'])
    })

    it('breaks a tie within a kind by the larger declared size', async () => {
        const head =
            '<link rel="icon" sizes="16x16" href="/16.png">' +
            '<link rel="icon" sizes="48x48" href="/48.png">' +
            '<link rel="icon" sizes="32x32" href="/32.png">'
        expect(await triedInOrder(head)).toEqual(['/48.png', '/32.png', '/16.png', '/favicon.ico'])
    })

    it('takes the largest edge when an icon declares several sizes', async () => {
        const head =
            '<link rel="icon" sizes="16x16 64x64" href="/multi.png">' +
            '<link rel="icon" sizes="48x48" href="/48.png">'
        expect(await triedInOrder(head)).toEqual(['/multi.png', '/48.png', '/favicon.ico'])
    })

    it.each([
        ['an upper-case X', '64X64'],
        ['a multiplication sign', '64×64'],
        ['spaces around the x', '64 x 64'],
    ])('reads a size written with %s', async (_label, sizes) => {
        const head = `<link rel="icon" sizes="${sizes}" href="/a.png"><link rel="icon" sizes="48x48" href="/b.png">`
        expect(await triedInOrder(head)).toEqual(['/a.png', '/b.png', '/favicon.ico'])
    })

    it('treats sizes="any" as larger than any raster size', async () => {
        const head =
            '<link rel="icon" sizes="512x512" href="/raster.png">' +
            '<link rel="icon" sizes="any" href="/vector.svg">'
        expect(await triedInOrder(head)).toEqual(['/vector.svg', '/raster.png', '/favicon.ico'])
    })

    it('puts an icon with no declared size after the sized ones in its kind', async () => {
        const head =
            '<link rel="icon" href="/plain.png"><link rel="icon" sizes="16x16" href="/16.png">'
        expect(await triedInOrder(head)).toEqual(['/16.png', '/plain.png', '/favicon.ico'])
    })

    it('treats an unparseable sizes value as no size', async () => {
        const head =
            '<link rel="icon" sizes="huge" href="/huge.png"><link rel="icon" sizes="16x16" href="/16.png">'
        expect(await triedInOrder(head)).toEqual(['/16.png', '/huge.png', '/favicon.ico'])
    })

    it('keeps page order for icons that tie on kind and size', async () => {
        const head =
            '<link rel="icon" sizes="32x32" href="/first.png">' +
            '<link rel="icon" sizes="32x32" href="/second.png">' +
            '<link rel="icon" sizes="32x32" href="/third.png">'
        expect(await triedInOrder(head)).toEqual([
            '/first.png',
            '/second.png',
            '/third.png',
            '/favicon.ico',
        ])
    })

    it('orders manifest icons by size too', async () => {
        const head = '<link rel="manifest" href="/manifest.json">'
        const routes = {
            '/manifest.json': json({
                icons: [
                    { src: '/192.png', sizes: '192x192' },
                    { src: '/512.png', sizes: '512x512' },
                    { src: '/none.png' },
                ],
            }),
        }
        expect(await triedInOrder(head, routes)).toEqual([
            '/512.png',
            '/192.png',
            '/none.png',
            '/favicon.ico',
        ])
    })

    it('requests a url once when several candidates name it', async () => {
        const head =
            '<link rel="icon" href="/same.png"><link rel="apple-touch-icon" href="/same.png">' +
            '<link rel="icon" href="/same.png">'
        expect(await triedInOrder(head)).toEqual(['/same.png', '/favicon.ico'])
    })

    it('does not request /favicon.ico again when the page already declares it', async () => {
        const head =
            '<link rel="icon" href="/favicon.ico"><link rel="apple-touch-icon" href="/touch.png">'
        expect(await triedInOrder(head)).toEqual(['/touch.png', '/favicon.ico'])
    })
})

describe('fetchSiteIcon manifest', () => {
    const manifestPage = page('<link rel="manifest" href="/static/site.webmanifest">')

    it('resolves manifest icon paths against the manifest url', async () => {
        const site = await serve({
            '/': manifestPage,
            '/static/site.webmanifest': json({ icons: [{ src: 'img/a.png', sizes: '192x192' }] }),
            '/static/img/a.png': png(1),
        })
        expectIcon(await fetchSiteIcon(site.origin), 1)
    })

    it('prefers a working manifest icon over apple-touch-icon', async () => {
        const site = await serve({
            '/': page(
                '<link rel="apple-touch-icon" href="/t.png"><link rel="manifest" href="/m.json">',
            ),
            '/m.json': json({ icons: [{ src: '/m.png', sizes: '192x192' }] }),
            '/m.png': png(1),
            '/t.png': png(2),
        })
        expectIcon(await fetchSiteIcon(site.origin), 1)
    })

    it('falls through to the next candidate when the manifest icon is missing', async () => {
        const site = await serve({
            '/': page(
                '<link rel="apple-touch-icon" href="/t.png"><link rel="manifest" href="/m.json">',
            ),
            '/m.json': json({ icons: [{ src: '/gone.png', sizes: '192x192' }] }),
            '/t.png': png(2),
        })
        expectIcon(await fetchSiteIcon(site.origin), 2)
    })

    it('uses only the first manifest link on the page', async () => {
        const site = await serve({
            '/': page(
                '<link rel="manifest" href="/one.json"><link rel="manifest" href="/two.json">',
            ),
            '/one.json': json({ icons: [{ src: '/one.png' }] }),
            '/two.json': json({ icons: [{ src: '/two.png' }] }),
        })
        await fetchSiteIcon(site.origin)
        expect(site.paths()).toContain('/one.json')
        expect(site.paths()).not.toContain('/two.json')
    })

    it('skips a manifest icon whose src is not a url and keeps the others', async () => {
        const site = await serve({
            '/': manifestPage,
            '/static/site.webmanifest': json({
                icons: [{ src: 'http://[bad' }, { src: '/good.png', sizes: '48x48' }],
            }),
            '/good.png': png(8),
        })
        expectIcon(await fetchSiteIcon(site.origin), 8)
    })

    it('skips a manifest icon entry that is not an object and keeps the others', async () => {
        const site = await serve({
            '/': manifestPage,
            '/static/site.webmanifest': json({
                icons: [null, 'a.png', { src: '/good.png', sizes: '48x48' }],
            }),
            '/good.png': png(8),
        })
        expectIcon(await fetchSiteIcon(site.origin), 8)
    })

    it.each([
        ['a 404', { status: 404, body: 'nope' }],
        ['a 500', { status: 500, body: '{}' }],
        ['invalid json', { body: '{not json' }],
        ['json that is not an object with icons', json([1, 2, 3])],
        ['an icons value that is not a list', json({ icons: 'a.png' })],
        ['icons with no src', json({ icons: [{ sizes: '192x192' }, { src: 42 }] })],
    ] as [string, Reply][])('ignores a manifest that is %s', async (_label, manifest) => {
        const site = await serve({
            '/': manifestPage,
            '/static/site.webmanifest': manifest,
            '/favicon.ico': png(6),
        })
        expectIcon(await fetchSiteIcon(site.origin), 6)
    })
})

describe('fetchSiteIcon fallbacks', () => {
    it('uses /favicon.ico when the page declares nothing', async () => {
        const site = await serve({ '/': page(''), '/favicon.ico': png(1) })
        expectIcon(await fetchSiteIcon(site.origin), 1)
    })

    it('uses /favicon.ico at the site root even when given a deep url', async () => {
        const site = await serve({ '/favicon.ico': png(1) })
        expectIcon(await fetchSiteIcon(`${site.origin}/a/b/c.html?x=1#top`), 1)
        expect(site.paths()).toEqual(['/a/b/c.html', '/favicon.ico'])
    })

    it.each([404, 500, 503])('still tries /favicon.ico when the page is a %i', async (status) => {
        const site = await serve({
            '/': { status, body: '<link rel="icon" href="/ignored.png">' },
            '/favicon.ico': png(1),
        })
        expectIcon(await fetchSiteIcon(site.origin), 1)
        expect(site.paths()).not.toContain('/ignored.png')
    })

    it('still tries /favicon.ico when the page is not html', async () => {
        const site = await serve({ '/': json({ hello: 'world' }), '/favicon.ico': png(1) })
        expectIcon(await fetchSiteIcon(site.origin), 1)
    })

    it('moves on to the next candidate after a failure', async () => {
        const site = await serve({
            '/': page(
                '<link rel="apple-touch-icon" href="/gone.png">' +
                    '<link rel="icon" sizes="64x64" href="/error.png">' +
                    '<link rel="icon" sizes="32x32" href="/good.png">',
            ),
            '/error.png': { status: 500, body: pngBytes(1) },
            '/good.png': png(2),
        })
        expectIcon(await fetchSiteIcon(site.origin), 2)
        expect(site.paths()).toEqual(['/', '/gone.png', '/error.png', '/good.png'])
    })

    it('returns null when the site has no usable icon', async () => {
        const site = await serve({ '/': page('<link rel="icon" href="/a.png">') })
        expect(await fetchSiteIcon(site.origin)).toBeNull()
    })

    it('does not accept an error status that carries a real image', async () => {
        const site = await serve({ '/favicon.ico': { status: 404, body: pngBytes(1) } })
        expect(await fetchSiteIcon(site.origin)).toBeNull()
    })
})

describe('lookUpSiteIcon blocked', () => {
    it.each([401, 403])(
        'reports blocked when the homepage is a %i and no icon answers',
        async (status) => {
            const site = await serve({ '/': { status, body: 'Access Denied' } })
            expect(await lookUpSiteIcon(site.origin)).toEqual({ bytes: null, blocked: true })
        },
    )

    it.each([
        ['an "Access Denied" title', '<title>Access Denied</title>'],
        ['a Cloudflare challenge', '<title>Just a moment...</title>'],
    ])('reports blocked when the homepage is a 200 with %s', async (_label, head) => {
        const site = await serve({ '/': page(head) })
        expect(await lookUpSiteIcon(site.origin)).toEqual({ bytes: null, blocked: true })
    })

    it.each([404, 429, 500, 503])('does not report blocked for a %i homepage', async (status) => {
        const site = await serve({ '/': { status, body: 'nope' } })
        expect(await lookUpSiteIcon(site.origin)).toEqual({ bytes: null, blocked: false })
    })

    it('does not report blocked for a normal page with no icon', async () => {
        const site = await serve({ '/': page('<title>Acme</title>') })
        expect(await lookUpSiteIcon(site.origin)).toEqual({ bytes: null, blocked: false })
    })

    it('returns the icon, not blocked, when a refused homepage still has a favicon', async () => {
        const site = await serve({ '/': { status: 403, body: 'no' }, '/favicon.ico': png(1) })
        const result = await lookUpSiteIcon(site.origin)
        expect(result.blocked).toBe(false)
        expectIcon(result.bytes, 1)
    })
})

describe('fetchSiteIcon sniffing', () => {
    const wav = new TextEncoder().encode('RIFF\0\0\0\0WAVEfmt ')
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>')

    it.each([
        ['text/plain', 'text/plain'],
        ['application/octet-stream', 'application/octet-stream'],
        ['text/html', 'text/html'],
        ['no content type', undefined],
    ])('accepts a real png served as %s', async (_label, type) => {
        const site = await serve({
            '/favicon.ico': { headers: type ? { 'content-type': type } : {}, body: pngBytes(1) },
        })
        expectIcon(await fetchSiteIcon(site.origin), 1)
    })

    it('accepts an svg by its text, whatever it is served as', async () => {
        const site = await serve({
            '/favicon.ico': { headers: { 'content-type': 'text/plain' }, body: svg },
        })
        const result = await fetchSiteIcon(site.origin)
        expect(Buffer.from(result!).toString()).toContain('<svg')
    })

    it.each([
        ['an html page served as image/png', page('<title>Oops</title>').body!],
        ['a wav file served as image/png', wav],
        ['plain text', 'just some words'],
        ['an empty body', ''],
    ])('rejects %s', async (_label, body) => {
        const site = await serve({
            '/favicon.ico': { headers: { 'content-type': 'image/png' }, body },
        })
        expect(await fetchSiteIcon(site.origin)).toBeNull()
    })

    it('rejects a soft-404 for a candidate and takes the next one', async () => {
        const site = await serve({
            '/': page('<link rel="icon" href="/soft.png"><link rel="icon" href="/hard.png">'),
            '/soft.png': {
                headers: { 'content-type': 'image/png' },
                body: '<html>Not found</html>',
            },
            '/hard.png': png(3),
        })
        expectIcon(await fetchSiteIcon(site.origin), 3)
    })
})

describe('fetchSiteIcon redirects', () => {
    it('follows a chain of 301 and 302 redirects to the page', async () => {
        const site = await serve({
            '/': redirect('/a', 301),
            '/a': redirect('/b', 302),
            '/b': redirect('/c', 301),
            '/c': page('<link rel="icon" href="/real.png">'),
            '/real.png': png(1),
        })
        expectIcon(await fetchSiteIcon(site.origin), 1)
    })

    it.each([301, 302, 303, 307, 308])('follows a %i', async (status) => {
        const site = await serve({
            '/': redirect('/home', status),
            '/home': page('<link rel="icon" href="/real.png">'),
            '/real.png': png(1),
        })
        expectIcon(await fetchSiteIcon(site.origin), 1)
    })

    it('resolves a relative href against the page the redirects landed on', async () => {
        const site = await serve({
            '/': redirect('/en/us/index.html'),
            '/en/us/index.html': page('<link rel="icon" href="icon.png">'),
            '/en/us/icon.png': png(1),
            '/icon.png': png(2),
        })
        expectIcon(await fetchSiteIcon(site.origin), 1)
    })

    it('resolves against the new host when the redirect leaves the site', async () => {
        const target = await serve({
            '/home/': page('<link rel="icon" href="icon.png">'),
            '/home/icon.png': png(1),
        })
        const site = await serve({ '/': redirect(`${target.origin}/home/`) })

        expectIcon(await fetchSiteIcon(site.origin), 1)
        expect(site.paths()).toEqual(['/'])
    })

    it('follows a redirect on the icon itself', async () => {
        const site = await serve({
            '/': page('<link rel="icon" href="/old.png">'),
            '/old.png': redirect('/mid.png', 301),
            '/mid.png': redirect('/new.png'),
            '/new.png': png(1),
        })
        expectIcon(await fetchSiteIcon(site.origin), 1)
    })

    it('follows a redirect on /favicon.ico', async () => {
        const site = await serve({
            '/favicon.ico': redirect('/assets/fav.png'),
            '/assets/fav.png': png(1),
        })
        expectIcon(await fetchSiteIcon(site.origin), 1)
    })

    it('falls back to /favicon.ico when the page redirects in a loop', async () => {
        const site = await serve({
            '/': redirect('/loop'),
            '/loop': redirect('/'),
            '/favicon.ico': png(1),
        })
        expectIcon(await fetchSiteIcon(site.origin), 1)
        expect(site.hits.length).toBeLessThan(50)
    })

    it('gives up on an icon that redirects in a loop', async () => {
        const site = await serve({
            '/favicon.ico': redirect('/loop'),
            '/loop': redirect('/favicon.ico'),
        })
        expect(await fetchSiteIcon(site.origin)).toBeNull()
        expect(site.hits.length).toBeLessThan(50)
    })

    it('falls back when the page redirects to an error', async () => {
        const site = await serve({ '/': redirect('/gone'), '/favicon.ico': png(1) })
        expectIcon(await fetchSiteIcon(site.origin), 1)
    })

    it('does not follow a redirect to a non-http scheme', async () => {
        const site = await serve({
            '/': redirect('file:///etc/passwd'),
            '/favicon.ico': png(1),
        })
        expectIcon(await fetchSiteIcon(site.origin), 1)
    })
})

describe('fetchSiteIcon page size cap', () => {
    const link = '<link rel="icon" href="/real.png">'
    const pad = `<!-- ${'x'.repeat(600 * 1024)} -->`
    const documentOf = (inner: string) => `<!doctype html><html><head>${inner}</head></html>`

    it('reads the top of a page that is longer than the cap, with a content-length', async () => {
        const body = Buffer.from(documentOf(link + pad))
        const site = await serve({
            '/': { headers: { 'content-type': 'text/html', 'content-length': body.length }, body },
            '/real.png': png(1),
        })
        expectIcon(await fetchSiteIcon(site.origin), 1)
    })

    it('reads the top of a page that is longer than the cap, with no content-length', async () => {
        const body = Buffer.from(documentOf(link + pad))
        const site = await serve({
            '/': (_req, res) => {
                res.writeHead(200, { 'content-type': 'text/html' })
                for (let at = 0; at < body.length; at += 64 * 1024) {
                    res.write(body.subarray(at, at + 64 * 1024))
                }
                res.end()
            },
            '/real.png': png(1),
        })
        expectIcon(await fetchSiteIcon(site.origin), 1)
    })

    it('does not see a link that only appears past the cap', async () => {
        const site = await serve({
            '/': page(pad + link),
            '/real.png': png(1),
            '/favicon.ico': png(2),
        })
        expectIcon(await fetchSiteIcon(site.origin), 2)
        expect(site.paths()).not.toContain('/real.png')
    })

    it('stops reading an endless page once it has the head', async () => {
        const head = `<!doctype html><html><head>${link}</head>`
        const stream = endless(new TextEncoder().encode(' '.repeat(64 * 1024)), head, {
            'content-type': 'text/html',
        })
        const site = await serve({ '/': stream.handler, '/real.png': png(1) })

        expectIcon(await fetchSiteIcon(site.origin), 1)
        await stream.closed
    })

    it('hangs up on error responses without reading their bodies', async () => {
        const chunk = new TextEncoder().encode(' '.repeat(64 * 1024))
        const home = endless(chunk, 'Not found', {}, 404)
        const favicon = endless(chunk, 'Not found', {}, 404)
        const site = await serve({ '/': home.handler, '/favicon.ico': favicon.handler })

        expect(await fetchSiteIcon(site.origin)).toBeNull()
        await Promise.all([home.closed, favicon.closed])
    })
})

describe('fetchSiteIcon icon size cap', () => {
    const sized = (size: number) => {
        const out = new Uint8Array(size)
        out.set(PNG_BYTES)
        return out
    }

    it('accepts an icon of exactly the cap', async () => {
        const site = await serve({ '/favicon.ico': { body: sized(MAX_SCRAPED_IMAGE_BYTES) } })
        const result = await fetchSiteIcon(site.origin)
        expect(result?.byteLength).toBe(MAX_SCRAPED_IMAGE_BYTES)
    })

    it('rejects an icon one byte over the cap, going by its content-length', async () => {
        const site = await serve({ '/favicon.ico': { body: sized(MAX_SCRAPED_IMAGE_BYTES + 1) } })
        expect(await fetchSiteIcon(site.origin)).toBeNull()
    })

    it('rejects an icon over the cap that has no content-length', async () => {
        const data = sized(MAX_SCRAPED_IMAGE_BYTES + 1)
        const site = await serve({
            '/favicon.ico': (_req, res) => {
                res.writeHead(200, { 'content-type': 'image/png' })
                res.write(data.subarray(0, 1000))
                res.write(data.subarray(1000))
                res.end()
            },
        })
        expect(await fetchSiteIcon(site.origin)).toBeNull()
    })

    it('rejects an endless icon and hangs up on it', async () => {
        const stream = endless(new Uint8Array(64 * 1024), PNG_BYTES, {
            'content-type': 'image/png',
        })
        const site = await serve({ '/favicon.ico': stream.handler })

        expect(await fetchSiteIcon(site.origin)).toBeNull()
        await stream.closed
    })

    it('rejects an icon that declares a size over the cap, and hangs up without reading it', async () => {
        let onClosed = () => {}
        const closed = new Promise<void>((resolve) => (onClosed = resolve))
        const site = await serve({
            '/favicon.ico': (_req, res) => {
                res.writeHead(200, { 'content-length': MAX_SCRAPED_IMAGE_BYTES * 5 })
                res.on('close', onClosed)
                res.write(PNG_BYTES)
            },
        })
        expect(await fetchSiteIcon(site.origin)).toBeNull()
        await closed
    })

    it('does not return more than the cap when the content-length understates the body', async () => {
        const data = sized(MAX_SCRAPED_IMAGE_BYTES + 4096)
        const site = await serve({
            '/favicon.ico': (_req, res) => {
                res.writeHead(200, { 'content-length': PNG_BYTES.length })
                res.end(data)
            },
        })
        const result = await fetchSiteIcon(site.origin)
        expect(result === null || result.byteLength <= MAX_SCRAPED_IMAGE_BYTES).toBe(true)
    })

    it('drops an icon whose connection ends before the declared length', async () => {
        const site = await serve({
            '/': page('<link rel="icon" href="/cut.png"><link rel="icon" href="/ok.png">'),
            '/cut.png': (_req, res) => {
                res.writeHead(200, { 'content-length': 1000 })
                res.write(PNG_BYTES, () => res.destroy())
            },
            '/ok.png': png(4),
        })
        expectIcon(await fetchSiteIcon(site.origin), 4)
    })
})

describe('fetchSiteIcon timeouts', () => {
    function controlledTimeouts() {
        const controllers: AbortController[] = []
        const spy = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
            const controller = new AbortController()
            controllers.push(controller)
            return controller.signal
        })
        const expire = () =>
            controllers.at(-1)?.abort(new DOMException('The operation timed out.', 'TimeoutError'))
        return { spy, expire }
    }

    /** A route that never answers; `seen` resolves once the request has arrived. */
    function hang() {
        let onSeen = () => {}
        const seen = new Promise<void>((resolve) => (onSeen = resolve))
        const handler: Handler = () => onSeen()
        return { handler, seen }
    }

    it('gives up on a page that never answers and falls back to /favicon.ico', async () => {
        const { expire } = controlledTimeouts()
        const home = hang()
        const site = await serve({ '/': home.handler, '/favicon.ico': png(1) })

        const pending = fetchSiteIcon(site.origin)
        await home.seen
        expire()
        expectIcon(await pending, 1)
    })

    it('gives up on a page that stalls halfway through its body', async () => {
        const { expire } = controlledTimeouts()
        let onSeen = () => {}
        const seen = new Promise<void>((resolve) => (onSeen = resolve))
        const site = await serve({
            '/': (_req, res) => {
                res.writeHead(200, { 'content-type': 'text/html' })
                res.write('<html><head><link rel="icon" href="/real.png">', () => onSeen())
            },
            '/favicon.ico': png(1),
            '/real.png': png(2),
        })

        const pending = fetchSiteIcon(site.origin)
        await seen
        expire()
        expectIcon(await pending, 1)
    })

    it('gives up on an icon that never answers and returns null', async () => {
        const { expire } = controlledTimeouts()
        const icon = hang()
        const site = await serve({ '/favicon.ico': icon.handler })

        const pending = fetchSiteIcon(site.origin)
        await icon.seen
        expire()
        expect(await pending).toBeNull()
    })

    it('moves on to the next candidate after one times out', async () => {
        const { expire } = controlledTimeouts()
        const slow = hang()
        const site = await serve({
            '/': page(
                '<link rel="icon" sizes="64x64" href="/slow.png"><link rel="icon" href="/ok.png">',
            ),
            '/slow.png': slow.handler,
            '/ok.png': png(3),
        })

        const pending = fetchSiteIcon(site.origin)
        await slow.seen
        expire()
        expectIcon(await pending, 3)
    })

    it('puts a finite timeout on every request', async () => {
        const { spy } = controlledTimeouts()
        const site = await serve({
            '/': page('<link rel="icon" href="/i.png"><link rel="manifest" href="/m.json">'),
            '/m.json': json({ icons: [{ src: '/m.png' }] }),
            '/i.png': png(1),
        })
        // Signals that never fire are fine here; the point is what was asked for.
        await fetchSiteIcon(site.origin).catch(() => null)

        expect(site.paths()).toEqual(['/', '/m.json', '/m.png', '/i.png'])
        expect(spy.mock.calls.length).toBe(4)
        for (const [ms] of spy.mock.calls) {
            expect(ms).toBeGreaterThan(0)
            expect(ms).toBeLessThanOrEqual(15_000)
        }
    })
})
